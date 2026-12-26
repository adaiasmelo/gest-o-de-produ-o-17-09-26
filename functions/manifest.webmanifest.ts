interface CfContext {
  env: Record<string, string | undefined>;
}

const SUPABASE_URL = "https://xhhfaryqenjpqkffhbnr.supabase.co";
const SUPABASE_KEY = "sb_publishable_uq5OUxiaTB-zXBfzthVyhw_n2S5nNmy";

export async function onRequestGet(context: CfContext): Promise<Response> {
  const sbUrl = (context.env.VITE_SUPABASE_URL || SUPABASE_URL).trim();
  const sbKey = (context.env.VITE_SUPABASE_ANON_KEY || context.env.VITE_SUPABASE_PUBLISHABLE_KEY || SUPABASE_KEY).trim();

  let version = "";
  let appName = "Manupackaging - Controle de Produção";

  try {
    const resp = await fetch(`${sbUrl}/rest/v1/settings?id=eq.pwa_icons&select=data`, {
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`
      }
    });
    if (resp.ok) {
      const rows = (await resp.json()) as Array<{ data?: { version?: string; systemName?: string } }>;
      const data = rows?.[0]?.data;
      if (data?.version) version = data.version;
      if (data?.systemName) appName = data.systemName;
    }
  } catch {
    // use defaults
  }

  const versionParam = version ? `?v=${encodeURIComponent(version)}` : "";
  const shortName = appName.split("-")[0].trim().slice(0, 20) || "Manupackaging";

  return new Response(
    JSON.stringify({
      name: appName,
      short_name: shortName,
      description: "Sistema de Gestão Industrial e Controle de Produção",
      theme_color: "#0f3a44",
      background_color: "#ffffff",
      display: "standalone",
      orientation: "portrait",
      scope: "/",
      start_url: "/",
      id: "manupackaging-industrial-pwa",
      categories: ["productivity", "industrial"],
      lang: "pt-br",
      dir: "ltr",
      icons: [
        {
          src: `/pwa-192x192.png${versionParam}`,
          sizes: "192x192",
          type: "image/png",
          purpose: "any"
        },
        {
          src: `/pwa-512x512.png${versionParam}`,
          sizes: "512x512",
          type: "image/png",
          purpose: "any"
        },
        {
          src: `/pwa-maskable-512x512.png${versionParam}`,
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable"
        }
      ]
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "public, max-age=1800, s-maxage=86400, stale-while-revalidate=86400"
      }
    }
  );
}
