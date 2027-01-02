import React, { useEffect, useState, useRef } from 'react';
import { BRAND_LOGO_M_25, BRAND_SLOGAN_25 } from '../constants/brand25Years';

export interface TvSyncHealthState {
  hasValidData: boolean;
  isSyncing: boolean;
  lastSuccessAt: number | null;
  errorMessage: string | null;
  isRateLimit: boolean;
  nextRetryAt: number | null;
  retryAttempt: number;
}

const RUNTIME_RELOAD_GUARD_KEY = 'tv_runtime_reload_guard_v1';
const RUNTIME_RELOAD_COOLDOWNS_MS = [
  2 * 60 * 1000,   // 2 min
  5 * 60 * 1000,   // 5 min
  15 * 60 * 1000,  // 15 min
  30 * 60 * 1000,  // 30 min
];
const MAX_RUNTIME_RELOADS_PER_WINDOW = 4;
const RUNTIME_RELOAD_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 horas

function readReloadGuard(): { count: number; lastReloadAt: number; windowStart: number } {
  try {
    const raw = localStorage.getItem(RUNTIME_RELOAD_GUARD_KEY);
    if (!raw) return { count: 0, lastReloadAt: 0, windowStart: Date.now() };
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (!parsed || now - Number(parsed.windowStart || 0) > RUNTIME_RELOAD_WINDOW_MS) {
      return { count: 0, lastReloadAt: 0, windowStart: now };
    }
    return {
      count: Number(parsed.count || 0),
      lastReloadAt: Number(parsed.lastReloadAt || 0),
      windowStart: Number(parsed.windowStart || now),
    };
  } catch {
    return { count: 0, lastReloadAt: 0, windowStart: Date.now() };
  }
}

function saveReloadGuard(state: { count: number; lastReloadAt: number; windowStart: number }): void {
  try {
    localStorage.setItem(RUNTIME_RELOAD_GUARD_KEY, JSON.stringify(state));
  } catch {}
}

export function resetTvReloadGuard(): void {
  try {
    localStorage.removeItem(RUNTIME_RELOAD_GUARD_KEY);
  } catch {}
}

export function canTriggerTvAutoReload(): { allowed: boolean; waitMs: number; count: number } {
  const guard = readReloadGuard();
  const now = Date.now();
  if (guard.count >= MAX_RUNTIME_RELOADS_PER_WINDOW) {
    const windowRemaining = Math.max(0, RUNTIME_RELOAD_WINDOW_MS - (now - guard.windowStart));
    return { allowed: false, waitMs: windowRemaining, count: guard.count };
  }
  if (guard.lastReloadAt > 0) {
    const cooldownIdx = Math.min(Math.max(0, guard.count - 1), RUNTIME_RELOAD_COOLDOWNS_MS.length - 1);
    const requiredGap = RUNTIME_RELOAD_COOLDOWNS_MS[cooldownIdx];
    const elapsed = now - guard.lastReloadAt;
    if (elapsed < requiredGap) {
      return { allowed: false, waitMs: requiredGap - elapsed, count: guard.count };
    }
  }
  return { allowed: true, waitMs: 0, count: guard.count };
}

