import { saveSettingsToSupabase } from '../lib/supabase';

export interface PwaSyncedIconsPayload {
  version: string;
  systemName: string;
  icon192: string;
  icon512: string;
  iconMaskable512: string;
  appleTouch180: string;
  favicon64: string;
  updatedAt: string;
}

const LOCAL_PWA_ICONS_CACHE_KEY = 'manupackaging_pwa_icons_meta';
let inFlightSyncKey: string | null = null;
let inFlightPromise: Promise<{ version: string; faviconUrl: string } | null> | null = null;

function computeSimpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function sampleCornerBackground(img: HTMLImageElement): string {
  try {
    const probe = document.createElement('canvas');
    probe.width = 16;
    probe.height = 16;
    const ctx = probe.getContext('2d');
    if (!ctx) return '#ffffff';
    ctx.drawImage(img, 0, 0, 16, 16);
    const tl = ctx.getImageData(0, 0, 1, 1).data;
    const br = ctx.getImageData(15, 15, 1, 1).data;
    if (tl[3] >= 245 && br[3] >= 245) {
      return `rgb(${tl[0]}, ${tl[1]}, ${tl[2]})`;
    }
  } catch {
    // CORS or canvas read fallback
  }
  return '#ffffff';
}

function renderSquareIcon(
  img: HTMLImageElement,
  size: number,
  mode: 'any' | 'maskable' | 'opaque'
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const ratio = img.width && img.height ? img.width / img.height : 1;
  const isNearSquare = ratio >= 0.9 && ratio <= 1.1;
  const cornerBg = sampleCornerBackground(img);

  if (mode === 'maskable') {
    // Maskable icons require an opaque backdrop and ~76% central safe zone so OS circular/squircle masks never clip the logo
    ctx.fillStyle = cornerBg;
    ctx.fillRect(0, 0, size, size);
    const safeMax = size * (isNearSquare && cornerBg !== '#ffffff' ? 0.8 : 0.74);
    const scale = Math.min(safeMax / (img.width || size), safeMax / (img.height || size));
    const drawW = (img.width || size) * scale;
    const drawH = (img.height || size) * scale;
    ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
  } else if (mode === 'opaque') {
    // iOS apple-touch-icon does not support transparency (turns alpha into black)
    ctx.fillStyle = cornerBg;
    ctx.fillRect(0, 0, size, size);
    if (isNearSquare) {
      ctx.drawImage(img, 0, 0, size, size);
    } else {
      const padding = size * 0.08;
      const avail = size - padding * 2;
      const scale = Math.min(avail / (img.width || size), avail / (img.height || size));
      const drawW = (img.width || size) * scale;
      const drawH = (img.height || size) * scale;
      ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    }
  } else {
    // Standard "any" icon for desktop shortcuts & browser tabs
    if (isNearSquare) {
      ctx.drawImage(img, 0, 0, size, size);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);
      const padding = size * 0.06;
      const avail = size - padding * 2;
      const scale = Math.min(avail / (img.width || size), avail / (img.height || size));
      const drawW = (img.width || size) * scale;
      const drawH = (img.height || size) * scale;
      ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    }
  }

  return canvas.toDataURL('image/png');
}

function applyManifestAndAppleLinks(version: string, appleTouchDataUrl?: string) {
  if (typeof document === 'undefined') return;

  const appleLink =
    (document.getElementById('apple-touch-icon-link') as HTMLLinkElement | null) ||
    (document.querySelector("link[rel='apple-touch-icon']") as HTMLLinkElement | null);
  if (appleLink && appleTouchDataUrl) {
    appleLink.href = appleTouchDataUrl;
  }

  const manifestLink =
    (document.getElementById('manifest-link') as HTMLLinkElement | null) ||
    (document.querySelector("link[rel='manifest']") as HTMLLinkElement | null);
  if (manifestLink) {
    const nextHref = `/manifest.webmanifest?v=${encodeURIComponent(version)}`;
    if (!manifestLink.href.endsWith(nextHref)) {
      manifestLink.href = nextHref;
    }
  }
}

