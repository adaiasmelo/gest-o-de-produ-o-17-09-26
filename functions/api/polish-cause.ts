import { GoogleGenAI, ThinkingLevel } from "@google/genai/web";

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
    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return new Response(
        JSON.stringify({ code: "TEXT_REQUIRED", error: "Digite uma descrição para melhorar com IA." }),
        { status: 400, headers: JSON_HEADERS }
      );
    }

    const apiKey = resolveCloudflareGeminiKey(context.env || {});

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

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Melhore o seguinte texto de descrição de uma causa/problema de manutenção industrial para torná-lo altamente profissional, claro, técnico e objetivo (em português brasileiro). Corrija ortografia e gramática, mantendo exatamente o mesmo sentido original.

Retorne APENAS o texto aprimorado final, sem explicações, sem introduções e sem aspas.

Texto original:
"${text}"`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "Você é um assistente especialista em manutenção industrial. Sua única função é reescrever descrições de falhas, problemas ou causas de manutenção fornecidas pelos operadores de forma profissional, clara, técnica e concisa em português brasileiro. Não adicione saudações, conclusões, comentários ou formatações extras. Retorne apenas o texto limpo."
      }
    });

    const polishedText = response.text?.trim();
    if (!polishedText) {
      return new Response(
        JSON.stringify({ code: "EMPTY_RESPONSE", error: "A IA não retornou um texto válido." }),
        { status: 502, headers: JSON_HEADERS }
      );
    }

    return new Response(JSON.stringify({ polishedText, source: "gemini" }), { status: 200, headers: JSON_HEADERS });
  } catch (error: any) {
    const msg = String(error?.message || error || "");
    if (msg.includes("API key") || msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED") || error?.status === 403) {
      return new Response(
        JSON.stringify({
          code: "INVALID_API_KEY",
          error: "A chave GEMINI_API_KEY configurada no servidor é inválida ou expirou."
        }),
        { status: 403, headers: JSON_HEADERS }
      );
    }
    if (msg.includes("RESOURCE_EXHAUSTED") || error?.status === 429) {
      return new Response(
        JSON.stringify({
          code: "QUOTA_EXCEEDED",
          error: "Limite de requisições da IA atingido temporariamente. Tente novamente em instantes."
        }),
        { status: 429, headers: JSON_HEADERS }
      );
    }
    return new Response(
      JSON.stringify({
        code: "UPSTREAM_ERROR",
        error: "Erro ao processar melhoria de texto com IA."
      }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}
