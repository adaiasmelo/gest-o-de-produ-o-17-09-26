import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import ErrorBoundary, { lazyWithRetry } from './components/ErrorBoundary';
import { TvErrorBoundary } from './components/TvResilienceShell';

const isSmartTvRoute = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if ((window as any).__IS_TV_PROJECTION_DIRECT__ === true) return true;
    const pathname = (window.location.pathname || '').toLowerCase();
    const search = (window.location.search || '').toLowerCase();
    const hash = (window.location.hash || '').toLowerCase();
    return (
      pathname === '/tv' ||
      pathname === '/tv/' ||
      pathname.startsWith('/tv/') ||
      pathname.includes('tv.html') ||
      pathname === '/projecao' ||
      pathname === '/projecao/' ||
      pathname.startsWith('/projecao/') ||
      pathname.includes('projecao.html') ||
      hash === '#tv' ||
      hash.startsWith('#/tv') ||
      hash === '#projecao' ||
      hash.startsWith('#/projecao') ||
      search.includes('tv=true') ||
      search.includes('page=tv')
    );
  } catch {
    return false;
  }
};

// Recuperação automática caso um cache antigo do PWA instalado tente carregar um chunk JS obsoleto
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    try {
      event.preventDefault();
      if (isSmartTvRoute()) {
        const w = window as any;
        if (typeof w.__TV_SHOW_BOOT_ERROR__ === 'function') {
          w.__TV_SHOW_BOOT_ERROR__(
            'Nova versão disponível no servidor',
            'Limpando cache antigo e recarregando a Gestão à Vista...'
          );
          return;
        }
        if (typeof w.__TV_CLEAR_CACHES_AND_RELOAD__ === 'function') {
          const lastRecover = Number(sessionStorage.getItem('pwa_chunk_recover_ts') || '0');
          if (Date.now() - lastRecover < 20000) return;
          sessionStorage.setItem('pwa_chunk_recover_ts', String(Date.now()));
          w.__TV_CLEAR_CACHES_AND_RELOAD__();
          return;
        }
      }
      const lastRecover = Number(sessionStorage.getItem('pwa_chunk_recover_ts') || '0');
      if (Date.now() - lastRecover < 15000) return;
      sessionStorage.setItem('pwa_chunk_recover_ts', String(Date.now()));
      if (typeof caches !== 'undefined') {
        caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).finally(() => {
          window.location.reload();
        });
      } else {
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  });
}

// Polyfill/monkeypatch to prevent html2canvas oklch color parsing crash
// Tailwind v4 uses oklch colors by default, which throws an error in html2canvas.
// By intercepting window.getComputedStyle, we can dynamically translate any computed oklch color into sRGB rgb/rgba.

function oklchToRgb(l: number, c: number, h: number, a: number = 1): string {
  // 1. Convert h from degrees to radians
  const hRad = (h * Math.PI) / 180;
  
  // 2. OKLCH to OKLAB
  const L = l;
  const a_ = c * Math.cos(hRad);
  const b_ = c * Math.sin(hRad);

  // 3. OKLAB to LMS
  const l_ = L + 0.3963377774 * a_ + 0.2158037573 * b_;
  const m_ = L - 0.1055613458 * a_ - 0.0638541728 * b_;
  const s_ = L - 0.0894841775 * a_ - 1.291485548 * b_;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  // 4. LMS to Linear RGB
  const rL = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gL = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bL = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  // 5. Linear RGB to sRGB gamma compression
  const f = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const r = Math.round(Math.max(0, Math.min(1, f(rL))) * 255);
  const g = Math.round(Math.max(0, Math.min(1, f(gL))) * 255);
  const b = Math.round(Math.max(0, Math.min(1, f(bL))) * 255);

  if (a < 1) {
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

function replaceOklchWithRgb(str: string): string {
  if (!str || typeof str !== 'string' || !str.includes('oklch')) return str;
  
  return str.replace(/oklch\(([^)]+)\)/g, (match, p1) => {
    try {
      const parts = p1.trim().split(/[\s,/]+/);
      if (parts.length < 3) return match;
      
      let l = parseFloat(parts[0]);
      if (parts[0].includes('%')) l = l / 100;
      
      let c = parseFloat(parts[1]);
      if (parts[1].includes('%')) c = c / 100;
      
      let h = parseFloat(parts[2]);
      
      let a = 1;
      if (parts.length >= 4) {
        a = parseFloat(parts[3]);
        if (parts[3].includes('%')) a = a / 100;
      }
      
      if (isNaN(l) || isNaN(c) || isNaN(h)) return match;
      
      return oklchToRgb(l, c, h, isNaN(a) ? 1 : a);
    } catch (e) {
      return match;
    }
  });
}

if (!isSmartTvRoute() && typeof Proxy === 'function') {
  const originalGetComputedStyle = window.getComputedStyle;
  (window as any).getComputedStyle = function (elt: Element, pseudoElt?: string | null) {
    if (!elt) return null;
    const ownerWindow = elt?.ownerDocument?.defaultView || window;
    const style = originalGetComputedStyle.call(ownerWindow, elt, pseudoElt);
    if (!style) return style;

    return new Proxy(style, {
      get(target, prop) {
        if (prop === 'getPropertyValue') {
          return function(propertyName: string) {
            const val = target.getPropertyValue(propertyName);
            return typeof val === 'string' ? replaceOklchWithRgb(val) : val;
          };
        }

        const value = (target as any)[prop];

        if (typeof value === 'function') {
          return value.bind(target);
        }

        if (typeof value === 'string') {
          return replaceOklchWithRgb(value);
        }

        return value;
      }
    });
  };
}

const isAiStudioPreviewHost = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const h = (window.location.hostname || '').toLowerCase();
    return h.startsWith('ais-dev-') || h.startsWith('ais-pre-');
  } catch {
    return false;
  }
};