export async function performSafeTvCacheBustReload(reason: string): Promise<boolean> {
  const check = canTriggerTvAutoReload();
  if (!check.allowed) {
    console.warn(`[TV Watchdog] Recarregamento automático adiado (${reason}) — proteção anti-loop ativa.`);
    return false;
  }

  const guard = readReloadGuard();
  saveReloadGuard({
    count: guard.count + 1,
    lastReloadAt: Date.now(),
    windowStart: guard.windowStart || Date.now(),
  });

  console.warn(`[TV Watchdog] Executando auto-recuperação da página (${reason})...`);

  try {
    if (typeof (window as any).__TV_CLEAR_CACHES_AND_RELOAD__ === 'function') {
      (window as any).__TV_CLEAR_CACHES_AND_RELOAD__();
      return true;
    }
  } catch {}

  try {
    if ('caches' in window && window.caches && typeof window.caches.keys === 'function') {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {}

  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
  } catch {}

  try {
    const basePath = window.location.pathname || '/tv';
    window.location.replace(`${basePath}?_tvr=${Date.now()}`);
  } catch {
    window.location.reload();
  }
  return true;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return secs > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${mins}m`;
}

export const TvLoadingScreen: React.FC<{
  systemName?: string;
  systemLogo?: string | null;
  subtitle?: string;
  errorMessage?: string | null;
  nextRetryAt?: number | null;
  retryAttempt?: number;
}> = ({
  systemName = 'Manupackaging',
  systemLogo,
  subtitle = 'Carregando Gestão à Vista...',
  errorMessage,
  nextRetryAt,
  retryAttempt = 0,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [logoFailed, setLogoFailed] = useState<boolean>(false);

  useEffect(() => {
    if (typeof (window as any).__TV_MARK_READY__ === 'function') {
      (window as any).__TV_MARK_READY__();
    }
  }, []);

  useEffect(() => {
    if (!nextRetryAt) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [nextRetryAt]);

  const remainingSec = nextRetryAt ? Math.max(0, Math.ceil((nextRetryAt - nowMs) / 1000)) : 0;
  const resolvedLogo = !logoFailed ? BRAND_LOGO_M_25 : null;

  return (
    <div
      className="absolute inset-0 w-full h-full bg-[#003E58] flex flex-col items-center justify-center gap-5 text-white select-none z-[99999] px-6 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="w-20 h-20 rounded-2xl bg-[#017389] border-2 border-[#A8D419] shadow-xl flex items-center justify-center overflow-hidden">
        {resolvedLogo ? (
          <img
            src={resolvedLogo}
            alt="Manupackaging 25 Anos"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={() => setLogoFailed(true)}
          />
        ) : (
          <span className="text-white font-black text-2xl">M</span>
        )}
      </div>

      <div className="space-y-1.5">
        <h1 className="text-xl md:text-2xl font-black uppercase tracking-wider text-white">
          {systemName} <span className="text-[#C5F028]">| GESTÃO À VISTA</span>
        </h1>
        <p className="text-xs md:text-sm font-semibold text-[#E5F6FC]">
          {BRAND_SLOGAN_25}
        </p>
        <p className="text-xs md:text-sm font-bold tracking-wider text-[#CBE7F2]/85">
          {subtitle}
        </p>
      </div>

      <div className="w-11 h-11 rounded-full border-4 border-white/25 border-t-[#A8D419] animate-spin" />

      {errorMessage && (
        <div className="max-w-xl w-full bg-[#002435]/95 border-2 border-amber-400/80 rounded-2xl px-5 py-4 space-y-2 shadow-2xl">
          <p className="text-sm md:text-base font-extrabold text-amber-200">
            {errorMessage}
          </p>
          {nextRetryAt ? (
            <p className="text-xs md:text-sm font-bold text-[#C5F028]">
              {remainingSec > 0
                ? `Nova tentativa automática em ${formatCountdown(remainingSec)}${retryAttempt > 0 ? ` (tentativa ${retryAttempt + 1})` : ''}...`
                : 'Tentando reconectar agora...'}
            </p>
          ) : (
            <p className="text-xs text-[#CBE7F2]">
              Aguardando restabelecimento automático da conexão...
            </p>
          )}
        </div>
      )}
    </div>
  );
};

interface TvErrorBoundaryProps {
  children: React.ReactNode;
  systemName?: string;
  systemLogo?: string | null;
}

interface TvErrorBoundaryState {
  hasError: boolean;
  errorText: string;
  isChunkError: boolean;
  resetAttempts: number;
  countdownSec: number;
}

function isLikelyChunkOrNetworkError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('dynamically imported module') ||
    msg.includes('loading chunk') ||
    msg.includes('chunkloaderror') ||
    msg.includes('importing a module script failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('unexpected token') ||
    msg.includes('syntaxerror')
  );
}

export class TvErrorBoundary extends React.Component<TvErrorBoundaryProps, TvErrorBoundaryState> {
  public props!: TvErrorBoundaryProps;
  public state: TvErrorBoundaryState = {
    hasError: false,
    errorText: '',
    isChunkError: false,
    resetAttempts: 0,
    countdownSec: 12,
  };
  public setState!: (
    state: Partial<TvErrorBoundaryState> | ((prevState: TvErrorBoundaryState) => Partial<TvErrorBoundaryState>)
  ) => void;

  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  static getDerivedStateFromError(error: Error): Partial<TvErrorBoundaryState> {
    const isChunk = isLikelyChunkOrNetworkError(error);
    return {
      hasError: true,
      errorText: error?.message || String(error || 'Erro inesperado ao renderizar o painel.'),
      isChunkError: isChunk,
    };
  }

  componentDidCatch(error: Error) {
    console.error('[TV ErrorBoundary] Falha capturada na Gestão à Vista:', error);
    if (typeof (window as any).__TV_MARK_READY__ === 'function') {
      (window as any).__TV_MARK_READY__();
    }
    const isChunk = isLikelyChunkOrNetworkError(error);
    const delaySec = isChunk ? 12 : Math.min(60, 12 + this.state.resetAttempts * 15);
    this.startRecoveryCountdown(delaySec, isChunk);
  }

  componentWillUnmount() {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private startRecoveryCountdown(initialSec: number, isChunk: boolean) {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
    }
    this.setState({ countdownSec: initialSec });

    this.countdownTimer = setInterval(() => {
      this.setState((prev) => {
        if (!prev.hasError) return prev;
        const nextSec = prev.countdownSec - 1;
        if (nextSec <= 0) {
          if (this.countdownTimer) {
            clearInterval(this.countdownTimer);
            this.countdownTimer = null;
          }
          // Se for erro de chunk/atualização ou já tentou resetar React 2x, faz reload com limpeza de cache (com anti-loop)
          if (isChunk || prev.resetAttempts >= 2) {
            void performSafeTvCacheBustReload(isChunk ? 'chunk_error' : 'repeated_render_error').then(
              (reloaded) => {
                if (!reloaded) {
                  // Proteção anti-loop atingida: tenta recuperar o componente em memória após pausa longa
                  this.startRecoveryCountdown(120, false);
                }
              }
            );
            return { ...prev, countdownSec: 0 };
          }
          return {
            hasError: false,
            errorText: '',
            isChunkError: false,
            resetAttempts: prev.resetAttempts + 1,
            countdownSec: 12,
          };
        }
        return { ...prev, countdownSec: nextSec };
      });
    }, 1000);
  }

  render() {
    if (this.state.hasError) {
      const heading = this.state.isChunkError
        ? 'Nova versão do sistema detectada ou falha de carregamento'
        : 'Falha temporária na exibição da Gestão à Vista';
      return (
        <div
          className="absolute inset-0 w-full h-full bg-[#003E58] flex flex-col items-center justify-center gap-5 text-white select-none z-[99999] px-8 text-center"
          role="alert"
        >
          <div className="w-20 h-20 rounded-2xl bg-[#017389] border-2 border-[#A8D419] shadow-xl flex items-center justify-center overflow-hidden">
            <img
              src={BRAND_LOGO_M_25}
              alt="Manupackaging 25 Anos"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          <div className="max-w-2xl w-full bg-[#002435]/95 border-2 border-amber-400 rounded-2xl p-6 space-y-3 shadow-2xl">
            <h2 className="text-xl md:text-2xl font-black text-amber-200">{heading}</h2>
            <p className="text-xs md:text-sm text-slate-200 font-mono break-words">
              {this.state.errorText}
            </p>
            <p className="text-sm md:text-base font-bold text-[#C5F028]">
              {this.state.countdownSec > 0
                ? `Recuperação automática em ${formatCountdown(this.state.countdownSec)}...`
                : 'Recarregando painel agora...'}
            </p>
          </div>
          <TvKeepAwakeGuard />
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Watchdog leve + faixa discreta de status APENAS quando há erro de rede/rate-limit
 * enquanto mantém o último dado válido exibido na tela.
 * Em operação normal (sem erro), não renderiza nenhum elemento visual sobre os slides.
 */
export const TvResilienceMonitor: React.FC<{
  syncHealth: TvSyncHealthState;
  onRequestRetry: () => void;
  children: React.ReactNode;
}> = ({ syncHealth, onRequestRetry, children }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const lastWatchdogTickRef = useRef<number>(Date.now());
  const staleRetryFiredRef = useRef<boolean>(false);
  const syncHealthRef = useRef<TvSyncHealthState>(syncHealth);
  const onRequestRetryRef = useRef<() => void>(onRequestRetry);

  syncHealthRef.current = syncHealth;
  onRequestRetryRef.current = onRequestRetry;

  // Sinaliza imediatamente que o painel React assumiu a tela (oculta overlay HTML de boot)
  useEffect(() => {
    if (typeof (window as any).__TV_MARK_READY__ === 'function') {
      (window as any).__TV_MARK_READY__();
    }
    // Se a TV ficar estável por 10 minutos, zera a proteção anti-loop de recarregamento
    const stableTimer = window.setTimeout(() => {
      resetTvReloadGuard();
    }, 10 * 60 * 1000);
    return () => window.clearTimeout(stableTimer);
  }, []);

  // Contador regressivo de 1s apenas quando existe erro ativo ou tentativa agendada
  useEffect(() => {
    if (!syncHealth.errorMessage && !syncHealth.nextRetryAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [syncHealth.errorMessage, syncHealth.nextRetryAt]);

  // Watchdog de auto-recuperação: detecta congelamento longo de timers/relógio ou dados travados sem atualizar
  useEffect(() => {
    const CHECK_INTERVAL_MS = 30 * 1000;
    const FREEZE_JUMP_THRESHOLD_MS = 10 * 60 * 1000; // Salto > 10 min entre ticks de 30s = TV congelou/suspendeu
    const STALE_RETRY_THRESHOLD_MS = 35 * 60 * 1000; // 35 min sem atualizar -> força tentativa de sync
    const STALE_RELOAD_THRESHOLD_MS = 50 * 60 * 1000; // 50 min sem atualizar (sem rate limit) -> reload único controlado

    const timer = window.setInterval(() => {
      const now = Date.now();
      const prevTick = lastWatchdogTickRef.current;
      lastWatchdogTickRef.current = now;
      (window as any).__TV_LAST_HEARTBEAT__ = now;

      const health = syncHealthRef.current;
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;

      // 1) Detecta congelamento longo do navegador da TV (relógio/timers parados > 10 min)
      if (now - prevTick > FREEZE_JUMP_THRESHOLD_MS) {
        if (!health.isRateLimit && isOnline) {
          void performSafeTvCacheBustReload('browser_timer_freeze');
        }
        return;
      }

      // 2) Se o último dado válido sincronizou normalmente, reseta flag de stale
      if (health.lastSuccessAt && now - health.lastSuccessAt < STALE_RETRY_THRESHOLD_MS) {
        staleRetryFiredRef.current = false;
        return;
      }

      // 3) Se ficou > 35 min sem atualizar (e NÃO está em backoff de Rate exceeded e está online)
      const referenceTime = health.lastSuccessAt || Number((window as any).__TV_BOOT_START__ || now);
      const staleDuration = now - referenceTime;

      if (!health.isRateLimit && isOnline) {
        if (staleDuration >= STALE_RELOAD_THRESHOLD_MS && staleRetryFiredRef.current) {
          void performSafeTvCacheBustReload('stale_data_timeout');
          return;
        }
        if (staleDuration >= STALE_RETRY_THRESHOLD_MS && !staleRetryFiredRef.current) {
          staleRetryFiredRef.current = true;
          try {
            onRequestRetryRef.current();
          } catch {}
        }
      }
    }, CHECK_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  const showOfflineBanner = Boolean(syncHealth.errorMessage && syncHealth.hasValidData);
  const remainingSec = syncHealth.nextRetryAt
    ? Math.max(0, Math.ceil((syncHealth.nextRetryAt - nowMs) / 1000))
    : 0;

  return (
    <>
      {children}
      {showOfflineBanner && (
        <div
          className="fixed bottom-3 right-3 z-[2147482000] max-w-md bg-[#002435]/95 border border-amber-400/80 text-white rounded-xl px-3.5 py-2 shadow-2xl pointer-events-none"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <div className="leading-snug">
              <p className="font-bold text-amber-200">
                {syncHealth.errorMessage} · mantendo último dado válido
              </p>
              <p className="text-[11px] font-semibold text-[#C5F028]">
                {syncHealth.nextRetryAt && remainingSec > 0
                  ? `Nova tentativa automática em ${formatCountdown(remainingSec)}...`
                  : 'Tentando reconectar automaticamente...'}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

/**
 * Keep-Awake dedicado para a Gestão à Vista (/tv e /projecao):
 * Impede que a Smart TV (LG webOS ou navegador desktop/kiosk) entre em descanso de tela / screensaver.
 * Camadas (sem alterar o visual):
 * 1) Screen Wake Lock API com reacquire automático em visibilitychange, focus, pageshow, webOSRelaunch, release e checagem periódica.
 * 2) Vídeo invisível em loop (/tv-keepawake.mp4) como fallback para navegadores antigos / Smart TVs sem Wake Lock confiável,
 *    coordenado com #tv-browser-keepawake (ProjectionDashboard) e restrito ao top-level para nunca disputar decodificador com a casca IPK.
 * 3) Atividade periódica mínima não visual (tick de compositor + elemento 1x1 imperceptível + sinalização webOSSystem).
 */
export const TvKeepAwakeGuard: React.FC = () => {
  const pulseNodeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    let disposed = false;
    let wakeLockSentinel: any = null;
    let wakeLockActive = false;
    let reacquireTimer: number | null = null;
    let fallbackVideo: HTMLVideoElement | null = null;
    let lastVideoTime = -1;
    let pulseToggle = false;

    const isDocVisible = () =>
      !document.visibilityState || document.visibilityState === 'visible';

    const isTopLevelWindow = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    const isSmartTvOrLegacyUa = (() => {
      try {
        const ua = navigator.userAgent || '';
        return /(web0s|webos|netcast|tizen|smart-?tv|lg browser|viera|bravia|hbbtv|opera tv|crkey|aftb|aftt|aftm|android tv)/i.test(ua);
      } catch {
        return false;
      }
    })();

    // Libera eventual sentinel preliminar do HTML de boot para assumir controle único no React
    const releaseBootWakeLock = () => {
      try {
        const w = window as any;
        if (w.__TV_BOOT_WAKELOCK__ && typeof w.__TV_BOOT_WAKELOCK__.release === 'function') {
          w.__TV_BOOT_WAKELOCK__.release().catch(() => {});
          w.__TV_BOOT_WAKELOCK__ = null;
        }
      } catch {}
    };

    const removeOwnFallbackVideo = () => {
      if (!fallbackVideo) return;
      try {
        fallbackVideo.pause();
        fallbackVideo.removeAttribute('src');
        fallbackVideo.load();
        fallbackVideo.remove();
      } catch {}
      fallbackVideo = null;
      lastVideoTime = -1;
    };

    const safePlayVideo = (videoEl: HTMLVideoElement | null) => {
      if (!videoEl || disposed || !isDocVisible()) return;
      try {
        videoEl.loop = true;
        videoEl.muted = true;
        const promise = videoEl.play();
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {});
        }
      } catch {}
    };

    const ensureFallbackVideo = () => {
      if (disposed || !isDocVisible() || !isTopLevelWindow) return;

      // Se o ProjectionDashboard já montou #tv-browser-keepawake, não cria um segundo <video>
      // (evita disputar o decodificador único de hardware no LG webOS), apenas garante que siga rodando.
      const dashboardVideo = document.getElementById('tv-browser-keepawake') as HTMLVideoElement | null;
      if (dashboardVideo && dashboardVideo !== fallbackVideo) {
        removeOwnFallbackVideo();
        if (dashboardVideo.paused || dashboardVideo.ended) {
          safePlayVideo(dashboardVideo);
        }
        return;
      }

      // Usa vídeo fallback quando Wake Lock não está ativo/disponível OU em navegador de Smart TV
      const needsVideoFallback = !wakeLockActive || isSmartTvOrLegacyUa;
      if (!needsVideoFallback) return;

      if (!fallbackVideo) {
        try {
          const existing = document.getElementById('tv-resilience-keepawake-video') as HTMLVideoElement | null;
          if (existing) {
            fallbackVideo = existing;
          } else {
            const v = document.createElement('video');
            v.id = 'tv-resilience-keepawake-video';
            v.src = '/tv-keepawake.mp4';
            v.autoplay = true;
            v.loop = true;
            v.muted = true;
            v.playsInline = true;
            v.preload = 'auto';
            v.tabIndex = -1;
            v.setAttribute('aria-hidden', 'true');
            v.setAttribute('playsinline', '');
            v.setAttribute('webkit-playsinline', '');
            v.setAttribute('disablepictureinpicture', '');
            // 2x2 com opacidade mínima (não display:none) para o navegador da TV manter decodificação ativa sem alterar nada no visual
            v.style.cssText =
              'position:fixed;bottom:0;right:0;width:2px;height:2px;opacity:0.001;pointer-events:none;z-index:-1;background:transparent;';

            v.addEventListener('timeupdate', () => {
              try {
                if (v.duration && isFinite(v.duration) && v.duration > 5 && v.currentTime >= v.duration - 1.0) {
                  v.currentTime = 0.05;
                }
              } catch {}
            });
            const recover = () => safePlayVideo(v);
            v.addEventListener('pause', recover);
            v.addEventListener('ended', () => {
              try { v.currentTime = 0.05; } catch {}
              recover();
            });
            v.addEventListener('stalled', recover);
            v.addEventListener('error', () => {
              try {
                v.load();
                recover();
              } catch {}
            });

            document.body.appendChild(v);
            fallbackVideo = v;
          }
        } catch {}
      }

      if (fallbackVideo) {
        const cur = Number(fallbackVideo.currentTime || 0);
        const progressed = lastVideoTime >= 0 && Math.abs(cur - lastVideoTime) >= 0.05;
        lastVideoTime = cur;
        if (fallbackVideo.paused || fallbackVideo.ended || fallbackVideo.readyState < 2 || !progressed) {
          safePlayVideo(fallbackVideo);
        }
      }
    };

    const requestWakeLock = async () => {
      if (disposed || !isDocVisible()) return;
      try {
        const nav = navigator as any;
        if (!nav || !nav.wakeLock || typeof nav.wakeLock.request !== 'function') {
          wakeLockActive = false;
          ensureFallbackVideo();
          return;
        }
        if (wakeLockSentinel && !wakeLockSentinel.released) {
          wakeLockActive = true;
          if (isSmartTvOrLegacyUa) ensureFallbackVideo();
          return;
        }
        releaseBootWakeLock();
        const sentinel = await nav.wakeLock.request('screen');
        if (disposed) {
          if (sentinel && typeof sentinel.release === 'function') {
            sentinel.release().catch(() => {});
          }
          return;
        }
        wakeLockSentinel = sentinel;
        wakeLockActive = true;
        if (sentinel && typeof sentinel.addEventListener === 'function') {
          sentinel.addEventListener('release', () => {
            if (wakeLockSentinel === sentinel) {
              wakeLockSentinel = null;
              wakeLockActive = false;
            }
            if (!disposed && isDocVisible()) {
              if (reacquireTimer !== null) window.clearTimeout(reacquireTimer);
              reacquireTimer = window.setTimeout(() => {
                void requestWakeLock();
              }, 1500);
            }
          });
        }
        if (isSmartTvOrLegacyUa) {
          ensureFallbackVideo();
        }
      } catch {
        wakeLockActive = false;
        ensureFallbackVideo();
      }
    };

    const performMinimalNonVisualActivity = () => {
      if (disposed || !isDocVisible()) return;
      try {
        pulseToggle = !pulseToggle;
        const node = pulseNodeRef.current;
        if (node) {
          node.setAttribute('data-tv-keepalive-tick', String(Date.now()));
          node.style.transform = pulseToggle ? 'translate3d(0,0,0)' : 'translate3d(0.01px,0,0)';
        }
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(() => {});
        }
        const webOS = (window as any).webOSSystem || (window as any).PalmSystem;
        if (webOS && typeof webOS.keepAlive === 'function') {
          webOS.keepAlive(true);
        }
      } catch {}
    };

    const activateAll = () => {
      if (disposed || !isDocVisible()) return;
      void requestWakeLock();
      ensureFallbackVideo();
      performMinimalNonVisualActivity();
    };

    // Ativação imediata + checagem rápida após montagem do dashboard (para coordenar #tv-browser-keepawake)
    activateAll();
    const postMountCheck = window.setTimeout(() => {
      ensureFallbackVideo();
    }, 3000);

    // Pulso periódico a cada 25s: re-verifica Wake Lock, vídeo em loop e atividade mínima não visual
    const keepAliveInterval = window.setInterval(() => {
      activateAll();
    }, 25000);

    const onVisibilityChange = () => {
      if (isDocVisible()) {
        activateAll();
      }
    };
    const onFocusOrShow = () => activateAll();
    const onUserInteraction = () => activateAll();

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocusOrShow);
    window.addEventListener('pageshow', onFocusOrShow);
    document.addEventListener('webOSRelaunch', onFocusOrShow);
    window.addEventListener('keydown', onUserInteraction, { passive: true });
    window.addEventListener('pointerdown', onUserInteraction, { passive: true });
    window.addEventListener('touchstart', onUserInteraction, { passive: true });

    return () => {
      disposed = true;
      window.clearTimeout(postMountCheck);
      if (reacquireTimer !== null) window.clearTimeout(reacquireTimer);
      window.clearInterval(keepAliveInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocusOrShow);
      window.removeEventListener('pageshow', onFocusOrShow);
      document.removeEventListener('webOSRelaunch', onFocusOrShow);
      window.removeEventListener('keydown', onUserInteraction);
      window.removeEventListener('pointerdown', onUserInteraction);
      window.removeEventListener('touchstart', onUserInteraction);
      if (wakeLockSentinel && typeof wakeLockSentinel.release === 'function') {
        wakeLockSentinel.release().catch(() => {});
      }
      removeOwnFallbackVideo();
    };
  }, []);

  return (
    <div
      ref={pulseNodeRef}
      aria-hidden="true"
      className="fixed bottom-0 left-0 w-px h-px opacity-[0.001] pointer-events-none -z-10"
    />
  );
};
