import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai/web";

interface CfContext {
  request: Request;
  env: Record<string, string | undefined>;
}

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function resolveCloudflareGeminiKey(env: Record<string, string | undefined>): string {
  return (
    env.CUSTOM_GEMINI_API_KEY ||
    env.GEMINI_API_KEY_CUSTOM ||
    env.GEMINI_API_KEY ||
    env.GOOGLE_GEMINI_API_KEY ||
    env.GOOGLE_API_KEY ||
    env.API_KEY ||
    ""
  ).trim();
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export async function onRequestPost(context: CfContext): Promise<Response> {
  try {
    const apiKey = resolveCloudflareGeminiKey(context.env || {});

    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    const rawCategory = typeof body?.category === "string" ? body.category.trim().slice(0, 80) : "";
    const rawContext = typeof body?.context === "string" ? body.context.trim().slice(0, 120) : "";

    if (!rawText || rawText.length < 3) {
      return new Response(
        JSON.stringify({
          code: "TEXT_TOO_SHORT",
          error: "Digite pelo menos uma frase ou descrição curta para melhorar com IA."
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    if (rawText.length > 2500) {
      return new Response(
        JSON.stringify({
          code: "TEXT_TOO_LONG",
          error: "O texto excede o limite de 2.500 caracteres."
        }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    if (!apiKey) {
      return new Response(
        JSON.stringify({
          code: "MISSING_API_KEY",
          error: "Chave GEMINI_API_KEY não configurada nas variáveis de ambiente do Cloudflare Pages."
        }),
        { status: 503, headers: JSON_HEADERS }
      );
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });

    const catLower = rawCategory.toLowerCase();
    let domainLabel = "apontamento operacional de produção industrial (fábrica de filme stretch e fitas adesivas)";
    if (catLower.includes("manutencao") || catLower.includes("ecobm")) {
      domainLabel = "parada ou perda por manutenção mecânica/elétrica/pneumática industrial";
    } else if (catLower.includes("processo")) {
      domainLabel = "parada de processo produtivo industrial (setup, ajuste, limpeza, troca de formato ou matéria-prima)";
    } else if (catLower.includes("outros") || catLower.includes("fita")) {
      domainLabel = "parada operacional ou ocorrência de máquina industrial (corte de fita, energia, abastecimento, pausas)";
    } else if (catLower.includes("ecoa") || catLower.includes("ecobp") || catLower.includes("ecob") || catLower.includes("borra")) {
      domainLabel = "justificativa de perda de material, refugo (Eco A / Eco B) ou borra de extrusão industrial";
    }

    const contextHint = rawContext ? `Contexto do campo: ${rawContext}.` : "";
    const prompt = `Reescreva e aprimore a justificativa abaixo de um operador de chão de fábrica sobre ${domainLabel}.
${contextHint}

Regras obrigatórias:
1. Corrija toda ortografia, acentuação, concordância e clareza técnica em português brasileiro (PT-BR).
2. Mantenha rigorosamente TODOS os fatos, números, peças, equipamentos e ações informados pelo operador, sem inventar causas, datas ou procedimentos que não estejam implícitos no relato original.
3. Gere EXATAMENTE 3 opções distintas de texto melhorado:
   - Opção 1 (style: "Técnica e Detalhada"): texto completo, fluido e técnico descrevendo a ocorrência, a intervenção/causa e a condição resultante (estilo relatório técnico industrial completo).
   - Opção 2 (style: "Direta e Objetiva"): texto formal, conciso e claro em 1 ou 2 frases curtas, ideal para leitura rápida em apontamentos.
   - Opção 3 (style: "Gerencial / Relatório"): texto corporativo bem estruturado para apresentação à gestão e indicadores de produção/manutenção.
4. Não coloque aspas externas, numeração nem prefixos dentro do campo "text".

Texto original digitado pelo operador:
${rawText}`;

    const defaultStyles = ["Técnica e Detalhada", "Direta e Objetiva", "Gerencial / Relatório"];

    let response: any = null;
    let lastError: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              "Você é um engenheiro de produção e manutenção industrial especialista em redação técnica em português brasileiro. Sua missão é transformar relatos informais de operadores sobre paradas de máquina e perdas de produção/eco em textos profissionais, precisos e fiéis aos fatos relatados.",
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                options: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      style: { type: Type.STRING },
                      text: { type: Type.STRING }
                    },
                    required: ["style", "text"]
                  }
                }
              },
              required: ["options"]
            }
          }
        });
        break;
      } catch (err: any) {
        lastError = err;
        const errMsg = String(err?.message || err || "");
        const isNonRetryable =
          errMsg.includes("API key") ||
          errMsg.includes("API_KEY_INVALID") ||
          errMsg.includes("PERMISSION_DENIED") ||
          errMsg.includes("RESOURCE_EXHAUSTED") ||
          err?.status === 400 ||
          err?.status === 403 ||
          err?.status === 404 ||
          err?.status === 429;
        if (isNonRetryable || attempt === 1) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }

    if (!response && lastError) {
      throw lastError;
    }

    let rawJson = (response?.text ?? "").trim();
    if (!rawJson && Array.isArray(response?.candidates)) {
      const parts = response.candidates?.[0]?.content?.parts;
      if (Array.isArray(parts)) {
        rawJson = parts.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("").trim();
      }
    }

    if (rawJson.startsWith("```")) {
      rawJson = rawJson.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    }

    let parsed: any = null;
    if (rawJson) {
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        const objMatch = rawJson.match(/\{[\s\S]*\}/);
        const arrMatch = rawJson.match(/\[[\s\S]*\]/);
        if (objMatch) {
          try {
            parsed = JSON.parse(objMatch[0]);
          } catch {}
        } else if (arrMatch) {
          try {
            parsed = JSON.parse(arrMatch[0]);
          } catch {}
        }
      }
    }

    const candidateList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.options)
        ? parsed.options
        : Array.isArray(parsed?.opcoes)
          ? parsed.opcoes
          : [];

    const options = candidateList
      .map((o: any, idx: number) => {
        if (typeof o === "string" && o.trim()) {
          return { style: defaultStyles[idx] || `Opção ${idx + 1}`, text: o.trim() };
        }
        if (o && typeof o === "object") {
          const textVal = typeof o.text === "string" ? o.text.trim() : typeof o.texto === "string" ? o.texto.trim() : "";
          if (textVal) {
            const styleVal =
              typeof o.style === "string" && o.style.trim()
                ? o.style.trim()
                : typeof o.estilo === "string" && o.estilo.trim()
                  ? o.estilo.trim()
                  : defaultStyles[idx] || `Opção ${idx + 1}`;
            return { style: styleVal, text: textVal };
          }
        }
        return null;
      })
      .filter((x: any): x is { style: string; text: string } => Boolean(x))
      .slice(0, 4);

    if (options.length === 0) {
      return new Response(
        JSON.stringify({
          code: "EMPTY_OPTIONS",
          error: "A IA não retornou opções válidas. Tente novamente em instantes."
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    return new Response(JSON.stringify({ options, source: "gemini" }), { status: 200, headers: JSON_HEADERS });
  } catch (error: any) {
    const msg = String(error?.message || error || "");
    if (msg.includes("API key") || msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED") || error?.status === 403) {
      return new Response(
        JSON.stringify({
          code: "INVALID_API_KEY",
          error: "A chave GEMINI_API_KEY configurada no servidor é inválida ou sem permissão."
        }),
        { status: 403, headers: JSON_HEADERS }
      );
    }
    if (msg.includes("RESOURCE_EXHAUSTED") || error?.status === 429) {
      return new Response(
        JSON.stringify({
          code: "QUOTA_EXCEEDED",
          error: "Limite de requisições da IA atingido temporariamente. Aguarde alguns segundos e tente novamente."
        }),
        { status: 429, headers: JSON_HEADERS }
      );
    }
    if (msg.includes("NOT_FOUND") || error?.status === 404) {
      return new Response(
        JSON.stringify({
          code: "MODEL_UNAVAILABLE",
          error: "Modelo de IA indisponível para a chave configurada neste servidor."
        }),
        { status: 502, headers: JSON_HEADERS }
      );
    }
    return new Response(
      JSON.stringify({
        code: "UPSTREAM_ERROR",
        error: "Erro ao processar melhoria de texto com IA. Tente novamente."
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}
