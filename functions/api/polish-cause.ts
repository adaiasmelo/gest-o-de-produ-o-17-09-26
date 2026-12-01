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

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export async function onRequestPost(context: CfContext): Promise<Response> {
  try {
    const body = (await context.request.json().catch(() => ({}))) as Record<string, unknown>;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return new Response(JSON.stringify({ error: "Text is required" }), { status: 400, headers: JSON_HEADERS });
    }

    const apiKey = (
      context.env.CUSTOM_GEMINI_API_KEY ||
      context.env.GEMINI_API_KEY_CUSTOM ||
      context.env.GEMINI_API_KEY ||
      ""
    ).trim();

    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "Serviço de IA indisponível no momento. Configure a chave GEMINI_API_KEY." }),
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

    const polishedText = response.text?.trim() || text;
    return new Response(JSON.stringify({ polishedText }), { status: 200, headers: JSON_HEADERS });
  } catch {
    return new Response(
      JSON.stringify({ error: "Erro ao processar melhoria de texto com IA." }),
      { status: 500, headers: JSON_HEADERS }
    );
  }
}