// Na Smart TV (/tv e /projecao), desregistra qualquer Service Worker antigo e remove caches de HTML/Workbox
// para garantir que novas versões publicadas sejam baixadas diretamente da rede sem travar em bundle antigo.
if (isSmartTvRoute()) {
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister().catch(() => {}));
      }).catch(() => {});
    }
    if (typeof caches !== 'undefined') {
      caches.keys().then((keys) => {
        keys.forEach((key) => {
          if (
            key.includes('workbox') ||
            key.includes('tv-projection') ||
            key.includes('precache') ||
            key.includes('vite')
          ) {
            caches.delete(key).catch(() => {});
          }
        });
      }).catch(() => {});
    }
  } catch {}
}

if (isAiStudioPreviewHost() && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => {
    regs.forEach((r) => r.unregister().catch(() => {}));
  }).catch(() => {});
}

if (!import.meta.env.DEV && !isAiStudioPreviewHost() && !isSmartTvRoute()) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        console.log('PWA: Nova versão detectada via onNeedRefresh');
        (window as any).refreshAppVersion = () => {
          updateSW(true);
        };
        window.dispatchEvent(new CustomEvent('pwa-update-available'));
      },
      onOfflineReady() {
        console.log('PWA: App pronto para uso offline');
      },
      onRegistered(r) {
        console.log('PWA: Service Worker registrado com sucesso:', r);
        if (r) {
          (window as any).__swRegistration = r;

          // Na Smart TV, não dispara verificação imediata no boot para evitar rajada de rede/reload;
          // o ciclo periódico (60 min) cuida das atualizações sem interromper o painel.

          // 1. Se já há um Service Worker em waiting pronto para assumir
          if (r.waiting) {
            console.log('PWA: Service Worker aguardando ativação (waiting) -> forçando ativação imediata');
            try {
              r.waiting.postMessage({ type: 'SKIP_WAITING' });
            } catch (_) {}
            (window as any).refreshAppVersion = () => {
              updateSW(true);
            };
            window.dispatchEvent(new CustomEvent('pwa-update-available'));
          }

          // 2. Quando um novo Service Worker for detectado e instalado
          r.addEventListener('updatefound', () => {
            const installingWorker = r.installing;
            if (installingWorker) {
              installingWorker.addEventListener('statechange', () => {
                if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  console.log('PWA: Novo worker instalado com sucesso -> ativando automaticamente sem cliques');
                  try {
                    installingWorker.postMessage({ type: 'SKIP_WAITING' });
                  } catch (_) {}
                  (window as any).refreshAppVersion = () => {
                    updateSW(true);
                  };
                  window.dispatchEvent(new CustomEvent('pwa-update-available'));
                }
              });
            }
          });

          // 3. Checa periodicamente por nova versão do Service Worker (60 min na Smart TV, 30 min nos clientes)
          let lastSwCheckAt = Date.now();
          const isTv = isSmartTvRoute();
          const minSwGapMs = isTv ? 30 * 60 * 1000 : 10 * 60 * 1000;
          const swPollIntervalMs = isTv ? 60 * 60 * 1000 : 30 * 60 * 1000;
          const isBackoffActive = () => {
            try {
              const raw = localStorage.getItem('sb_rate_limit_backoff_v2');
              if (!raw) return false;
              const parsed = JSON.parse(raw);
              return Number(parsed?.until || 0) > Date.now();
            } catch {
              return false;
            }
          };
          const safeSwUpdate = () => {
            if (isBackoffActive()) return;
            if (Date.now() - lastSwCheckAt < minSwGapMs) return;
            lastSwCheckAt = Date.now();
            r.update().catch(err => console.warn('PWA: Verificação periódica de SW:', err));
          };

          setInterval(() => {
            if (!isSmartTvRoute()) {
              try {
                const hasOpSession = Boolean(localStorage.getItem('manupackaging_operator_portal_user'));
                const hasDraft = Boolean(localStorage.getItem('manupackaging_extrusion_launch_draft'));
                if (hasOpSession || hasDraft) return;
              } catch (_) {}
            }
            safeSwUpdate();
          }, swPollIntervalMs);

          // 4. Checa ao focar na janela ou voltar de segundo plano respeitando janela mínima
          window.addEventListener('focus', () => {
            if (!isSmartTvRoute()) {
              try {
                if (localStorage.getItem('manupackaging_operator_portal_user')) return;
              } catch (_) {}
            }
            safeSwUpdate();
          });

          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              if (!isSmartTvRoute()) {
                try {
                  if (localStorage.getItem('manupackaging_operator_portal_user')) return;
                } catch (_) {}
              }
              safeSwUpdate();
            }
          });
        }
      },
      onRegisterError(error) {
        console.log('PWA: Erro ao registrar Service Worker:', error);
      }
    });
  }).catch(() => {});
}