export async function syncPwaLogoIcons(
  systemLogo: string | null | undefined,
  options?: { systemName?: string; syncToCloud?: boolean }
): Promise<{ version: string; faviconUrl: string } | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;

  const cleanName = (options?.systemName || 'Manupackaging - Controle de Produção').trim();
  const effectiveLogo = systemLogo && systemLogo.trim().length > 0 ? systemLogo.trim() : '/pwa-512x512.png';
  const version = computeSimpleHash(`${effectiveLogo}|${cleanName}`);
  const syncKey = `${version}|${options?.syncToCloud ? '1' : '0'}`;

  if (inFlightSyncKey === syncKey && inFlightPromise) {
    return inFlightPromise;
  }

  inFlightSyncKey = syncKey;
  inFlightPromise = (async () => {
    try {
      let cached: PwaSyncedIconsPayload | null = null;
      try {
        const raw = localStorage.getItem(LOCAL_PWA_ICONS_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === version && parsed.icon192 && parsed.icon512) {
            cached = parsed;
          }
        }
      } catch {
        // ignore cache parse errors
      }

      let payload = cached;
      if (!payload) {
        const img = await loadImage(effectiveLogo);
        const icon192 = renderSquareIcon(img, 192, 'any');
        const icon512 = renderSquareIcon(img, 512, 'any');
        const iconMaskable512 = renderSquareIcon(img, 512, 'maskable');
        const appleTouch180 = renderSquareIcon(img, 180, 'opaque');
        const favicon64 = renderSquareIcon(img, 64, 'any');

        if (!icon192 || !icon512) return null;

        payload = {
          version,
          systemName: cleanName,
          icon192,
          icon512,
          iconMaskable512,
          appleTouch180,
          favicon64,
          updatedAt: new Date().toISOString()
        };

        try {
          localStorage.setItem(LOCAL_PWA_ICONS_CACHE_KEY, JSON.stringify(payload));
        } catch {
          // ignore quota issues
        }
      }

      applyManifestAndAppleLinks(payload.version, payload.appleTouch180);

      // Sincroniza com o servidor Express local para que manifest.webmanifest e /pwa-*.png sirvam esta logo imediatamente
      const syncedServerVersion = sessionStorage.getItem('manupackaging_pwa_server_synced_v');
      if (syncedServerVersion !== payload.version || options?.syncToCloud) {
        try {
          sessionStorage.setItem('manupackaging_pwa_server_synced_v', payload.version);
        } catch {}
        fetch('/api/pwa/sync-logo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            version: payload.version,
            systemName: payload.systemName,
            icon192: payload.icon192,
            icon512: payload.icon512,
            iconMaskable512: payload.iconMaskable512,
            appleTouch180: payload.appleTouch180
          })
        })
          .then((r) => {
            if (!r.ok) {
              try {
                if (syncedServerVersion) sessionStorage.setItem('manupackaging_pwa_server_synced_v', syncedServerVersion);
                else sessionStorage.removeItem('manupackaging_pwa_server_synced_v');
              } catch {}
            }
          })
          .catch(() => {
            try {
              if (syncedServerVersion) sessionStorage.setItem('manupackaging_pwa_server_synced_v', syncedServerVersion);
              else sessionStorage.removeItem('manupackaging_pwa_server_synced_v');
            } catch {}
          });
      }

      // Se solicitado (upload ou salvamento em Configurações), persiste os ícones gerados no Supabase
      if (options?.syncToCloud) {
        await saveSettingsToSupabase('pwa_icons', {
          version: payload.version,
          systemName: payload.systemName,
          icon192: payload.icon192,
          icon512: payload.icon512,
          iconMaskable512: payload.iconMaskable512,
          appleTouch180: payload.appleTouch180,
          updatedAt: payload.updatedAt
        }).catch(() => false);
      }

      return {
        version: payload.version,
        faviconUrl: payload.favicon64 || payload.icon192
      };
    } catch (err) {
      console.warn('PWA Logo Sync aviso:', err);
      return null;
    } finally {
      if (inFlightSyncKey === syncKey) {
        inFlightSyncKey = null;
        inFlightPromise = null;
      }
    }
  })();

  return inFlightPromise;
}
