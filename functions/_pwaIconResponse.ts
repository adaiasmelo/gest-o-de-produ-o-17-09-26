export interface CfIconContext {
  request: Request;
  env: Record<string, any>;
}

const SUPABASE_URL = "https://xhhfaryqenjpqkffhbnr.supabase.co";
const SUPABASE_KEY = "sb_publishable_uq5OUxiaTB-zXBfzthVyhw_n2S5nNmy";

function decodePngDataUrl(dataUrl: unknown): Uint8Array | null {
  if (typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  try {
    const bin = atob(match[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function serveDynamicPwaIcon(
  context: CfIconContext,
  field: "icon192" | "icon512" | "iconMaskable512" | "appleTouch180"
): Promise<Response> {
  const sbUrl = String(context.env?.VITE_SUPABASE_URL || SUPABASE_URL).trim();
  const sbKey = String(
    context.env?.VITE_SUPABASE_ANON_KEY ||
      context.env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
      SUPABASE_KEY
  ).trim();

  try {
    const resp = await fetch(`${sbUrl}/rest/v1/settings?id=eq.pwa_icons&select=data`, {
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`
      }
    });
    if (resp.ok) {
      const rows = (await resp.json()) as Array<{ data?: Record<string, unknown> }>;
      const dataUrl = rows?.[0]?.data?.[field];
      const bytes = decodePngDataUrl(dataUrl);
      if (bytes) {
        return new Response(bytes.buffer as ArrayBuffer, {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"
          }
        });
      }
    }
  } catch {
    // Fallback to static asset in dist/public
  }

  if (context.env?.ASSETS && typeof context.env.ASSETS.fetch === "function") {
    return context.env.ASSETS.fetch(context.request);
  }
  return new Response(null, { status: 404 });
}