// Listener global para reload instantâneo quando o novo controller assumir controle
if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      // Na Smart TV (/tv), recarrega apenas quando não há backoff ativo e respeitando cooldown de 10 minutos
      if (isSmartTvRoute()) {
        try {
          const rawBackoff = localStorage.getItem('sb_rate_limit_backoff_v2');
          if (rawBackoff) {
            const parsed = JSON.parse(rawBackoff);
            if (Number(parsed?.until || 0) > Date.now()) {
              return;
            }
          }
          const lastTvReload = Number(sessionStorage.getItem('tv_sw_reload_ts') || '0');
          if (Date.now() - lastTvReload < 10 * 60 * 1000) {
            return;
          }
          sessionStorage.setItem('tv_sw_reload_ts', String(Date.now()));
        } catch (_) {}
        refreshing = true;
        console.log('PWA (Smart TV): Nova versão assumiu o controle. Recarregando painel...');
        window.location.reload();
        return;
      }

      // Evita categoricamente recarregar a tela enquanto o operador está na tela de lançamento externa ou preenchendo apontamentos
      try {
        const href = (window.location.href || '').toLowerCase();
        const pathname = (window.location.pathname || '').toLowerCase();
        const hash = (window.location.hash || '').toLowerCase();
        const search = (window.location.search || '').toLowerCase();

        const isOperatorLaunch =
          pathname.includes('lancamento') ||
          pathname.includes('lançamento') ||
          pathname.includes('extrusao') ||
          pathname.includes('extrusão') ||
          pathname.includes('operador') ||
          pathname.includes('apontamento') ||
          hash.includes('lancamento') ||
          hash.includes('lançamento') ||
          hash.includes('extrusao') ||
          hash.includes('extrusão') ||
          hash.includes('operador') ||
          hash.includes('apontamento') ||
          search.includes('lancamento') ||
          search.includes('lançamento') ||
          search.includes('extrusao') ||
          search.includes('extrusão') ||
          search.includes('operador') ||
          href.includes('lancamento') ||
          href.includes('lançamento') ||
          href.includes('extrusao') ||
          href.includes('extrusão');

        const hasActiveSession = Boolean(localStorage.getItem('manupackaging_operator_portal_user'));
        const hasDraft = Boolean(localStorage.getItem('manupackaging_extrusion_launch_draft'));
        const activeElem = document.activeElement;
        const isUserTyping = activeElem && (activeElem.tagName === 'INPUT' || activeElem.tagName === 'SELECT' || activeElem.tagName === 'TEXTAREA');

        if (isOperatorLaunch || hasActiveSession || hasDraft || isUserTyping) {
          console.log('PWA: Novo worker pronto. Mantendo sessão ativa do operador para não perder nenhum dado de lançamento.');
          return;
        }

        // Apenas recarrega se foi o próprio usuário que acionou a atualização (evita reloads surpresa)
        const isUserRequestedUpdate = Date.now() - Number(sessionStorage.getItem('last_update_ts') || '0') < 5000;
        if (!isUserRequestedUpdate) {
          console.log('PWA: Novo worker ativo em segundo plano. Não interrompendo a navegação do usuário.');
          return;
        }
      } catch (e) {}

      refreshing = true;
      console.log('PWA: Novo controller assumiu o controle após solicitação. Recarregando sistema...');
      window.location.reload();
    }
  });
}

const isCalculatorRoute = () => {
  if (typeof window === 'undefined') return false;
  try {
    const href = (window.location.href || '').toLowerCase();
    const search = (window.location.search || '').toLowerCase();
    const hash = (window.location.hash || '').toLowerCase();
    const pathname = (window.location.pathname || '').toLowerCase();

    // Se for rota de TV, Projeção ou Lançamento de Extrusão, nunca é a calculadora
    if (
      pathname.includes('/tv') ||
      pathname.includes('projecao') ||
      pathname.includes('projeção') ||
      pathname.includes('lancamento') ||
      pathname.includes('lançamento') ||
      pathname.includes('extrusao') ||
      pathname.includes('extrusão') ||
      pathname.includes('operador') ||
      pathname.includes('apontamento') ||
      search.includes('tv') ||
      search.includes('projecao') ||
      search.includes('projeção') ||
      search.includes('lancamento') ||
      search.includes('lançamento') ||
      search.includes('extrusao') ||
      search.includes('extrusão') ||
      search.includes('operador') ||
      hash.includes('tv') ||
      hash.includes('projecao') ||
      hash.includes('projeção') ||
      hash.includes('lancamento') ||
      hash.includes('lançamento') ||
      hash.includes('extrusao') ||
      hash.includes('extrusão') ||
      hash.includes('operador')
    ) {
      return false;
    }

    return (
      search.includes('page=calculadora') ||
      search.includes('calculadora') ||
      search.includes('cast1') ||
      search.includes('cash1') ||
      search.includes('calc') ||
      hash.includes('calculadora') ||
      hash.includes('cast1') ||
      hash.includes('cash1') ||
      pathname.includes('calculadora') ||
      pathname.includes('cast1') ||
      pathname.includes('cash1') ||
      href.includes('calculadora') ||
      href.includes('cast1') ||
      href.includes('cash1')
    );
  } catch (e) {
    return false;
  }
};

const Cast1CalculatorStandalone = lazyWithRetry(() =>
  import('./components/Cast1CalculatorStandalone').then((m) => ({ default: m.Cast1CalculatorStandalone }))
);

const RootApp: React.FC = () => {
  const [isCalculator, setIsCalculator] = React.useState(() => isCalculatorRoute());

  React.useEffect(() => {
    const handleUrlChange = () => {
      setIsCalculator(isCalculatorRoute());
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  if (isCalculator) {
    return (
      <React.Suspense fallback={null}>
        <Cast1CalculatorStandalone
          systemLogo="https://static.wixstatic.com/media/765089_472b535780514937a09c07be49495392~mv2.png"
          onNavigateToApp={() => {
            try {
              window.history.pushState({}, '', '/');
            } catch {}
            setIsCalculator(false);
          }}
        />
      </React.Suspense>
    );
  }

  return <App />;
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = createRoot(rootElement);
const isTvRoot = isSmartTvRoute();
root.render(
  isTvRoot ? (
    <TvErrorBoundary>
      <RootApp />
    </TvErrorBoundary>
  ) : (
    <ErrorBoundary fallbackTitle="Falha temporária ao exibir o sistema">
      <RootApp />
    </ErrorBoundary>
  )
);