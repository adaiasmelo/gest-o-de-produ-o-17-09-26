import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Tv, Maximize2, Minimize2, Play, Pause, ChevronLeft, ChevronRight, 
  Trophy, TrendingUp, Target, Calendar, Clock, Activity, 
  Award, BarChart3, Factory, RefreshCw, X, Sliders, Flame, Users,
  ArrowUpRight, ArrowDownRight, TrendingDown, Scale, AlertCircle, Percent,
  ShieldAlert, AlertTriangle, ArrowLeft, Wrench, Gauge, GripVertical, Archive, ArchiveRestore, EyeOff
} from 'lucide-react';
import { 
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, XAxis, YAxis, 
  Tooltip, CartesianGrid, Legend, PieChart, Pie, Cell, LabelList,
  ComposedChart, Line
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { ProductionEntry, RibbonCuttingEntry, Collaborator, OperatorPenalty, Employee, CompanyNotice, Shift } from '../types';
import { GOAL_VALUE } from '../constants';
import { getRibbonTotalGoal, getRibbonMachineGoal, calcJumboUnits, formatJumboUnits } from '../utils/ribbonGoalsUtils';
import { getEremaStandardGoal } from '../utils/ribbonStandardGoals';
import {
  computePlantAvailability,
  formatAvailabilityMinutesShort,
  formatAvailabilityHoursDecimal,
} from '../utils/plantAvailabilityUtils';
import { getRibbonEffectiveCategoryStops } from '../utils/bonusRuleHelpers';
import { lazyWithRetry } from './ErrorBoundary';
const CompanyNoticeModal = lazyWithRetry(() =>
  import('./CompanyNoticeModal').then((m) => ({ default: m.CompanyNoticeModal }))
);
const WeeklyProductionSummaryModal = lazyWithRetry(() =>
  import('./WeeklyProductionSummaryModal').then((m) => ({ default: m.WeeklyProductionSummaryModal }))
);
const QualityProjectionSlide = lazyWithRetry(() =>
  import('./QualityProjectionSlide').then((m) => ({ default: m.QualityProjectionSlide }))
);
const DowntimeOverviewSlide = lazyWithRetry(() =>
  import('./DowntimeProjectionSlides').then((m) => ({ default: m.DowntimeOverviewSlide }))
);
const DowntimeSectorsDailySlide = lazyWithRetry(() =>
  import('./DowntimeProjectionSlides').then((m) => ({ default: m.DowntimeSectorsDailySlide }))
);
const DowntimeParetoSlide = lazyWithRetry(() =>
  import('./DowntimeProjectionSlides').then((m) => ({ default: m.DowntimeParetoSlide }))
);
const DOWNTIME_SECTORS_STEPS_COUNT = 1;
const DOWNTIME_PARETO_STEPS_COUNT = 10;
import { Plus, Megaphone, CheckCircle2, FileText, Camera, Upload, Trash2, Presentation, Sparkles, Film } from 'lucide-react';
import {
  ProjectionVideoExportModal,
  VideoExportSlideOption,
  VideoExportStartConfig,
} from './ProjectionVideoExportModal';
import {
  CapturedVideoSlide,
  GeneratedProjectionVideo,
  VideoExportProgress,
  buildProjectionVideoFromSlides,
  captureProjectionSlideElement,
  triggerVideoDownload,
} from '../utils/exportProjectionVideo';
import {
  NewYearStarCrestSvg,
  NewYearSparkEmblemSvg,
  ProjectionHeaderNewYearDecor,
  ProjectionHeaderNewYearBadge,
  ProjectionNewYearOverlay,
  RhNewYearSlideDecor,
  RhNewYear2027Showcase,
  FooterNewYearCelebration,
} from './NewYearLoginDecor';
import { NEW_YEAR_RH_NOTICE_ID, CHRISTMAS_RH_NOTICE_ID } from '../data/defaultNotices';

interface ProjectionDashboardProps {
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  goals: Record<string, number>;
  eremaGoals?: Record<string, number>;
  ribbonGoals?: Record<string, any>;
  extrusionWasteLimit?: number;
  extrusionWasteLimits?: Record<string, number>;
  dashboardMonth: string; // YYYY-MM
  availableShifts?: Shift[];
  collaborators: Collaborator[];
  systemName: string;
  systemLogo?: string;
  onClose: () => void;
  operatorPenalties?: OperatorPenalty[];
  onAddPenalty?: (penalty: Omit<OperatorPenalty, 'id' | 'createdAt'>) => Promise<void> | void;
  onDeletePenalty?: (id: string) => Promise<void> | void;
  employees?: Employee[];
  companyNotices?: CompanyNotice[];
  onSaveNotice?: (notice: CompanyNotice) => Promise<void> | void;
  onDeleteNotice?: (id: string) => Promise<void> | void;
  isReadOnly?: boolean;
  onBlockedAction?: (title?: string, message?: string) => void;
  isScreensaver?: boolean;
  onExitScreensaver?: () => void;
  isTvMode?: boolean;
  isStandaloneTv?: boolean;
  isAdmin?: boolean;
  canViewWeeklySummary?: boolean;
  canManageRhNotices?: boolean;
  canManageSafetyNotices?: boolean;
  slideOrder?: number[];
  onChangeSlideOrder?: (nextOrder: number[]) => void;
  archivedSlides?: number[];
  onChangeArchivedSlides?: (nextArchived: number[]) => void;
  slideDuration?: number;
  onChangeSlideDuration?: (nextDuration: number) => void;
}

const DEFAULT_SLIDE_ORDER = [0, 1, 2, 3, 4, 5, 11, 12, 6, 7, 8, 9, 10];
const SLIDE_ORDER_STORAGE_KEY = 'manupackaging_projection_slide_order';
const SLIDE_ARCHIVED_STORAGE_KEY = 'manupackaging_projection_archived_slides';
const SLIDE_DURATION_STORAGE_KEY = 'manupackaging_projection_slide_duration';
const ALLOWED_SLIDE_DURATIONS = [20, 30, 45, 60];

const normalizeSlideDuration = (raw: unknown): number => {
  const num = Number(raw);
  return ALLOWED_SLIDE_DURATIONS.includes(num) ? num : 30;
};

const SLIDE_TITLES_BY_ID: Record<number, string> = {
  0: 'Visão Geral & Indicadores',
  1: 'Metas por Máquina',
  2: 'Disponibilidade da Planta (%)',
  3: 'Setor Corte de Fita',
  4: 'Tendência Evolutiva (MoM/YoY)',
  5: 'Paradas de Máquina · Visão Geral',
  11: 'Paradas · Diário & Setores',
  12: 'Paradas · Pareto de Motivos',
  6: 'Eco B vs Tubetes Eco B',
  7: 'Ranking de Operadores',
  8: 'Avisos de RH',
  9: 'Avisos de Segurança (SST)',
  10: 'Gestão da Qualidade',
};

const VALID_SLIDE_IDS_SET = new Set<number>(DEFAULT_SLIDE_ORDER);

const normalizeSlideOrder = (raw: unknown): number[] => {
  if (!Array.isArray(raw)) return [...DEFAULT_SLIDE_ORDER];
  const validSet = new Set<number>();
  const cleaned: number[] = [];
  for (const item of raw) {
    const num = Number(item);
    if (Number.isInteger(num) && VALID_SLIDE_IDS_SET.has(num) && !validSet.has(num)) {
      validSet.add(num);
      cleaned.push(num);
    }
  }
  for (const id of DEFAULT_SLIDE_ORDER) {
    if (!validSet.has(id)) {
      if (id === 11 && validSet.has(5)) {
        cleaned.splice(cleaned.indexOf(5) + 1, 0, id);
      } else if (id === 12 && validSet.has(11)) {
        cleaned.splice(cleaned.indexOf(11) + 1, 0, id);
      } else if (id === 12 && validSet.has(5)) {
        cleaned.splice(cleaned.indexOf(5) + 1, 0, id);
      } else {
        cleaned.push(id);
      }
      validSet.add(id);
    }
  }
  return cleaned;
};

const normalizeArchivedSlides = (raw: unknown): number[] => {
  if (!Array.isArray(raw)) return [];
  const validSet = new Set<number>();
  const cleaned: number[] = [];
  for (const item of raw) {
    const num = Number(item);
    if (Number.isInteger(num) && VALID_SLIDE_IDS_SET.has(num) && !validSet.has(num)) {
      validSet.add(num);
      cleaned.push(num);
    }
  }
  // Garante que pelo menos 1 tela permaneça ativa na apresentação
  if (cleaned.length >= DEFAULT_SLIDE_ORDER.length) {
    return cleaned.slice(0, DEFAULT_SLIDE_ORDER.length - 1);
  }
  return cleaned;
};

export const ProjectionDashboard: React.FC<ProjectionDashboardProps> = ({
  productionData,
  ribbonEntries,
  goals,
  eremaGoals = {},
  ribbonGoals = {},
  extrusionWasteLimit = 8.0,
  extrusionWasteLimits = {},
  dashboardMonth,
  availableShifts = [],
  collaborators,
  systemName,
  systemLogo,
  onClose,
  operatorPenalties = [],
  onAddPenalty = () => {},
  onDeletePenalty = () => {},
  employees = [],
  companyNotices = [],
  onSaveNotice = async (_notice: CompanyNotice) => {},
  onDeleteNotice = async (_id: string) => {},
  isReadOnly,
  onBlockedAction,
  isScreensaver = false,
  onExitScreensaver,
  isTvMode = false,
  isStandaloneTv = false,
  isAdmin = false,
  canViewWeeklySummary = false,
  canManageRhNotices = false,
  canManageSafetyNotices = false,
  slideOrder: propSlideOrder,
  onChangeSlideOrder,
  archivedSlides: propArchivedSlides,
  onChangeArchivedSlides,
  slideDuration: propSlideDuration,
  onChangeSlideDuration,
}) => {
  const isUrlTvRoute =
    typeof window !== 'undefined' &&
    (/^\/(tv|projecao)(\/|$)/i.test(window.location.pathname || '') ||
      /#\/?(tv|projecao)(\/|$)/i.test(window.location.hash || '') ||
      /[?&](tv=true|page=tv)/i.test(window.location.search || ''));
  const effectiveStandaloneTv = isStandaloneTv || isUrlTvRoute;
  const effectiveTvMode = isTvMode || effectiveStandaloneTv;
  const canConfigureProjection = !effectiveTvMode && !isReadOnly && !!isAdmin;
  const allowManageRhNotices = !effectiveTvMode && !isReadOnly && !!canManageRhNotices;
  const allowManageSafetyNotices = !effectiveTvMode && !isReadOnly && !!canManageSafetyNotices;

  // Autoridade única de escala para /tv e /projecao: o script síncrono no <head> aplica --tv-scale no #root.
  // Este efeito serve apenas como fallback caso /#/tv ou /?tv=true seja aberto pelo index.html (sem tv.html).
  useEffect(() => {
    if (!effectiveStandaloneTv || typeof window === 'undefined') return;
    if (typeof (window as any).__applyTvStageScale === 'function') {
      (window as any).__applyTvStageScale();
      return;
    }

    const BASE_W = 1920;
    const BASE_H = 1080;
    const root = document.documentElement;
    const isDebugMode =
      /(?:[?&])debug=1(?:&|$)/i.test(window.location.search || '') ||
      /(?:[?&])debug=1(?:&|$)/i.test(window.location.hash || '');

    const updateFallbackDebug = (state: {
      active: boolean;
      forceDesktop: boolean;
      scale: number;
      vw: number;
      vh: number;
      stageW: number;
      stageH: number;
      finalW: number;
      finalH: number;
    }) => {
      if (!isDebugMode || !document.body) return;
      let el = document.getElementById('tv-stage-debug-hud');
      if (!el) {
        el = document.createElement('div');
        el.id = 'tv-stage-debug-hud';
        el.setAttribute(
          'style',
          'position:fixed;bottom:10px;right:10px;z-index:2147483647;pointer-events:none;' +
            'background:rgba(2,16,26,0.92);color:#E6F7FF;border:2px solid #A8D419;border-radius:10px;' +
            'padding:10px 12px;font:600 12px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;' +
            'box-shadow:0 8px 24px rgba(0,0,0,0.45);max-width:92vw;white-space:pre-line;'
        );
        document.body.appendChild(el);
      }
      const vv = window.visualViewport;
      const vvText = vv
        ? `${Math.round(vv.width)}x${Math.round(vv.height)} (s=${Number(vv.scale || 1).toFixed(2)})`
        : 'n/a';
      const rootEl = document.getElementById('root');
      const rect = rootEl ? rootEl.getBoundingClientRect() : null;
      const rectText = rect
        ? `${Math.round(rect.width)}x${Math.round(rect.height)} @(${Math.round(rect.left)},${Math.round(rect.top)})`
        : 'pending';
      el.textContent =
        `[TV DEBUG ?debug=1]\n` +
        `mode: ${state.active ? 'ADAPTIVE' : 'NATIVE'} | force2xl: ${state.forceDesktop ? 'ON' : 'OFF'}\n` +
        `inner: ${state.vw}x${state.vh} (h/w=${(state.vh / (state.vw || 1)).toFixed(4)})\n` +
        `client: ${root.clientWidth || 0}x${root.clientHeight || 0} | dpr: ${window.devicePixelRatio || 1}\n` +
        `visualViewport: ${vvText}\n` +
        `screen: ${window.screen ? `${window.screen.width}x${window.screen.height} (avail ${window.screen.availWidth}x${window.screen.availHeight})` : 'n/a'}\n` +
        `scale: ${state.scale} | stage: ${state.stageW}x${state.stageH}\n` +
        `final: ${state.finalW}x${state.finalH} | #root rect: ${rectText}`;
    };

    const applyFallbackScale = () => {
      const vw = window.innerWidth || root.clientWidth || BASE_W;
      const vh = window.innerHeight || root.clientHeight || BASE_H;
      const isNative = vw >= 1300 && vw <= BASE_W && vh >= 580 && vh <= 1200;
      if (isNative) {
        root.style.setProperty('--tv-scale', '1');
        root.style.removeProperty('--tv-stage-w');
        root.style.removeProperty('--tv-stage-h');
        root.classList.remove('tv-stage-active', 'tv-stage-force-desktop');
        root.classList.add('tv-stage-native', 'tv-stage-ready');
        updateFallbackDebug({
          active: false,
          forceDesktop: false,
          scale: 1,
          vw,
          vh,
          stageW: vw,
          stageH: vh,
          finalW: vw,
          finalH: vh,
        });
      } else {
        const raw = Math.min(vw / BASE_W, vh / BASE_H);
        const scale = Number.isFinite(raw) && raw > 0 ? Math.max(0.2, Math.min(4, raw)) : 1;
        const scaleNum = Number(scale.toFixed(6));
        const stageW = vw / scaleNum;
        const stageH = vh / scaleNum;
        const forceDesktop = vw < 1536;
        root.style.setProperty('--tv-scale', scaleNum.toFixed(6));
        root.style.setProperty('--tv-stage-w', `${stageW.toFixed(2)}px`);
        root.style.setProperty('--tv-stage-h', `${stageH.toFixed(2)}px`);
        root.classList.remove('tv-stage-native');
        root.classList.add('tv-stage-active', 'tv-stage-ready');
        if (forceDesktop) {
          root.classList.add('tv-stage-force-desktop');
        } else {
          root.classList.remove('tv-stage-force-desktop');
        }
        updateFallbackDebug({
          active: true,
          forceDesktop,
          scale: scaleNum,
          vw,
          vh,
          stageW: Math.round(stageW),
          stageH: Math.round(stageH),
          finalW: Math.round(stageW * scaleNum),
          finalH: Math.round(stageH * scaleNum),
        });
      }
    };

    applyFallbackScale();
    window.addEventListener('resize', applyFallbackScale);
    window.addEventListener('orientationchange', applyFallbackScale);
    window.visualViewport?.addEventListener('resize', applyFallbackScale);
    return () => {
      window.removeEventListener('resize', applyFallbackScale);
      window.removeEventListener('orientationchange', applyFallbackScale);
      window.visualViewport?.removeEventListener('resize', applyFallbackScale);
      root.style.removeProperty('--tv-scale');
      root.style.removeProperty('--tv-stage-w');
      root.style.removeProperty('--tv-stage-h');
      root.classList.remove('tv-stage-active', 'tv-stage-native', 'tv-stage-ready', 'tv-stage-force-desktop');
      document.getElementById('tv-stage-debug-hud')?.remove();
    };
  }, [effectiveStandaloneTv]);

  // Auto Tela Cheia contínua para Gestão Visual externa (Smart TVs / Telões industriais)
  useEffect(() => {
    if (!isStandaloneTv) return;

    const tryRequestFullscreen = () => {
      try {
        if (!document.fullscreenElement) {
          const docEl = document.documentElement as any;
          if (docEl.requestFullscreen) {
            docEl.requestFullscreen().catch(() => {});
          } else if (docEl.webkitRequestFullscreen) {
            docEl.webkitRequestFullscreen();
          } else if (docEl.mozRequestFullScreen) {
            docEl.mozRequestFullScreen();
          } else if (docEl.msRequestFullscreen) {
            docEl.msRequestFullscreen();
          }
        }
      } catch (_) {}
    };

    // Tenta imediatamente ao carregar
    tryRequestFullscreen();

    const t1 = setTimeout(tryRequestFullscreen, 150);
    const t2 = setTimeout(tryRequestFullscreen, 600);
    const t3 = setTimeout(tryRequestFullscreen, 1500);
    const t4 = setTimeout(tryRequestFullscreen, 3500);

    // Quando o usuário aperta Enter no controle remoto da TV Smart ou toca na tela
    const handleTvInteraction = () => {
      tryRequestFullscreen();
    };

    window.addEventListener('keydown', handleTvInteraction, { passive: true });
    window.addEventListener('click', handleTvInteraction, { passive: true });
    window.addEventListener('pointerdown', handleTvInteraction, { passive: true });
    window.addEventListener('touchstart', handleTvInteraction, { passive: true });

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      window.removeEventListener('keydown', handleTvInteraction);
      window.removeEventListener('click', handleTvInteraction);
      window.removeEventListener('pointerdown', handleTvInteraction);
      window.removeEventListener('touchstart', handleTvInteraction);
    };
  }, [isStandaloneTv]);

  // Proteção contra protetor de tela / suspensão em /tv e projeção:
  // 1) Screen Wake Lock API com reacquisição em release/visibilitychange/focus/pageshow/webOSRelaunch
  // 2) Fallback de vídeo local (/tv-keepawake.mp4) SOMENTE quando /tv está aberto diretamente
  //    no navegador da Smart TV (top-level, fora do iframe da casca webOS IPK) para nunca disputar
  //    o decodificador de hardware único do webOS com a casca gestao-tv-ipk.
  useEffect(() => {
    let wakeLockSentinel: any = null;
    let disposed = false;
    let reacquireTimer: number | null = null;
    let tvFallbackVideo: HTMLVideoElement | null = null;
    let tvWatchdogId: number | null = null;
    let lastFallbackTime = -1;

    const isDocVisible = () =>
      typeof document === 'undefined' ||
      !document.visibilityState ||
      document.visibilityState === 'visible';

    const requestWakeLock = async () => {
      if (disposed || !isDocVisible()) return;
      try {
        const nav = navigator as any;
        if (!nav?.wakeLock?.request) return;
        if (wakeLockSentinel && !wakeLockSentinel.released) return;
        const sentinel = await nav.wakeLock.request('screen');
        if (disposed) {
          if (sentinel && typeof sentinel.release === 'function') {
            sentinel.release().catch(() => {});
          }
          return;
        }
        wakeLockSentinel = sentinel;
        if (sentinel && typeof sentinel.addEventListener === 'function') {
          sentinel.addEventListener('release', () => {
            if (wakeLockSentinel === sentinel) {
              wakeLockSentinel = null;
            }
            if (!disposed && isDocVisible()) {
              if (reacquireTimer !== null) window.clearTimeout(reacquireTimer);
              reacquireTimer = window.setTimeout(() => {
                requestWakeLock();
              }, 1500);
            }
          });
        }
      } catch {}
    };

    const isTopLevelWindow = (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

    const isSmartTvBrowser =
      typeof navigator !== 'undefined' &&
      /(web0s|webos|netcast|tizen|smart-?tv|lg browser)/i.test(navigator.userAgent || '');

    const playFallbackVideo = (preferUnmuted: boolean) => {
      if (!tvFallbackVideo || disposed || !isDocVisible()) return;
      try {
        tvFallbackVideo.loop = true;
        if (preferUnmuted) {
          tvFallbackVideo.muted = false;
          tvFallbackVideo.volume = 0.01;
        } else {
          tvFallbackVideo.muted = true;
        }
        const p = tvFallbackVideo.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (preferUnmuted && tvFallbackVideo && !disposed) {
              tvFallbackVideo.muted = true;
              tvFallbackVideo.play().catch(() => {});
            }
          });
        }
      } catch {}
    };

    if (effectiveStandaloneTv && isTopLevelWindow && isSmartTvBrowser && typeof document !== 'undefined') {
      try {
        const v = document.createElement('video');
        v.id = 'tv-browser-keepawake';
        v.src = '/tv-keepawake.mp4';
        v.autoplay = true;
        v.loop = true;
        v.muted = true;
        v.playsInline = true;
        v.preload = 'auto';
        v.setAttribute('aria-hidden', 'true');
        v.setAttribute('playsinline', '');
        v.setAttribute('disablepictureinpicture', '');
        v.style.cssText =
          'position:fixed;top:0;left:0;width:100%;height:100%;object-fit:fill;z-index:0;pointer-events:none;background:#003E58;';
        v.addEventListener('timeupdate', () => {
          try {
            if (v.duration && isFinite(v.duration) && v.duration > 5 && v.currentTime >= v.duration - 1.0) {
              v.currentTime = 0.05;
            }
          } catch {}
        });
        const onRecover = () => playFallbackVideo(false);
        v.addEventListener('pause', onRecover);
        v.addEventListener('ended', () => {
          try { v.currentTime = 0.05; } catch {}
          onRecover();
        });
        v.addEventListener('stalled', onRecover);
        v.addEventListener('error', () => {
          try {
            v.load();
            playFallbackVideo(false);
          } catch {}
        });
        document.body.insertBefore(v, document.body.firstChild);
        tvFallbackVideo = v;
        playFallbackVideo(false);

        tvWatchdogId = window.setInterval(() => {
          if (!tvFallbackVideo || disposed || !isDocVisible()) return;
          const cur = Number(tvFallbackVideo.currentTime || 0);
          const progressed = lastFallbackTime >= 0 && Math.abs(cur - lastFallbackTime) >= 0.05;
          lastFallbackTime = cur;
          if (tvFallbackVideo.paused || tvFallbackVideo.ended || tvFallbackVideo.readyState < 2 || !progressed) {
            playFallbackVideo(!tvFallbackVideo.muted);
          }
        }, 20000);
      } catch {}
    }

    const activateKeepAwake = (preferUnmuted = false) => {
      if (disposed || !isDocVisible()) return;
      requestWakeLock();
      if (tvFallbackVideo) {
        playFallbackVideo(preferUnmuted);
      }
    };

    activateKeepAwake(false);

    const handleVisibility = () => {
      if (isDocVisible()) {
        activateKeepAwake(false);
      }
    };
    const handleFocusOrShow = () => activateKeepAwake(false);
    const handleRelaunch = () => activateKeepAwake(true);
    const handleInteraction = () => activateKeepAwake(true);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocusOrShow);
    window.addEventListener('pageshow', handleFocusOrShow);
    document.addEventListener('webOSRelaunch', handleRelaunch);
    window.addEventListener('keydown', handleInteraction, { passive: true });
    window.addEventListener('pointerdown', handleInteraction, { passive: true });

    return () => {
      disposed = true;
      if (reacquireTimer !== null) window.clearTimeout(reacquireTimer);
      if (tvWatchdogId !== null) window.clearInterval(tvWatchdogId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocusOrShow);
      window.removeEventListener('pageshow', handleFocusOrShow);
      document.removeEventListener('webOSRelaunch', handleRelaunch);
      window.removeEventListener('keydown', handleInteraction);
      window.removeEventListener('pointerdown', handleInteraction);
      if (wakeLockSentinel && typeof wakeLockSentinel.release === 'function') {
        wakeLockSentinel.release().catch(() => {});
      }
      if (tvFallbackVideo) {
        try {
          tvFallbackVideo.pause();
          tvFallbackVideo.removeAttribute('src');
          tvFallbackVideo.load();
          tvFallbackVideo.remove();
        } catch {}
      }
    };
  }, [effectiveStandaloneTv]);

  // Protetor de tela: fechar/acordar ao detectar qualquer ação do usuário no computador
  useEffect(() => {
    if (!isScreensaver || isStandaloneTv) return;

    const startTime = Date.now();
    let initialPos: { x: number; y: number } | null = null;

    const dismissScreensaver = () => {
      if (onExitScreensaver) {
        onExitScreensaver();
      } else {
        onClose();
      }
    };

    const handleUserActivity = (e: Event) => {
      // Período de tolerância de 800ms para evitar disparo por eventos em trânsito
      if (Date.now() - startTime < 800) return;

      if (e.type === 'mousemove') {
        const me = e as MouseEvent;
        if (!initialPos) {
          initialPos = { x: me.clientX, y: me.clientY };
          return;
        }
        const delta = Math.hypot(me.clientX - initialPos.x, me.clientY - initialPos.y);
        // Exige um movimento perceptível (>= 15px) para não disparar por tremor ou vibração
        if (delta < 15) return;
      }

      dismissScreensaver();
    };

    window.addEventListener('mousemove', handleUserActivity);
    window.addEventListener('keydown', handleUserActivity);
    window.addEventListener('mousedown', handleUserActivity);
    window.addEventListener('touchstart', handleUserActivity);
    window.addEventListener('wheel', handleUserActivity);

    return () => {
      window.removeEventListener('mousemove', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('mousedown', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('wheel', handleUserActivity);
    };
  }, [isScreensaver, onExitScreensaver, onClose]);
  // States for controls
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [slideOrder, setSlideOrder] = useState<number[]>(() => {
    if (Array.isArray(propSlideOrder) && propSlideOrder.length > 0) {
      return normalizeSlideOrder(propSlideOrder);
    }
    try {
      const saved = localStorage.getItem(SLIDE_ORDER_STORAGE_KEY);
      if (saved) return normalizeSlideOrder(JSON.parse(saved));
    } catch {}
    return [...DEFAULT_SLIDE_ORDER];
  });
  const [archivedSlides, setArchivedSlides] = useState<number[]>(() => {
    if (Array.isArray(propArchivedSlides)) {
      return normalizeArchivedSlides(propArchivedSlides);
    }
    try {
      const saved = localStorage.getItem(SLIDE_ARCHIVED_STORAGE_KEY);
      if (saved) return normalizeArchivedSlides(JSON.parse(saved));
    } catch {}
    return [];
  });
  const [isArchivedModalOpen, setIsArchivedModalOpen] = useState<boolean>(false);
  const [currentSlide, setCurrentSlide] = useState<number>(0);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isAutoPlay, setIsAutoPlay] = useState<boolean>(true);
  const [slideDuration, setSlideDuration] = useState<number>(() => {
    if (propSlideDuration !== undefined) {
      return normalizeSlideDuration(propSlideDuration);
    }
    try {
      const saved = localStorage.getItem(SLIDE_DURATION_STORAGE_KEY);
      if (saved) return normalizeSlideDuration(saved);
    } catch {}
    return 30;
  });
  const [timeRemaining, setTimeRemaining] = useState<number>(() => {
    if (propSlideDuration !== undefined) {
      return normalizeSlideDuration(propSlideDuration);
    }
    try {
      const saved = localStorage.getItem(SLIDE_DURATION_STORAGE_KEY);
      if (saved) return normalizeSlideDuration(saved);
    } catch {}
    return 30;
  });
  const [viewMode, setViewMode] = useState<'slides' | 'grid'>('slides');
  const [comparisonView, setComparisonView] = useState<'daily' | 'monthly'>('daily');
  const [tvLinkCopied, setTvLinkCopied] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [noticeModalCategory, setNoticeModalCategory] = useState<'rh' | 'safety' | null>(null);
  const [isWeeklySummaryOpen, setIsWeeklySummaryOpen] = useState<boolean>(false);
  const [isVideoExportModalOpen, setIsVideoExportModalOpen] = useState<boolean>(false);
  const [isVideoExporting, setIsVideoExporting] = useState<boolean>(false);
  const [isVideoCapturing, setIsVideoCapturing] = useState<boolean>(false);
  const [videoExportProgress, setVideoExportProgress] = useState<VideoExportProgress | null>(null);
  const [generatedTvVideo, setGeneratedTvVideo] = useState<GeneratedProjectionVideo | null>(null);
  const [videoExportError, setVideoExportError] = useState<string | null>(null);
  const videoExportCancelRef = useRef<boolean>(false);
  const projectionCaptureRef = useRef<HTMLDivElement>(null);
  const historyScrollRef = useRef<HTMLDivElement>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Record<number, HTMLElement | null>>({});

  // Limpa ObjectURL do vídeo gerado ao desmontar
  useEffect(() => {
    return () => {
      if (generatedTvVideo?.url) {
        try {
          URL.revokeObjectURL(generatedTvVideo.url);
        } catch {}
      }
    };
  }, [generatedTvVideo]);

  // Sync external slideDuration updates (definido pelo Administrador para TV, PWA e todos os usuários)
  useEffect(() => {
    if (propSlideDuration === undefined) return;
    const normalized = normalizeSlideDuration(propSlideDuration);
    setSlideDuration((prev) => {
      if (prev === normalized) return prev;
      setTimeRemaining(normalized);
      return normalized;
    });
  }, [propSlideDuration]);

  // Sync external slideOrder updates (e.g. from Supabase realtime on Smart TV)
  useEffect(() => {
    if (!Array.isArray(propSlideOrder) || propSlideOrder.length === 0) return;
    const normalized = normalizeSlideOrder(propSlideOrder);
    setSlideOrder((prev) => {
      if (prev.length === normalized.length && prev.every((v, i) => v === normalized[i])) {
        return prev;
      }
      return normalized;
    });
  }, [propSlideOrder]);

  // Sync external archivedSlides updates (e.g. from Supabase realtime on Smart TV & other PCs)
  useEffect(() => {
    if (!Array.isArray(propArchivedSlides)) return;
    const normalized = normalizeArchivedSlides(propArchivedSlides);
    setArchivedSlides((prev) => {
      if (prev.length === normalized.length && prev.every((v, i) => v === normalized[i])) {
        return prev;
      }
      return normalized;
    });
  }, [propArchivedSlides]);

  const archivedSlidesSet = useMemo(() => new Set(archivedSlides), [archivedSlides]);

  const visibleSlideOrder = useMemo(() => {
    const visible = slideOrder.filter((id) => !archivedSlidesSet.has(id));
    return visible.length > 0 ? visible : [slideOrder[0] ?? 0];
  }, [slideOrder, archivedSlidesSet]);

  const safeCurrentSlide = Math.min(currentSlide, Math.max(0, visibleSlideOrder.length - 1));
  const activeSlideId = visibleSlideOrder[safeCurrentSlide] ?? 0;

  useEffect(() => {
    if (currentSlide >= visibleSlideOrder.length && visibleSlideOrder.length > 0) {
      setCurrentSlide(0);
    }
  }, [currentSlide, visibleSlideOrder.length]);

  // Sempre que mudar o slide (pelas setas < >, clique ou rotação automática), desliza a barra superior
  // automaticamente para manter a aba ativa visível e centralizada
  useEffect(() => {
    if (viewMode !== 'slides') return;
    const container = tabBarRef.current;
    const activeBtn = tabButtonRefs.current[activeSlideId];
    if (!container || !activeBtn) return;

    const containerRect = container.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const isOutLeft = btnRect.left < containerRect.left + 24;
    const isOutRight = btnRect.right > containerRect.right - 24;

    if (isOutLeft || isOutRight) {
      const targetScrollLeft =
        activeBtn.offsetLeft - container.clientWidth / 2 + activeBtn.offsetWidth / 2;
      container.scrollTo({
        left: Math.max(0, targetScrollLeft),
        behavior: 'smooth',
      });
    }
  }, [activeSlideId, safeCurrentSlide, viewMode, visibleSlideOrder]);

  const handleReorderSlides = (fromVisibleIdx: number, toVisibleIdx: number) => {
    if (!canConfigureProjection) {
      onBlockedAction?.('Acesso Restrito', 'Somente o Administrador pode reordenar as telas da Gestão Visual.');
      return;
    }
    if (
      fromVisibleIdx === toVisibleIdx ||
      fromVisibleIdx < 0 ||
      toVisibleIdx < 0 ||
      fromVisibleIdx >= visibleSlideOrder.length ||
      toVisibleIdx >= visibleSlideOrder.length
    ) {
      return;
    }
    const currentActiveId = visibleSlideOrder[safeCurrentSlide] ?? 0;
    const nextVisible = [...visibleSlideOrder];
    const [moved] = nextVisible.splice(fromVisibleIdx, 1);
    nextVisible.splice(toVisibleIdx, 0, moved);
    const archivedInOrder = slideOrder.filter((id) => archivedSlidesSet.has(id));
    const nextOrder = [...nextVisible, ...archivedInOrder];
    setSlideOrder(nextOrder);
    const nextCurrentIdx = nextVisible.indexOf(currentActiveId);
    if (nextCurrentIdx !== -1 && nextCurrentIdx !== currentSlide) {
      setCurrentSlide(nextCurrentIdx);
    }
    try {
      localStorage.setItem(SLIDE_ORDER_STORAGE_KEY, JSON.stringify(nextOrder));
    } catch {}
    onChangeSlideOrder?.(nextOrder);
  };

  const handleArchiveSlide = (slideId: number) => {
    if (!canConfigureProjection) {
      onBlockedAction?.('Acesso Restrito', 'Somente o Administrador pode arquivar telas da Gestão Visual.');
      return;
    }
    if (archivedSlidesSet.has(slideId) || visibleSlideOrder.length <= 1) {
      return;
    }
    const nextArchived = normalizeArchivedSlides([...archivedSlides, slideId]);
    const nextVisible = slideOrder.filter((id) => !nextArchived.includes(id));
    const wasCurrent = activeSlideId === slideId;
    setArchivedSlides(nextArchived);
    if (wasCurrent) {
      const nextPos = Math.min(safeCurrentSlide, Math.max(0, nextVisible.length - 1));
      setCurrentSlide(nextPos);
      setTimeRemaining(slideDuration);
    } else {
      const nextPos = nextVisible.indexOf(activeSlideId);
      if (nextPos !== -1) setCurrentSlide(nextPos);
    }
    try {
      localStorage.setItem(SLIDE_ARCHIVED_STORAGE_KEY, JSON.stringify(nextArchived));
    } catch {}
    onChangeArchivedSlides?.(nextArchived);
  };

  const handleRestoreSlide = (slideId: number) => {
    if (!canConfigureProjection) {
      onBlockedAction?.('Acesso Restrito', 'Somente o Administrador pode restaurar telas da Gestão Visual.');
      return;
    }
    if (!archivedSlidesSet.has(slideId)) return;
    const nextArchived = archivedSlides.filter((id) => id !== slideId);
    const nextVisible = slideOrder.filter((id) => !nextArchived.includes(id));
    setArchivedSlides(nextArchived);
    const currentPosInNext = nextVisible.indexOf(activeSlideId);
    if (currentPosInNext !== -1) {
      setCurrentSlide(currentPosInNext);
    }
    try {
      localStorage.setItem(SLIDE_ARCHIVED_STORAGE_KEY, JSON.stringify(nextArchived));
    } catch {}
    onChangeArchivedSlides?.(nextArchived);
  };

  const rhNotices = useMemo(() => {
    return (companyNotices || []).filter((n) => n.category === 'rh');
  }, [companyNotices]);

  const safetyNotices = useMemo(() => {
    return (companyNotices || []).filter((n) => n.category === 'safety');
  }, [companyNotices]);

  // Notice rotation states for full-screen display without scrollbars
  const [activeRhIndex, setActiveRhIndex] = useState<number>(0);
  const [activeSafetyIndex, setActiveSafetyIndex] = useState<number>(0);
  const [activeQualityPage, setActiveQualityPage] = useState<0 | 1>(0);
  const [downtimeSectorsStep, setDowntimeSectorsStep] = useState<number>(0);
  const [downtimeParetoStep, setDowntimeParetoStep] = useState<number>(0);

  // Auto-rotate RH notices within Slide 8 if multiple notices exist
  useEffect(() => {
    if (isVideoCapturing) return;
    if (activeSlideId !== 8 || rhNotices.length <= 1) return;
    const intervalSeconds = Math.max(8, Math.floor(slideDuration / rhNotices.length));
    const timer = setInterval(() => {
      setActiveRhIndex((prev) => (prev + 1) % rhNotices.length);
    }, intervalSeconds * 1000);
    return () => clearInterval(timer);
  }, [activeSlideId, rhNotices.length, slideDuration, isVideoCapturing]);

  // Auto-rotate Safety notices within Slide 9 if multiple notices exist
  useEffect(() => {
    if (isVideoCapturing) return;
    if (activeSlideId !== 9 || safetyNotices.length <= 1) return;
    const intervalSeconds = Math.max(8, Math.floor(slideDuration / safetyNotices.length));
    const timer = setInterval(() => {
      setActiveSafetyIndex((prev) => (prev + 1) % safetyNotices.length);
    }, intervalSeconds * 1000);
    return () => clearInterval(timer);
  }, [activeSlideId, safetyNotices.length, slideDuration, isVideoCapturing]);

  // Alterna automaticamente entre Extrusão (0) e Conversão (1) dentro do Slide 10 na metade exata do tempo
  useEffect(() => {
    if (isVideoCapturing) return;
    if (activeSlideId !== 10 || !isAutoPlay || viewMode === 'grid') return;
    const halfPoint = Math.max(1, Math.floor(slideDuration / 2));
    if (timeRemaining === halfPoint) {
      setActiveQualityPage((prev) => (prev === 0 ? 1 : 0));
    }
  }, [activeSlideId, isAutoPlay, viewMode, slideDuration, timeRemaining, isVideoCapturing]);

  // Keep notice indices within valid bounds
  useEffect(() => {
    if (activeRhIndex >= rhNotices.length && rhNotices.length > 0) {
      setActiveRhIndex(0);
    }
  }, [rhNotices.length, activeRhIndex]);

  useEffect(() => {
    if (activeSafetyIndex >= safetyNotices.length && safetyNotices.length > 0) {
      setActiveSafetyIndex(0);
    }
  }, [safetyNotices.length, activeSafetyIndex]);

  // List of all operators for penalties modal
  const allOperatorsList = useMemo(() => {
    const set = new Set<string>();
    (productionData || []).forEach((p) => {
      if (p.operator && p.operator.trim()) set.add(p.operator.trim());
    });
    (collaborators || []).forEach((c) => {
      if (c.name && c.name.trim()) set.add(c.name.trim());
    });
    (employees || []).forEach((e) => {
      if (e.name && e.name.trim()) set.add(e.name.trim());
    });
    return Array.from(set).sort();
  }, [productionData, collaborators, employees]);

  // Clock tick
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fullscreen & Key listener
  useEffect(() => {
    const getFullscreenElement = () =>
      document.fullscreenElement ||
      (document as any).webkitFullscreenElement ||
      (document as any).mozFullScreenElement ||
      (document as any).msFullscreenElement;

    const handleFullscreenChange = () => {
      setIsFullscreen(!!getFullscreenElement());
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (getFullscreenElement()) {
          const exitFs =
            document.exitFullscreen ||
            (document as any).webkitExitFullscreen ||
            (document as any).mozCancelFullScreen ||
            (document as any).msExitFullscreen;
          if (exitFs) {
            Promise.resolve(exitFs.call(document)).catch(() => {});
          }
        }
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    document.addEventListener('MSFullscreenChange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
      document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      const fsEl =
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement ||
        (document as any).msFullscreenElement;
      if (!fsEl && !isFullscreen) {
        const docEl = document.documentElement as any;
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          docEl.webkitRequestFullscreen();
        } else if (docEl.mozRequestFullScreen) {
          docEl.mozRequestFullScreen();
        } else if (docEl.msRequestFullscreen) {
          docEl.msRequestFullscreen();
        }
        setIsFullscreen(true);
      } else {
        if (fsEl) {
          const exitFs =
            document.exitFullscreen ||
            (document as any).webkitExitFullscreen ||
            (document as any).mozCancelFullScreen ||
            (document as any).msExitFullscreen;
          if (exitFs) {
            await exitFs.call(document);
          }
        }
        setIsFullscreen(false);
      }
    } catch (e) {
      console.warn('Erro ao alternar tela cheia:', e);
      setIsFullscreen((prev) => !prev);
    }
  };

  // Auto-play countdown tick (StrictMode-safe: apenas decrementa até 0)
  useEffect(() => {
    if (!isAutoPlay || viewMode === 'grid') return;
    const hasMultiSubSteps =
      activeSlideId === 10 ||
      (activeSlideId === 11 && DOWNTIME_SECTORS_STEPS_COUNT > 1) ||
      (activeSlideId === 12 && DOWNTIME_PARETO_STEPS_COUNT > 1);
    if (visibleSlideOrder.length <= 1 && !hasMultiSubSteps) return;

    const interval = setInterval(() => {
      setTimeRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [isAutoPlay, viewMode, visibleSlideOrder.length, activeSlideId]);

  // Transição sincronizada ao zerar o cronômetro:
  // - Slide 11 exibe a visão única Por Máquina (%) e avança diretamente ao próximo slide
  // - Slide 12 alterna automaticamente os 10 estágios do Pareto (Freq, Tempo, Todas, Manutenção e cada uma das 6 máquinas) antes de avançar
  useEffect(() => {
    if (!isAutoPlay || viewMode === 'grid') return;
    if (timeRemaining > 0) return;

    if (activeSlideId === 11) {
      if (downtimeSectorsStep < DOWNTIME_SECTORS_STEPS_COUNT - 1) {
        setDowntimeSectorsStep((s) => s + 1);
        setTimeRemaining(slideDuration);
        return;
      }
      setDowntimeSectorsStep(0);
    } else if (activeSlideId === 12) {
      if (downtimeParetoStep < DOWNTIME_PARETO_STEPS_COUNT - 1) {
        setDowntimeParetoStep((s) => s + 1);
        setTimeRemaining(slideDuration);
        return;
      }
      setDowntimeParetoStep(0);
    }

    if (visibleSlideOrder.length > 1) {
      setCurrentSlide((slide) => {
        const nextPos = (slide + 1) % visibleSlideOrder.length;
        const nextId = visibleSlideOrder[nextPos];
        if (nextId === 8) setActiveRhIndex(0);
        if (nextId === 9) setActiveSafetyIndex(0);
        if (nextId === 10) setActiveQualityPage(0);
        if (nextId === 11) setDowntimeSectorsStep(0);
        if (nextId === 12) setDowntimeParetoStep(0);
        return nextPos;
      });
    } else if (activeSlideId === 10) {
      setActiveQualityPage((p) => (p === 0 ? 1 : 0));
    }

    setTimeRemaining(slideDuration);
  }, [
    timeRemaining,
    isAutoPlay,
    viewMode,
    activeSlideId,
    downtimeSectorsStep,
    downtimeParetoStep,
    visibleSlideOrder,
    slideDuration,
  ]);

  // Reset timer on manual slide change or duration change
  const handleSlideChange = (newSlidePos: number) => {
    const len = Math.max(1, visibleSlideOrder.length);
    const safePos = ((newSlidePos % len) + len) % len;
    setCurrentSlide(safePos);
    setTimeRemaining(slideDuration);
    const targetId = visibleSlideOrder[safePos];
    if (targetId === 8) setActiveRhIndex(0);
    if (targetId === 9) setActiveSafetyIndex(0);
    if (targetId === 10) setActiveQualityPage(0);
    if (targetId === 11) setDowntimeSectorsStep(0);
    if (targetId === 12) setDowntimeParetoStep(0);
  };

  const handleDurationChange = (newDuration: number) => {
    if (!canConfigureProjection) {
      onBlockedAction?.('Acesso Restrito', 'Somente o Administrador pode definir o tempo de transição das telas.');
      return;
    }
    const normalized = normalizeSlideDuration(newDuration);
    setSlideDuration(normalized);
    setTimeRemaining(normalized);
    try {
      localStorage.setItem(SLIDE_DURATION_STORAGE_KEY, String(normalized));
    } catch {}
    onChangeSlideDuration?.(normalized);
  };

  // Helper formatting with dot decimals and thousand separators
  const formatNumDot = (num: number, minDec: number = 0, maxDec: number = 1) => {
    if (isNaN(num) || num === null || num === undefined) return '0';
    const fixed = num.toFixed(maxDec);
    const parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (maxDec > 0 && parts[1]) {
      let dec = parts[1];
      if (minDec === 0) dec = dec.replace(/0+$/, '');
      if (dec.length > 0) return `${parts[0]}.${dec}`;
    }
    return parts[0];
  };

  // Helper formatting with dynamic kg/T conversion and smaller unit font size
  const renderWeight = (
    val: number,
    unitClass: string = 'text-[0.45em] font-extrabold opacity-75 ml-1 select-none',
    suffix: string = ''
  ) => {
    const absVal = Math.abs(val || 0);
    if (absVal >= 1000) {
      const tons = val / 1000;
      const numStr = formatNumDot(tons, 1, 3);
      return (
        <span className="inline-flex items-baseline">
          <span>{numStr}</span>
          <span className={unitClass}>T{suffix}</span>
        </span>
      );
    }
    const numStr = formatNumDot(val || 0, 0, 0);
    return (
      <span className="inline-flex items-baseline">
        <span>{numStr}</span>
        <span className={unitClass}>kg{suffix}</span>
      </span>
    );
  };

  const renderM2 = (
    val: number,
    unitClass: string = 'text-[0.45em] font-extrabold opacity-75 ml-1 select-none'
  ) => {
    const numStr = formatNumDot(val || 0, 0, 0);
    return (
      <span className="inline-flex items-baseline">
        <span>{numStr}</span>
        <span className={unitClass}>m²</span>
      </span>
    );
  };

  const formatWeightStr = (val: number) => {
    const absVal = Math.abs(val || 0);
    if (absVal >= 1000) {
      return `${formatNumDot(val / 1000, 1, 2)} T`;
    }
    return `${formatNumDot(val || 0, 0, 0)} kg`;
  };

  // Calculate Metrics
  const todayKey = currentTime.toLocaleDateString('sv-SE');
  const metrics = useMemo(() => {
    const currentGoal = goals[dashboardMonth] || GOAL_VALUE;

    // Filter current month production
    const monthProdEntries = productionData.filter(
      (e) => e && typeof e.date === 'string' && e.date.startsWith(dashboardMonth)
    );

    // Yesterday date string (YYYY-MM-DD)
    const yesterdayDate = new Date(currentTime);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = yesterdayDate.toLocaleDateString('sv-SE');

    // Today date string
    const todayStr = todayKey;

    let prodMonthTotal = 0; // Excludes Erema
    let eremaMonthTotal = 0;
    let yesterdayProdTotal = 0;
    let todayProdTotal = 0;

    let totalEcoBP = 0;
    let totalEcoBM = 0;
    let totalEcoA = 0;
    let totalBorra = 0;
    let yesterdayEcoB = 0;

    // Operator totals maps (strictly separated: Cast 1/Cast 2 vs Erema Reciclagem)
    const operatorMap: Record<string, { totalNet: number; count: number; machine: string; entryPenalties: OperatorPenalty[] }> = {};
    const eremaOperatorMap: Record<string, { totalNet: number; count: number; machine: string; entryPenalties: OperatorPenalty[] }> = {};

    // Machine totals map
    const machineMonthMap: Record<string, number> = {
      'Cast 1': 0,
      'Cast 2': 0,
      'Erema': 0,
    };
    const machineYesterdayMap: Record<string, number> = {
      'Cast 1': 0,
      'Cast 2': 0,
      'Erema': 0,
    };

    monthProdEntries.forEach((e) => {
      const net = e.netWeight || 0;
      const machineLabel = (e.machine || '').trim();
      const isErema = machineLabel.toLowerCase().includes('erema');
      const isCast1 = machineLabel.toLowerCase().includes('cast 1');
      const isCast2 = machineLabel.toLowerCase().includes('cast 2');

      if (isErema) {
        eremaMonthTotal += net;
        machineMonthMap['Erema'] = (machineMonthMap['Erema'] || 0) + net;
      } else {
        prodMonthTotal += net;
        if (isCast1) machineMonthMap['Cast 1'] = (machineMonthMap['Cast 1'] || 0) + net;
        if (isCast2) machineMonthMap['Cast 2'] = (machineMonthMap['Cast 2'] || 0) + net;
      }

      totalEcoBP += e.ecoBP || 0;
      totalEcoBM += e.ecoBM || 0;
      totalEcoA += e.ecoA || 0;
      totalBorra += e.borraTotal || 0;

      // Yesterday
      if (e.date === yesterdayStr) {
        if (!isErema) yesterdayProdTotal += net;
        yesterdayEcoB += (e.ecoBP || 0) + (e.ecoBM || 0);

        if (isErema) machineYesterdayMap['Erema'] += net;
        if (isCast1) machineYesterdayMap['Cast 1'] += net;
        if (isCast2) machineYesterdayMap['Cast 2'] += net;
      }

      // Today
      if (e.date === todayStr) {
        if (!isErema) todayProdTotal += net;
      }

      // Operators ranking: Cast 1/Cast 2 e Erema em mapas independentes (sem misturar produção)
      if (e.operator && e.operator.trim()) {
        const opName = e.operator.trim();
        const targetMap = isErema ? eremaOperatorMap : operatorMap;
        const defaultMachine = isErema ? 'Erema' : (machineLabel || 'Extrusão');
        if (!targetMap[opName]) {
          targetMap[opName] = { totalNet: 0, count: 0, machine: defaultMachine, entryPenalties: [] };
        }
        const hasUnperformedCleaning = 
          (e as any).bonusOccurrence?.type === 'parada_limpeza_nao_realizada' ||
          (e as any).bonusOccurrenceType === 'parada_limpeza_nao_realizada' ||
          (e as any).infractionType?.includes('Parada de Limpeza Não Realizada');

        const rankingNet = hasUnperformedCleaning ? net * 0.5 : net;
        targetMap[opName].totalNet += rankingNet;
        targetMap[opName].count += 1;

        if (hasUnperformedCleaning) {
          targetMap[opName].entryPenalties.push({
            id: `clean-pen-${e.id || Math.random()}`,
            operator: opName,
            date: e.date,
            infractionType: '🛑 Parada de Limpeza Não Realizada (-50% Produção do Dia no Ranking)',
            penaltyType: 'deduction_kg' as any,
            deductionValue: 0,
            reason: (e as any).bonusOccurrence?.reason || 'Parada de máquina para limpeza obrigatória não realizada',
            createdAt: e.updatedAt || new Date().toISOString()
          });
        }

        if (e.hasPenalty && !hasUnperformedCleaning) {
          targetMap[opName].entryPenalties.push({
            id: e.id || `entry-pen-${Math.random()}`,
            operator: opName,
            date: e.date,
            infractionType: e.infractionType || 'Infração de Turno',
            penaltyType: (e.penaltyType || 'deduction_kg') as any,
            deductionValue: e.deductionValue || 0,
            reason: e.penaltyReason || '',
            createdAt: e.updatedAt || new Date().toISOString()
          });
        }
      }
    });

    // Helper compartilhado: mesma métrica, penalidades, empates e ordenação decrescente para Cast e Erema
    const buildExtrusionRanking = (
      sourceMap: Record<string, { totalNet: number; count: number; machine: string; entryPenalties: OperatorPenalty[] }>
    ) => {
      return Object.entries(sourceMap)
        .map(([name, data]) => {
          const opPenaltiesFromEntries = data.entryPenalties || [];
          const opPenaltiesFromStore = (operatorPenalties || []).filter((p) => {
            if (!p || !p.operator) return false;
            const matchName = p.operator.trim().toLowerCase() === name.trim().toLowerCase();
            const matchMonth = p.date ? p.date.startsWith(dashboardMonth) : true;
            return matchName && matchMonth;
          });

          const opPenalties = [...opPenaltiesFromEntries, ...opPenaltiesFromStore];

          let totalKgDeduction = 0;
          let totalPercentDeduction = 0;
          let isDisqualified = false;

          opPenalties.forEach((p) => {
            if (p.penaltyType === 'deduction_kg') {
              totalKgDeduction += Number(p.deductionValue) || 0;
            } else if (p.penaltyType === 'deduction_percent') {
              totalPercentDeduction += Number(p.deductionValue) || 0;
            } else if (p.penaltyType === 'disqualify') {
              isDisqualified = true;
            }
          });

          const rawTotalNet = data.totalNet;
          let adjustedTotalNet = Math.max(0, rawTotalNet - totalKgDeduction);
          if (totalPercentDeduction > 0) {
            adjustedTotalNet = Math.max(0, adjustedTotalNet * (1 - totalPercentDeduction / 100));
          }

          return {
            name,
            rawTotalNet,
            adjustedTotalNet,
            totalNet: isDisqualified ? 0 : adjustedTotalNet,
            count: data.count,
            machine: data.machine,
            penalties: opPenalties,
            totalKgDeduction,
            totalPercentDeduction,
            isDisqualified,
            penaltiesCount: opPenalties.length,
          };
        })
        .sort((a, b) => {
          if (a.isDisqualified && !b.isDisqualified) return 1;
          if (!a.isDisqualified && b.isDisqualified) return -1;
          return b.adjustedTotalNet - a.adjustedTotalNet;
        });
    };

    const topOperators = buildExtrusionRanking(operatorMap);
    const topEremaOperators = buildExtrusionRanking(eremaOperatorMap);

    const bestOperator = topOperators[0] || {
      name: 'Sem registros',
      totalNet: 0,
      rawTotalNet: 0,
      adjustedTotalNet: 0,
      machine: '-',
      penalties: [],
      totalKgDeduction: 0,
      totalPercentDeduction: 0,
      isDisqualified: false,
      penaltiesCount: 0,
    };

    const bestEremaOperator = topEremaOperators[0] || {
      name: 'Sem registros',
      totalNet: 0,
      rawTotalNet: 0,
      adjustedTotalNet: 0,
      machine: 'Erema',
      penalties: [],
      totalKgDeduction: 0,
      totalPercentDeduction: 0,
      isDisqualified: false,
      penaltiesCount: 0,
    };

    // Projection & Daily Goal
    const [yNum, mNum] = dashboardMonth.split('-').map(Number);
    const daysInMonth = (yNum && mNum) ? new Date(yNum, mNum, 0).getDate() : 30;
    const currentDayNum = dashboardMonth === todayKey.slice(0, 7) ? Number(todayKey.slice(8, 10)) : daysInMonth;

    const avgDailyProd = prodMonthTotal / Math.max(1, currentDayNum);
    const projectedMonthTotal = avgDailyProd * daysInMonth;

    const daysRemaining = Math.max(1, daysInMonth - currentDayNum);
    const remainingGoal = Math.max(0, currentGoal - prodMonthTotal);
    const dailyGoalRequired = remainingGoal / daysRemaining;
    const dailyTargetGoal = currentGoal / daysInMonth;

    const goalPercent = Math.min(100, (prodMonthTotal / Math.max(1, currentGoal)) * 100);

    // Helper to normalize Ribbon Cutting machine names (Lintech, Ghezzi, Wultec)
    const normalizeRibbonMachine = (raw?: string): 'Lintech' | 'Ghezzi' | 'Wultec' | null => {
      const m = (raw || '').toLowerCase().trim();
      if (!m) return null;
      if (m.includes('lintech') || m.includes('lintec')) return 'Lintech';
      if (m.includes('ghezzi') || m.includes('gehl') || m.includes('ghezze') || m.includes('giese') || m.includes('geze')) return 'Ghezzi';
      if (m.includes('wultec') || m.includes('ultech') || m.includes('ultec') || m.includes('wutec') || m.includes('utec') || m.includes('uteck') || m.includes('otec') || m.includes('oltech')) return 'Wultec';
      return null;
    };

    const getRibbonRolls = (r: RibbonCuttingEntry): number => {
      if (r.rollsCount && r.rollsCount > 0) return r.rollsCount;
      const t12 = (r.rollsTipo1 || 0) + (r.rollsTipo2 || 0);
      if (t12 > 0) return t12;
      if (r.jumboItems && r.jumboItems.length > 0) {
        return r.jumboItems.reduce((acc, it) => acc + (it.rollsCount || (it.rollsTipo1 || 0) + (it.rollsTipo2 || 0) || 0), 0);
      }
      return 0;
    };

    // Ribbon Cutting Metrics (Corte de Fita)
    const monthRibbonEntries = (ribbonEntries || []).filter(
      (r) => r && typeof r.date === 'string' && r.date.startsWith(dashboardMonth)
    );
    const ribbonMonthM2 = monthRibbonEntries.reduce((sum, r) => sum + (r.producedM2 || 0), 0);
    const ribbonYesterdayM2 = monthRibbonEntries
      .filter((r) => r.date === yesterdayStr)
      .reduce((sum, r) => sum + (r.producedM2 || 0), 0);
    const ribbonTodayM2 = monthRibbonEntries
      .filter((r) => r.date === todayStr)
      .reduce((sum, r) => sum + (r.producedM2 || 0), 0);
    const ribbonMonthRejectedM2 = monthRibbonEntries.reduce((sum, r) => sum + (r.rejectedM2 || 0), 0);
    const ribbonMonthWasteKg = monthRibbonEntries.reduce((sum, r) => sum + (r.wasteWeight || 0), 0);
    const ribbonMonthJumboM2 = monthRibbonEntries.reduce((sum, r) => sum + (r.jumboM2 || 0), 0);
    const ribbonMonthRolls = monthRibbonEntries.reduce((sum, r) => sum + getRibbonRolls(r), 0);
    const ribbonRejectPerc = (ribbonMonthM2 + ribbonMonthRejectedM2) > 0
      ? (ribbonMonthRejectedM2 / (ribbonMonthM2 + ribbonMonthRejectedM2)) * 100
      : 0;
    const ribbonAvgDailyM2 = ribbonMonthM2 / Math.max(1, currentDayNum);
    const ribbonProjectedMonthM2 = ribbonAvgDailyM2 * daysInMonth;

    // Per-Machine Ribbon Maps
    const ribbonMachineMonthMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = { Lintech: 0, Ghezzi: 0, Wultec: 0 };
    const ribbonMachineYesterdayMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = { Lintech: 0, Ghezzi: 0, Wultec: 0 };
    const ribbonMachineRejectedMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = { Lintech: 0, Ghezzi: 0, Wultec: 0 };
    const ribbonMachineRollsMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = { Lintech: 0, Ghezzi: 0, Wultec: 0 };
    const ribbonMachineWasteMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = { Lintech: 0, Ghezzi: 0, Wultec: 0 };

    let ribbonManutencaoMin = 0;
    let ribbonProcessoMin = 0;
    let ribbonOutrosMin = 0;

    // Ribbon Operator Ranking Map
    const ribbonOperatorMap: Record<string, { totalM2: number; rejectedM2: number; rolls: number; count: number; machine: string }> = {};

    // Ribbon Daily Chart Map
    const ribbonDailyMap: Record<string, { day: string; date: string; lintech: number; ghezzi: number; wultec: number; outros: number; totalM2: number; rejectedM2: number }> = {};
    for (let d = 1; d <= currentDayNum; d++) {
      const dayStr = `${dashboardMonth}-${String(d).padStart(2, '0')}`;
      ribbonDailyMap[dayStr] = {
        day: `${String(d).padStart(2, '0')}/${dashboardMonth.slice(5, 7)}`,
        date: dayStr,
        lintech: 0,
        ghezzi: 0,
        wultec: 0,
        outros: 0,
        totalM2: 0,
        rejectedM2: 0,
      };
    }

    monthRibbonEntries.forEach((r) => {
      const normM = normalizeRibbonMachine(r.machine);
      const prod = r.producedM2 || 0;
      const rej = r.rejectedM2 || 0;
      const waste = r.wasteWeight || 0;
      const rolls = getRibbonRolls(r);

      if (normM) {
        ribbonMachineMonthMap[normM] += prod;
        ribbonMachineRejectedMap[normM] += rej;
        ribbonMachineRollsMap[normM] += rolls;
        ribbonMachineWasteMap[normM] += waste;
        if (r.date === yesterdayStr) {
          ribbonMachineYesterdayMap[normM] += prod;
        }
      }

      if (ribbonDailyMap[r.date]) {
        ribbonDailyMap[r.date].totalM2 += prod;
        ribbonDailyMap[r.date].rejectedM2 += rej;
        if (normM === 'Lintech') ribbonDailyMap[r.date].lintech += prod;
        else if (normM === 'Ghezzi') ribbonDailyMap[r.date].ghezzi += prod;
        else if (normM === 'Wultec') ribbonDailyMap[r.date].wultec += prod;
        else ribbonDailyMap[r.date].outros += prod;
      }

      const effStops = getRibbonEffectiveCategoryStops(r);
      ribbonManutencaoMin += effStops.manutMin;
      ribbonProcessoMin += effStops.procMin;
      ribbonOutrosMin += effStops.outrosMin;

      if (r.operator && r.operator.trim() && prod > 0) {
        const opName = r.operator.trim();
        if (!ribbonOperatorMap[opName]) {
          ribbonOperatorMap[opName] = { totalM2: 0, rejectedM2: 0, rolls: 0, count: 0, machine: normM || r.machine || 'Corte de Fita' };
        }
        ribbonOperatorMap[opName].totalM2 += prod;
        ribbonOperatorMap[opName].rejectedM2 += rej;
        ribbonOperatorMap[opName].rolls += rolls;
        ribbonOperatorMap[opName].count += 1;
        if (normM) ribbonOperatorMap[opName].machine = normM;
      }
    });

    const ribbonTotalParadasMin = ribbonManutencaoMin + ribbonProcessoMin + ribbonOutrosMin;
    const ribbonTotalParadasHoras = (ribbonTotalParadasMin / 60).toFixed(1);
    const ribbonDailyChartData = Object.values(ribbonDailyMap);

    const topRibbonOperators = Object.entries(ribbonOperatorMap)
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.totalM2 - a.totalM2);

    const bestRibbonOperator = topRibbonOperators[0] || {
      name: 'Sem registros',
      totalM2: 0,
      rejectedM2: 0,
      rolls: 0,
      count: 0,
      machine: 'Corte de Fita',
    };

    // Previous Month Calculation YYYY-MM
    const [yearStr, monthStr] = dashboardMonth.split('-');
    let prevYear = parseInt(yearStr, 10);
    let prevMonth = parseInt(monthStr, 10) - 1;
    if (prevMonth < 1) {
      prevMonth = 12;
      prevYear -= 1;
    }
    const prevMonthStr = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    const prevMonthDate = new Date(prevYear, prevMonth - 1, 1);
    const prevMonthName = prevMonthDate.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });

    // Filter Previous Month Production
    const prevMonthProdEntries = productionData.filter(
      (e) => e && typeof e.date === 'string' && e.date.startsWith(prevMonthStr)
    );

    let prevMonthProdTotal = 0; // Excludes Erema
    let prevMonthEremaTotal = 0;
    let prevMonthEcoB = 0;
    const prevMachineMap: Record<string, number> = {
      'Cast 1': 0,
      'Cast 2': 0,
      'Erema': 0,
    };

    prevMonthProdEntries.forEach((e) => {
      const net = e.netWeight || 0;
      const isErema = e.machine.toLowerCase().includes('erema');
      const isCast1 = e.machine.toLowerCase().includes('cast 1');
      const isCast2 = e.machine.toLowerCase().includes('cast 2');

      if (isErema) {
        prevMonthEremaTotal += net;
        prevMachineMap['Erema'] += net;
      } else {
        prevMonthProdTotal += net;
        if (isCast1) prevMachineMap['Cast 1'] += net;
        if (isCast2) prevMachineMap['Cast 2'] += net;
      }
      prevMonthEcoB += (e.ecoBP || 0) + (e.ecoBM || 0);
    });

    const prevMonthRibbonEntries = (ribbonEntries || []).filter(
      (r) => r && typeof r.date === 'string' && r.date.startsWith(prevMonthStr)
    );
    const prevMonthRibbonM2 = prevMonthRibbonEntries.reduce((sum, r) => sum + (r.producedM2 || 0), 0);
    const prevRibbonMachineMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = { Lintech: 0, Ghezzi: 0, Wultec: 0 };
    prevMonthRibbonEntries.forEach((r) => {
      const normM = normalizeRibbonMachine(r.machine);
      if (normM) prevRibbonMachineMap[normM] += (r.producedM2 || 0);
    });

    // Variation calculations vs Previous Month
    const calcVar = (curr: number, prev: number) => {
      if (!prev || prev <= 0) return null;
      return ((curr - prev) / prev) * 100;
    };

    const prodVar = calcVar(prodMonthTotal, prevMonthProdTotal);
    const projVar = calcVar(projectedMonthTotal, prevMonthProdTotal);
    const cast1Var = calcVar(machineMonthMap['Cast 1'] || 0, prevMachineMap['Cast 1'] || 0);
    const cast2Var = calcVar(machineMonthMap['Cast 2'] || 0, prevMachineMap['Cast 2'] || 0);
    const eremaVar = calcVar(eremaMonthTotal, prevMachineMap['Erema'] || 0);
    const ribbonVar = calcVar(ribbonMonthM2, prevMonthRibbonM2);
    const lintechVar = calcVar(ribbonMachineMonthMap.Lintech, prevRibbonMachineMap.Lintech);
    const ghezziVar = calcVar(ribbonMachineMonthMap.Ghezzi, prevRibbonMachineMap.Ghezzi);
    const wultecVar = calcVar(ribbonMachineMonthMap.Wultec, prevRibbonMachineMap.Wultec);
    const ecoBVar = calcVar(totalEcoBP + totalEcoBM, prevMonthEcoB);

    // Chart daily progression
    const dailyMap: Record<string, { day: string; producao: number; meta: number; cast1: number; cast2: number }> = {};
    for (let d = 1; d <= currentDayNum; d++) {
      const dayStr = `${dashboardMonth}-${String(d).padStart(2, '0')}`;
      dailyMap[dayStr] = {
        day: `${String(d).padStart(2, '0')}/${dashboardMonth.slice(5, 7)}`,
        producao: 0,
        meta: Math.round(dailyTargetGoal),
        cast1: 0,
        cast2: 0,
      };
    }

    monthProdEntries.forEach((e) => {
      if (dailyMap[e.date] && !e.machine.toLowerCase().includes('erema')) {
        const net = e.netWeight || 0;
        dailyMap[e.date].producao += net;
        if (e.machine.toLowerCase().includes('cast 1')) {
          dailyMap[e.date].cast1 += net;
        } else if (e.machine.toLowerCase().includes('cast 2')) {
          dailyMap[e.date].cast2 += net;
        }
      }
    });

    const dailyChartData = Object.values(dailyMap);

    // Shift breakdown
    const shiftMap: Record<string, { cast1: number; cast2: number; erema: number; total: number }> = {
      Diurno: { cast1: 0, cast2: 0, erema: 0, total: 0 },
      Noturno: { cast1: 0, cast2: 0, erema: 0, total: 0 },
    };

    monthProdEntries.forEach((e) => {
      const s = (e.shift || '').toLowerCase();
      const shiftKey = (s.includes('noturno') || s.includes('noite') || s.includes('n1') || s.includes('n2'))
        ? 'Noturno'
        : 'Diurno';

      const net = e.netWeight || 0;
      shiftMap[shiftKey].total += net;

      if (e.machine.toLowerCase().includes('cast 1')) shiftMap[shiftKey].cast1 += net;
      else if (e.machine.toLowerCase().includes('cast 2')) shiftMap[shiftKey].cast2 += net;
      else if (e.machine.toLowerCase().includes('erema')) shiftMap[shiftKey].erema += net;
    });

    // Machine comparison datasets for Recharts
    const daysInCurrentMonth = Math.max(1, currentDayNum);
    const daysInPrevMonth = new Date(prevYear, prevMonth, 0).getDate() || 30;

    const c1Curr = machineMonthMap['Cast 1'] || 0;
    const c1Prev = prevMachineMap['Cast 1'] || 0;
    const c1Yest = machineYesterdayMap['Cast 1'] || 0;
    const c1DailyAvg = Math.round(c1Curr / daysInCurrentMonth);
    const c1PrevDailyAvg = Math.round(c1Prev / daysInPrevMonth);

    const c2Curr = machineMonthMap['Cast 2'] || 0;
    const c2Prev = prevMachineMap['Cast 2'] || 0;
    const c2Yest = machineYesterdayMap['Cast 2'] || 0;
    const c2DailyAvg = Math.round(c2Curr / daysInCurrentMonth);
    const c2PrevDailyAvg = Math.round(c2Prev / daysInPrevMonth);

    const erCurr = eremaMonthTotal;
    const erPrev = prevMachineMap['Erema'] || 0;
    const erYest = machineYesterdayMap['Erema'] || 0;
    const erDailyAvg = Math.round(erCurr / daysInCurrentMonth);
    const erPrevDailyAvg = Math.round(erPrev / daysInPrevMonth);

    const machineDailyComparisonData = [
      {
        name: 'Cast 1',
        'Ontem (Dia)': c1Yest,
        'Média Diária Mês': c1DailyAvg,
        'Média Mês Anterior': c1PrevDailyAvg,
      },
      {
        name: 'Cast 2',
        'Ontem (Dia)': c2Yest,
        'Média Diária Mês': c2DailyAvg,
        'Média Mês Anterior': c2PrevDailyAvg,
      },
      {
        name: 'Erema',
        'Ontem (Dia)': erYest,
        'Média Diária Mês': erDailyAvg,
        'Média Mês Anterior': erPrevDailyAvg,
      },
    ];

    const machineMonthlyComparisonData = [
      {
        name: 'Cast 1',
        'Acumulado Mês': c1Curr,
        'Mês Anterior': c1Prev,
      },
      {
        name: 'Cast 2',
        'Acumulado Mês': c2Curr,
        'Mês Anterior': c2Prev,
      },
      {
        name: 'Erema',
        'Acumulado Mês': erCurr,
        'Mês Anterior': erPrev,
      },
    ];

    // Loss / Scrap distribution
    const scrapDistributionData = [
      { name: 'Eco B (Produção)', value: totalEcoBP, color: '#f59e0b' },
      { name: 'Eco B (Manutenção)', value: totalEcoBM, color: '#ea580c' },
      { name: 'Eco A', value: totalEcoA, color: '#10b981' },
      { name: 'Borra', value: totalBorra, color: '#ef4444' },
    ].filter((item) => item.value > 0);

    // --- 1. Monthly Timeline Data (MoM / YoY / Filtered Time Trend) ---
    const monthlyDict: Record<string, {
      monthStr: string;
      label: string;
      fullLabel: string;
      producao: number;
      ecoA: number;
      ecoB: number;
      borra: number;
      perdaTotal: number;
      manutencao: number;
      processo: number;
      outros: number;
      paradasTotal: number;
      tubetesEcoB: number;
    }> = {};

    productionData.forEach((e) => {
      if (!e || !e.date || typeof e.date !== 'string') return;
      const m = e.date.substring(0, 7);
      const yr = parseInt(m.split('-')[0], 10);
      if (isNaN(yr) || yr < 2026) return;

      if (!monthlyDict[m]) {
        const parts = m.split('-');
        const label = `${parts[1]}/${parts[0]}`;
        const dateObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, 1);
        const fullLabel = dateObj.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });

        monthlyDict[m] = {
          monthStr: m,
          label,
          fullLabel,
          producao: 0,
          ecoA: 0,
          ecoB: 0,
          borra: 0,
          perdaTotal: 0,
          manutencao: 0,
          processo: 0,
          outros: 0,
          paradasTotal: 0,
          tubetesEcoB: 0,
        };
      }

      const isErema = e.machine && e.machine.toLowerCase().includes('erema');
      const net = e.netWeight || 0;
      if (!isErema) {
        monthlyDict[m].producao += net;
      }

      const ecoBVal = (e.ecoBP || 0) + (e.ecoBM || 0);
      const borraVal = e.borraTotal || 0;
      const ecoAVal = e.ecoA || 0;
      const tubetesVal = e.tubetesEcoB || (e.materials ? e.materials.reduce((acc: number, mat: any) => acc + (mat.tubetesEcoB || 0), 0) : 0);

      monthlyDict[m].ecoA += ecoAVal;
      monthlyDict[m].ecoB += ecoBVal;
      monthlyDict[m].borra += borraVal;
      monthlyDict[m].perdaTotal += (ecoBVal + borraVal);

      monthlyDict[m].manutencao += (e.manutencaoMin || 0);
      monthlyDict[m].processo += (e.processoMin || 0);
      monthlyDict[m].outros += (e.outrosMin || 0);
      monthlyDict[m].paradasTotal += ((e.manutencaoMin || 0) + (e.processoMin || 0) + (e.outrosMin || 0));
      monthlyDict[m].tubetesEcoB += tubetesVal;
    });

    const sortedMonthKeys = Object.keys(monthlyDict).sort();
    const monthlyTimelineData = sortedMonthKeys.map((m, idx) => {
      const item = monthlyDict[m];
      const grossTotal = item.producao + item.perdaTotal;
      const perdaPerc = grossTotal > 0 ? (item.perdaTotal / grossTotal) * 100 : 0;
      const ecoAPerc = item.producao > 0 ? (item.ecoA / item.producao) * 100 : 0;
      const ratioEcoBTubetes = item.tubetesEcoB > 0 ? item.ecoB / item.tubetesEcoB : 0;

      // Calculate MoM growth vs previous index month
      let momProdVar: number | null = null;
      let momPerdaVar: number | null = null;
      if (idx > 0) {
        const prevKey = sortedMonthKeys[idx - 1];
        const prevItem = monthlyDict[prevKey];
        if (prevItem.producao > 0) {
          momProdVar = ((item.producao - prevItem.producao) / prevItem.producao) * 100;
        }
        const prevGross = prevItem.producao + prevItem.perdaTotal;
        const prevPerdaPerc = prevGross > 0 ? (prevItem.perdaTotal / prevGross) * 100 : 0;
        momPerdaVar = perdaPerc - prevPerdaPerc;
      }

      return {
        ...item,
        producao: Math.round(item.producao),
        perdaTotal: Math.round(item.perdaTotal),
        perdaPerc: parseFloat(perdaPerc.toFixed(2)),
        ecoAPerc: parseFloat(ecoAPerc.toFixed(2)),
        ratioEcoBTubetes: parseFloat(ratioEcoBTubetes.toFixed(2)),
        rendimentoPerc: grossTotal > 0 ? parseFloat(((item.producao / grossTotal) * 100).toFixed(2)) : 100,
        momProdVar: momProdVar !== null ? parseFloat(momProdVar.toFixed(1)) : null,
        momPerdaVar: momPerdaVar !== null ? parseFloat(momPerdaVar.toFixed(2)) : null,
      };
    });

    // Stoppage / Indisponibilidade totals
    let totalManutencaoMin = 0;
    let totalProcessoMin = 0;
    let totalOutrosMin = 0;
    monthProdEntries.forEach((e) => {
      totalManutencaoMin += (e.manutencaoMin || 0);
      totalProcessoMin += (e.processoMin || 0);
      totalOutrosMin += (e.outrosMin || 0);
    });
    const totalParadasMin = totalManutencaoMin + totalProcessoMin + totalOutrosMin;
    const totalParadasHoras = (totalParadasMin / 60).toFixed(1);

    // --- 2. Daily Eco B vs Tubetes Eco B Correlation Data ---
    const dailyEcoBTubetesDict: Record<string, {
      date: string;
      dateBR: string;
      day: string;
      ecoB: number;
      tubetesEcoB: number;
      cast1EcoB: number;
      cast2EcoB: number;
      cast1Tubetes: number;
      cast2Tubetes: number;
    }> = {};

    monthProdEntries.forEach((e) => {
      const d = e.date;
      if (!d) return;
      const ecoBVal = (e.ecoBP || 0) + (e.ecoBM || 0);
      const tubetesVal = e.tubetesEcoB || (e.materials ? e.materials.reduce((acc: number, mat: any) => acc + (mat.tubetesEcoB || 0), 0) : 0);
      const isCast1 = e.machine && e.machine.toLowerCase().includes('cast 1');
      const isCast2 = e.machine && e.machine.toLowerCase().includes('cast 2');

      if (!dailyEcoBTubetesDict[d]) {
        const parts = d.split('-');
        const dateBR = `${parts[2]}/${parts[1]}`;
        dailyEcoBTubetesDict[d] = {
          date: d,
          dateBR,
          day: parts[2],
          ecoB: 0,
          tubetesEcoB: 0,
          cast1EcoB: 0,
          cast2EcoB: 0,
          cast1Tubetes: 0,
          cast2Tubetes: 0,
        };
      }

      dailyEcoBTubetesDict[d].ecoB += ecoBVal;
      dailyEcoBTubetesDict[d].tubetesEcoB += tubetesVal;

      if (isCast1) {
        dailyEcoBTubetesDict[d].cast1EcoB += ecoBVal;
        dailyEcoBTubetesDict[d].cast1Tubetes += tubetesVal;
      } else if (isCast2) {
        dailyEcoBTubetesDict[d].cast2EcoB += ecoBVal;
        dailyEcoBTubetesDict[d].cast2Tubetes += tubetesVal;
      }
    });

    const dailyEcoBTubetesData = Object.values(dailyEcoBTubetesDict)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        ...item,
        ratio: item.tubetesEcoB > 0 ? parseFloat((item.ecoB / item.tubetesEcoB).toFixed(2)) : 0,
      }));

    let totalTubetesMonth = 0;
    monthProdEntries.forEach((e) => {
      totalTubetesMonth += e.tubetesEcoB || (e.materials ? e.materials.reduce((acc: number, mat: any) => acc + (mat.tubetesEcoB || 0), 0) : 0);
    });
    const overallRatioMonth = totalTubetesMonth > 0 ? (totalEcoBP + totalEcoBM) / totalTubetesMonth : 0;

    // --- 3. Daily Loss Evolution vs Net Production Data ---
    const dailyLossProdDict: Record<string, {
      date: string;
      dateBR: string;
      day: string;
      producao: number;
      perdaEcoB: number;
      perdaBorra: number;
      perdaTotal: number;
    }> = {};

    monthProdEntries.forEach((e) => {
      const d = e.date;
      if (!d) return;
      const isErema = e.machine && e.machine.toLowerCase().includes('erema');
      const net = !isErema ? (e.netWeight || 0) : 0;
      const ecoBVal = (e.ecoBP || 0) + (e.ecoBM || 0);
      const borraVal = e.borraTotal || 0;

      if (!dailyLossProdDict[d]) {
        const parts = d.split('-');
        const dateBR = `${parts[2]}/${parts[1]}`;
        dailyLossProdDict[d] = {
          date: d,
          dateBR,
          day: parts[2],
          producao: 0,
          perdaEcoB: 0,
          perdaBorra: 0,
          perdaTotal: 0,
        };
      }

      dailyLossProdDict[d].producao += net;
      dailyLossProdDict[d].perdaEcoB += ecoBVal;
      dailyLossProdDict[d].perdaBorra += borraVal;
      dailyLossProdDict[d].perdaTotal += (ecoBVal + borraVal);
    });

    const dailyLossProdData = Object.values(dailyLossProdDict)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => {
        const gross = item.producao + item.perdaTotal;
        const perdaPerc = gross > 0 ? (item.perdaTotal / gross) * 100 : 0;
        return {
          ...item,
          perdaPerc: parseFloat(perdaPerc.toFixed(2)),
          rendimentoPerc: parseFloat((100 - perdaPerc).toFixed(2)),
        };
      });

    const totalGrossMonth = prodMonthTotal + totalEcoBP + totalEcoBM + totalBorra;
    const overallLossPercMonth = totalGrossMonth > 0 ? ((totalEcoBP + totalEcoBM + totalBorra) / totalGrossMonth) * 100 : 0;
    const overallYieldPercMonth = 100 - overallLossPercMonth;

    // --- 4. Metas Oficiais do Sistema por Setor & Máquina ---
    const remainingDays = Math.max(1, daysInCurrentMonth - currentDayNum);

    // Extrusão: Meta global + divisão proporcional por capacidade nominal (Cast 1: 1.200 kg/h | Cast 2: 1.400 kg/h)
    const extrusionWasteLimitVal = (extrusionWasteLimits && extrusionWasteLimits[dashboardMonth] !== undefined)
      ? extrusionWasteLimits[dashboardMonth]
      : (extrusionWasteLimit || 8.0);
    const cast1ShareGoal = Math.round(currentGoal * (1200 / 2600));
    const cast2ShareGoal = Math.max(0, currentGoal - cast1ShareGoal);
    const cast1MonthVal = machineMonthMap['Cast 1'] || 0;
    const cast2MonthVal = machineMonthMap['Cast 2'] || 0;
    const cast1ShareGoalPct = cast1ShareGoal > 0 ? (cast1MonthVal / cast1ShareGoal) * 100 : 0;
    const cast2ShareGoalPct = cast2ShareGoal > 0 ? (cast2MonthVal / cast2ShareGoal) * 100 : 0;
    const cast1Remaining = Math.max(0, cast1ShareGoal - cast1MonthVal);
    const cast2Remaining = Math.max(0, cast2ShareGoal - cast2MonthVal);
    const cast1DailyReq = cast1Remaining / remainingDays;
    const cast2DailyReq = cast2Remaining / remainingDays;

    // Reciclagem (Erema): Meta mensal configurada no sistema + meta padrão turno 12h
    const eremaMonthGoal = (eremaGoals && eremaGoals[dashboardMonth] !== undefined && eremaGoals[dashboardMonth] > 0)
      ? eremaGoals[dashboardMonth]
      : 70000;
    const eremaStandardGoal12h = getEremaStandardGoal();
    const eremaGoalPercent = eremaMonthGoal > 0 ? (eremaMonthTotal / eremaMonthGoal) * 100 : 0;
    const eremaRemaining = Math.max(0, eremaMonthGoal - eremaMonthTotal);
    const eremaDailyRequired = eremaRemaining / remainingDays;
    const eremaProjectedTotal = currentDayNum > 0 ? (eremaMonthTotal / currentDayNum) * daysInCurrentMonth : eremaMonthTotal;

    // Corte de Fita: Meta global + Metas individuais oficiais (Lintech, Ghezzi, Wultec)
    const ribbonTotalGoal = getRibbonTotalGoal(ribbonGoals, dashboardMonth);
    const ribbonGoalPercent = ribbonTotalGoal > 0 ? (ribbonMonthM2 / ribbonTotalGoal) * 100 : 0;
    const ribbonRemainingM2 = Math.max(0, ribbonTotalGoal - ribbonMonthM2);
    const ribbonDailyRequiredM2 = ribbonRemainingM2 / remainingDays;

    const ribbonMachineGoalMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = {
      Lintech: getRibbonMachineGoal(ribbonGoals, dashboardMonth, 'lintech'),
      Ghezzi: getRibbonMachineGoal(ribbonGoals, dashboardMonth, 'ghezzi'),
      Wultec: getRibbonMachineGoal(ribbonGoals, dashboardMonth, 'wultec'),
    };
    const ribbonMachineGoalPercentMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = {
      Lintech: ribbonMachineGoalMap.Lintech > 0 ? ((ribbonMachineMonthMap.Lintech || 0) / ribbonMachineGoalMap.Lintech) * 100 : 0,
      Ghezzi: ribbonMachineGoalMap.Ghezzi > 0 ? ((ribbonMachineMonthMap.Ghezzi || 0) / ribbonMachineGoalMap.Ghezzi) * 100 : 0,
      Wultec: ribbonMachineGoalMap.Wultec > 0 ? ((ribbonMachineMonthMap.Wultec || 0) / ribbonMachineGoalMap.Wultec) * 100 : 0,
    };
    const ribbonMachineRemainingMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = {
      Lintech: Math.max(0, ribbonMachineGoalMap.Lintech - (ribbonMachineMonthMap.Lintech || 0)),
      Ghezzi: Math.max(0, ribbonMachineGoalMap.Ghezzi - (ribbonMachineMonthMap.Ghezzi || 0)),
      Wultec: Math.max(0, ribbonMachineGoalMap.Wultec - (ribbonMachineMonthMap.Wultec || 0)),
    };
    const ribbonMachineDailyReqMap: Record<'Lintech' | 'Ghezzi' | 'Wultec', number> = {
      Lintech: ribbonMachineRemainingMap.Lintech / remainingDays,
      Ghezzi: ribbonMachineRemainingMap.Ghezzi / remainingDays,
      Wultec: ribbonMachineRemainingMap.Wultec / remainingDays,
    };

    return {
      currentGoal,
      prodMonthTotal,
      eremaMonthTotal,
      yesterdayProdTotal,
      todayProdTotal,
      totalEcoB: totalEcoBP + totalEcoBM,
      totalEcoBP,
      totalEcoBM,
      totalEcoA,
      totalBorra,
      yesterdayEcoB,
      bestOperator,
      topOperators,
      bestEremaOperator,
      topEremaOperators,
      projectedMonthTotal,
      dailyGoalRequired,
      dailyTargetGoal,
      goalPercent,
      remainingDays,
      extrusionWasteLimitVal,
      cast1ShareGoal,
      cast2ShareGoal,
      cast1ShareGoalPct,
      cast2ShareGoalPct,
      cast1Remaining,
      cast2Remaining,
      cast1DailyReq,
      cast2DailyReq,
      eremaMonthGoal,
      eremaStandardGoal12h,
      eremaGoalPercent,
      eremaRemaining,
      eremaDailyRequired,
      eremaProjectedTotal,
      ribbonTotalGoal,
      ribbonGoalPercent,
      ribbonRemainingM2,
      ribbonDailyRequiredM2,
      ribbonMachineGoalMap,
      ribbonMachineGoalPercentMap,
      ribbonMachineRemainingMap,
      ribbonMachineDailyReqMap,
      ribbonMonthM2,
      ribbonYesterdayM2,
      ribbonTodayM2,
      ribbonMonthRejectedM2,
      ribbonMonthWasteKg,
      ribbonMonthJumboM2,
      ribbonMonthRolls,
      ribbonRejectPerc,
      ribbonAvgDailyM2,
      ribbonProjectedMonthM2,
      ribbonMachineMonthMap,
      ribbonMachineYesterdayMap,
      ribbonMachineRejectedMap,
      ribbonMachineRollsMap,
      ribbonMachineWasteMap,
      prevRibbonMachineMap,
      lintechVar,
      ghezziVar,
      wultecVar,
      ribbonManutencaoMin,
      ribbonProcessoMin,
      ribbonOutrosMin,
      ribbonTotalParadasMin,
      ribbonTotalParadasHoras,
      ribbonDailyChartData,
      topRibbonOperators,
      bestRibbonOperator,
      machineMonthMap,
      machineYesterdayMap,
      dailyChartData,
      shiftMap,
      machineDailyComparisonData,
      machineMonthlyComparisonData,
      daysInCurrentMonth,
      daysInPrevMonth,
      c1DailyAvg,
      c2DailyAvg,
      erDailyAvg,
      c1PrevDailyAvg,
      c2PrevDailyAvg,
      erPrevDailyAvg,
      scrapDistributionData,
      currentDayNum,
      // Previous month additions
      prevMonthStr,
      prevMonthName,
      prevMonthProdTotal,
      prevMonthEremaTotal,
      prevMachineMap,
      prevMonthRibbonM2,
      prevMonthEcoB,
      prodVar,
      projVar,
      cast1Var,
      cast2Var,
      eremaVar,
      ribbonVar,
      ecoBVar,
      // New chart additions
      monthlyTimelineData,
      dailyEcoBTubetesData,
      totalTubetesMonth,
      overallRatioMonth,
      dailyLossProdData,
      overallLossPercMonth,
      overallYieldPercMonth,
      totalManutencaoMin,
      totalProcessoMin,
      totalOutrosMin,
      totalParadasMin,
      totalParadasHoras,
    };
  }, [productionData, ribbonEntries, goals, eremaGoals, ribbonGoals, extrusionWasteLimit, extrusionWasteLimits, dashboardMonth, operatorPenalties, todayKey]);

  // Disponibilidade por Máquina (%) — Visão Geral da Planta (mesma fórmula do painel de Manutenção)
  const plantAvailability = useMemo(
    () => computePlantAvailability(productionData, ribbonEntries, dashboardMonth, availableShifts),
    [productionData, ribbonEntries, dashboardMonth, availableShifts]
  );

  // Auto-scroll monthly timeline list on Slide 4 proportional to slow reading speed
  useEffect(() => {
    if (activeSlideId !== 4 && viewMode !== 'grid') return;

    let animId: number;
    let startTime: number | null = null;

    const step = (timestamp: number) => {
      const container = historyScrollRef.current;
      if (container) {
        if (!startTime) {
          startTime = timestamp;
          container.scrollTop = 0;
        }
        const maxScroll = container.scrollHeight - container.clientHeight;

        if (maxScroll > 0) {
          const pixelsPerSecond = 16; // Slower, comfortable reading speed
          const elapsedSec = (timestamp - startTime) / 1000;
          container.scrollTop = (elapsedSec * pixelsPerSecond) % maxScroll;
        }
      }

      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [activeSlideId, slideDuration, viewMode, metrics.monthlyTimelineData]);

  const orderedSlides = useMemo(
    () =>
      visibleSlideOrder.map((slideId, positionIdx) => ({
        slideId,
        positionIdx,
        title: SLIDE_TITLES_BY_ID[slideId] || `Tela ${positionIdx + 1}`,
      })),
    [visibleSlideOrder]
  );

  const archivedSlideItems = useMemo(
    () =>
      slideOrder
        .filter((slideId) => archivedSlidesSet.has(slideId))
        .map((slideId) => ({
          slideId,
          title: SLIDE_TITLES_BY_ID[slideId] || `Tela ${slideId + 1}`,
        })),
    [slideOrder, archivedSlidesSet]
  );

  const videoExportSlideOptions = useMemo<VideoExportSlideOption[]>(() => {
    return orderedSlides.map(({ slideId, title }) => {
      let estimatedFramesCount = 1;
      let extraCountLabel: string | undefined;

      if (slideId === 8 && rhNotices.length > 1) {
        estimatedFramesCount = rhNotices.length;
        extraCountLabel = `Inclui todos os ${rhNotices.length} avisos de RH`;
      } else if (slideId === 9 && safetyNotices.length > 1) {
        estimatedFramesCount = safetyNotices.length;
        extraCountLabel = `Inclui todos os ${safetyNotices.length} avisos de SST`;
      } else if (slideId === 10) {
        estimatedFramesCount = 2;
        extraCountLabel = 'Inclui Extrusão e Conversão (2 telas)';
      } else if (slideId === 12) {
        estimatedFramesCount = 2;
        extraCountLabel = 'Inclui Frequência Geral e Tempo Geral (2 telas)';
      }

      return {
        slideId,
        title,
        extraCountLabel,
        estimatedFramesCount,
      };
    });
  }, [orderedSlides, rhNotices.length, safetyNotices.length]);

  const handleCancelVideoExport = () => {
    videoExportCancelRef.current = true;
  };

  const handleResetGeneratedVideo = () => {
    if (generatedTvVideo?.url) {
      try {
        URL.revokeObjectURL(generatedTvVideo.url);
      } catch {}
    }
    setGeneratedTvVideo(null);
    setVideoExportError(null);
    setVideoExportProgress(null);
  };

  const handleStartVideoExport = async (config: VideoExportStartConfig) => {
    if (isVideoExporting) return;

    const prevState = {
      isAutoPlay,
      currentSlide,
      viewMode,
      activeRhIndex,
      activeSafetyIndex,
      activeQualityPage,
      downtimeSectorsStep,
      downtimeParetoStep,
    };

    if (generatedTvVideo?.url) {
      try {
        URL.revokeObjectURL(generatedTvVideo.url);
      } catch {}
    }
    setGeneratedTvVideo(null);
    setVideoExportError(null);
    videoExportCancelRef.current = false;
    setIsVideoExporting(true);
    setIsVideoCapturing(true);
    setIsAutoPlay(false);
    setViewMode('slides');
    setCurrentTime(new Date());

    const waitMs = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));
    const waitFrames = () =>
      new Promise<void>((res) => requestAnimationFrame(() => requestAnimationFrame(() => res())));

    // Monta fila ordenada de capturas (incluindo sub-telas de RH, SST, Qualidade e Pareto)
    interface CaptureJob {
      key: string;
      slideId: number;
      positionIdx: number;
      title: string;
      rhIdx?: number;
      safetyIdx?: number;
      qualityPage?: 0 | 1;
      paretoStep?: number;
      isLazy?: boolean;
    }

    const jobs: CaptureJob[] = [];
    for (const slideId of config.selectedSlideIds) {
      const posIdx = visibleSlideOrder.indexOf(slideId);
      if (posIdx === -1) continue;
      const baseTitle = SLIDE_TITLES_BY_ID[slideId] || `Tela ${posIdx + 1}`;
      const isLazy = slideId === 5 || slideId === 10 || slideId === 11 || slideId === 12;

      if (slideId === 8 && rhNotices.length > 1) {
        for (let r = 0; r < rhNotices.length; r++) {
          jobs.push({
            key: `slide-8-rh-${r}`,
            slideId,
            positionIdx: posIdx,
            title: `${baseTitle} (${r + 1}/${rhNotices.length})`,
            rhIdx: r,
          });
        }
      } else if (slideId === 9 && safetyNotices.length > 1) {
        for (let s = 0; s < safetyNotices.length; s++) {
          jobs.push({
            key: `slide-9-sst-${s}`,
            slideId,
            positionIdx: posIdx,
            title: `${baseTitle} (${s + 1}/${safetyNotices.length})`,
            safetyIdx: s,
          });
        }
      } else if (slideId === 10) {
        jobs.push({
          key: 'slide-10-extrusao',
          slideId,
          positionIdx: posIdx,
          title: `${baseTitle} · Extrusão`,
          qualityPage: 0,
          isLazy: true,
        });
        jobs.push({
          key: 'slide-10-conversao',
          slideId,
          positionIdx: posIdx,
          title: `${baseTitle} · Conversão`,
          qualityPage: 1,
          isLazy: true,
        });
      } else if (slideId === 12) {
        jobs.push({
          key: 'slide-12-freq',
          slideId,
          positionIdx: posIdx,
          title: `${baseTitle} · Frequência`,
          paretoStep: 0,
          isLazy: true,
        });
        jobs.push({
          key: 'slide-12-tempo',
          slideId,
          positionIdx: posIdx,
          title: `${baseTitle} · Tempo (min)`,
          paretoStep: 1,
          isLazy: true,
        });
      } else {
        jobs.push({
          key: `slide-${slideId}`,
          slideId,
          positionIdx: posIdx,
          title: baseTitle,
          isLazy,
        });
      }
    }

    const capturedSlides: CapturedVideoSlide[] = [];

    try {
      if (jobs.length === 0) {
        throw new Error('Selecione ao menos uma tela para gerar o vídeo.');
      }

      // Aguarda layout 16:9 limpo estabilizar
      await waitFrames();
      await waitMs(250);

      for (let i = 0; i < jobs.length; i++) {
        if (videoExportCancelRef.current) {
          throw new Error('CANCELLED');
        }

        const job = jobs[i];
        const capturePct = Math.round(((i + 0.2) / jobs.length) * 45);
        setVideoExportProgress({
          phase: 'capturing',
          percent: Math.max(2, capturePct),
          message: `Capturando tela ${i + 1} de ${jobs.length}...`,
          detail: job.title,
        });

        setCurrentSlide(job.positionIdx);
        if (job.rhIdx !== undefined) setActiveRhIndex(job.rhIdx);
        if (job.safetyIdx !== undefined) setActiveSafetyIndex(job.safetyIdx);
        if (job.qualityPage !== undefined) setActiveQualityPage(job.qualityPage);
        if (job.paretoStep !== undefined) setDowntimeParetoStep(job.paretoStep);
        setDowntimeSectorsStep(0);

        await waitFrames();

        // Aguarda componentes React.lazy (Paradas / Qualidade) terminarem de carregar
        if (job.isLazy) {
          for (let attempt = 0; attempt < 25; attempt++) {
            const rootEl = projectionCaptureRef.current;
            const text = rootEl?.textContent || '';
            const stillLoading =
              text.includes('Carregando') && !!rootEl?.querySelector('.animate-spin');
            if (!stillLoading) break;
            await waitMs(150);
          }
        }

        // Aguarda animações de gráficos (Recharts) e transições concluírem completamente
        await waitMs(1050);
        await waitFrames();

        if (videoExportCancelRef.current) {
          throw new Error('CANCELLED');
        }

        const captureEl = projectionCaptureRef.current;
        if (!captureEl) {
          throw new Error('Área da Gestão Visual indisponível para captura.');
        }

        const slideCanvas = await captureProjectionSlideElement(captureEl, config.resolution);
        capturedSlides.push({
          id: job.key,
          title: job.title,
          canvas: slideCanvas,
        });
      }

      // Restaura o painel normal antes mesmo de iniciar a codificação H.264
      setIsVideoCapturing(false);
      setCurrentSlide(prevState.currentSlide);
      setViewMode(prevState.viewMode);
      setActiveRhIndex(prevState.activeRhIndex);
      setActiveSafetyIndex(prevState.activeSafetyIndex);
      setActiveQualityPage(prevState.activeQualityPage);
      setDowntimeSectorsStep(prevState.downtimeSectorsStep);
      setDowntimeParetoStep(prevState.downtimeParetoStep);

      const video = await buildProjectionVideoFromSlides(capturedSlides, {
        resolution: config.resolution,
        secondsPerSlide: config.secondsPerSlide,
        showProgressBar: config.showProgressBar,
        filePrefix: 'Gestao_Visual_TV',
        shouldCancel: () => videoExportCancelRef.current,
        onProgress: (encProgress) => {
          const scaledPct =
            encProgress.phase === 'finalizing'
              ? 98
              : Math.min(97, 45 + Math.round((encProgress.percent / 100) * 52));
          setVideoExportProgress({
            ...encProgress,
            percent: scaledPct,
          });
        },
      });

      setGeneratedTvVideo(video);
      setVideoExportProgress({
        phase: 'finalizing',
        percent: 100,
        message: 'Vídeo gerado com sucesso!',
        detail: video.filename,
      });

      // Inicia o download automaticamente para o computador do usuário
      triggerVideoDownload(video);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== 'CANCELLED') {
        console.error('[VideoExport] Erro ao gerar vídeo da Gestão Visual:', err);
        setVideoExportError(
          msg || 'Ocorreu um erro inesperado ao gerar o vídeo. Tente novamente na resolução HD (720p).'
        );
      }
    } finally {
      setIsVideoCapturing(false);
      setIsVideoExporting(false);
      setCurrentSlide(prevState.currentSlide);
      setViewMode(prevState.viewMode);
      setActiveRhIndex(prevState.activeRhIndex);
      setActiveSafetyIndex(prevState.activeSafetyIndex);
      setActiveQualityPage(prevState.activeQualityPage);
      setDowntimeSectorsStep(prevState.downtimeSectorsStep);
      setDowntimeParetoStep(prevState.downtimeParetoStep);
      setIsAutoPlay(prevState.isAutoPlay);
    }
  };

  return (
    <>
    <div
      ref={projectionCaptureRef}
      style={
        isVideoCapturing
          ? { width: '1600px', height: '900px', backgroundColor: '#EBF3F7' }
          : undefined
      }
      className={`${
        isVideoCapturing
          ? 'fixed top-0 left-0 bg-[#EBF3F7]'
          : effectiveStandaloneTv
          ? 'absolute inset-0 w-full h-full bg-[#EBF3F7]'
          : 'fixed inset-0 bg-[#EBF3F7]'
      } z-[200] text-[#062B3D] flex flex-col font-sans overflow-hidden select-none`}
    >
      {/* Faixa Superior Institucional: Mistura Azul da Logo + Verde-Lima Claro */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#005A7D] via-[#0086B3] to-[#A8D419] shrink-0 z-20" />

      {/* Top Bar: TV Mode / Tela Expandida (sem barra de opções das telas) OR System Tab Header */}
      {effectiveTvMode || isFullscreen || isVideoCapturing ? (
        /* Modo Gestão Visual TV / Tela Expandida Limpo (Para Smart TVs / Telões Industriais) */
        <header className="relative bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-[3px] border-[#A8D419] px-3 md:px-6 py-2 md:py-2.5 flex items-center justify-between shrink-0 shadow-md z-10 transition-all gap-2 max-w-full">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-48 opacity-15 bg-[repeating-linear-gradient(-45deg,#A8D419_0px,#A8D419_6px,transparent_6px,transparent_14px)]" />
          </div>
          <ProjectionHeaderNewYearDecor />

          <div className="flex items-center gap-2.5 md:gap-4 min-w-0 relative z-10">
            <div className="relative shrink-0">
              <NewYearStarCrestSvg className="w-6 h-6 md:w-7 md:h-7 absolute -top-[8px] -right-[8px] z-20" />
              <div className="w-10 h-10 md:w-12 md:h-12 bg-white rounded-xl flex items-center justify-center text-[#005A7D] shadow-md border-2 border-[#A8D419] overflow-hidden">
                {systemLogo ? (
                  <img src={systemLogo} alt="Logo" className="w-full h-full object-cover" />
                ) : (
                  <Tv className="w-5 h-5 md:w-7 md:h-7 text-[#005A7D]" />
                )}
              </div>
            </div>
            <div className="min-w-0 border-l-2 border-[#A8D419] pl-3">
              <div className="flex items-center gap-2 md:gap-3">
                <h1 className="text-base sm:text-xl md:text-2xl lg:text-3xl font-black text-white tracking-tight uppercase truncate leading-none">
                  {systemName} <span className="text-[#C5F028] font-black">| GESTÃO VISUAL</span>
                </h1>
                {isScreensaver ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] md:text-xs font-black uppercase tracking-widest bg-[#A8D419] text-[#00334A] shrink-0">
                    PROTETOR DE TELA
                  </span>
                ) : isVideoCapturing ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] md:text-xs font-black uppercase tracking-widest bg-[#003247] text-[#C5F028] border border-[#A8D419]/60 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-[#C5F028]"></span> TV · GESTÃO À VISTA
                  </span>
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] md:text-xs font-black uppercase tracking-widest bg-[#003247] text-[#C5F028] border border-[#A8D419]/60 shrink-0">
                    <span className="w-2 h-2 rounded-full bg-[#C5F028]"></span> AO VIVO
                  </span>
                )}
              </div>
              <p className="hidden md:block text-[11px] md:text-xs font-bold text-[#CBE7F2] tracking-[0.16em] uppercase truncate mt-0.5">
                PAINEL INDUSTRIAL AUTOMÁTICO
              </p>
            </div>
          </div>

          {/* Selo Premium Centralizado: Feliz Ano Novo · 2027 */}
          <ProjectionHeaderNewYearBadge />

          <div className="flex items-center gap-2 sm:gap-3.5 shrink-0 relative z-10">
            <div className="text-right bg-[#003247] px-3 py-1 sm:px-4 sm:py-1.5 rounded-xl border-2 border-[#A8D419]/80 shadow-inner shrink-0">
              <div className="text-xs sm:text-lg md:text-2xl font-mono tabular-nums font-black text-[#C5F028] tracking-wider flex items-center gap-1.5 leading-none">
                <Clock className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-[#A8D419] shrink-0" />
                {isVideoCapturing
                  ? currentTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                  : currentTime.toLocaleTimeString('pt-BR')}
              </div>
              <div className="hidden sm:block text-[10px] md:text-[11px] font-bold text-[#CBE7F2] uppercase tracking-widest mt-0.5">
                {currentTime.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}
              </div>
            </div>

            {!effectiveStandaloneTv && !isVideoCapturing && (
              <div className="flex items-center gap-1 sm:gap-1.5 bg-[#003247] p-1 sm:p-1.5 rounded-xl border border-white/15">
                <button
                  onClick={() => setIsAutoPlay(!isAutoPlay)}
                  className={`p-2 sm:p-2.5 rounded-lg transition-all cursor-pointer ${
                    isAutoPlay ? 'bg-[#A8D419] text-[#00334A] font-black' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                  title={isAutoPlay ? 'Pausar Rotação' : 'Iniciar Rotação Automática'}
                >
                  {isAutoPlay ? <Pause className="w-4 h-4 sm:w-5 sm:h-5" /> : <Play className="w-4 h-4 sm:w-5 sm:h-5" />}
                </button>
                <button
                  onClick={toggleFullscreen}
                  className="p-2 sm:p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-all cursor-pointer"
                  title="Alternar Tela Cheia (Pressione ESC para sair)"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4 sm:w-5 sm:h-5" /> : <Maximize2 className="w-4 h-4 sm:w-5 sm:h-5" />}
                </button>
                <button
                  onClick={onClose}
                  className="p-2 sm:p-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-all cursor-pointer"
                  title="Sair da Gestão Visual"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>
            )}
          </div>
        </header>
      ) : (
        /* Modo Tela de Gestão Visual no Sistema */
        <>
          <header className="relative bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-[3px] border-[#A8D419] px-3 md:px-6 py-2 sm:py-2.5 flex items-center justify-between shrink-0 shadow-md z-10 transition-all gap-2 max-w-full">
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-40 opacity-12 bg-[repeating-linear-gradient(-45deg,#A8D419_0px,#A8D419_6px,transparent_6px,transparent_14px)]" />
            </div>
            <ProjectionHeaderNewYearDecor />

            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 relative z-10">
              <div className="relative shrink-0">
                <NewYearStarCrestSvg className="w-5 h-5 sm:w-6 sm:h-6 absolute -top-[7px] -right-[7px] z-20" />
                <div className="w-9 h-9 sm:w-10 sm:h-10 bg-white rounded-xl flex items-center justify-center text-[#005A7D] shadow-md border-2 border-[#A8D419] overflow-hidden">
                  {systemLogo ? (
                    <img src={systemLogo} alt="Logo" className="w-full h-full object-cover" />
                  ) : (
                    <Tv className="w-5 h-5 sm:w-6 sm:h-6 text-[#005A7D]" />
                  )}
                </div>
              </div>
              <div className="min-w-0 border-l-2 border-[#A8D419] pl-2.5 sm:pl-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-sm sm:text-lg md:text-xl font-black text-white tracking-tight uppercase truncate leading-none">
                    {systemName} <span className="text-[#C5F028] font-black">| GESTÃO VISUAL</span>
                  </h1>
                </div>
                <p className="hidden sm:block text-[10px] md:text-[11px] font-bold text-[#CBE7F2] tracking-[0.14em] uppercase truncate mt-0.5">
                  PAINEL INDUSTRIAL AUTOMÁTICO
                </p>
              </div>
            </div>

            <ProjectionHeaderNewYearBadge />

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 relative z-10">
              <div className="text-right bg-[#003247] px-2.5 sm:px-3 py-1 rounded-lg border border-[#A8D419]/70 shrink-0">
                <div className="text-xs sm:text-base font-mono tabular-nums font-black text-[#C5F028] tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#A8D419] shrink-0 hidden sm:inline" />
                  {currentTime.toLocaleTimeString('pt-BR')}
                </div>
              </div>

              <div className="flex items-center gap-1 bg-[#003247] p-1 rounded-lg border border-white/15 shrink-0">
                <button
                  onClick={() => setIsAutoPlay(!isAutoPlay)}
                  className={`p-1.5 sm:p-2 rounded-md transition-all cursor-pointer ${
                    isAutoPlay ? 'bg-[#A8D419] text-[#00334A]' : 'bg-white/10 text-white hover:bg-white/20'
                  }`}
                  title={isAutoPlay ? 'Pausar rotação' : 'Iniciar rotação'}
                >
                  {isAutoPlay ? <Pause size={15} /> : <Play size={15} />}
                </button>
                <button
                  onClick={toggleFullscreen}
                  className="p-1.5 sm:p-2 bg-white/10 hover:bg-white/20 text-white rounded-md transition-all cursor-pointer"
                  title="Tela Cheia"
                >
                  {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              </div>

              <button
                onClick={() => {
                  const OFFICIAL_TV_URL = 'https://gest-o-de-produ-o-2026.pages.dev/tv';
                  let link = OFFICIAL_TV_URL;
                  try {
                    if (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null') {
                      const host = (window.location.hostname || '').toLowerCase();
                      const isPreviewOrLocal =
                        !host ||
                        host === 'localhost' ||
                        host === '127.0.0.1' ||
                        host.startsWith('ais-dev-') ||
                        host.startsWith('ais-pre-') ||
                        host.endsWith('.run.app');
                      if (!isPreviewOrLocal) {
                        link = `${window.location.origin}/tv`;
                      }
                    }
                  } catch {}
                  if (navigator.clipboard && window.isSecureContext) {
                    navigator.clipboard.writeText(link).then(() => {
                      setTvLinkCopied(true);
                      setTimeout(() => setTvLinkCopied(false), 3000);
                    }).catch(() => {});
                  } else {
                    try {
                      const textarea = document.createElement('textarea');
                      textarea.value = link;
                      textarea.style.position = 'fixed';
                      textarea.style.opacity = '0';
                      document.body.appendChild(textarea);
                      textarea.select();
                      document.execCommand('copy');
                      document.body.removeChild(textarea);
                      setTvLinkCopied(true);
                      setTimeout(() => setTvLinkCopied(false), 3000);
                    } catch {}
                  }
                }}
                className={`px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap transition-all cursor-pointer select-none border ${
                  tvLinkCopied
                    ? 'bg-[#A8D419] text-[#00334A] border-[#C5F028]'
                    : 'bg-[#003247] hover:bg-[#006C94] text-[#C5F028] border-[#A8D419]/70'
                }`}
                title="Copiar Link Externo da Gestão Visual para Smart TV"
              >
                <Tv className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{tvLinkCopied ? 'Link Copiado!' : 'Link Smart TV'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsVideoExportModalOpen(true)}
                className="px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap transition-all cursor-pointer select-none border bg-[#A8D419] hover:bg-[#C5F028] text-[#00334A] border-[#C5F028] active:scale-95"
                title="Gerar Vídeo MP4 da Gestão Visual para colocar no Pen Drive da TV (sem proteção de tela)"
              >
                <Film className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Vídeo TV (MP4)</span>
              </button>

              <button
                onClick={onClose}
                className="px-3 sm:px-4 py-2 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap transition-all cursor-pointer select-none"
                title="Voltar ao Sistema (ou pressione ESC)"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Voltar</span>
              </button>
            </div>
          </header>

          {/* Sub-Barra de Navegação dos Slides e Tempo (Azul da Logo + Verde-Lima) */}
          <div className="bg-[#DCEBF2] border-b border-[#005A7D]/20 py-1 px-2 sm:px-4 flex items-center justify-between gap-2 shrink-0 max-w-full overflow-hidden">
            <div className="flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
              <button
                onClick={() => handleSlideChange((safeCurrentSlide - 1 + orderedSlides.length) % orderedSlides.length)}
                className="p-1.5 bg-white text-[#005A7D] rounded-lg font-bold flex items-center shrink-0 active:scale-95 border border-[#005A7D]/25 hover:bg-[#E7F3F8] cursor-pointer"
                title="Slide Anterior"
              >
                <ChevronLeft size={15} />
              </button>

              <div
                ref={tabBarRef}
                onWheel={(e) => {
                  const el = tabBarRef.current;
                  if (!el) return;
                  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                    e.preventDefault();
                    el.scrollLeft += e.deltaY;
                  }
                }}
                onDragOver={(e) => {
                  if (draggedIndex === null) return;
                  e.preventDefault();
                  const el = tabBarRef.current;
                  if (!el) return;
                  const rect = el.getBoundingClientRect();
                  const edgeThreshold = 72;
                  if (e.clientX < rect.left + edgeThreshold) {
                    el.scrollLeft -= 14;
                  } else if (e.clientX > rect.right - edgeThreshold) {
                    el.scrollLeft += 14;
                  }
                }}
                className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto custom-scrollbar py-1 max-w-full flex-1"
              >
                {orderedSlides.map(({ slideId, title }, idx) => {
                  const isActive = viewMode === 'slides' && safeCurrentSlide === idx;
                  const isDragging = canConfigureProjection && draggedIndex === idx;
                  const isDropTarget = canConfigureProjection && dragOverIndex === idx && draggedIndex !== null && draggedIndex !== idx;
                  const canArchive = canConfigureProjection && orderedSlides.length > 1;
                  return (
                    <div
                      key={slideId}
                      ref={(el) => {
                        tabButtonRefs.current[slideId] = el;
                      }}
                      draggable={canConfigureProjection}
                      onDragStart={(e) => {
                        if (!canConfigureProjection) {
                          e.preventDefault();
                          return;
                        }
                        setDraggedIndex(idx);
                        setDragOverIndex(idx);
                        e.dataTransfer.effectAllowed = 'move';
                        try {
                          e.dataTransfer.setData('text/plain', String(idx));
                        } catch {}
                      }}
                      onDragOver={(e) => {
                        if (!canConfigureProjection || draggedIndex === null) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverIndex !== idx) {
                          setDragOverIndex(idx);
                        }
                      }}
                      onDragEnter={(e) => {
                        if (!canConfigureProjection || draggedIndex === null) return;
                        e.preventDefault();
                        setDragOverIndex(idx);
                      }}
                      onDragLeave={(e) => {
                        if (!canConfigureProjection) return;
                        if (!e.currentTarget.contains(e.relatedTarget as Node) && dragOverIndex === idx) {
                          setDragOverIndex(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!canConfigureProjection) return;
                        e.preventDefault();
                        const fromIdx = draggedIndex !== null ? draggedIndex : Number(e.dataTransfer.getData('text/plain'));
                        if (!isNaN(fromIdx)) {
                          handleReorderSlides(fromIdx, idx);
                        }
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      className={`group rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all shrink-0 border flex items-center ${
                        canConfigureProjection ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                      } ${
                        isActive
                          ? 'bg-[#005A7D] text-[#C5F028] border-[#003E58] shadow-xs'
                          : 'bg-white text-[#0A3A52] hover:bg-[#E7F3F8] hover:text-[#005A7D] border-[#005A7D]/20'
                      } ${isDragging ? 'opacity-45 scale-95 ring-2 ring-[#A8D419]' : ''} ${
                        isDropTarget
                          ? draggedIndex! < idx
                            ? 'ring-2 ring-[#A8D419] border-r-4 border-r-[#A8D419]'
                            : 'ring-2 ring-[#A8D419] border-l-4 border-l-[#A8D419]'
                          : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setViewMode('slides');
                          handleSlideChange(idx);
                        }}
                        title={canConfigureProjection ? `${idx + 1}. ${title} — Clique para abrir ou arraste para reordenar` : `${idx + 1}. ${title}`}
                        className="pl-2 pr-1.5 sm:pl-2.5 sm:pr-2 py-1 flex items-center gap-1 cursor-inherit"
                      >
                        {canConfigureProjection && (
                          <GripVertical
                            size={11}
                            className={`shrink-0 pointer-events-none ${isActive ? 'text-[#C5F028]/70' : 'text-[#007399]/45'}`}
                          />
                        )}
                        <span className={`font-mono pointer-events-none ${isActive ? 'text-[#A8D419]' : 'text-[#007399]/70'}`}>
                          {idx + 1}.
                        </span>
                        <span className="hidden md:inline pointer-events-none">{title}</span>
                        <span className="inline md:hidden pointer-events-none">{title.split(' ')[0]}</span>
                      </button>
                      {canArchive && (
                        <button
                          type="button"
                          draggable={false}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleArchiveSlide(slideId);
                          }}
                          title={`Arquivar "${title}" (ocultar da apresentação e Smart TV)`}
                          className={`mr-1 p-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                            isActive
                              ? 'text-[#CBE7F2]/80 hover:text-white hover:bg-rose-500/80'
                              : 'text-[#007399]/40 group-hover:text-[#005A7D]/70 hover:!text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          <Archive size={11} />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  onClick={() => setViewMode('grid')}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all shrink-0 cursor-pointer border ${
                    viewMode === 'grid'
                      ? 'bg-[#A8D419] text-[#00334A] border-[#8CC600] shadow-xs'
                      : 'bg-white text-[#0A3A52] hover:bg-[#E7F3F8] border-[#005A7D]/20'
                  }`}
                >
                  Vista Completa
                </button>
              </div>

              <button
                onClick={() => handleSlideChange((safeCurrentSlide + 1) % orderedSlides.length)}
                className="p-1.5 bg-white text-[#005A7D] rounded-lg font-bold flex items-center shrink-0 active:scale-95 border border-[#005A7D]/25 hover:bg-[#E7F3F8] cursor-pointer"
                title="Próximo Slide"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {canConfigureProjection && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsArchivedModalOpen(true)}
                  className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
                    archivedSlideItems.length > 0
                      ? 'bg-amber-50 text-amber-900 border-amber-400 hover:bg-amber-100 shadow-xs'
                      : 'bg-white text-[#005A7D] border-[#005A7D]/25 hover:bg-[#E7F3F8]'
                  }`}
                  title="Gerenciar telas arquivadas (ocultas da apresentação e Smart TV)"
                >
                  <Archive size={13} className={archivedSlideItems.length > 0 ? 'text-amber-700' : 'text-[#007399]'} />
                  <span className="hidden lg:inline">Arquivadas</span>
                  {archivedSlideItems.length > 0 && (
                    <span className="px-1.5 py-0.2 rounded-md bg-amber-600 text-white font-mono text-[10px] leading-tight">
                      {archivedSlideItems.length}
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-[#005A7D]/25 shrink-0">
                  <span className="text-[10px] font-black text-[#005A7D] uppercase px-1 hidden sm:flex items-center gap-1">
                    <Sliders size={12} /> Tempo:
                  </span>
                  {[20, 30, 45, 60].map((sec) => (
                    <button
                      key={sec}
                      onClick={() => handleDurationChange(sec)}
                      className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[10px] sm:text-xs font-black font-mono tabular-nums transition-all cursor-pointer ${
                        slideDuration === sec
                          ? 'bg-[#005A7D] text-[#C5F028]'
                          : 'text-[#0A3A52] hover:bg-[#E7F3F8]'
                      }`}
                      title={`Definir transição global de ${sec} segundos para todos os dispositivos e TV`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Rotation Progress Bar (Azul da Logo -> Verde Lima Claro) */}
      {!isFullscreen && !isVideoCapturing && isAutoPlay && viewMode === 'slides' && (
        <div className="w-full bg-[#CEE1EA] h-1.5 relative overflow-hidden shrink-0">
          <div
            className="bg-gradient-to-r from-[#005A7D] via-[#0086B3] to-[#A8D419] h-full transition-all duration-1000 ease-linear"
            style={{ width: `${((slideDuration - timeRemaining) / slideDuration) * 100}%` }}
          />
        </div>
      )}

      {/* Main Viewport com Moldura Arquitetônica Azul + Lima (translúcido para manter o vídeo de fundo ativo no compositor da TV) */}
      <main className={`flex-1 p-1.5 md:p-2.5 lg:p-3 relative z-10 ${isVideoCapturing ? 'bg-[#EBF3F7]' : 'bg-[#EBF3F7]/78'} flex flex-col justify-between h-full min-h-0 ${viewMode === 'slides' ? 'overflow-hidden' : 'overflow-y-auto custom-scrollbar'}`}>
        <ProjectionNewYearOverlay />
        <div className={`w-full flex-1 flex flex-col justify-between min-h-0 rounded-2xl border-2 border-[#005A7D]/20 ${isVideoCapturing ? 'bg-[#F6FAFC]' : 'bg-[#F6FAFC]/88'} p-2 md:p-2.5 lg:p-3 shadow-inner relative ${viewMode === 'slides' ? 'overflow-hidden' : ''}`}>
          <div className="pointer-events-none absolute top-0 left-0 w-16 h-1 bg-[#A8D419] rounded-tl-xl" />
          <div className="pointer-events-none absolute top-0 right-0 w-16 h-1 bg-[#005A7D] rounded-tr-xl" />

          {viewMode === 'slides' ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSlideId}
                initial={isVideoCapturing ? false : { opacity: 0, scale: 0.985, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={isVideoCapturing ? undefined : { opacity: 0, scale: 0.985, y: -6 }}
                transition={{ duration: isVideoCapturing ? 0 : 0.35 }}
                className="w-full flex-1 flex flex-col justify-between gap-2.5 h-full min-h-0 overflow-hidden"
              >
                {/* SLIDE 0: VISÃO GERAL DE PRODUÇÃO & METAS (ALTA LEGIBILIDADE PARA TV) */}
                {activeSlideId === 0 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2 xl:gap-2.5 h-full min-h-0 overflow-hidden">
                    {/* Cabeçalho Compacto do Slide */}
                    <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
                        <h2 className="text-base sm:text-lg md:text-xl lg:text-2xl font-black text-[#003E58] uppercase tracking-tight leading-none">
                          Visão Geral de Produção &amp; Metas
                        </h2>
                      </div>
                      <span className="text-xs md:text-sm font-mono font-black text-[#005A7D] uppercase tracking-widest">
                        Extrusão · Reciclagem · Corte de Fita
                      </span>
                      <div className="absolute bottom-[-2px] left-0 w-44 h-[3px] bg-[#A8D419]" />
                    </div>

                    {/* FAIXA 1: 5 CARDS KPI DE ALTO IMPACTO PARA LEITURA À DISTÂNCIA */}
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 xl:gap-2.5 shrink-0">
                      {/* KPI 1: Produção de Ontem (Extrusão + Fita Ontem em destaque) */}
                      <div className="bg-white rounded-xl border border-[#005A7D]/25 border-t-4 border-t-[#005A7D] shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
                        <div className="px-3 xl:px-3.5 pt-2 pb-1.5 flex-1 flex flex-col justify-between min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs xl:text-sm font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5 truncate">
                              <Calendar className="w-4 h-4 text-[#0077A3] shrink-0" /> Produção Ontem
                            </span>
                            <span className="text-[10px] font-black uppercase tracking-wider text-[#0077A3] shrink-0">Extrusão</span>
                          </div>
                          <div className="text-2xl lg:text-3xl xl:text-[42px] 2xl:text-[54px] font-black text-[#042838] font-mono tabular-nums tracking-tight leading-none my-1.5 whitespace-nowrap">
                            {renderWeight(metrics.yesterdayProdTotal, 'text-[0.42em] font-black text-[#005A7D] ml-0.5')}
                          </div>
                        </div>
                        <div className="bg-[#D9EEF8] border-t-2 border-[#005A7D]/20 px-3 xl:px-3.5 py-1.5 flex items-center justify-between gap-1.5 shrink-0">
                          <span className="text-xs xl:text-sm font-black uppercase text-[#003E58] shrink-0">Fita Ontem:</span>
                          <span className="font-mono tabular-nums font-black text-[#005A7D] text-base lg:text-lg xl:text-xl leading-none whitespace-nowrap">
                            {renderM2(metrics.ribbonYesterdayM2, 'text-[0.65em] font-black text-[#007399] ml-0.5')}
                          </span>
                        </div>
                      </div>

                      {/* KPI 2: Meta do Mês (Extrusão) */}
                      <div className="bg-white rounded-xl border border-[#005A7D]/25 border-t-4 border-t-[#A8D419] shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
                        <div className="px-3 xl:px-3.5 pt-2 pb-1.5 flex-1 flex flex-col justify-between min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs xl:text-sm font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5 truncate">
                              <Target className="w-4 h-4 text-[#7CA800] shrink-0" /> Meta do Mês
                            </span>
                            <span className="text-xs xl:text-sm font-black text-[#00334A] bg-[#A8D419] px-2 py-0.5 rounded font-mono tabular-nums leading-none shrink-0">
                              {metrics.goalPercent.toFixed(1)}%
                            </span>
                          </div>
                          <div className="text-2xl lg:text-3xl xl:text-[42px] 2xl:text-[54px] font-black text-[#042838] font-mono tabular-nums tracking-tight leading-none my-1 whitespace-nowrap">
                            {renderWeight(metrics.prodMonthTotal, 'text-[0.42em] font-black text-[#005A7D] ml-0.5')}
                          </div>
                          <div className="w-full bg-[#DCEBF2] h-2 xl:h-2.5 rounded-full overflow-hidden">
                            <div
                              className="bg-gradient-to-r from-[#005A7D] via-[#0086B3] to-[#A8D419] h-full rounded-full transition-all duration-1000"
                              style={{ width: `${Math.min(100, metrics.goalPercent)}%` }}
                            />
                          </div>
                        </div>
                        <div className="bg-[#E7F3F8] border-t border-[#005A7D]/15 px-3 xl:px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#003E58] gap-1 shrink-0">
                          <span className="truncate">Meta: <strong className="font-mono font-black text-[#005A7D]">{renderWeight(metrics.currentGoal, 'text-[0.75em] ml-0.5')}</strong></span>
                          <span className="truncate">Falta: <strong className="font-mono font-black text-rose-700">{renderWeight(Math.max(0, metrics.currentGoal - metrics.prodMonthTotal), 'text-[0.75em] ml-0.5')}</strong></span>
                        </div>
                      </div>

                      {/* KPI 3: Projeção Fechamento (Extrusão) */}
                      <div className="bg-white rounded-xl border border-[#005A7D]/25 border-t-4 border-t-[#0077A3] shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
                        <div className="px-3 xl:px-3.5 pt-2 pb-1.5 flex-1 flex flex-col justify-between min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs xl:text-sm font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5 truncate">
                              <TrendingUp className="w-4 h-4 text-[#0077A3] shrink-0" /> Projeção Mês
                            </span>
                            {metrics.projVar !== null && (
                              <span className={`px-2 py-0.5 rounded font-mono tabular-nums text-xs xl:text-sm font-black leading-none shrink-0 ${
                                metrics.projVar >= 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-rose-600 text-white'
                              }`}>
                                {metrics.projVar >= 0 ? '+' : ''}{metrics.projVar.toFixed(1)}%
                              </span>
                            )}
                          </div>
                          <div className="text-2xl lg:text-3xl xl:text-[40px] 2xl:text-[52px] font-black text-[#005A7D] font-mono tabular-nums tracking-tight leading-none my-1.5 whitespace-nowrap">
                            {renderWeight(metrics.projectedMonthTotal, 'text-[0.42em] font-black text-[#007399] ml-0.5')}
                          </div>
                        </div>
                        <div className="bg-[#E7F3F8] border-t border-[#005A7D]/15 px-3 xl:px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#003E58] gap-1 shrink-0">
                          <span className="shrink-0">Ritmo Nec.:</span>
                          <span className="font-mono tabular-nums text-amber-700 font-black text-sm xl:text-base leading-none whitespace-nowrap">
                            {renderWeight(metrics.dailyGoalRequired, 'text-[0.72em] ml-0.5', '/dia')}
                          </span>
                        </div>
                      </div>

                      {/* KPI 4: SETOR CORTE DE FITA — ACUMULADO MÊS (DESTAQUE AZUL + VERDE LIMA) */}
                      <div className="bg-gradient-to-br from-[#003E58] via-[#005A7D] to-[#007399] text-white rounded-xl border-2 border-[#A8D419] shadow-sm flex flex-col justify-between overflow-hidden min-w-0">
                        <div className="px-3 xl:px-3.5 pt-2 pb-1.5 flex-1 flex flex-col justify-between min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs xl:text-sm font-black text-[#C5F028] uppercase tracking-wide flex items-center gap-1.5 truncate">
                              <Flame className="w-4 h-4 text-[#C5F028] shrink-0" /> Corte de Fita
                            </span>
                            <span className="text-xs xl:text-sm font-mono font-black bg-[#A8D419] text-[#00334A] px-2 py-0.5 rounded leading-none shrink-0">
                              {metrics.ribbonGoalPercent.toFixed(1)}%
                            </span>
                          </div>
                          <div className="text-2xl lg:text-3xl xl:text-[38px] 2xl:text-[50px] font-black text-white font-mono tabular-nums tracking-tight leading-none my-1.5 whitespace-nowrap">
                            {renderM2(metrics.ribbonMonthM2, 'text-[0.42em] font-black text-[#C5F028] ml-0.5')}
                          </div>
                        </div>
                        <div className="bg-[#002D40] border-t border-[#A8D419]/50 px-3 xl:px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#CBE7F2] gap-1 shrink-0">
                          <span className="truncate">Rolos: <strong className="font-mono text-white">{metrics.ribbonMonthRolls.toLocaleString('pt-BR')}</strong></span>
                          <span className="shrink-0">NC: <strong className="font-mono text-[#C5F028]">{metrics.ribbonRejectPerc.toFixed(1)}%</strong></span>
                        </div>
                      </div>

                      {/* KPI 5: Total Eco B Produzido */}
                      <div className="bg-white rounded-xl border border-[#005A7D]/25 border-t-4 border-t-amber-500 shadow-xs flex flex-col justify-between overflow-hidden col-span-2 lg:col-span-1 min-w-0">
                        <div className="px-3 xl:px-3.5 pt-2 pb-1.5 flex-1 flex flex-col justify-between min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs xl:text-sm font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5 truncate">
                              <Activity className="w-4 h-4 text-amber-500 shrink-0" /> Total Eco B
                            </span>
                            {metrics.ecoBVar !== null && (
                              <span className={`px-2 py-0.5 rounded font-mono tabular-nums text-xs xl:text-sm font-black leading-none shrink-0 ${
                                metrics.ecoBVar <= 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-amber-600 text-white'
                              }`}>
                                {metrics.ecoBVar >= 0 ? '+' : ''}{metrics.ecoBVar.toFixed(1)}%
                              </span>
                            )}
                          </div>
                          <div className="text-2xl lg:text-3xl xl:text-[42px] 2xl:text-[54px] font-black text-amber-600 font-mono tabular-nums tracking-tight leading-none my-1.5 whitespace-nowrap">
                            {renderWeight(metrics.totalEcoB, 'text-[0.42em] font-black text-amber-700 ml-0.5')}
                          </div>
                        </div>
                        <div className="bg-[#FDF6E7] border-t border-amber-200 px-3 xl:px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#52390A] gap-1 shrink-0">
                          <span className="truncate">BP: <strong className="font-mono text-[#042838]">{renderWeight(metrics.totalEcoBP, 'text-[0.75em] ml-0.5')}</strong></span>
                          <span className="truncate">BM: <strong className="font-mono text-[#042838]">{renderWeight(metrics.totalEcoBM, 'text-[0.75em] ml-0.5')}</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* FAIXA 2 (FULL-WIDTH 12 COLS): TODAS AS 6 MÁQUINAS EM 2 LINHAS LARGAS */}
                    <div className="grid grid-rows-2 gap-2 xl:gap-2.5 flex-1 min-h-0">
                      {/* LINHA A: EXTRUSÃO & RECICLAGEM (CAST 1, CAST 2, EREMA) */}
                      <div className="bg-white/95 border border-[#005A7D]/20 rounded-2xl p-2.5 xl:p-3 flex flex-col justify-between gap-2 min-h-0 shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between border-b border-[#005A7D]/15 pb-1 px-1 shrink-0">
                          <span className="text-xs xl:text-sm font-black uppercase tracking-[0.14em] text-[#005A7D] flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[#005A7D]" />
                            Máquinas · Extrusão &amp; Reciclagem
                          </span>
                          <span className="text-xs xl:text-sm font-mono font-extrabold text-[#2B596E]">
                            Total Extrusão: <strong className="text-[#003E58] text-sm xl:text-base">{renderWeight(metrics.prodMonthTotal, 'text-[0.8em] ml-0.5')}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 min-h-0">
                          {/* CAST 1 */}
                          <div className="bg-[#F6FAFC] border border-[#005A7D]/25 rounded-xl flex flex-col justify-between h-full min-h-0 overflow-hidden">
                            <div className="px-3.5 pt-2.5 flex items-center justify-between gap-2 shrink-0">
                              <span className="text-sm lg:text-base xl:text-lg font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5">
                                <Factory className="w-4 h-4 xl:w-5 xl:h-5 text-[#0077A3] shrink-0" /> Cast 1
                              </span>
                              <span className="text-[11px] xl:text-xs font-black text-[#007399] uppercase tracking-wider truncate">
                                Extrusora · {metrics.cast1ShareGoalPct.toFixed(0)}% ref.
                              </span>
                            </div>
                            <div className="px-3.5 flex-1 min-h-0 flex items-center">
                              <p className="text-3xl lg:text-4xl xl:text-[52px] 2xl:text-[68px] font-black text-[#042838] font-mono tabular-nums leading-none tracking-tight whitespace-nowrap">
                                {renderWeight(metrics.machineMonthMap['Cast 1'] || 0, 'text-[0.42em] font-black text-[#005A7D] ml-1')}
                              </p>
                            </div>
                            <div className="bg-[#E3F1F7] border-t border-[#005A7D]/15 px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                              <span className="text-xs lg:text-sm xl:text-base font-extrabold text-[#0A3A52] leading-none flex items-baseline">
                                Ontem:
                                <strong className="font-mono tabular-nums font-black text-[#042838] text-base lg:text-lg xl:text-xl 2xl:text-2xl ml-1.5 leading-none">
                                  {renderWeight(metrics.machineYesterdayMap['Cast 1'] || 0, 'text-[0.68em] ml-0.5')}
                                </strong>
                              </span>
                              {metrics.cast1Var !== null && (
                                <span className={`font-mono tabular-nums text-sm lg:text-base xl:text-lg font-black px-2.5 py-0.5 rounded leading-none shrink-0 ${
                                  metrics.cast1Var >= 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-rose-100 text-rose-700'
                                }`}>
                                  {metrics.cast1Var >= 0 ? '+' : ''}{metrics.cast1Var.toFixed(1)}%
                                </span>
                              )}
                            </div>
                          </div>

                          {/* CAST 2 */}
                          <div className="bg-[#F6FAFC] border border-[#005A7D]/25 rounded-xl flex flex-col justify-between h-full min-h-0 overflow-hidden">
                            <div className="px-3.5 pt-2.5 flex items-center justify-between gap-2 shrink-0">
                              <span className="text-sm lg:text-base xl:text-lg font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5">
                                <Factory className="w-4 h-4 xl:w-5 xl:h-5 text-[#0086B3] shrink-0" /> Cast 2
                              </span>
                              <span className="text-[11px] xl:text-xs font-black text-[#007399] uppercase tracking-wider truncate">
                                Extrusora · {metrics.cast2ShareGoalPct.toFixed(0)}% ref.
                              </span>
                            </div>
                            <div className="px-3.5 flex-1 min-h-0 flex items-center">
                              <p className="text-3xl lg:text-4xl xl:text-[52px] 2xl:text-[68px] font-black text-[#005A7D] font-mono tabular-nums leading-none tracking-tight whitespace-nowrap">
                                {renderWeight(metrics.machineMonthMap['Cast 2'] || 0, 'text-[0.42em] font-black text-[#007399] ml-1')}
                              </p>
                            </div>
                            <div className="bg-[#E3F1F7] border-t border-[#005A7D]/15 px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                              <span className="text-xs lg:text-sm xl:text-base font-extrabold text-[#0A3A52] leading-none flex items-baseline">
                                Ontem:
                                <strong className="font-mono tabular-nums font-black text-[#042838] text-base lg:text-lg xl:text-xl 2xl:text-2xl ml-1.5 leading-none">
                                  {renderWeight(metrics.machineYesterdayMap['Cast 2'] || 0, 'text-[0.68em] ml-0.5')}
                                </strong>
                              </span>
                              {metrics.cast2Var !== null && (
                                <span className={`font-mono tabular-nums text-sm lg:text-base xl:text-lg font-black px-2.5 py-0.5 rounded leading-none shrink-0 ${
                                  metrics.cast2Var >= 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-rose-100 text-rose-700'
                                }`}>
                                  {metrics.cast2Var >= 0 ? '+' : ''}{metrics.cast2Var.toFixed(1)}%
                                </span>
                              )}
                            </div>
                          </div>

                          {/* EREMA */}
                          <div className="bg-[#F6FAFC] border border-[#005A7D]/25 rounded-xl flex flex-col justify-between h-full min-h-0 overflow-hidden">
                            <div className="px-3.5 pt-2.5 flex items-center justify-between gap-2 shrink-0">
                              <span className="text-sm lg:text-base xl:text-lg font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5">
                                <RefreshCw className="w-4 h-4 xl:w-5 xl:h-5 text-[#6B9F00] shrink-0" /> Erema
                              </span>
                              <span className="text-[11px] xl:text-xs font-black text-[#4B7000] uppercase tracking-wider truncate">
                                Reciclado · {metrics.eremaGoalPercent.toFixed(0)}% meta
                              </span>
                            </div>
                            <div className="px-3.5 flex-1 min-h-0 flex items-center">
                              <p className="text-3xl lg:text-4xl xl:text-[52px] 2xl:text-[68px] font-black text-[#1E6B34] font-mono tabular-nums leading-none tracking-tight whitespace-nowrap">
                                {renderWeight(metrics.eremaMonthTotal, 'text-[0.42em] font-black text-[#4B7000] ml-1')}
                              </p>
                            </div>
                            <div className="bg-[#E8F6EC] border-t border-[#005A7D]/15 px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                              <span className="text-xs lg:text-sm xl:text-base font-extrabold text-[#0A3A52] leading-none flex items-baseline">
                                Ontem:
                                <strong className="font-mono tabular-nums font-black text-[#042838] text-base lg:text-lg xl:text-xl 2xl:text-2xl ml-1.5 leading-none">
                                  {renderWeight(metrics.machineYesterdayMap['Erema'] || 0, 'text-[0.68em] ml-0.5')}
                                </strong>
                              </span>
                              {metrics.eremaVar !== null && (
                                <span className={`font-mono tabular-nums text-sm lg:text-base xl:text-lg font-black px-2.5 py-0.5 rounded leading-none shrink-0 ${
                                  metrics.eremaVar >= 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-rose-100 text-rose-700'
                                }`}>
                                  {metrics.eremaVar >= 0 ? '+' : ''}{metrics.eremaVar.toFixed(1)}%
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* LINHA B: SETOR CORTE DE FITA (LINTECH, GHEZZI, WULTEC) */}
                      <div className="bg-gradient-to-r from-[#EBF5FA] via-[#F4FAFC] to-[#F3FBE3] border border-[#005A7D]/25 rounded-2xl p-2.5 xl:p-3 flex flex-col justify-between gap-2 min-h-0 shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between border-b border-[#005A7D]/15 pb-1 px-1 shrink-0">
                          <span className="text-xs xl:text-sm font-black uppercase tracking-[0.14em] text-[#005A7D] flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-xs bg-[#A8D419] border border-[#005A7D]/40" />
                            Máquinas · Setor Corte de Fita
                          </span>
                          <span className="text-xs xl:text-sm font-mono font-extrabold text-[#2B596E]">
                            Total Fita: <strong className="text-[#003E58] text-sm xl:text-base">{renderM2(metrics.ribbonMonthM2, 'text-[0.8em] ml-0.5')}</strong> · Meta: <strong className="text-[#005A7D] text-sm xl:text-base">{renderM2(metrics.ribbonTotalGoal, 'text-[0.8em] ml-0.5')}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 min-h-0">
                          {([
                            { key: 'Lintech' as const, label: 'Lintech', numColor: 'text-[#005A7D]', varVal: metrics.lintechVar },
                            { key: 'Ghezzi' as const, label: 'Ghezzi', numColor: 'text-[#006C94]', varVal: metrics.ghezziVar },
                            { key: 'Wultec' as const, label: 'Wultec', numColor: 'text-[#003E58]', varVal: metrics.wultecVar },
                          ]).map((m) => (
                            <div
                              key={m.key}
                              className="bg-white border border-[#005A7D]/25 rounded-xl flex flex-col justify-between h-full min-h-0 overflow-hidden"
                            >
                              <div className="px-3.5 pt-2.5 flex items-center justify-between gap-2 shrink-0">
                                <span className="text-sm lg:text-base xl:text-lg font-black text-[#005A7D] uppercase tracking-wide flex items-center gap-1.5">
                                  <Factory className="w-4 h-4 xl:w-5 xl:h-5 text-[#7CB518] shrink-0" /> {m.label}
                                </span>
                                <span className="text-[11px] xl:text-xs font-black text-[#4B7000] uppercase tracking-wider truncate">
                                  {metrics.ribbonMachineRollsMap[m.key] > 0 ? `${metrics.ribbonMachineRollsMap[m.key].toLocaleString('pt-BR')} rolos` : 'Cortadora'} · {metrics.ribbonMachineGoalPercentMap[m.key].toFixed(0)}% meta
                                </span>
                              </div>
                              <div className="px-3.5 flex-1 min-h-0 flex items-center">
                                <p className={`text-3xl lg:text-4xl xl:text-[52px] 2xl:text-[68px] font-black ${m.numColor} font-mono tabular-nums leading-none tracking-tight whitespace-nowrap`}>
                                  {renderM2(metrics.ribbonMachineMonthMap[m.key] || 0, 'text-[0.42em] font-black text-[#007399] ml-1')}
                                </p>
                              </div>
                              <div className="bg-[#F3FBE3] border-t border-[#A8D419]/60 px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                                <span className="text-xs lg:text-sm xl:text-base font-extrabold text-[#003E58] leading-none flex items-baseline">
                                  Ontem:
                                  <strong className="font-mono tabular-nums font-black text-[#042838] text-base lg:text-lg xl:text-xl 2xl:text-2xl ml-1.5 leading-none">
                                    {renderM2(metrics.ribbonMachineYesterdayMap[m.key] || 0, 'text-[0.68em] ml-0.5')}
                                  </strong>
                                </span>
                                {m.varVal !== null ? (
                                  <span className={`font-mono tabular-nums text-sm lg:text-base xl:text-lg font-black px-2.5 py-0.5 rounded leading-none shrink-0 ${
                                    m.varVal >= 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-rose-100 text-rose-700'
                                  }`}>
                                    {m.varVal >= 0 ? '+' : ''}{m.varVal.toFixed(1)}%
                                  </span>
                                ) : (
                                  <span className="font-mono text-xs xl:text-sm text-amber-800 font-black leading-none shrink-0">
                                    NC: {formatNumDot(metrics.ribbonMachineRejectedMap[m.key] || 0, 0, 0)}m²
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* FAIXA 3: LÍDERES DE PRODUTIVIDADE DO MÊS (EXTRUSÃO · RECICLAGEM · CORTE DE FITA) */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 shrink-0">
                      {/* Líder Extrusão */}
                      <div className="bg-white border-2 border-[#005A7D] rounded-xl shadow-xs px-3.5 py-2.5 flex items-center justify-between gap-2.5 relative overflow-hidden">
                        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                          <div className="w-11 h-11 xl:w-12 xl:h-12 bg-gradient-to-br from-[#003E58] to-[#005A7D] rounded-xl flex items-center justify-center text-xl xl:text-2xl shrink-0 border-2 border-[#A8D419] shadow-xs">
                            🥇
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#007399] block leading-none truncate">
                              Líder Extrusão · 1º
                            </span>
                            <h4 className="text-base lg:text-lg xl:text-xl 2xl:text-2xl font-black text-[#042838] truncate leading-tight mt-0.5">
                              {metrics.bestOperator.name}
                            </h4>
                          </div>
                        </div>
                        <div className="relative z-10 text-right shrink-0 pl-2.5 border-l border-[#005A7D]/15">
                          <span className="text-[9px] xl:text-[10px] font-extrabold uppercase text-[#2B596E] block leading-none">Produção Líq.</span>
                          <div className="text-xl lg:text-2xl xl:text-[30px] 2xl:text-[40px] font-mono tabular-nums font-black text-[#005A7D] leading-none mt-1 whitespace-nowrap">
                            {renderWeight(metrics.bestOperator.adjustedTotalNet ?? metrics.bestOperator.totalNet, 'text-[0.45em] font-black text-[#007399] ml-0.5')}
                          </div>
                        </div>
                      </div>

                      {/* Líder de Reciclagem */}
                      <div className="bg-white border-2 border-[#1E6B34] rounded-xl shadow-xs px-3.5 py-2.5 flex items-center justify-between gap-2.5 relative overflow-hidden">
                        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
                          <div className="w-11 h-11 xl:w-12 xl:h-12 bg-gradient-to-br from-[#14532D] to-[#1E6B34] rounded-xl flex items-center justify-center text-xl xl:text-2xl shrink-0 border-2 border-[#A8D419] shadow-xs">
                            ♻️
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#1E6B34] block leading-none truncate">
                              Líder de Reciclagem · 1º
                            </span>
                            <h4 className="text-base lg:text-lg xl:text-xl 2xl:text-2xl font-black text-[#042838] truncate leading-tight mt-0.5">
                              {metrics.bestEremaOperator.name}
                            </h4>
                          </div>
                        </div>
                        <div className="relative z-10 text-right shrink-0 pl-2.5 border-l border-[#1E6B34]/20">
                          <span className="text-[9px] xl:text-[10px] font-extrabold uppercase text-[#4B7000] block leading-none">Produção Líq.</span>
                          <div className="text-xl lg:text-2xl xl:text-[30px] 2xl:text-[40px] font-mono tabular-nums font-black text-[#1E6B34] leading-none mt-1 whitespace-nowrap">
                            {renderWeight(metrics.bestEremaOperator.adjustedTotalNet ?? metrics.bestEremaOperator.totalNet, 'text-[0.45em] font-black text-[#4B7000] ml-0.5')}
                          </div>
                        </div>
                      </div>

                      {/* Líder Corte de Fita */}
                      <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-2 border-[#A8D419] rounded-xl shadow-xs px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-white">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-11 h-11 xl:w-12 xl:h-12 bg-[#A8D419] text-[#003E58] rounded-xl flex items-center justify-center text-xl xl:text-2xl shrink-0 shadow-xs">
                            🏆
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#C5F028] block leading-none truncate">
                              Líder Corte de Fita · 1º
                            </span>
                            <h4 className="text-base lg:text-lg xl:text-xl 2xl:text-2xl font-black text-white truncate leading-tight mt-0.5">
                              {metrics.bestRibbonOperator.name}
                            </h4>
                          </div>
                        </div>
                        <div className="text-right shrink-0 pl-2.5 border-l border-white/20">
                          <span className="text-[9px] xl:text-[10px] font-extrabold uppercase text-[#CBE7F2] block leading-none">
                            {metrics.bestRibbonOperator.rolls > 0 ? `${metrics.bestRibbonOperator.rolls.toLocaleString('pt-BR')} rolos` : 'Produção Mês'}
                          </span>
                          <div className="text-xl lg:text-2xl xl:text-[30px] 2xl:text-[40px] font-mono tabular-nums font-black text-[#C5F028] leading-none mt-1 whitespace-nowrap">
                            {renderM2(metrics.bestRibbonOperator.totalM2, 'text-[0.45em] font-black text-white/90 ml-0.5')}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SLIDE 1: METAS DE PRODUÇÃO POR MÁQUINA & SETOR (CONFORME CONFIGURAÇÕES DO SISTEMA) */}
                {activeSlideId === 1 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2.5 h-full min-h-0 overflow-hidden">
                    {/* Cabeçalho */}
                    <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative">
                      <div className="flex items-center gap-2.5">
                        <span className="w-2 h-7 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
                        <h2 className="text-lg md:text-2xl lg:text-3xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2.5">
                          <Target className="w-6 h-6 md:w-7 md:h-7 text-[#005A7D]" /> Metas de Produção · Todas as Máquinas
                        </h2>
                      </div>
                      <span className="text-xs md:text-sm font-mono font-black text-[#005A7D] uppercase tracking-widest">
                        Mês {dashboardMonth.split('-').reverse().join('/')} · {metrics.remainingDays} dias restantes
                      </span>
                      <div className="absolute bottom-[-2px] left-0 w-44 h-[3px] bg-[#A8D419]" />
                    </div>

                    {/* FAIXA 1: 3 CARDS CONSOLIDADOS DAS METAS OFICIAIS DOS SETORES */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 shrink-0">
                      {/* Setor 1: Extrusão */}
                      <div className="bg-gradient-to-r from-[#003E58] to-[#005A7D] text-white rounded-xl border-b-4 border-[#A8D419] px-4 py-2.5 shadow-xs flex flex-col justify-between gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs xl:text-sm font-black uppercase tracking-wider text-[#C5F028]">
                            Meta Setor Extrusão (Cast 1 + Cast 2)
                          </span>
                          <span className="text-base xl:text-lg font-mono tabular-nums font-black bg-[#A8D419] text-[#003E58] px-2.5 py-0.5 rounded leading-none">
                            {metrics.goalPercent.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-3xl xl:text-4xl font-mono tabular-nums font-black text-white leading-none">
                            {renderWeight(metrics.prodMonthTotal, 'text-[0.48em] text-[#C5F028] ml-0.5')}
                          </span>
                          <span className="text-sm xl:text-base font-mono font-bold text-[#CBE7F2]">
                            de <strong className="text-white font-black">{renderWeight(metrics.currentGoal, 'text-[0.8em] ml-0.5')}</strong>
                          </span>
                        </div>
                        <div className="w-full bg-white/20 h-2.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#A8D419] h-full rounded-full transition-all duration-1000"
                            style={{ width: `${Math.min(100, metrics.goalPercent)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs font-extrabold text-[#D6EFF8] pt-0.5">
                          <span>Falta: <strong className="font-mono text-white">{renderWeight(Math.max(0, metrics.currentGoal - metrics.prodMonthTotal), 'text-[0.8em] ml-0.5')}</strong></span>
                          <span className={metrics.overallLossPercMonth <= metrics.extrusionWasteLimitVal ? 'text-[#C5F028]' : 'text-rose-300'}>
                            Rejeito: <strong className="font-mono">{metrics.overallLossPercMonth.toFixed(1)}%</strong> / Lim. {metrics.extrusionWasteLimitVal.toFixed(1)}%
                          </span>
                        </div>
                      </div>

                      {/* Setor 2: Reciclagem (Erema) */}
                      <div className="bg-gradient-to-r from-[#004F6B] to-[#007399] text-white rounded-xl border-b-4 border-[#A8D419] px-4 py-2.5 shadow-xs flex flex-col justify-between gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs xl:text-sm font-black uppercase tracking-wider text-[#C5F028]">
                            Meta Setor Reciclagem (Erema)
                          </span>
                          <span className="text-base xl:text-lg font-mono tabular-nums font-black bg-[#A8D419] text-[#003E58] px-2.5 py-0.5 rounded leading-none">
                            {metrics.eremaGoalPercent.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-3xl xl:text-4xl font-mono tabular-nums font-black text-white leading-none">
                            {renderWeight(metrics.eremaMonthTotal, 'text-[0.48em] text-[#C5F028] ml-0.5')}
                          </span>
                          <span className="text-sm xl:text-base font-mono font-bold text-[#CBE7F2]">
                            de <strong className="text-white font-black">{renderWeight(metrics.eremaMonthGoal, 'text-[0.8em] ml-0.5')}</strong>
                          </span>
                        </div>
                        <div className="w-full bg-white/20 h-2.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#C5F028] h-full rounded-full transition-all duration-1000"
                            style={{ width: `${Math.min(100, metrics.eremaGoalPercent)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs font-extrabold text-[#D6EFF8] pt-0.5">
                          <span>Falta: <strong className="font-mono text-white">{renderWeight(metrics.eremaRemaining, 'text-[0.8em] ml-0.5')}</strong></span>
                          <span>Turno 12h: <strong className="font-mono text-[#C5F028]">{metrics.eremaStandardGoal12h.toLocaleString('pt-BR')} kg</strong></span>
                        </div>
                      </div>

                      {/* Setor 3: Corte de Fita */}
                      <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#006C94] text-white rounded-xl border-b-4 border-[#A8D419] px-4 py-2.5 shadow-xs flex flex-col justify-between gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs xl:text-sm font-black uppercase tracking-wider text-[#C5F028]">
                            Meta Setor Corte de Fita (Total)
                          </span>
                          <span className="text-base xl:text-lg font-mono tabular-nums font-black bg-[#A8D419] text-[#003E58] px-2.5 py-0.5 rounded leading-none">
                            {metrics.ribbonGoalPercent.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-3xl xl:text-4xl font-mono tabular-nums font-black text-white leading-none">
                            {renderM2(metrics.ribbonMonthM2, 'text-[0.45em] text-[#C5F028] ml-0.5')}
                          </span>
                          <span className="text-sm xl:text-base font-mono font-bold text-[#CBE7F2]">
                            de <strong className="text-white font-black">{renderM2(metrics.ribbonTotalGoal, 'text-[0.8em] ml-0.5')}</strong>
                          </span>
                        </div>
                        <div className="w-full bg-white/20 h-2.5 rounded-full overflow-hidden">
                          <div
                            className="bg-[#A8D419] h-full rounded-full transition-all duration-1000"
                            style={{ width: `${Math.min(100, metrics.ribbonGoalPercent)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs font-extrabold text-[#D6EFF8] pt-0.5">
                          <span>Falta: <strong className="font-mono text-white">{renderM2(metrics.ribbonRemainingM2, 'text-[0.8em] ml-0.5')}</strong></span>
                          <span className="text-[#C5F028] font-mono">{formatJumboUnits(calcJumboUnits(metrics.ribbonTotalGoal))}</span>
                        </div>
                      </div>
                    </div>

                    {/* FAIXA 2: GRADE 2x3 COM AS 6 MÁQUINAS DA PLANTA E ACOMPANHAMENTO DE METAS */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 gap-2.5 flex-1 min-h-0">
                      {/* 1. CAST 1 */}
                      {(() => {
                        const realized = metrics.machineMonthMap['Cast 1'] || 0;
                        const target = metrics.cast1ShareGoal;
                        const pct = metrics.cast1ShareGoalPct;
                        const statusLabel = pct >= 100 ? 'Meta Batida' : pct >= 75 ? 'No Ritmo' : pct >= 50 ? 'Em Evolução' : 'Atenção';
                        const statusColor = pct >= 100 ? 'bg-[#A8D419] text-[#003E58]' : pct >= 75 ? 'bg-[#D9EEF8] text-[#005A7D]' : pct >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-800';
                        return (
                          <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden h-full min-h-0">
                            <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between shrink-0">
                              <div className="flex items-center gap-2">
                                <Factory className="w-4 h-4 text-[#C5F028]" />
                                <span className="text-sm lg:text-base font-black text-white uppercase tracking-wider">Cast 1</span>
                                <span className="text-[10px] font-bold text-[#CBE7F2] uppercase">· Cap. 1.200 kg/h</span>
                              </div>
                              <span className="text-base lg:text-lg font-mono tabular-nums font-black text-[#C5F028] leading-none">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="px-4 py-2 flex-1 flex flex-col justify-center gap-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-3xl lg:text-4xl xl:text-[44px] font-black text-[#042838] font-mono tabular-nums leading-none">
                                  {renderWeight(realized, 'text-[0.45em] font-black text-[#005A7D] ml-0.5')}
                                </span>
                                <span className={`text-xs font-black uppercase px-2 py-0.5 rounded ${statusColor}`}>
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="w-full bg-[#DCEBF2] h-3.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-gradient-to-r from-[#005A7D] to-[#A8D419] h-full rounded-full transition-all duration-1000"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#2B596E]">
                                <span>Ref. Meta (46%): <strong className="font-mono text-[#003E58]">{renderWeight(target, 'text-[0.8em] ml-0.5')}</strong></span>
                                <span>Falta: <strong className="font-mono text-rose-700">{renderWeight(metrics.cast1Remaining, 'text-[0.8em] ml-0.5')}</strong></span>
                              </div>
                            </div>
                            <div className="bg-[#E7F3F8] border-t border-[#005A7D]/15 px-4 py-1.5 flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#003E58] shrink-0">
                              <span>Ontem: <strong className="font-mono text-base font-black">{renderWeight(metrics.machineYesterdayMap['Cast 1'] || 0, 'text-[0.75em] ml-0.5')}</strong></span>
                              <span>Nec./dia: <strong className="font-mono text-base font-black text-amber-700">{renderWeight(metrics.cast1DailyReq, 'text-[0.75em] ml-0.5')}</strong></span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 2. CAST 2 */}
                      {(() => {
                        const realized = metrics.machineMonthMap['Cast 2'] || 0;
                        const target = metrics.cast2ShareGoal;
                        const pct = metrics.cast2ShareGoalPct;
                        const statusLabel = pct >= 100 ? 'Meta Batida' : pct >= 75 ? 'No Ritmo' : pct >= 50 ? 'Em Evolução' : 'Atenção';
                        const statusColor = pct >= 100 ? 'bg-[#A8D419] text-[#003E58]' : pct >= 75 ? 'bg-[#D9EEF8] text-[#005A7D]' : pct >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-800';
                        return (
                          <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden h-full min-h-0">
                            <div className="bg-[#007399] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between shrink-0">
                              <div className="flex items-center gap-2">
                                <Factory className="w-4 h-4 text-[#C5F028]" />
                                <span className="text-sm lg:text-base font-black text-white uppercase tracking-wider">Cast 2</span>
                                <span className="text-[10px] font-bold text-[#CBE7F2] uppercase">· Cap. 1.400 kg/h</span>
                              </div>
                              <span className="text-base lg:text-lg font-mono tabular-nums font-black text-[#C5F028] leading-none">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="px-4 py-2 flex-1 flex flex-col justify-center gap-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-3xl lg:text-4xl xl:text-[44px] font-black text-[#005A7D] font-mono tabular-nums leading-none">
                                  {renderWeight(realized, 'text-[0.45em] font-black text-[#007399] ml-0.5')}
                                </span>
                                <span className={`text-xs font-black uppercase px-2 py-0.5 rounded ${statusColor}`}>
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="w-full bg-[#DCEBF2] h-3.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-gradient-to-r from-[#007399] to-[#A8D419] h-full rounded-full transition-all duration-1000"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#2B596E]">
                                <span>Ref. Meta (54%): <strong className="font-mono text-[#003E58]">{renderWeight(target, 'text-[0.8em] ml-0.5')}</strong></span>
                                <span>Falta: <strong className="font-mono text-rose-700">{renderWeight(metrics.cast2Remaining, 'text-[0.8em] ml-0.5')}</strong></span>
                              </div>
                            </div>
                            <div className="bg-[#E7F3F8] border-t border-[#005A7D]/15 px-4 py-1.5 flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#003E58] shrink-0">
                              <span>Ontem: <strong className="font-mono text-base font-black">{renderWeight(metrics.machineYesterdayMap['Cast 2'] || 0, 'text-[0.75em] ml-0.5')}</strong></span>
                              <span>Nec./dia: <strong className="font-mono text-base font-black text-amber-700">{renderWeight(metrics.cast2DailyReq, 'text-[0.75em] ml-0.5')}</strong></span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 3. EREMA (RECICLAGEM) */}
                      {(() => {
                        const realized = metrics.eremaMonthTotal;
                        const target = metrics.eremaMonthGoal;
                        const pct = metrics.eremaGoalPercent;
                        const statusLabel = pct >= 100 ? 'Meta Batida' : pct >= 75 ? 'No Ritmo' : pct >= 50 ? 'Em Evolução' : 'Atenção';
                        const statusColor = pct >= 100 ? 'bg-[#A8D419] text-[#003E58]' : pct >= 75 ? 'bg-emerald-100 text-emerald-800' : pct >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-800';
                        return (
                          <div className="bg-white border-2 border-[#A8D419] rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden h-full min-h-0">
                            <div className="bg-[#004A68] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between shrink-0">
                              <div className="flex items-center gap-2">
                                <RefreshCw className="w-4 h-4 text-[#C5F028]" />
                                <span className="text-sm lg:text-base font-black text-white uppercase tracking-wider">Erema</span>
                                <span className="text-[10px] font-bold text-[#C5F028] uppercase">· Reciclagem</span>
                              </div>
                              <span className="text-base lg:text-lg font-mono tabular-nums font-black text-[#C5F028] leading-none">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="px-4 py-2 flex-1 flex flex-col justify-center gap-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-3xl lg:text-4xl xl:text-[44px] font-black text-[#1E6B34] font-mono tabular-nums leading-none">
                                  {renderWeight(realized, 'text-[0.45em] font-black text-[#4B7000] ml-0.5')}
                                </span>
                                <span className={`text-xs font-black uppercase px-2 py-0.5 rounded ${statusColor}`}>
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="w-full bg-[#DCEBF2] h-3.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-gradient-to-r from-[#1E6B34] to-[#A8D419] h-full rounded-full transition-all duration-1000"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#2B596E]">
                                <span>Meta Oficial: <strong className="font-mono text-[#003E58]">{renderWeight(target, 'text-[0.8em] ml-0.5')}</strong></span>
                                <span>Falta: <strong className="font-mono text-rose-700">{renderWeight(metrics.eremaRemaining, 'text-[0.8em] ml-0.5')}</strong></span>
                              </div>
                            </div>
                            <div className="bg-[#E8F6EC] border-t border-[#005A7D]/15 px-4 py-1.5 flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#003E58] shrink-0">
                              <span>Ontem: <strong className="font-mono text-base font-black">{renderWeight(metrics.machineYesterdayMap['Erema'] || 0, 'text-[0.75em] ml-0.5')}</strong></span>
                              <span>Turno 12h: <strong className="font-mono text-base font-black text-[#1E6B34]">{metrics.eremaStandardGoal12h.toLocaleString('pt-BR')} kg</strong></span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 4, 5, 6: CORTE DE FITA — LINTECH, GHEZZI, WULTEC (METAS OFICIAIS DO SISTEMA) */}
                      {([
                        { key: 'Lintech' as const, label: 'Lintech', headerBg: 'bg-[#003E58]' },
                        { key: 'Ghezzi' as const, label: 'Ghezzi', headerBg: 'bg-[#005A7D]' },
                        { key: 'Wultec' as const, label: 'Wultec', headerBg: 'bg-[#006C94]' },
                      ]).map((m) => {
                        const realized = metrics.ribbonMachineMonthMap[m.key] || 0;
                        const target = metrics.ribbonMachineGoalMap[m.key];
                        const pct = metrics.ribbonMachineGoalPercentMap[m.key];
                        const rem = metrics.ribbonMachineRemainingMap[m.key];
                        const dailyReq = metrics.ribbonMachineDailyReqMap[m.key];
                        const yest = metrics.ribbonMachineYesterdayMap[m.key] || 0;
                        const statusLabel = pct >= 100 ? 'Meta Batida' : pct >= 75 ? 'No Ritmo' : pct >= 50 ? 'Em Evolução' : 'Atenção';
                        const statusColor = pct >= 100 ? 'bg-[#A8D419] text-[#003E58]' : pct >= 75 ? 'bg-[#D9EEF8] text-[#005A7D]' : pct >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-800';

                        return (
                          <div
                            key={m.key}
                            className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden h-full min-h-0"
                          >
                            <div className={`${m.headerBg} border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between shrink-0`}>
                              <div className="flex items-center gap-2">
                                <Factory className="w-4 h-4 text-[#C5F028]" />
                                <span className="text-sm lg:text-base font-black text-white uppercase tracking-wider">{m.label}</span>
                                <span className="text-[10px] font-bold text-[#CBE7F2] uppercase">· {formatJumboUnits(calcJumboUnits(target))}</span>
                              </div>
                              <span className="text-base lg:text-lg font-mono tabular-nums font-black text-[#C5F028] leading-none">
                                {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="px-4 py-2 flex-1 flex flex-col justify-center gap-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-3xl lg:text-4xl xl:text-[42px] font-black text-[#003E58] font-mono tabular-nums leading-none">
                                  {renderM2(realized, 'text-[0.42em] font-black text-[#007399] ml-0.5')}
                                </span>
                                <span className={`text-xs font-black uppercase px-2 py-0.5 rounded ${statusColor}`}>
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="w-full bg-[#DCEBF2] h-3.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-gradient-to-r from-[#005A7D] via-[#0086B3] to-[#A8D419] h-full rounded-full transition-all duration-1000"
                                  style={{ width: `${Math.min(100, pct)}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#2B596E]">
                                <span>Meta: <strong className="font-mono text-[#003E58]">{renderM2(target, 'text-[0.8em] ml-0.5')}</strong></span>
                                <span>Falta: <strong className="font-mono text-rose-700">{renderM2(rem, 'text-[0.8em] ml-0.5')}</strong></span>
                              </div>
                            </div>
                            <div className="bg-[#F3FBE3] border-t border-[#A8D419]/60 px-4 py-1.5 flex items-center justify-between text-xs xl:text-sm font-extrabold text-[#003E58] shrink-0">
                              <span>Ontem: <strong className="font-mono text-base font-black">{renderM2(yest, 'text-[0.75em] ml-0.5')}</strong></span>
                              <span>Nec./dia: <strong className="font-mono text-base font-black text-amber-800">{renderM2(dailyReq, 'text-[0.75em] ml-0.5')}</strong></span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SLIDE 2: DISPONIBILIDADE POR MÁQUINA (%) — VISÃO GERAL DA PLANTA (TELA CHEIA TV) */}
                {activeSlideId === 2 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2 h-full min-h-0 overflow-y-auto lg:overflow-hidden">
                    {/* Cabeçalho */}
                    <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1 shrink-0 relative">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-1.5 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
                        <h2 className="text-base sm:text-xl md:text-2xl lg:text-2xl xl:text-3xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2 truncate">
                          <Gauge className="w-5 h-5 md:w-6 md:h-6 text-[#005A7D] shrink-0" />
                          <span className="truncate">Disponibilidade por Máquina (%) — Visão Geral da Planta</span>
                        </h2>
                      </div>
                      <span className="text-xs md:text-sm font-mono tabular-nums font-black text-[#005A7D] uppercase tracking-widest whitespace-nowrap shrink-0 ml-2">
                        Mês {dashboardMonth.split('-').reverse().join('/')} · Meta ≥ 90%
                      </span>
                      <div className="absolute bottom-[-2px] left-0 w-48 h-[3px] bg-[#A8D419]" />
                    </div>

                    {/* FAIXA 1: RESUMO CONSOLIDADO DA PLANTA (4 INDICADORES) */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
                      {/* 1. Disponibilidade Geral da Planta */}
                      {(() => {
                        const s = plantAvailability.plantSummary;
                        const statusLabel = !s.hasData ? 'Sem dados' : s.availabilityPct >= 90 ? 'Alta' : s.availabilityPct >= 80 ? 'Atenção' : 'Crítica';
                        const statusBadge = !s.hasData
                          ? 'bg-white/20 text-white'
                          : s.availabilityPct >= 90
                          ? 'bg-[#A8D419] text-[#003E58]'
                          : s.availabilityPct >= 80
                          ? 'bg-amber-400 text-[#003E58]'
                          : 'bg-rose-500 text-white';
                        return (
                          <div className="bg-gradient-to-r from-[#003E58] to-[#005A7D] text-white rounded-xl border-b-[3px] border-[#A8D419] px-3.5 py-2 shadow-xs flex flex-col justify-between gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] xl:text-xs font-black uppercase tracking-wider text-[#C5F028] truncate">
                                Disponibilidade Geral
                              </span>
                              <span className={`text-[10px] xl:text-xs font-black uppercase px-2 py-0.5 rounded shrink-0 ${statusBadge}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 tabular-nums">
                              <span className="text-2xl xl:text-3xl 2xl:text-4xl font-mono font-black text-white leading-none">
                                {s.hasData ? `${s.availabilityPct.toFixed(1).replace('.', ',')}%` : '—'}
                              </span>
                              <span className="text-[11px] xl:text-xs font-mono font-bold text-[#CBE7F2] whitespace-nowrap">
                                {formatAvailabilityHoursDecimal(s.totalOperatingMin)} / {formatAvailabilityHoursDecimal(s.totalPlannedMin)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#D6EFF8] pt-1 border-t border-white/15 tabular-nums">
                              <span>Disp. s/ Manut.:</span>
                              <strong className="font-mono text-xs xl:text-sm text-[#C5F028]">
                                {s.hasData ? `${s.maintAvailabilityPct.toFixed(1).replace('.', ',')}%` : '—'}
                              </strong>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 2. Tempo Parado Manutenção */}
                      {(() => {
                        const s = plantAvailability.plantSummary;
                        return (
                          <div className="bg-gradient-to-r from-[#004A68] to-[#00668A] text-white rounded-xl border-b-[3px] border-amber-400 px-3.5 py-2 shadow-xs flex flex-col justify-between gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] xl:text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5 truncate">
                                <Wrench className="w-3.5 h-3.5 shrink-0" /> Parada Manutenção
                              </span>
                              <span className="text-[10px] xl:text-xs font-mono tabular-nums font-black bg-amber-400/20 text-amber-200 px-2 py-0.5 rounded shrink-0">
                                {s.maintSharePct.toFixed(1).replace('.', ',')}%
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 tabular-nums">
                              <span className="text-2xl xl:text-3xl 2xl:text-4xl font-mono font-black text-white leading-none">
                                {formatAvailabilityMinutesShort(s.totalManutMin)}
                              </span>
                              <span className="text-[11px] xl:text-xs font-mono font-bold text-[#CBE7F2] whitespace-nowrap">
                                {s.totalMaintEvents} eventos
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#D6EFF8] pt-1 border-t border-white/15 tabular-nums">
                              <span>Total Geral Parado:</span>
                              <strong className="font-mono text-xs xl:text-sm text-white">
                                {formatAvailabilityMinutesShort(s.totalStoppedMin)}
                              </strong>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 3. Confiabilidade (MTTR / MTBF) */}
                      {(() => {
                        const s = plantAvailability.plantSummary;
                        return (
                          <div className="bg-gradient-to-r from-[#004F6B] to-[#007399] text-white rounded-xl border-b-[3px] border-[#A8D419] px-3.5 py-2 shadow-xs flex flex-col justify-between gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] xl:text-xs font-black uppercase tracking-wider text-[#C5F028] truncate">
                                Confiabilidade
                              </span>
                              <span className="text-[10px] font-mono font-bold text-[#CBE7F2] uppercase whitespace-nowrap shrink-0">
                                MTTR · MTBF
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 tabular-nums">
                              <div className="flex items-baseline gap-1">
                                <span className="text-2xl xl:text-3xl font-mono font-black text-white leading-none">
                                  {s.mttrMinutes}m
                                </span>
                                <span className="text-[10px] font-black text-[#CBE7F2] uppercase">MTTR</span>
                              </div>
                              <span className="text-white/25 font-light">|</span>
                              <div className="flex items-baseline gap-1">
                                <span className="text-2xl xl:text-3xl font-mono font-black text-[#C5F028] leading-none">
                                  {s.mtbfHours.toFixed(1).replace('.', ',')}h
                                </span>
                                <span className="text-[10px] font-black text-[#CBE7F2] uppercase">MTBF</span>
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#D6EFF8] pt-1 border-t border-white/15 tabular-nums">
                              <span>Proc.: <strong className="font-mono text-white">{formatAvailabilityMinutesShort(s.totalProcMin)}</strong></span>
                              <span>Outros: <strong className="font-mono text-white">{formatAvailabilityMinutesShort(s.totalOutrosMin)}</strong></span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 4. OEE Consolidado da Planta */}
                      {(() => {
                        const s = plantAvailability.plantSummary;
                        return (
                          <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#006C94] text-white rounded-xl border-b-[3px] border-[#C5F028] px-3.5 py-2 shadow-xs flex flex-col justify-between gap-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] xl:text-xs font-black uppercase tracking-wider text-[#C5F028] truncate">
                                OEE Consolidado
                              </span>
                              <span className="text-[10px] xl:text-xs font-mono font-black text-[#CBE7F2] whitespace-nowrap shrink-0">
                                {s.activeMachinesCount}/6 máq. ativas
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2 tabular-nums">
                              <span className="text-2xl xl:text-3xl 2xl:text-4xl font-mono font-black text-white leading-none">
                                {s.hasData ? `${s.weightedOee.toFixed(1).replace('.', ',')}%` : '—'}
                              </span>
                              <span className="text-[11px] xl:text-xs font-mono font-bold text-[#C5F028] whitespace-nowrap">
                                Perf: {s.weightedPerf.toFixed(1).replace('.', ',')}%
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#D6EFF8] pt-1 border-t border-white/15 tabular-nums">
                              <span>Disp: <strong className="font-mono text-white">{s.availabilityPct.toFixed(1).replace('.', ',')}%</strong></span>
                              <span>Qual: <strong className="font-mono text-white">{s.weightedQual.toFixed(1).replace('.', ',')}%</strong></span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* FAIXA 2: GRADE 2x3 EM TELA CHEIA — TODAS AS 6 MÁQUINAS DA PLANTA */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 lg:grid-rows-2 gap-2.5 flex-1 min-h-0">
                      {plantAvailability.machineMetrics.map((m) => {
                        const statusLabel = !m.hasData
                          ? 'Sem dados'
                          : m.availabilityPct >= 90
                          ? 'Alta'
                          : m.availabilityPct >= 80
                          ? 'Atenção'
                          : 'Crítica';

                        const statusClass = !m.hasData
                          ? 'bg-slate-200 text-slate-700'
                          : m.availabilityPct >= 90
                          ? 'bg-[#A8D419] text-[#003E58]'
                          : m.availabilityPct >= 80
                          ? 'bg-amber-400 text-[#003E58]'
                          : 'bg-rose-500 text-white';

                        const barColor = !m.hasData
                          ? 'bg-slate-300'
                          : m.availabilityPct >= 90
                          ? 'bg-gradient-to-r from-[#16A34A] to-[#A8D419]'
                          : m.availabilityPct >= 80
                          ? 'bg-gradient-to-r from-amber-500 to-amber-400'
                          : 'bg-gradient-to-r from-rose-600 to-rose-500';

                        const headerBg =
                          m.sector === 'Extrusão'
                            ? m.machine === 'Cast 1'
                              ? 'bg-[#003E58]'
                              : 'bg-[#005A7D]'
                            : m.sector === 'Reciclagem'
                            ? 'bg-[#004A68]'
                            : 'bg-[#006C94]';

                        const footerBg =
                          m.sector === 'Corte de Fita'
                            ? 'bg-[#F3FBE3] border-[#A8D419]/60'
                            : m.sector === 'Reciclagem'
                            ? 'bg-[#E8F6EC] border-[#005A7D]/15'
                            : 'bg-[#E7F3F8] border-[#005A7D]/15';

                        const valueColor = !m.hasData
                          ? 'text-slate-400'
                          : m.availabilityPct >= 90
                          ? 'text-[#042838]'
                          : m.availabilityPct >= 80
                          ? 'text-amber-700'
                          : 'text-rose-700';

                        return (
                          <div
                            key={m.machine}
                            className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden h-full min-h-[176px] lg:min-h-0"
                          >
                            {/* Cabeçalho da Máquina */}
                            <div className={`${headerBg} border-b-2 border-[#A8D419] px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0`}>
                              <div className="flex items-center gap-2 min-w-0">
                                {m.sector === 'Reciclagem' ? (
                                  <RefreshCw className="w-3.5 h-3.5 text-[#C5F028] shrink-0" />
                                ) : (
                                  <Factory className="w-3.5 h-3.5 text-[#C5F028] shrink-0" />
                                )}
                                <span className="text-sm lg:text-base font-black text-white uppercase tracking-wider truncate">
                                  {m.machine}
                                </span>
                                <span className="text-[11px] font-bold text-[#CBE7F2] uppercase whitespace-nowrap">
                                  · {m.sector === 'Corte de Fita' ? 'Fita' : m.sector}
                                </span>
                              </div>
                              <span className={`text-[11px] font-black uppercase px-2 py-0.5 rounded shrink-0 ${statusClass}`}>
                                {statusLabel}
                              </span>
                            </div>

                            {/* Corpo Principal Organizado e Sem Cortes */}
                            <div className="px-3.5 py-2 2xl:py-3 flex-1 flex flex-col justify-between gap-1.5 2xl:gap-2.5 min-h-0">
                              {/* Linha Principal: Disponibilidade à esquerda + OEE alinhado à direita */}
                              <div className="flex items-center justify-between gap-3 shrink-0">
                                <div className="min-w-0">
                                  <div className="text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider text-[#2B596E] leading-none mb-0.5">
                                    Disponibilidade
                                  </div>
                                  <div className={`text-[30px] lg:text-[34px] xl:text-[42px] 2xl:text-[50px] font-black font-mono tabular-nums leading-none tracking-tight ${valueColor}`}>
                                    {m.hasData ? `${m.availabilityPct.toFixed(1).replace('.', ',')}%` : '—'}
                                  </div>
                                </div>
                                <div className="text-right shrink-0 border-l border-[#005A7D]/15 pl-3">
                                  <div className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#2B596E] leading-none mb-0.5">
                                    OEE
                                  </div>
                                  <div className="text-xl lg:text-2xl xl:text-[26px] 2xl:text-3xl font-mono tabular-nums font-black text-[#005A7D] leading-none">
                                    {m.hasData ? `${m.oeePct.toFixed(1).replace('.', ',')}%` : '—'}
                                  </div>
                                </div>
                              </div>

                              {/* Barra de Progresso com Marca de Meta 90% (shrink-0 evita colapso vertical) */}
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="relative flex-1 bg-[#DCEBF2] h-2.5 2xl:h-3 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-1000 ${barColor}`}
                                    style={{ width: `${m.hasData ? Math.min(100, m.availabilityPct) : 0}%` }}
                                  />
                                  <div
                                    className="absolute top-0 bottom-0 w-0.5 bg-[#003E58]/70"
                                    style={{ left: '90%' }}
                                    title="Meta 90%"
                                  />
                                </div>
                                <span className="text-[10px] font-mono tabular-nums font-bold text-[#2B596E] whitespace-nowrap shrink-0">
                                  Meta 90%
                                </span>
                              </div>

                              {/* 3 Indicadores Secundários em Faixa Única com Divisores */}
                              <div className="grid grid-cols-3 divide-x divide-[#005A7D]/12 bg-[#F6FAFC] rounded-lg py-1 px-1 shrink-0 tabular-nums">
                                <div className="min-w-0 px-1.5">
                                  <div className="text-[10px] xl:text-[11px] font-bold text-[#2B596E] truncate leading-tight">
                                    Disp. c/ Manut.
                                  </div>
                                  <div className="text-xs lg:text-sm xl:text-base 2xl:text-lg font-mono font-black text-[#003E58] leading-tight">
                                    {m.hasData ? `${m.maintAvailabilityPct.toFixed(1).replace('.', ',')}%` : '—'}
                                  </div>
                                </div>
                                <div className="min-w-0 px-1.5 text-center">
                                  <div className="text-[10px] xl:text-[11px] font-bold text-[#2B596E] truncate leading-tight">
                                    Parada Manut.
                                  </div>
                                  <div className="text-xs lg:text-sm xl:text-base 2xl:text-lg font-mono font-black text-orange-700 leading-tight">
                                    {formatAvailabilityMinutesShort(m.manutMin)}
                                  </div>
                                </div>
                                <div className="min-w-0 px-1.5 text-right">
                                  <div className="text-[10px] xl:text-[11px] font-bold text-[#2B596E] truncate leading-tight">
                                    Parada Total
                                  </div>
                                  <div className="text-xs lg:text-sm xl:text-base 2xl:text-lg font-mono font-black text-[#003E58] leading-tight">
                                    {formatAvailabilityMinutesShort(m.totalStoppedMin)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Rodapé Operacional */}
                            <div className={`${footerBg} border-t px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#003E58] shrink-0 tabular-nums gap-2`}>
                              <span className="truncate">
                                Operando:{' '}
                                <strong className="font-mono font-black">
                                  {m.hasData ? `${m.operatingHours.toFixed(1).replace('.', ',')}h / ${m.plannedHours.toFixed(1).replace('.', ',')}h` : '—'}
                                </strong>
                              </span>
                              <span className="whitespace-nowrap shrink-0">
                                MTBF:{' '}
                                <strong className="font-mono font-black text-[#005A7D]">
                                  {m.hasData ? `${m.mtbfHours.toFixed(1).replace('.', ',')}h` : '—'}
                                </strong>
                                <span className="mx-1.5 opacity-40">·</span>
                                MTTR:{' '}
                                <strong className="font-mono font-black text-amber-800">
                                  {m.hasData ? `${m.mttrMinutes}m` : '—'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SLIDE 3: SETOR CORTE DE FITA — PRODUÇÃO, MÁQUINAS & OPERADORES */}
                {activeSlideId === 3 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2.5 h-full min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative">
                      <div className="flex items-center gap-2.5">
                        <span className="w-1.5 h-6 bg-[#A8D419] rounded-xs shrink-0" />
                        <h2 className="text-base sm:text-xl md:text-2xl lg:text-3xl font-black text-[#005A7D] uppercase tracking-tight leading-none flex items-center gap-2">
                          <Factory className="w-6 h-6 text-[#0077A3]" /> Setor Corte de Fita · Lintech, Ghezzi &amp; Wultec
                        </h2>
                      </div>
                      <span className="hidden sm:inline-block text-xs font-mono font-black text-[#005A7D] uppercase tracking-widest">
                        Produção Diária (m²) &amp; Qualidade
                      </span>
                      <div className="absolute bottom-[-2px] left-0 w-36 h-[2px] bg-[#A8D419]" />
                    </div>

                    {/* Top 4 Ribbon KPIs */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
                      <div className="bg-gradient-to-r from-[#004A68] to-[#006C94] text-white rounded-xl p-3 border-b-4 border-b-[#A8D419] shadow-xs">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#C5F028] block">Acumulado Mês (Fita)</span>
                        <div className="text-3xl xl:text-4xl font-mono tabular-nums font-black leading-none mt-1">
                          {renderM2(metrics.ribbonMonthM2, 'text-[0.45em] text-[#C5F028] ml-1')}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#CBE7F2] font-bold mt-2 pt-1 border-t border-white/15">
                          <span>Ontem: <strong className="text-white font-mono">{renderM2(metrics.ribbonYesterdayM2, 'text-[0.8em] ml-0.5')}</strong></span>
                          <span>Hoje: <strong className="text-[#C5F028] font-mono">{renderM2(metrics.ribbonTodayM2, 'text-[0.8em] ml-0.5')}</strong></span>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl p-3 border border-[#005A7D]/20 border-t-4 border-t-[#0077A3] shadow-xs">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#005A7D] block">Projeção Mês (Fita)</span>
                        <div className="text-3xl xl:text-4xl font-mono tabular-nums font-black text-[#005A7D] leading-none mt-1">
                          {renderM2(metrics.ribbonProjectedMonthM2)}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#2B596E] font-bold mt-2 pt-1 border-t border-[#005A7D]/10">
                          <span>Média/Dia: <strong className="text-[#042838] font-mono">{renderM2(metrics.ribbonAvgDailyM2, 'text-[0.8em] ml-0.5')}</strong></span>
                          {metrics.ribbonVar !== null && (
                            <span className={`font-mono font-black ${metrics.ribbonVar >= 0 ? 'text-[#5C8F00]' : 'text-rose-600'}`}>
                              {metrics.ribbonVar >= 0 ? '+' : ''}{metrics.ribbonVar.toFixed(1)}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="bg-white rounded-xl p-3 border border-[#005A7D]/20 border-t-4 border-t-amber-500 shadow-xs">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#005A7D] block">Não Conforme &amp; Lixo</span>
                        <div className="text-3xl xl:text-4xl font-mono tabular-nums font-black text-amber-600 leading-none mt-1 flex items-baseline gap-2">
                          <span>{renderM2(metrics.ribbonMonthRejectedM2)}</span>
                          <span className="text-sm font-black text-rose-600">({metrics.ribbonRejectPerc.toFixed(1)}%)</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#2B596E] font-bold mt-2 pt-1 border-t border-[#005A7D]/10">
                          <span>Lixo: <strong className="text-rose-700 font-mono">{renderWeight(metrics.ribbonMonthWasteKg, 'text-[0.8em] ml-0.5')}</strong></span>
                          <span>Jumbo: <strong className="text-[#042838] font-mono">{renderM2(metrics.ribbonMonthJumboM2, 'text-[0.8em] ml-0.5')}</strong></span>
                        </div>
                      </div>

                      <div className="bg-white rounded-xl p-3 border border-[#005A7D]/20 border-t-4 border-t-[#A8D419] shadow-xs">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#005A7D] block">Rolos &amp; Paradas Fita</span>
                        <div className="text-3xl xl:text-4xl font-mono tabular-nums font-black text-[#042838] leading-none mt-1">
                          {metrics.ribbonMonthRolls.toLocaleString('pt-BR')} <span className="text-sm font-black text-[#0077A3]">rolos</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#2B596E] font-bold mt-2 pt-1 border-t border-[#005A7D]/10">
                          <span>Paradas: <strong className="text-rose-700 font-mono">{metrics.ribbonTotalParadasMin} min</strong></span>
                          <span className="font-mono font-black text-[#005A7D]">{metrics.ribbonTotalParadasHoras} h</span>
                        </div>
                      </div>
                    </div>

                    {/* Middle + Bottom Split: Left = Daily Chart by Machine (8 cols) | Right = Top Ribbon Operators + Per Machine (4 cols) */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-0">
                      {/* Daily Chart by Machine */}
                      <div className="lg:col-span-8 bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden min-h-0">
                        <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-4 py-2 flex items-center justify-between shrink-0 flex-wrap gap-2">
                          <h3 className="text-xs md:text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-[#C5F028]" /> Produção Diária por Cortadora (m²)
                          </h3>
                          <div className="flex items-center gap-4 text-xs font-extrabold text-white">
                            <span className="flex items-center gap-1.5">
                              <span className="w-3 h-3 rounded-xs bg-[#005A7D] border border-white/60"></span> Lintech
                            </span>
                            <span className="flex items-center gap-1.5 text-sky-200">
                              <span className="w-3 h-3 rounded-xs bg-[#0096C7]"></span> Ghezzi
                            </span>
                            <span className="flex items-center gap-1.5 text-[#C5F028]">
                              <span className="w-3 h-3 rounded-xs bg-[#A8D419]"></span> Wultec
                            </span>
                          </div>
                        </div>

                        <div className="w-full flex-1 min-h-0 p-2 md:p-3">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={metrics.ribbonDailyChartData} margin={{ top: 18, right: 16, left: 4, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#D5E5EE" vertical={false} />
                              <XAxis dataKey="day" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 12, fontWeight: 800 }} />
                              <YAxis stroke="#005A7D" tick={{ fill: '#005A7D', fontSize: 12, fontWeight: 700 }} tickFormatter={(val: number) => `${formatNumDot(val, 0, 0)}`} />
                              <Tooltip
                                contentStyle={{ backgroundColor: '#ffffff', borderColor: '#005A7D', borderRadius: '0.75rem', fontSize: '13px', fontWeight: 'bold' }}
                                formatter={(value: number, name: string) => [`${formatNumDot(value, 0, 0)} m²`, name]}
                              />
                              <Bar dataKey="lintech" name="Lintech" fill="#005A7D" stackId="fita" />
                              <Bar dataKey="ghezzi" name="Ghezzi" fill="#0096C7" stackId="fita" />
                              <Bar dataKey="wultec" name="Wultec" fill="#A8D419" stackId="fita" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* Right Panel: Machine Totals + Top Operators Fita */}
                      <div className="lg:col-span-4 flex flex-col gap-2.5 min-h-0 overflow-hidden">
                        {/* 3 Cortadoras Resumo */}
                        <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs overflow-hidden shrink-0">
                          <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-3.5 py-1.5">
                            <h4 className="text-[11px] font-black text-white uppercase tracking-wider">Desempenho por Cortadora</h4>
                          </div>
                          <div className="divide-y divide-[#005A7D]/12">
                            {(['Lintech', 'Ghezzi', 'Wultec'] as const).map((mName) => {
                              const total = metrics.ribbonMachineMonthMap[mName] || 0;
                              const share = metrics.ribbonMonthM2 > 0 ? (total / metrics.ribbonMonthM2) * 100 : 0;
                              return (
                                <div key={mName} className="px-3.5 py-2 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <span className="text-xs font-black text-[#005A7D] uppercase block">{mName}</span>
                                    <span className="text-[10px] font-bold text-[#2B596E]">
                                      {share.toFixed(0)}% do setor · NC: {formatNumDot(metrics.ribbonMachineRejectedMap[mName] || 0, 0, 0)} m²
                                    </span>
                                  </div>
                                  <span className="text-lg xl:text-xl font-mono tabular-nums font-black text-[#042838] shrink-0">
                                    {renderM2(total, 'text-[0.65em] text-[#0077A3] ml-0.5')}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Ranking Operadores da Fita */}
                        <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs overflow-hidden flex-1 flex flex-col min-h-0">
                          <div className="bg-[#004A68] border-b-2 border-[#A8D419] px-3.5 py-1.5 shrink-0 flex items-center justify-between">
                            <h4 className="text-[11px] font-black text-[#C5F028] uppercase tracking-wider flex items-center gap-1.5">
                              <Trophy className="w-3.5 h-3.5" /> Ranking Operadores Fita
                            </h4>
                            <span className="text-[10px] font-mono text-white/80">Top 4</span>
                          </div>
                          <div className="divide-y divide-[#005A7D]/12 flex-1 overflow-hidden flex flex-col justify-center">
                            {metrics.topRibbonOperators.length === 0 ? (
                              <div className="p-4 text-center text-xs font-bold text-[#2B596E]">
                                Sem lançamentos de Corte de Fita no mês
                              </div>
                            ) : (
                              metrics.topRibbonOperators.slice(0, 4).map((op, i) => (
                                <div key={op.name} className="px-3.5 py-2 flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className={`w-6 h-6 rounded-md text-xs font-black flex items-center justify-center shrink-0 ${
                                      i === 0 ? 'bg-[#A8D419] text-[#00334A]' : 'bg-[#E7F3F8] text-[#005A7D]'
                                    }`}>
                                      {i === 0 ? '🥇' : `#${i + 1}`}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-xs font-black text-[#042838] truncate">{op.name}</p>
                                      <p className="text-[10px] font-bold text-[#2B596E] uppercase">{op.machine}</p>
                                    </div>
                                  </div>
                                  <span className="text-sm xl:text-base font-mono tabular-nums font-black text-[#005A7D] shrink-0">
                                    {renderM2(op.totalM2, 'text-[0.7em] ml-0.5')}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SLIDE 4: TENDÊNCIA EVOLUTIVA DE FILTRO DE TEMPO (MoM / YoY) */}
                {activeSlideId === 4 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2.5 md:gap-3 overflow-hidden h-full min-h-0">
                    {/* Header com Linha Estrutural Azul Logo + Verde Lima */}
                    <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-2 shrink-0 relative">
                      <div className="flex items-center gap-3">
                        <span className="w-2 h-7 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
                        <h2 className="text-lg md:text-2xl lg:text-3xl font-black text-[#003E58] uppercase tracking-tight flex items-center gap-2.5">
                          <TrendingUp className="w-6 h-6 md:w-7 md:h-7 text-[#005A7D]" /> Tendência Evolutiva de Filtro de Tempo (MoM / YoY)
                        </h2>
                      </div>
                      <span className="hidden sm:inline-block text-xs md:text-sm font-mono font-black text-[#005A7D] uppercase tracking-widest">
                        Análise Histórica &amp; Crescimento
                      </span>
                      <div className="absolute bottom-[-2px] left-0 w-40 h-[3px] bg-[#A8D419]" />
                    </div>

                    {/* TOP: Main Composed Chart */}
                    <div className="w-full flex-1 min-h-0 bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between overflow-hidden">
                      <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-4 py-2 flex items-center justify-between shrink-0 flex-wrap gap-2">
                        <h3 className="text-xs md:text-sm lg:text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
                          <Activity className="w-4 h-4 md:w-5 md:h-5 text-[#C5F028]" /> Produção Líquida (kg) vs Taxa de Descarte (%)
                        </h3>
                        <div className="flex items-center gap-4 text-xs md:text-sm font-extrabold text-white">
                          <span className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-xs bg-[#0082B3] border border-white/40"></span> Vol. Produção
                          </span>
                          <span className="flex items-center gap-1.5 text-rose-200">
                            <span className="w-3.5 h-0.5 bg-rose-400"></span> Índice Descarte %
                          </span>
                          <span className="flex items-center gap-1.5 text-[#C5F028]">
                            <span className="w-3.5 h-0.5 bg-[#C5F028]"></span> Eco A %
                          </span>
                        </div>
                      </div>

                      <div className="w-full flex-1 min-h-0 p-2 md:p-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={metrics.monthlyTimelineData} margin={{ top: 55, right: 30, left: 10, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#D2E4EC" vertical={false} />
                            <XAxis dataKey="fullLabel" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 13, fontWeight: 800 }} />
                            <YAxis
                              yAxisId="left"
                              stroke="#005A7D"
                              tick={{ fill: '#003E58', fontSize: 13, fontWeight: 700 }}
                              tickFormatter={(val: number) => formatWeightStr(val)}
                            />
                            <YAxis
                              yAxisId="right"
                              orientation="right"
                              stroke="#DC2626"
                              domain={[0, 'auto']}
                              tick={{ fill: '#B91C1C', fontSize: 13, fontWeight: 700 }}
                              tickFormatter={(val: number) => `${formatNumDot(val, 1, 1)}%`}
                            />
                            <Tooltip
                              contentStyle={{ backgroundColor: '#ffffff', borderColor: '#005A7D', borderRadius: '0.75rem', boxShadow: '0 10px 15px -3px rgba(0,90,125,0.16)', fontSize: '14px', fontWeight: 'bold' }}
                              formatter={(value: any, name: any) => {
                                if (name === 'Produção Líquida') return [formatWeightStr(Number(value)), 'Produção Líquida'];
                                if (name === 'Taxa de Descarte %') return [`${formatNumDot(Number(value), 1, 2)}%`, 'Índice de Perda'];
                                return [`${formatNumDot(Number(value), 1, 2)}%`, 'Envio Eco A'];
                              }}
                            />
                            <Bar yAxisId="left" dataKey="producao" name="Produção Líquida" fill="#005A7D" radius={[6, 6, 0, 0]} barSize={42}>
                              <LabelList
                                dataKey="producao"
                                content={(props: any) => {
                                  const { x, y, width, value, index, payload } = props;
                                  const item = payload || metrics.monthlyTimelineData[index];
                                  if (!item) return null;

                                  const prodVal = item.producao ?? value;
                                  let numStr = '';
                                  let unitStr = 'kg';
                                  if (prodVal !== undefined && prodVal !== null) {
                                    const absVal = Math.abs(prodVal);
                                    if (absVal >= 1000) {
                                      numStr = formatNumDot(prodVal / 1000, 1, 1);
                                      unitStr = 'T';
                                    } else {
                                      numStr = formatNumDot(prodVal, 0, 0);
                                    }
                                  }

                                  const perdaVal = item.perdaPerc;
                                  const perdaStr = (perdaVal !== undefined && perdaVal !== null) ? `${formatNumDot(perdaVal, 1, 1)}%` : '';

                                  const ecoAVal = item.ecoAPerc;
                                  const ecoAStr = (ecoAVal !== undefined && ecoAVal !== null) ? `${formatNumDot(ecoAVal, 1, 1)}%` : '';

                                  return (
                                    <g transform={`translate(${x + width / 2},${y - 50})`}>
                                      <text textAnchor="middle" y={0} fill="#003E58" fontWeight={900}>
                                        <tspan fontSize={14}>{numStr}</tspan>
                                        <tspan fontSize={10} fontWeight={900} dx={1}>{unitStr}</tspan>
                                      </text>

                                      {perdaStr && (
                                        <text textAnchor="middle" y={16} fill="#DC2626" fontWeight={900} fontSize={13}>
                                          {perdaStr}
                                        </text>
                                      )}

                                      {ecoAStr && (
                                        <text textAnchor="middle" y={32} fill="#6F9900" fontWeight={900} fontSize={13}>
                                          {ecoAStr}
                                        </text>
                                      )}
                                    </g>
                                  );
                                }}
                              />
                            </Bar>
                            <Line yAxisId="right" type="monotone" dataKey="perdaPerc" name="Taxa de Descarte %" stroke="#DC2626" strokeWidth={3} dot={{ r: 5 }} />
                            <Line yAxisId="right" type="monotone" dataKey="ecoAPerc" name="Eco A %" stroke="#84B800" strokeWidth={3} strokeDasharray="4 4" dot={{ r: 4, fill: '#A8D419', stroke: '#005A7D' }} />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* BOTTOM: 4 Compact High-Impact Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full shrink-0 lg:h-[152px] xl:h-[164px]">
                      {/* Card 1: Crescimento Mensal (MoM) */}
                      <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between h-full overflow-hidden">
                        <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-3.5 py-1.5 flex items-center justify-between shrink-0">
                          <span className="text-[11px] font-black text-white uppercase tracking-wider">
                            Crescimento Mensal (MoM)
                          </span>
                          {metrics.prodVar !== null && (
                            <span className={`text-[11px] font-black px-2 py-0.5 rounded font-mono tabular-nums ${
                              metrics.prodVar >= 0 ? 'bg-[#A8D419] text-[#003E58]' : 'bg-rose-600 text-white'
                            }`}>
                              {metrics.prodVar >= 0 ? '+' : ''}{formatNumDot(metrics.prodVar, 1, 1)}%
                            </span>
                          )}
                        </div>
                        <div className="px-3.5 py-1 text-3xl lg:text-4xl xl:text-[2.6rem] font-black text-[#042838] font-mono tabular-nums my-auto leading-none tracking-tight">
                          {renderWeight(metrics.prodMonthTotal)}
                        </div>
                        <p className="bg-[#E7F3F8] text-xs font-extrabold text-[#0B394F] border-t border-[#005A7D]/15 px-3.5 py-1.5 flex justify-between items-center shrink-0">
                          <span>vs {metrics.prevMonthName}:</span>
                          <strong className="font-mono tabular-nums font-black text-[#005A7D] text-sm">{renderWeight(metrics.prevMonthProdTotal)}</strong>
                        </p>
                      </div>

                      {/* Card 2: Rendimento Físico */}
                      <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between h-full overflow-hidden">
                        <div className="bg-[#007399] border-b-2 border-[#A8D419] px-3.5 py-1.5 shrink-0">
                          <span className="text-[11px] font-black text-white uppercase tracking-wider block">
                            Rendimento Físico
                          </span>
                        </div>
                        <div className="text-4xl lg:text-5xl font-mono tabular-nums font-black text-[#005A7D] my-auto text-center leading-none tracking-tight">
                          {metrics.overallYieldPercMonth.toFixed(2)}%
                        </div>
                        <div className="bg-[#E7F3F8] text-xs font-extrabold text-[#0B394F] border-t border-[#005A7D]/15 px-3.5 py-1.5 flex justify-between items-center shrink-0">
                          <span>Taxa de Descarte:</span>
                          <strong className="text-rose-700 font-mono tabular-nums font-black text-sm lg:text-base">{metrics.overallLossPercMonth.toFixed(2)}%</strong>
                        </div>
                      </div>

                      {/* Card 3: Composição de Perdas */}
                      <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between h-full overflow-hidden">
                        <div className="bg-[#003E58] border-b-2 border-amber-400 px-3.5 py-1.5 shrink-0">
                          <span className="text-[11px] font-black text-white uppercase tracking-wider block">
                            Composição de Perdas
                          </span>
                        </div>
                        <div className="px-3.5 space-y-1 my-auto">
                          <div className="flex items-center justify-between text-xs lg:text-sm font-extrabold">
                            <span className="text-[#52390A]">Eco B (Refilo):</span>
                            <span className="font-mono tabular-nums font-black text-amber-700 text-base lg:text-lg">{renderWeight(metrics.totalEcoB)}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs lg:text-sm font-extrabold pt-1 border-t border-[#005A7D]/10">
                            <span className="text-rose-900">Borra Total:</span>
                            <span className="font-mono tabular-nums font-black text-rose-700 text-base lg:text-lg">{renderWeight(metrics.totalBorra)}</span>
                          </div>
                        </div>
                        <div className="bg-[#FDF6E7] text-xs font-black text-[#042838] border-t border-amber-200 px-3.5 py-1.5 flex justify-between items-center shrink-0">
                          <span>Total Descarte:</span>
                          <strong className="font-mono tabular-nums text-rose-700 font-black text-sm lg:text-base">{renderWeight(metrics.totalEcoB + metrics.totalBorra)}</strong>
                        </div>
                      </div>

                      {/* Card 4: Histórico Mês a Mês (Auto Scroll) */}
                      <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col h-full overflow-hidden">
                        <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-3.5 py-1.5 shrink-0">
                          <h4 className="text-[11px] font-black text-white uppercase tracking-wider">
                            Histórico Mês a Mês
                          </h4>
                        </div>
                        <div
                          ref={historyScrollRef}
                          className="space-y-1 text-xs font-bold overflow-y-auto flex-1 px-3.5 py-1.5 scrollbar-none"
                          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                        >
                          {(metrics.monthlyTimelineData.length > 0
                            ? Array(10).fill(metrics.monthlyTimelineData).flat()
                            : []
                          ).map((m, idx) => (
                            <div key={`${m.monthStr}-${idx}`} className="flex items-center justify-between py-1 border-b border-[#005A7D]/12 last:border-0 shrink-0">
                              <span className="text-[#005A7D] font-extrabold">{m.fullLabel}:</span>
                              <span className="font-mono tabular-nums text-[#042838] font-black">{renderWeight(m.producao)}</span>
                              <span className={`font-mono tabular-nums text-xs font-black ${m.perdaPerc > 5 ? 'text-amber-700' : 'text-[#007399]'}`}>
                                {m.perdaPerc}% desc.
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SLIDE 5: PARADAS DE MÁQUINA (1/3) — VISÃO GERAL DA PLANTA + DISPONIBILIDADE & OEE */}
                {activeSlideId === 5 && (
                  <React.Suspense fallback={null}>
                    <DowntimeOverviewSlide
                      productionData={productionData}
                      ribbonEntries={ribbonEntries}
                      dashboardMonth={dashboardMonth}
                      availableShifts={availableShifts}
                      isTvMode={effectiveTvMode}
                    />
                  </React.Suspense>
                )}

                {/* SLIDE 11: PARADAS DE MÁQUINA (2/3) — EVOLUÇÃO DIÁRIA MANUTENÇÃO + EXTRUSÃO & CORTE DE FITA */}
                {activeSlideId === 11 && (
                  <React.Suspense fallback={null}>
                    <DowntimeSectorsDailySlide
                      productionData={productionData}
                      ribbonEntries={ribbonEntries}
                      dashboardMonth={dashboardMonth}
                      availableShifts={availableShifts}
                      isTvMode={effectiveTvMode}
                      activeStep={downtimeSectorsStep}
                      onChangeStep={(nextStep) => {
                        setDowntimeSectorsStep(nextStep);
                        setTimeRemaining(slideDuration);
                      }}
                    />
                  </React.Suspense>
                )}

                {/* SLIDE 12: PARADAS DE MÁQUINA (3/3) — PARETO DE MOTIVOS DE PARADA (80/20) */}
                {activeSlideId === 12 && (
                  <React.Suspense fallback={null}>
                    <DowntimeParetoSlide
                      productionData={productionData}
                      ribbonEntries={ribbonEntries}
                      dashboardMonth={dashboardMonth}
                      availableShifts={availableShifts}
                      isTvMode={effectiveTvMode}
                      activeStep={downtimeParetoStep}
                      onChangeStep={(nextStep) => {
                        setDowntimeParetoStep(nextStep);
                        setTimeRemaining(slideDuration);
                      }}
                    />
                  </React.Suspense>
                )}

                {/* SLIDE 6: CORRELAÇÃO ESTRUTURADA: ECO B VS TUBETES ECO B */}
                {activeSlideId === 6 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2.5 md:gap-3 h-full min-h-0 overflow-hidden">
                    <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-2 shrink-0 relative">
                      <div className="flex items-center gap-3">
                        <span className="w-2 h-7 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
                        <h2 className="text-lg md:text-2xl lg:text-3xl font-black text-[#003E58] uppercase tracking-tight flex items-center gap-2.5">
                          <Scale className="w-6 h-6 md:w-7 md:h-7 text-amber-600" /> Correlação Estruturada: Eco B vs Tubetes Eco B
                        </h2>
                      </div>
                      <span className="hidden sm:inline-block text-xs md:text-sm font-mono font-black text-[#005A7D] uppercase tracking-widest">
                        Análise de Densidade &amp; Insumos
                      </span>
                      <div className="absolute bottom-[-2px] left-0 w-40 h-[3px] bg-[#A8D419]" />
                    </div>

                    {/* TOP: Dual Axis Composed Chart */}
                    <div className="w-full flex-1 min-h-0 bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between overflow-hidden">
                      <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-4 py-2 flex items-center justify-between shrink-0 flex-wrap gap-2">
                        <h3 className="text-xs md:text-sm lg:text-base font-black text-white uppercase tracking-wider flex items-center gap-2">
                          <Activity className="w-4 h-4 md:w-5 md:h-5 text-[#C5F028]" /> Histórico Diário: Eco B (Barras, Eixo Esq.) vs Tubetes (Linha, Eixo Dir.)
                        </h3>
                        <div className="flex items-center gap-4 text-xs md:text-sm font-extrabold text-white">
                          <span className="flex items-center gap-1.5 text-amber-200">
                            <span className="w-3 h-3 rounded-xs bg-amber-500"></span> Eco B (kg)
                          </span>
                          <span className="flex items-center gap-1.5 text-[#C5F028]">
                            <span className="w-3.5 h-0.5 bg-[#C5F028]"></span> Tubetes (un)
                          </span>
                        </div>
                      </div>

                      <div className="w-full flex-1 min-h-0 p-2 md:p-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart data={metrics.dailyEcoBTubetesData} margin={{ top: 20, right: 30, left: 10, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#D2E4EC" vertical={false} />
                            <XAxis dataKey="dateBR" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 13, fontWeight: 800 }} />
                            <YAxis
                              yAxisId="left"
                              stroke="#D97706"
                              tick={{ fill: '#B45309', fontSize: 13, fontWeight: 700 }}
                              tickFormatter={(val: number) => formatWeightStr(val)}
                            />
                            <YAxis
                              yAxisId="right"
                              orientation="right"
                              stroke="#005A7D"
                              tick={{ fill: '#003E58', fontSize: 13, fontWeight: 700 }}
                              tickFormatter={(val: number) => `${val} un`}
                            />
                            <Tooltip
                              contentStyle={{ backgroundColor: '#ffffff', borderColor: '#005A7D', borderRadius: '0.75rem', fontSize: '14px', fontWeight: 'bold' }}
                              formatter={(value: any, name: string) => {
                                if (name === 'Eco B Gerado') return [formatWeightStr(Number(value)), 'Eco B Gerado'];
                                return [`${Number(value).toLocaleString('pt-BR')} un`, 'Tubetes Usados'];
                              }}
                            />
                            <Bar yAxisId="left" dataKey="ecoB" name="Eco B Gerado" fill="#D97706" radius={[6, 6, 0, 0]} barSize={36}>
                              <LabelList
                                dataKey="ecoB"
                                position="top"
                                formatter={(val: number) => (val > 0 ? formatWeightStr(val) : '')}
                                style={{ fontSize: 10, fontWeight: 800, fill: '#92400E' }}
                              />
                            </Bar>
                            <Line yAxisId="right" type="monotone" dataKey="tubetesEcoB" name="Tubetes Usados" stroke="#005A7D" strokeWidth={3} dot={{ r: 5, fill: '#A8D419', stroke: '#003E58', strokeWidth: 2 }}>
                              <LabelList
                                dataKey="tubetesEcoB"
                                position="top"
                                formatter={(val: number) => (val > 0 ? `${val} un` : '')}
                                style={{ fontSize: 10, fontWeight: 800, fill: '#003E58' }}
                              />
                            </Line>
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* BOTTOM: 2 Compact High-Impact KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full shrink-0 lg:h-[148px] xl:h-[160px]">
                      {/* Card 1: Volume Total de Eco B */}
                      <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between h-full overflow-hidden">
                        <div className="bg-[#003E58] border-b-2 border-amber-400 px-4 py-1.5 shrink-0">
                          <span className="text-xs font-black text-white uppercase tracking-wider block">
                            Volume Total de Eco B (Mês)
                          </span>
                        </div>
                        <div className="px-4 text-4xl lg:text-5xl font-mono tabular-nums font-black text-amber-600 my-auto leading-none">
                          {renderWeight(metrics.totalEcoB)}
                        </div>
                        <div className="bg-[#FDF6E7] text-xs lg:text-sm font-bold text-[#52390A] border-t border-amber-200 px-4 py-1.5 flex justify-between items-center shrink-0">
                          <span>Eco BP: <strong className="text-[#042838] font-mono tabular-nums font-black">{renderWeight(metrics.totalEcoBP)}</strong></span>
                          <span>Eco BM: <strong className="text-[#042838] font-mono tabular-nums font-black">{renderWeight(metrics.totalEcoBM)}</strong></span>
                        </div>
                      </div>

                      {/* Card 2: Tubetes Consumed & Ratio */}
                      <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm flex flex-col justify-between h-full overflow-hidden">
                        <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-4 py-1.5 shrink-0">
                          <span className="text-xs font-black text-white uppercase tracking-wider block">
                            Tubetes Eco B Consumidos
                          </span>
                        </div>
                        <div className="px-4 text-4xl lg:text-5xl font-mono tabular-nums font-black text-[#003E58] my-auto leading-none">
                          {metrics.totalTubetesMonth.toLocaleString('pt-BR')} <span className="text-sm lg:text-base font-black text-[#007399]">unidades</span>
                        </div>
                        <div className="bg-[#E7F3F8] text-xs lg:text-sm font-extrabold text-[#0B394F] border-t border-[#005A7D]/15 px-4 py-1.5 flex justify-between items-center shrink-0">
                          <span>Relação Média:</span>
                          <span className="text-base lg:text-lg font-mono tabular-nums font-black text-[#005A7D]">
                            {renderWeight(metrics.overallRatioMonth, 'text-[0.6em] font-black opacity-80 ml-0.5', '/ Tubete')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* SLIDE 7: RANKING DE OPERADORES (EXTRUSÃO CAST + EREMA RECICLAGEM + CORTE DE FITA) */}
                {activeSlideId === 7 && (() => {
                  const operationalMessages = [
                    'Disciplina no turno, foco na qualidade, cuidado com os equipamentos e atenção contínua aos processos sustentam o desempenho de toda a planta.',
                    'Constância operacional, redução de desperdícios, trabalho em equipe e comprometimento em cada turno transformam o esforço diário em grandes resultados.',
                    'Organização no posto de trabalho, agilidade nos ajustes, padrão de qualidade e foco nas metas mantêm toda a produção em alto nível.',
                    'Operação segura, controle rigoroso de processo, integração entre setores e foco no resultado garantem eficiência e regularidade do início ao fim do turno.',
                  ];
                  const operationalMessage = operationalMessages[new Date().getDate() % operationalMessages.length];
                  const castTopList = metrics.topOperators.slice(0, 6);
                  const eremaTopList = metrics.topEremaOperators.slice(0, 6);
                  const ribbonTopList = metrics.topRibbonOperators.slice(0, 5);

                  return (
                    <div className="w-full flex-1 flex flex-col justify-between gap-2 h-full min-h-0 overflow-y-auto lg:overflow-hidden">
                      <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 flex-wrap gap-2 relative">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-1.5 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
                          <h2 className="text-base sm:text-xl md:text-2xl lg:text-2xl xl:text-3xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2 truncate">
                            <Award className="w-5 h-5 md:w-6 md:h-6 text-[#84B800] shrink-0" />
                            <span className="truncate">Ranking de Melhores Operadores do Mês</span>
                          </h2>
                        </div>
                        <span className="text-xs md:text-sm font-mono font-black text-[#005A7D] uppercase tracking-widest whitespace-nowrap shrink-0">
                          Extrusão Cast · Erema · Corte de Fita · Líderes de Produtividade
                        </span>
                        <div className="absolute bottom-[-2px] left-0 w-40 h-[3px] bg-[#A8D419]" />
                      </div>

                      {/* 3 RANKINGS LADO A LADO COM LARGURAS EQUILIBRADAS */}
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 flex-1 min-h-0 items-stretch">
                        {/* COLUNA 1: SETOR EXTRUSÃO (CAST 1 & CAST 2) */}
                        <div className="bg-white border-2 border-[#005A7D]/35 rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-0">
                          <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                            <span className="text-xs xl:text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5 truncate">
                              <Trophy className="w-4 h-4 text-[#C5F028] shrink-0" />
                              <span className="truncate">Setor Extrusão</span>
                            </span>
                            <span className="text-[10px] xl:text-xs font-black text-[#003E58] bg-[#A8D419] px-2 py-0.5 rounded uppercase shrink-0">
                              Cast 1 &amp; 2
                            </span>
                          </div>

                          <div className="flex-1 min-h-0 p-2.5 xl:p-3 flex flex-col gap-1.5 xl:gap-2 overflow-hidden">
                            {castTopList.length === 0 ? (
                              <div className="flex-1 flex items-center justify-center text-center px-4">
                                <span className="text-sm font-bold text-[#2B596E]">
                                  Sem lançamentos de operadores Cast 1 / Cast 2 neste mês.
                                </span>
                              </div>
                            ) : (
                              castTopList.map((op, index) => {
                                const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
                                const isTop3 = index < 3;
                                const displayWeight = op.adjustedTotalNet ?? op.totalNet;

                                return (
                                  <div
                                    key={`cast-${op.name}-${index}`}
                                    className={`flex-1 min-h-0 rounded-xl px-3 py-1.5 border flex items-center justify-between gap-2.5 ${
                                      index === 0
                                        ? 'bg-[#F3FBE3] border-2 border-[#A8D419] shadow-xs'
                                        : isTop3
                                        ? 'bg-[#F3F9FC] border-[#005A7D]/30'
                                        : 'bg-white border-[#005A7D]/15'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <span className={`w-9 h-9 xl:w-11 xl:h-11 rounded-xl flex items-center justify-center text-base xl:text-lg font-black shrink-0 border ${
                                        index === 0
                                          ? 'bg-[#003E58] text-[#C5F028] border-[#A8D419]'
                                          : isTop3
                                          ? 'bg-[#005A7D] text-white border-[#005A7D]'
                                          : 'bg-[#E7F3F8] text-[#005A7D] border-[#005A7D]/20'
                                      }`}>
                                        {medal}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm xl:text-base font-black text-[#042838] leading-tight truncate">
                                          {op.name}
                                        </p>
                                        <p className="text-[10px] xl:text-xs font-extrabold text-[#007399] uppercase tracking-wider mt-0.5 truncate">
                                          {index + 1}º Lugar · {op.machine || 'Extrusão'}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <div className="text-base sm:text-lg xl:text-xl 2xl:text-2xl font-mono tabular-nums font-black text-[#005A7D] leading-none whitespace-nowrap">
                                        {renderWeight(displayWeight)}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          <div className="bg-[#E7F3F8] border-t border-[#005A7D]/15 px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#003E58] shrink-0 tabular-nums gap-2">
                            <span className="truncate">
                              Meta Cast:{' '}
                              <strong className="font-mono font-black text-[#005A7D]">
                                {metrics.goalPercent.toFixed(1).replace('.', ',')}%
                              </strong>
                            </span>
                            <span className="whitespace-nowrap shrink-0">
                              Total:{' '}
                              <strong className="font-mono font-black text-[#005A7D]">
                                {renderWeight(metrics.prodMonthTotal, 'text-[0.8em] ml-0.5')}
                              </strong>
                            </span>
                          </div>
                        </div>

                        {/* COLUNA 2: EREMA (RECICLAGEM — MÁQUINA INDEPENDENTE) */}
                        <div className="bg-white border-2 border-[#1E6B34]/45 rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-0">
                          <div className="bg-gradient-to-r from-[#003E58] via-[#0F5D52] to-[#1E6B34] border-b-2 border-[#A8D419] px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                            <span className="text-xs xl:text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5 truncate">
                              <Trophy className="w-4 h-4 text-[#C5F028] shrink-0" />
                              <span className="truncate">Erema</span>
                            </span>
                            <span className="text-[10px] xl:text-xs font-black text-[#003E58] bg-[#A8D419] px-2 py-0.5 rounded uppercase shrink-0">
                              Reciclagem
                            </span>
                          </div>

                          <div className="flex-1 min-h-0 p-2.5 xl:p-3 flex flex-col gap-1.5 xl:gap-2 overflow-hidden">
                            {eremaTopList.length === 0 ? (
                              <div className="flex-1 flex flex-col items-center justify-center text-center px-4 gap-1.5">
                                <span className="text-sm xl:text-base font-black text-[#1E6B34]">
                                  Sem lançamentos da Erema neste mês
                                </span>
                                <span className="text-xs font-semibold text-[#2B596E]">
                                  Os líderes da máquina Erema (Reciclagem) aparecem aqui assim que houver produção registrada no período.
                                </span>
                              </div>
                            ) : (
                              <>
                                {eremaTopList.map((op, index) => {
                                  const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
                                  const isTop3 = index < 3;
                                  const displayWeight = op.adjustedTotalNet ?? op.totalNet;

                                  return (
                                    <div
                                      key={`erema-${op.name}-${index}`}
                                      className={`flex-1 min-h-0 max-h-[116px] rounded-xl px-3 py-1.5 border flex items-center justify-between gap-2.5 ${
                                        index === 0
                                          ? 'bg-[#EEFBE7] border-2 border-[#6BBF2A] shadow-xs'
                                          : isTop3
                                          ? 'bg-[#F3FAF6] border-[#1E6B34]/30'
                                          : 'bg-white border-[#1E6B34]/15'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                        <span className={`w-9 h-9 xl:w-11 xl:h-11 rounded-xl flex items-center justify-center text-base xl:text-lg font-black shrink-0 border ${
                                          index === 0
                                            ? 'bg-[#1E6B34] text-[#C5F028] border-[#A8D419]'
                                            : isTop3
                                            ? 'bg-[#0F5D52] text-white border-[#0F5D52]'
                                            : 'bg-[#E8F5EE] text-[#1E6B34] border-[#1E6B34]/20'
                                        }`}>
                                          {medal}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                          <p className="text-xs sm:text-sm xl:text-base font-black text-[#042838] leading-tight truncate">
                                            {op.name}
                                          </p>
                                          <p className="text-[10px] xl:text-xs font-extrabold text-[#1E6B34] uppercase tracking-wider mt-0.5 truncate">
                                            {index + 1}º Lugar · {op.machine || 'Erema'} · Reciclagem
                                          </p>
                                        </div>
                                      </div>
                                      <div className="text-right shrink-0">
                                        <div className="text-base sm:text-lg xl:text-xl 2xl:text-2xl font-mono tabular-nums font-black text-[#1E6B34] leading-none whitespace-nowrap">
                                          {renderWeight(displayWeight)}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </>
                            )}
                          </div>

                          <div className="bg-[#EAF6EE] border-t border-[#1E6B34]/15 px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#0F4D2A] shrink-0 tabular-nums gap-2">
                            <span className="truncate">
                              Meta Erema:{' '}
                              <strong className="font-mono font-black text-[#1E6B34]">
                                {metrics.eremaGoalPercent.toFixed(1).replace('.', ',')}%
                              </strong>
                            </span>
                            <span className="whitespace-nowrap shrink-0">
                              Total:{' '}
                              <strong className="font-mono font-black text-[#1E6B34]">
                                {renderWeight(metrics.eremaMonthTotal, 'text-[0.8em] ml-0.5')}
                              </strong>
                            </span>
                          </div>
                        </div>

                        {/* COLUNA 3: SETOR CORTE DE FITA (INALTERADO) */}
                        <div className="bg-white border-2 border-[#A8D419] rounded-2xl shadow-sm flex flex-col overflow-hidden min-h-0">
                          <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
                            <span className="text-xs xl:text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5 truncate">
                              <Trophy className="w-4 h-4 text-[#C5F028] shrink-0" />
                              <span className="truncate">Setor Corte de Fita</span>
                            </span>
                            <span className="text-[10px] xl:text-xs font-black text-[#003E58] bg-[#A8D419] px-2 py-0.5 rounded uppercase shrink-0">
                              Ghezzi · Lintech · Wultec
                            </span>
                          </div>

                          <div className="flex-1 min-h-0 p-2.5 xl:p-3 flex flex-col gap-1.5 xl:gap-2 overflow-hidden">
                            {ribbonTopList.length === 0 ? (
                              <div className="flex-1 flex items-center justify-center text-center px-4">
                                <span className="text-sm font-bold text-[#2B596E]">
                                  Sem lançamentos no setor de Corte de Fita neste mês.
                                </span>
                              </div>
                            ) : (
                              ribbonTopList.map((op, i) => {
                                const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`;
                                return (
                                  <div
                                    key={`ribbon-${op.name}-${i}`}
                                    className={`flex-1 min-h-0 max-h-[116px] rounded-xl px-3 py-1.5 border flex items-center justify-between gap-2.5 ${
                                      i === 0
                                        ? 'bg-[#F3FBE3] border-2 border-[#A8D419] shadow-xs'
                                        : 'bg-[#F3F9FC] border-[#005A7D]/15'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                      <span className={`w-9 h-9 xl:w-11 xl:h-11 rounded-xl flex items-center justify-center text-base xl:text-lg font-black shrink-0 ${
                                        i === 0
                                          ? 'bg-[#005A7D] text-[#C5F028]'
                                          : 'bg-white text-[#005A7D] border border-[#005A7D]/25'
                                      }`}>
                                        {medal}
                                      </span>
                                      <div className="min-w-0 flex-1">
                                        <p className="text-xs sm:text-sm xl:text-base font-black text-[#042838] leading-tight truncate">
                                          {op.name}
                                        </p>
                                        <p className="text-[10px] xl:text-xs font-extrabold text-[#007399] uppercase tracking-wider mt-0.5 truncate">
                                          {op.machine}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <span className="text-base sm:text-lg xl:text-xl 2xl:text-2xl font-mono tabular-nums font-black text-[#003E58] block leading-none whitespace-nowrap">
                                        {renderM2(op.totalM2, 'text-[0.62em] ml-0.5 text-[#007399]')}
                                      </span>
                                      {op.rolls > 0 && (
                                        <span className="text-[10px] xl:text-xs font-bold text-[#2B596E] mt-0.5 block tabular-nums">
                                          {op.rolls.toLocaleString('pt-BR')} rolos
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          <div className="bg-[#E7F3F8] border-t border-[#005A7D]/15 px-3.5 py-1.5 flex items-center justify-between text-[11px] xl:text-xs font-extrabold text-[#003E58] shrink-0 tabular-nums gap-2">
                            <span className="truncate">
                              Meta Setor:{' '}
                              <strong className="font-mono font-black text-[#005A7D]">
                                {metrics.ribbonGoalPercent.toFixed(1).replace('.', ',')}%
                              </strong>
                            </span>
                            <span className="whitespace-nowrap shrink-0">
                              Total:{' '}
                              <strong className="font-mono font-black text-[#005A7D]">
                                {renderM2(metrics.ribbonMonthM2, 'text-[0.75em] ml-0.5')}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Faixa de Foco Operacional na base, preenchendo a largura sem empurrar o rodapé */}
                      <div className="shrink-0 rounded-xl border border-[#005A7D]/15 bg-gradient-to-r from-[#F3FBE3] via-[#F7FBFD] to-[#E7F3F8] px-4 py-2 flex items-center gap-3">
                        <span className="inline-flex items-center gap-1.5 text-xs xl:text-sm font-black uppercase tracking-widest text-[#005A7D] shrink-0">
                          <Target className="w-4 h-4 text-[#5C8F00] shrink-0" />
                          <span>Foco Operacional</span>
                        </span>
                        <span className="text-[#005A7D]/30 shrink-0">|</span>
                        <p className="flex-1 text-sm xl:text-base 2xl:text-lg font-extrabold text-[#003E58] truncate">
                          {operationalMessage}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* SLIDE 8: AVISOS DE RECURSOS HUMANOS (RH) — CARACTERIZADO DE ANO NOVO 2026 → 2027 */}
                {activeSlideId === 8 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2.5 md:gap-3 h-full min-h-0 overflow-hidden">
                    {/* Slide Header Temático de Ano Novo 2027 */}
                    <div className="relative flex items-center justify-between bg-gradient-to-r from-[#04182a] via-[#072b45] to-[#0c3b57] border-b-[3px] border-amber-300 px-4 py-2 sm:py-2.5 rounded-xl shadow-md shrink-0">
                      <div className="flex items-center gap-3 relative z-10">
                        <div className="relative shrink-0">
                          <NewYearStarCrestSvg className="w-6 h-6 sm:w-7 sm:h-7 absolute -top-2.5 -right-2 z-20" />
                          <div className="w-8 h-8 sm:w-10 sm:h-10 bg-amber-300 text-[#051829] rounded-lg flex items-center justify-center shadow-sm border border-amber-100">
                            <Users className="w-4 h-4 sm:w-5 sm:h-5" />
                          </div>
                        </div>
                        <div>
                          <h2 className="text-sm sm:text-base md:text-lg font-black text-white uppercase tracking-tight flex items-center gap-2">
                            <span>Recursos Humanos</span>
                            <span className="text-amber-300">· Especial Ano Novo 2027</span>
                            <NewYearSparkEmblemSvg className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
                          </h2>
                          <p className="hidden sm:block text-[10px] md:text-[11px] font-bold text-amber-100/90 uppercase tracking-wider">
                            Comunicados Oficiais · Feliz Ano Novo e Próspero 2027 Manupackaging
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 relative z-10">
                        {rhNotices.length > 1 && (
                          <div className="flex items-center gap-1 bg-black/30 border border-amber-300/45 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg">
                            <span className="text-[10px] sm:text-xs font-mono tabular-nums font-black text-amber-200">
                              Aviso {activeRhIndex + 1} de {rhNotices.length}
                            </span>
                            <button
                              onClick={() => setActiveRhIndex((prev) => (prev - 1 + rhNotices.length) % rhNotices.length)}
                              className="p-1 rounded hover:bg-white/15 text-white transition cursor-pointer"
                              title="Aviso anterior"
                            >
                              <ChevronLeft size={13} />
                            </button>
                            <button
                              onClick={() => setActiveRhIndex((prev) => (prev + 1) % rhNotices.length)}
                              className="p-1 rounded hover:bg-white/15 text-white transition cursor-pointer"
                              title="Próximo aviso"
                            >
                              <ChevronRight size={13} />
                            </button>
                          </div>
                        )}
                        {allowManageRhNotices && (
                          <button
                            onClick={() => setNoticeModalCategory('rh')}
                            className="px-3 py-1.5 bg-amber-300 hover:bg-amber-200 text-[#051829] rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Gerenciar Avisos</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* RH Notice Display Container (Totalmente Caracterizado de Ano Novo 2026 → 2027) */}
                    <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                      {rhNotices.length === 0 ? (
                        <div className="relative h-full bg-gradient-to-br from-[#051526] via-[#082038] to-[#0a2a42] rounded-2xl border-2 border-amber-300/45 p-6 flex flex-col items-center justify-center text-center space-y-3 overflow-hidden text-white">
                          <RhNewYearSlideDecor />
                          <div className="relative z-10 w-14 h-14 bg-amber-300/15 text-amber-200 rounded-2xl flex items-center justify-center border border-amber-300/40">
                            <Users className="w-7 h-7" />
                          </div>
                          <div className="relative z-10">
                            <h3 className="text-base sm:text-lg font-black text-amber-200 uppercase tracking-tight">Nenhum aviso de RH no momento</h3>
                            <p className="text-xs font-medium text-cyan-100/80 max-w-md mx-auto mt-1">
                              {allowManageRhNotices ? 'Clique no botão acima "Gerenciar Avisos" para publicar novos comunicados de Ano Novo e avisos para a equipe.' : 'Nenhum comunicado institucional cadastrado.'}
                            </p>
                          </div>
                          {allowManageRhNotices && (
                            <button
                              onClick={() => setNoticeModalCategory('rh')}
                              className="relative z-10 px-4 py-2 bg-amber-300 hover:bg-amber-200 text-[#051829] rounded-lg text-xs font-black uppercase tracking-wider shadow-sm transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Adicionar Primeiro Aviso</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        (() => {
                          const notice = rhNotices[activeRhIndex % rhNotices.length];
                          const isNewYearNotice =
                            notice.theme === 'newyear' ||
                            notice.theme === 'christmas' ||
                            notice.id === NEW_YEAR_RH_NOTICE_ID ||
                            notice.id === CHRISTMAS_RH_NOTICE_ID;
                          const paragraphs = (notice.description || '')
                            .split(/\n+/)
                            .map((p) => p.trim())
                            .filter(Boolean);
                          const descLen = (notice.description || '').length;
                          const isUltraLong = descLen > 1050 || paragraphs.length >= 5;
                          const twoColTitleClass = isUltraLong
                            ? 'text-base sm:text-lg md:text-xl lg:text-2xl xl:text-[28px] font-black text-white tracking-tight leading-tight'
                            : descLen > 700
                            ? 'text-lg sm:text-xl md:text-2xl lg:text-[26px] xl:text-3xl font-black text-white tracking-tight leading-tight'
                            : 'text-lg sm:text-xl md:text-2xl lg:text-3xl xl:text-4xl font-black text-white tracking-tight leading-tight';
                          const fullTitleClass = isUltraLong
                            ? 'text-lg sm:text-xl md:text-2xl lg:text-3xl xl:text-4xl font-black text-white tracking-tight leading-tight'
                            : 'text-xl sm:text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-black text-white tracking-tight leading-tight';
                          const twoColTextClass =
                            isUltraLong
                              ? 'text-[10px] sm:text-[10.5px] md:text-[11px] lg:text-xs xl:text-[13px] leading-tight'
                              : descLen > 750
                              ? 'text-[10px] sm:text-[11px] md:text-xs lg:text-[13px] xl:text-sm leading-snug'
                              : descLen > 420
                              ? 'text-[11px] sm:text-xs md:text-[13px] lg:text-sm xl:text-[15px] leading-snug'
                              : descLen > 240
                              ? 'text-xs sm:text-[13px] md:text-sm lg:text-[15px] xl:text-[17px] leading-snug'
                              : 'text-xs sm:text-sm md:text-base lg:text-lg xl:text-xl leading-relaxed';
                          const fullWidthTextClass =
                            isUltraLong
                              ? 'text-[10.5px] sm:text-[11px] md:text-xs lg:text-[13px] xl:text-[15px] leading-tight'
                              : descLen > 750
                              ? 'text-[11px] sm:text-xs md:text-sm lg:text-base leading-snug'
                              : descLen > 420
                              ? 'text-xs sm:text-sm md:text-base lg:text-lg leading-snug'
                              : descLen > 240
                              ? 'text-sm sm:text-base md:text-lg lg:text-xl leading-snug'
                              : 'text-sm sm:text-base md:text-lg lg:text-xl xl:text-2xl leading-relaxed';

                          return (
                            <div
                              key={notice.id || activeRhIndex}
                              className="h-full min-h-0 bg-gradient-to-br from-[#051526] via-[#082038] to-[#0a2a42] rounded-2xl border-2 border-amber-300/50 shadow-[0_18px_45px_rgba(0,0,0,0.3)] p-3 sm:p-4 lg:p-5 flex flex-col justify-between overflow-hidden relative text-white"
                            >
                              <RhNewYearSlideDecor />

                              {/* Top Badge & Date & Actions */}
                              <div className="relative z-10 flex items-center justify-between gap-2 pb-2 mb-2 border-b border-amber-300/20 shrink-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`px-3 py-1 rounded-md text-[10px] sm:text-xs font-black uppercase tracking-widest inline-flex items-center gap-1.5 ${
                                      isNewYearNotice
                                        ? 'bg-gradient-to-r from-[#0a304d] to-[#0f4568] text-amber-200 border border-amber-300/55 shadow-sm'
                                        : notice.priority === 'high'
                                        ? 'bg-rose-600 text-white'
                                        : notice.priority === 'medium'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-[#0b3a59] text-amber-100 border border-amber-300/35'
                                    }`}
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                    <span>{notice.badgeText || 'COMUNICADO RH'}</span>
                                  </span>
                                  {notice.priority === 'high' && !isNewYearNotice && (
                                    <span className="hidden sm:inline-block px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-200 border border-rose-400/40">
                                      Prioridade Alta
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  {notice.date && (
                                    <span className="text-[10px] sm:text-xs font-mono tabular-nums font-black text-amber-200 bg-amber-400/15 px-2.5 py-1 rounded-md border border-amber-300/35">
                                      {notice.date}
                                    </span>
                                  )}
                                  {allowManageRhNotices && (
                                    <button
                                      onClick={() => {
                                        if (isReadOnly) {
                                          if (onBlockedAction) {
                                            onBlockedAction('Exclusão Bloqueada', 'A exclusão de comunicados não é permitida no Modo de Leitura.');
                                          }
                                          return;
                                        }
                                        onDeleteNotice(notice.id);
                                      }}
                                      className="p-1.5 text-cyan-200/70 hover:text-rose-300 hover:bg-rose-500/20 rounded-lg transition-all cursor-pointer"
                                      title="Excluir aviso"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Main Content Area */}
                              {isNewYearNotice || notice.imageUrl ? (
                                <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5 items-stretch overflow-hidden">
                                  {/* Left Text Column */}
                                  <div className="lg:col-span-7 flex flex-col justify-center min-h-0 overflow-hidden pr-0 lg:pr-1">
                                    <div className={`shrink-0 border-l-4 border-amber-400 pl-3.5 ${isUltraLong ? 'mb-1.5' : 'mb-2'}`}>
                                      <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.18em] text-amber-300 mb-0.5">
                                        <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                        <span className="truncate">{notice.subtitle || 'Manupackaging Fitasa & Amazônia'}</span>
                                      </div>
                                      <h3 className={twoColTitleClass}>
                                        {notice.title}
                                      </h3>
                                    </div>
                                    <div className={`bg-white/6 border border-amber-300/25 rounded-2xl overflow-hidden ${isUltraLong ? 'p-2.5 sm:p-3 space-y-1' : 'p-3 sm:p-4 space-y-2'}`}>
                                      {paragraphs.map((para, pIdx) => (
                                        <p
                                          key={pIdx}
                                          className={`${twoColTextClass} ${
                                            pIdx === paragraphs.length - 1 && paragraphs.length > 1
                                              ? 'text-amber-200 font-semibold'
                                              : 'text-cyan-50 font-medium'
                                          }`}
                                        >
                                          {para}
                                        </p>
                                      ))}
                                    </div>
                                  </div>

                                  {/* Right Visual Column */}
                                  <div className="lg:col-span-5 h-full min-h-0 rounded-2xl overflow-hidden border-2 border-amber-300/40 bg-[#041222] relative shadow-lg flex items-center justify-center">
                                    {isNewYearNotice ? (
                                      <RhNewYear2027Showcase caption={notice.imageCaption} />
                                    ) : (
                                      <>
                                        <img
                                          src={notice.imageUrl}
                                          alt={notice.title}
                                          className="w-full h-full object-cover object-center"
                                        />
                                        {notice.imageCaption && (
                                          <div className="absolute bottom-0 inset-x-0 bg-[#061829]/90 border-t-2 border-amber-400 p-2.5 text-amber-100 text-[10px] sm:text-xs font-bold truncate">
                                            {notice.imageCaption}
                                          </div>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                /* Full Width Text Card (No Image) */
                                <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-center max-w-4xl mx-auto w-full text-left overflow-hidden px-2 sm:px-6">
                                  <div className={`shrink-0 border-l-4 border-amber-400 pl-4 sm:pl-5 ${isUltraLong ? 'mb-2' : 'mb-3'}`}>
                                    <h3 className={fullTitleClass}>
                                      {notice.title}
                                    </h3>
                                    {notice.subtitle && (
                                      <p className="text-xs sm:text-sm md:text-base font-extrabold text-amber-300 uppercase tracking-widest mt-1.5">
                                        {notice.subtitle}
                                      </p>
                                    )}
                                  </div>
                                  <div className={`bg-white/6 border border-amber-300/25 rounded-2xl overflow-hidden ${isUltraLong ? 'p-2.5 sm:p-3 space-y-1' : 'p-3 sm:p-4 space-y-2'}`}>
                                    {paragraphs.map((para, pIdx) => (
                                      <p
                                        key={pIdx}
                                        className={`${fullWidthTextClass} font-medium text-cyan-50`}
                                      >
                                        {para}
                                      </p>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Bottom Pagination Dots */}
                              {rhNotices.length > 1 && (
                                <div className="relative z-10 pt-2 border-t border-amber-300/20 flex items-center justify-center gap-1.5 shrink-0 mt-2">
                                  {rhNotices.map((_, i) => (
                                    <button
                                      key={i}
                                      onClick={() => setActiveRhIndex(i)}
                                      className={`h-2 transition-all rounded-full cursor-pointer ${
                                        i === activeRhIndex ? 'w-8 bg-amber-400' : 'w-2 bg-amber-300/30 hover:bg-amber-300/60'
                                      }`}
                                      title={`Ver comunicado ${i + 1}`}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </div>
                  </div>
                )}

                {/* SLIDE 9: AVISOS DE SEGURANÇA DO TRABALHO (SST & CIPA) */}
                {activeSlideId === 9 && (
                  <div className="w-full flex-1 flex flex-col justify-between gap-2.5 md:gap-3 h-full min-h-0 overflow-hidden">
                    {/* Slide Header SST Azul Logo + Verde Lima */}
                    <div className="flex items-center justify-between bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-[3px] border-[#A8D419] px-4 py-2 sm:py-2.5 rounded-xl shadow-sm shrink-0">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[#A8D419] text-[#003E58] rounded-lg flex items-center justify-center shrink-0">
                          <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        <div>
                          <h2 className="text-sm sm:text-base md:text-lg font-black text-white uppercase tracking-tight">
                            Segurança do Trabalho <span className="text-[#C5F028]">· SST &amp; CIPA</span>
                          </h2>
                          <p className="hidden sm:block text-[10px] md:text-[11px] font-bold text-[#CBE7F2] uppercase tracking-wider">
                            Prevenção de Acidentes, EPIs e Saúde Ocupacional
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {safetyNotices.length > 1 && (
                          <div className="flex items-center gap-1 bg-[#002D40] border border-[#A8D419]/50 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg">
                            <span className="text-[10px] sm:text-xs font-mono tabular-nums font-black text-[#C5F028]">
                              Aviso {activeSafetyIndex + 1} de {safetyNotices.length}
                            </span>
                            <button
                              onClick={() => setActiveSafetyIndex((prev) => (prev - 1 + safetyNotices.length) % safetyNotices.length)}
                              className="p-1 rounded hover:bg-white/15 text-white transition cursor-pointer"
                              title="Aviso anterior"
                            >
                              <ChevronLeft size={13} />
                            </button>
                            <button
                              onClick={() => setActiveSafetyIndex((prev) => (prev + 1) % safetyNotices.length)}
                              className="p-1 rounded hover:bg-white/15 text-white transition cursor-pointer"
                              title="Próximo aviso"
                            >
                              <ChevronRight size={13} />
                            </button>
                          </div>
                        )}
                        {allowManageSafetyNotices && (
                          <button
                            onClick={() => setNoticeModalCategory('safety')}
                            className="px-3 py-1.5 bg-[#A8D419] hover:bg-[#C5F028] text-[#003E58] rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Gerenciar Avisos</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Safety Notice Display Container */}
                    <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                      {safetyNotices.length === 0 ? (
                        <div className="h-full bg-white rounded-2xl border-2 border-dashed border-[#005A7D]/25 p-6 flex flex-col items-center justify-center text-center space-y-3">
                          <div className="w-14 h-14 bg-[#E7F3F8] text-[#005A7D] rounded-2xl flex items-center justify-center border border-[#005A7D]/20">
                            <ShieldAlert className="w-7 h-7" />
                          </div>
                          <div>
                            <h3 className="text-base sm:text-lg font-black text-[#003E58] uppercase tracking-tight">Nenhum aviso de Segurança no momento</h3>
                            <p className="text-xs font-medium text-slate-600 max-w-md mx-auto mt-1">
                              {allowManageSafetyNotices ? 'Clique no botão acima "Gerenciar Avisos" para publicar alertas de segurança e SST.' : 'Nenhum alerta de segurança cadastrado.'}
                            </p>
                          </div>
                          {allowManageSafetyNotices && (
                            <button
                              onClick={() => setNoticeModalCategory('safety')}
                              className="px-4 py-2 bg-[#005A7D] hover:bg-[#007399] text-[#C5F028] rounded-lg text-xs font-black uppercase tracking-wider shadow-sm transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                            >
                              <Plus className="w-4 h-4" />
                              <span>Adicionar Primeiro Aviso</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        (() => {
                          const notice = safetyNotices[activeSafetyIndex % safetyNotices.length];
                          return (
                            <div
                              key={notice.id || activeSafetyIndex}
                              className="h-full min-h-0 bg-white rounded-2xl border-2 border-[#A8D419] shadow-sm p-4 sm:p-5 lg:p-6 flex flex-col justify-between overflow-hidden relative"
                            >
                              {/* Top Badge & Date & Actions */}
                              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#005A7D]/15 shrink-0">
                                <div className="flex items-center gap-2">
                                  <span className={`px-3 py-1 rounded-md text-[10px] sm:text-xs font-black uppercase tracking-widest ${
                                    notice.priority === 'high'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-[#A8D419] text-[#003E58]'
                                  }`}>
                                    {notice.badgeText || 'SEGURANÇA DO TRABALHO'}
                                  </span>
                                  {notice.priority === 'high' && (
                                    <span className="hidden sm:inline-block px-2.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
                                      Alerta Crítico SST
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  {notice.date && (
                                    <span className="text-[10px] sm:text-xs font-mono tabular-nums font-black text-[#003E58] bg-[#E7F3F8] px-2.5 py-1 rounded-md border border-[#005A7D]/20">
                                      {notice.date}
                                    </span>
                                  )}
                                  {allowManageSafetyNotices && (
                                    <button
                                      onClick={() => {
                                        if (isReadOnly) {
                                          if (onBlockedAction) {
                                            onBlockedAction('Exclusão Bloqueada', 'A exclusão de comunicados não é permitida no Modo de Leitura.');
                                          }
                                          return;
                                        }
                                        onDeleteNotice(notice.id);
                                      }}
                                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                                      title="Excluir aviso"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Main Content Area */}
                              {notice.imageUrl ? (
                                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-stretch overflow-hidden">
                                  {/* Left Text Column */}
                                  <div className="lg:col-span-7 flex flex-col justify-center min-h-0 overflow-hidden pr-0 lg:pr-2">
                                    <div className="shrink-0 mb-3 border-l-4 border-[#A8D419] pl-4">
                                      <h3 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl 2xl:text-5xl font-black text-[#003E58] tracking-tight leading-snug line-clamp-3">
                                        {notice.title}
                                      </h3>
                                      {notice.subtitle && (
                                        <p className="text-xs sm:text-sm md:text-base font-black text-[#007399] uppercase tracking-wider mt-1 line-clamp-2">
                                          {notice.subtitle}
                                        </p>
                                      )}
                                    </div>
                                    <div className="pt-3 border-t border-[#005A7D]/15 overflow-hidden">
                                      <p className="text-xs sm:text-sm md:text-base lg:text-lg 2xl:text-xl font-medium text-[#0E3346] leading-relaxed overflow-hidden">
                                        {notice.description}
                                      </p>
                                    </div>
                                  </div>

                                  {/* Right Image Column */}
                                  <div className="lg:col-span-5 h-full min-h-0 rounded-xl overflow-hidden border-2 border-[#005A7D]/25 bg-[#002838] relative shadow-sm flex items-center justify-center">
                                    <img
                                      src={notice.imageUrl}
                                      alt={notice.title}
                                      className="w-full h-full object-cover object-center"
                                    />
                                    {notice.imageCaption && (
                                      <div className="absolute bottom-0 inset-x-0 bg-[#003E58]/90 border-t-2 border-[#A8D419] p-2.5 text-white text-[10px] sm:text-xs font-bold truncate">
                                        {notice.imageCaption}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                /* Full Width Text Card (No Image) */
                                <div className="flex-1 min-h-0 flex flex-col justify-center max-w-4xl mx-auto w-full text-left overflow-hidden px-2 sm:px-6">
                                  <div className="shrink-0 mb-4 border-l-4 border-[#A8D419] pl-4 sm:pl-5">
                                    <h3 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl 2xl:text-6xl font-black text-[#003E58] tracking-tight leading-tight">
                                      {notice.title}
                                    </h3>
                                    {notice.subtitle && (
                                      <p className="text-xs sm:text-sm md:text-base lg:text-lg font-black text-[#007399] uppercase tracking-widest mt-2">
                                        {notice.subtitle}
                                      </p>
                                    )}
                                  </div>
                                  <div className="pt-3 sm:pt-4 border-t border-[#005A7D]/15 overflow-hidden">
                                    <p className="text-sm sm:text-base md:text-lg lg:text-xl 2xl:text-2xl font-medium text-[#0E3346] leading-relaxed overflow-hidden">
                                      {notice.description}
                                    </p>
                                  </div>
                                </div>
                              )}

                              {/* Bottom Pagination Dots */}
                              {safetyNotices.length > 1 && (
                                <div className="pt-2 border-t border-[#005A7D]/15 flex items-center justify-center gap-1.5 shrink-0 mt-2">
                                  {safetyNotices.map((_, i) => (
                                    <button
                                      key={i}
                                      onClick={() => setActiveSafetyIndex(i)}
                                      className={`h-2 transition-all rounded-full cursor-pointer ${
                                        i === activeSafetyIndex ? 'w-8 bg-[#005A7D]' : 'w-2 bg-[#005A7D]/25 hover:bg-[#005A7D]/50'
                                      }`}
                                      title={`Ver comunicado ${i + 1}`}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </div>
                  </div>
                )}

                {/* SLIDE 10: GESTÃO DA QUALIDADE - INDICADORES DE PRODUÇÃO (EXTRUSÃO & CONVERSÃO) */}
                {activeSlideId === 10 && (
                  <React.Suspense fallback={null}>
                    <QualityProjectionSlide
                      productionData={productionData}
                      ribbonEntries={ribbonEntries}
                      goals={goals}
                      ribbonGoals={ribbonGoals}
                      dashboardMonth={dashboardMonth}
                      systemName={systemName}
                      systemLogo={systemLogo}
                      activeSubView={activeQualityPage}
                      onChangeSubView={(v) => setActiveQualityPage(v)}
                      isTvMode={effectiveTvMode}
                    />
                  </React.Suspense>
                )}
              </motion.div>
            </AnimatePresence>
          ) : (
            /* GRID VIEW: VISTA COMPLETA DA GESTÃO VISUAL (EXTRUSÃO + CORTE DE FITA + RECICLAGEM) */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 md:gap-4 h-full overflow-y-auto pr-1 pb-6">
              {/* Yesterday Card */}
              <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm overflow-hidden flex flex-col justify-between">
                <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-4 py-2">
                  <span className="text-xs font-black text-white uppercase tracking-wider block">
                    Produção Ontem (Extrusão)
                  </span>
                </div>
                <div className="px-4 py-3 text-4xl font-black text-[#042838] font-mono tabular-nums my-auto leading-none">
                  {renderWeight(metrics.yesterdayProdTotal)}
                </div>
                <div className="bg-[#E7F3F8] text-xs font-bold text-[#0B394F] px-4 py-2 border-t border-[#005A7D]/15 flex items-center justify-between">
                  <span>Corte de Fita Ontem:</span>
                  <span className="text-[#005A7D] font-mono tabular-nums font-black">{renderM2(metrics.ribbonYesterdayM2, 'text-[0.75em] font-extrabold text-[#007399] ml-0.5')}</span>
                </div>
              </div>

              {/* Goal Card */}
              <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm overflow-hidden flex flex-col justify-between">
                <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-black text-white uppercase tracking-wider">
                    Meta do Mês
                  </span>
                  <span className="text-xs font-mono font-black bg-[#A8D419] text-[#003E58] px-2 py-0.5 rounded">
                    {metrics.goalPercent.toFixed(1)}%
                  </span>
                </div>
                <div className="px-4 py-3 text-4xl font-black text-[#042838] font-mono tabular-nums my-auto leading-none">
                  {renderWeight(metrics.prodMonthTotal)}
                </div>
                <div className="bg-[#E7F3F8] text-xs font-bold text-[#003E58] px-4 py-2 border-t border-[#005A7D]/15">
                  Meta: <strong className="font-mono font-black text-[#005A7D]">{renderWeight(metrics.currentGoal, 'text-[0.75em] font-extrabold text-[#007399] ml-0.5')}</strong>
                </div>
              </div>

              {/* Corte de Fita Card (Highlight) */}
              <div className="bg-white border-2 border-[#A8D419] rounded-2xl shadow-sm overflow-hidden flex flex-col justify-between">
                <div className="bg-gradient-to-r from-[#003E58] to-[#005A7D] border-b-2 border-[#A8D419] px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-black text-[#C5F028] uppercase tracking-wider">
                    Corte de Fita (Mês)
                  </span>
                  <span className="text-[10px] font-mono font-black text-white/90">
                    NC {metrics.ribbonRejectPerc.toFixed(1)}%
                  </span>
                </div>
                <div className="px-4 py-3 text-4xl font-black text-[#005A7D] font-mono tabular-nums my-auto leading-none">
                  {renderM2(metrics.ribbonMonthM2, 'text-[0.55em] font-black text-[#007399] ml-0.5')}
                </div>
                <div className="bg-[#F3FBE3] text-xs font-extrabold text-[#003E58] px-4 py-2 border-t border-[#A8D419]/50 flex items-center justify-between">
                  <span>Projeção: <strong className="font-mono font-black">{renderM2(metrics.ribbonProjectedMonthM2, 'text-[0.75em] ml-0.5')}</strong></span>
                  <span className="font-mono">{metrics.ribbonMonthRolls.toLocaleString('pt-BR')} rolos</span>
                </div>
              </div>

              {/* Eco B Card */}
              <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm overflow-hidden flex flex-col justify-between">
                <div className="bg-[#003E58] border-b-2 border-amber-400 px-4 py-2">
                  <span className="text-xs font-black text-white uppercase tracking-wider block">
                    Total Eco B Produzido
                  </span>
                </div>
                <div className="px-4 py-3 text-4xl font-black text-amber-600 font-mono tabular-nums my-auto leading-none">
                  {renderWeight(metrics.totalEcoB)}
                </div>
                <div className="bg-[#FDF6E7] text-xs font-bold text-[#52390A] px-4 py-2 border-t border-amber-200">
                  Eco BP: {renderWeight(metrics.totalEcoBP, 'text-[0.75em] font-extrabold text-[#52390A] ml-0.5')} | Eco BM: {renderWeight(metrics.totalEcoBM, 'text-[0.75em] font-extrabold text-[#52390A] ml-0.5')}
                </div>
              </div>

              {/* Corte de Fita Machines Strip (Lintech, Ghezzi, Wultec) */}
              <div className="lg:col-span-4 bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm overflow-hidden">
                <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-black text-white uppercase tracking-wider">
                    Máquinas Corte de Fita · Acumulado do Mês
                  </span>
                  <span className="text-[10px] font-black text-[#C5F028] uppercase tracking-widest">
                    Lintech · Ghezzi · Wultec
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#005A7D]/15">
                  {(['Lintech', 'Ghezzi', 'Wultec'] as const).map((mName) => {
                    const monthVal = metrics.ribbonMachineMonthMap[mName] || 0;
                    const yestVal = metrics.ribbonMachineYesterdayMap[mName] || 0;
                    const rollsVal = metrics.ribbonMachineRollsMap[mName] || 0;
                    return (
                      <div key={mName} className="px-4 py-3 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-black text-[#005A7D] uppercase tracking-wider block">{mName}</span>
                          <span className="text-[11px] font-bold text-[#2B596E]">
                            Ontem: <strong className="font-mono text-[#042838]">{renderM2(yestVal, 'text-[0.8em] ml-0.5')}</strong>
                          </span>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-mono tabular-nums font-black text-[#003E58] leading-none">
                            {renderM2(monthVal, 'text-[0.6em] text-[#007399] ml-0.5')}
                          </div>
                          <span className="text-[10px] font-bold text-[#2B596E]">{rollsVal.toLocaleString('pt-BR')} rolos</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Big Chart Row */}
              <div className="lg:col-span-3 bg-white border border-[#005A7D]/25 rounded-2xl shadow-sm min-h-[380px] flex flex-col justify-between overflow-hidden">
                <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-5 py-2.5 flex items-center justify-between">
                  <h3 className="text-sm md:text-base font-black text-white uppercase tracking-wider">
                    Evolução Diária da Produção x Meta (Extrusão)
                  </h3>
                  <div className="flex items-center gap-4 text-xs font-extrabold text-white">
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-xs bg-[#005A7D] border border-white/50"></span> Cast 1
                    </span>
                    <span className="flex items-center gap-1.5 text-[#C5F028]">
                      <span className="w-3 h-3 rounded-xs bg-[#A8D419]"></span> Cast 2
                    </span>
                  </div>
                </div>
                <div className="w-full h-[310px] p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics.dailyChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D2E4EC" vertical={false} />
                      <XAxis dataKey="day" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 13, fontWeight: 700 }} />
                      <YAxis stroke="#005A7D" tick={{ fill: '#003E58', fontSize: 13, fontWeight: 700 }} tickFormatter={(val: number) => formatWeightStr(val)} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#ffffff', borderColor: '#005A7D', borderRadius: '0.75rem', fontWeight: 'bold' }}
                        formatter={(val: number) => [formatWeightStr(val), 'Volume']}
                      />
                      <Bar dataKey="cast1" name="Cast 1" fill="#005A7D" stackId="a" />
                      <Bar dataKey="cast2" name="Cast 2" fill="#A8D419" stackId="a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Best Operator Card */}
              <div className="bg-white border-2 border-[#A8D419] rounded-2xl shadow-md flex flex-col justify-between relative overflow-hidden">
                <div className="relative z-10 flex flex-col justify-between h-full">
                  <div className="bg-gradient-to-r from-[#003E58] to-[#005A7D] border-b-2 border-[#A8D419] px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs md:text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#C5F028]" /> Destaques do Mês
                    </span>
                    <span className="text-lg leading-none">🥇</span>
                  </div>
                  <div className="p-4 my-auto space-y-3">
                    <div>
                      <span className="text-[10px] font-black text-[#007399] uppercase tracking-widest">Extrusão</span>
                      <h4 className="text-xl lg:text-2xl font-black text-[#042838] leading-tight">{metrics.bestOperator.name}</h4>
                      <p className="text-xs font-black text-[#005A7D] uppercase tracking-wider mt-0.5">
                        {metrics.bestOperator.machine}
                      </p>
                      <div className="text-3xl font-mono tabular-nums font-black text-[#005A7D] mt-2 leading-none">
                        {renderWeight(metrics.bestOperator.totalNet)}
                      </div>
                    </div>
                    {metrics.bestEremaOperator && (
                      <div className="pt-2.5 border-t border-[#1E6B34]/15 bg-[#E8F6EC]/80 -mx-4 px-4 py-2">
                        <span className="text-[10px] font-black text-[#1E6B34] uppercase tracking-widest">Reciclagem · Erema</span>
                        <p className="text-sm font-black text-[#042838] leading-tight mt-0.5">{metrics.bestEremaOperator.name}</p>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-[11px] font-bold text-[#1E6B34] uppercase">{metrics.bestEremaOperator.machine || 'Erema'}</span>
                          <span className="text-lg font-mono tabular-nums font-black text-[#1E6B34]">
                            {renderWeight(metrics.bestEremaOperator.adjustedTotalNet ?? metrics.bestEremaOperator.totalNet, 'text-[0.7em] ml-0.5')}
                          </span>
                        </div>
                      </div>
                    )}
                    {metrics.bestRibbonOperator && (
                      <div className="pt-3 border-t border-[#005A7D]/15 bg-[#F3FBE3]/80 -mx-4 px-4 py-2.5">
                        <span className="text-[10px] font-black text-[#4B7000] uppercase tracking-widest">Corte de Fita</span>
                        <p className="text-sm font-black text-[#042838] leading-tight mt-0.5">{metrics.bestRibbonOperator.name}</p>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-[11px] font-bold text-[#2B596E] uppercase">{metrics.bestRibbonOperator.machine}</span>
                          <span className="text-lg font-mono tabular-nums font-black text-[#003E58]">
                            {renderM2(metrics.bestRibbonOperator.totalM2, 'text-[0.7em] ml-0.5')}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="bg-[#003E58] border-t-2 border-[#A8D419] px-4 py-2 text-[11px] font-black text-[#C5F028] uppercase tracking-widest text-center">
                    Líderes em Produtividade
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Modal de Gestão de Avisos de RH / Segurança */}
      {((noticeModalCategory === 'rh' && allowManageRhNotices) || (noticeModalCategory === 'safety' && allowManageSafetyNotices)) && (
        <React.Suspense fallback={null}>
          <CompanyNoticeModal
            isOpen={!!noticeModalCategory}
            onClose={() => setNoticeModalCategory(null)}
            category={noticeModalCategory}
            companyNotices={companyNotices}
            onSaveNotice={onSaveNotice}
            onDeleteNotice={onDeleteNotice}
            isReadOnly={isReadOnly}
            onBlockedAction={onBlockedAction}
          />
        </React.Suspense>
      )}

      {/* Weekly Production Summary Modal */}
      {isWeeklySummaryOpen && (
        <React.Suspense fallback={null}>
          <WeeklyProductionSummaryModal
            isOpen={isWeeklySummaryOpen}
            onClose={() => setIsWeeklySummaryOpen(false)}
            productionData={productionData}
            ribbonData={ribbonEntries}
            employees={employees}
            isReadOnly={isReadOnly}
            canView={canViewWeeklySummary}
            onBlockedAction={onBlockedAction}
          />
        </React.Suspense>
      )}

      {/* Modal de Telas Arquivadas da Gestão Visual */}
      {canConfigureProjection && isArchivedModalOpen && (
        <div
          className="fixed inset-0 z-[400] bg-[#001F2E]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsArchivedModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border-2 border-[#005A7D] shadow-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-[3px] border-[#A8D419] px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#A8D419]/20 border border-[#A8D419]/60 flex items-center justify-center text-[#C5F028] shrink-0">
                  <Archive className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black text-white uppercase tracking-wider truncate">
                    Telas Arquivadas do Painel
                  </h3>
                  <p className="text-[11px] font-semibold text-[#CBE7F2] truncate">
                    Telas arquivadas ficam ocultas aqui, no app e no link da Smart TV
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsArchivedModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar space-y-5 flex-1">
              {/* Seção: Arquivadas */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5" />
                    Ocultas / Arquivadas ({archivedSlideItems.length})
                  </h4>
                </div>
                {archivedSlideItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#005A7D]/25 bg-[#F6FAFC] px-4 py-4 text-center">
                    <p className="text-xs font-bold text-[#005A7D]">
                      Nenhuma tela arquivada no momento.
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                      Use o ícone de arquivo em qualquer aba acima ou na lista abaixo para ocultar uma tela da apresentação.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {archivedSlideItems.map(({ slideId, title }) => (
                      <div
                        key={slideId}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-amber-50/90 border border-amber-300/80"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <EyeOff className="w-4 h-4 text-amber-700 shrink-0" />
                          <span className="text-xs sm:text-sm font-black text-[#042838] uppercase tracking-wide truncate">
                            {title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreSlide(slideId)}
                          className="px-3 py-1.5 rounded-lg bg-[#005A7D] hover:bg-[#007399] text-[#C5F028] text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer shrink-0"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Seção: Ativas */}
              <div className="pt-3 border-t border-[#005A7D]/15">
                <h4 className="text-xs font-black uppercase tracking-wider text-[#005A7D] mb-2">
                  Telas Ativas na Apresentação ({orderedSlides.length})
                </h4>
                <div className="space-y-1.5">
                  {orderedSlides.map(({ slideId, title }, idx) => (
                    <div
                      key={slideId}
                      className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#F6FAFC] border border-[#005A7D]/15"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-black text-[#007399] w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="text-xs font-bold text-[#042838] uppercase tracking-wide truncate">
                          {title}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={orderedSlides.length <= 1}
                        onClick={() => handleArchiveSlide(slideId)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shrink-0 border ${
                          orderedSlides.length <= 1
                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                            : 'bg-white hover:bg-amber-50 text-[#005A7D] hover:text-amber-800 border-[#005A7D]/20 hover:border-amber-300 cursor-pointer'
                        }`}
                        title={
                          orderedSlides.length <= 1
                            ? 'Pelo menos uma tela deve permanecer ativa'
                            : `Arquivar "${title}"`
                        }
                      >
                        <Archive className="w-3 h-3" />
                        <span>Arquivar</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-[#F6FAFC] border-t border-[#005A7D]/15 px-5 py-3 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsArchivedModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-[#005A7D] hover:bg-[#007399] text-white text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
              >
                Concluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Institucional Manu Packaging (Faixa Azul Corporativo + Verde Lima + Celebração Ano Novo 2027) */}
      <footer className="relative z-10 bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#003E58] border-t-[3px] border-[#A8D419] flex flex-col shrink-0 shadow-md overflow-hidden">
        <FooterNewYearCelebration />

        <div className="px-4 md:px-6 py-1 flex items-center justify-between text-[10px] md:text-[11px] font-bold text-[#D6EFF8] gap-4">
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <span className="flex items-center gap-2 text-white font-black uppercase tracking-wider shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#C5F028]"></span> Gestão Visual Industrial
            </span>
            <span className="hidden md:inline text-white/25">|</span>
            <span className="hidden md:inline truncate">
              Slide <strong className="text-[#C5F028] font-mono tabular-nums">{safeCurrentSlide + 1}/{orderedSlides.length}</strong> · {SLIDE_TITLES_BY_ID[activeSlideId] || ''}
            </span>
            <span className="hidden lg:inline text-white/25">|</span>
            <span className="hidden lg:inline shrink-0">
              Rotação: <strong className="text-[#C5F028] font-mono tabular-nums">{slideDuration}s</strong>
            </span>
          </div>

          <div className="hidden xl:flex items-center gap-2 px-4 border-x border-white/20 text-[#C5F028] font-black uppercase tracking-[0.18em] text-[10px] shrink-0">
            <span>UMA NOVA GESTÃO, UM NOVO AMBIENTE</span>
            <span className="text-amber-300/60">·</span>
            <span className="inline-flex items-center gap-1 text-amber-200">
              <Sparkles className="w-3 h-3 text-amber-300" /> FELIZ ANO NOVO · 2027
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0 text-[#CBE7F2]">
            <span className="truncate">
              {isVideoCapturing
                ? `Gestão Visual · Vídeo TV (${currentTime.toLocaleDateString('pt-BR')})`
                : isStandaloneTv
                ? 'Transmissão Contínua Smart TV · Tempo Real'
                : isScreensaver
                ? 'Protetor de Tela · Mexa o mouse ou pressione ESC'
                : 'Pressione ESC ou clique em Voltar para sair'}
            </span>
          </div>
        </div>
      </footer>

      {/* Floating Screensaver Alert */}
      {!isStandaloneTv && !isVideoCapturing && isScreensaver && (
        <div className="fixed bottom-16 md:bottom-[70px] left-1/2 -translate-x-1/2 z-[300] bg-[#003E58]/95 text-white backdrop-blur-md px-5 sm:px-7 py-3 rounded-xl shadow-2xl border-2 border-[#A8D419] flex items-center gap-3 sm:gap-4 animate-in fade-in slide-in-from-bottom-6 duration-300 pointer-events-auto">
          <span className="w-2.5 h-2.5 rounded-full bg-[#C5F028] shrink-0"></span>
          <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 text-left">
            <span className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#C5F028]">Protetor de Tela Ativo</span>
            <span className="text-[11px] sm:text-xs font-medium text-[#D6EFF8]">Mexa o mouse ou pressione qualquer tecla para voltar</span>
          </div>
          <button
            onClick={onExitScreensaver || onClose}
            className="ml-1 sm:ml-2 px-3 sm:px-4 py-1.5 bg-[#A8D419] hover:bg-[#C5F028] text-[#003E58] rounded-lg text-xs font-black uppercase tracking-wider shadow-sm transition-all active:scale-95 cursor-pointer whitespace-nowrap"
          >
            Retomar
          </button>
        </div>
      )}

    </div>

    {/* Modal de Geração de Vídeo MP4 para Pen Drive da Smart TV (fora da área capturada) */}
    <ProjectionVideoExportModal
      isOpen={isVideoExportModalOpen}
      onClose={() => {
        if (isVideoExporting) return;
        setIsVideoExportModalOpen(false);
      }}
      availableSlides={videoExportSlideOptions}
      defaultSecondsPerSlide={slideDuration}
      isExporting={isVideoExporting}
      progress={videoExportProgress}
      generatedVideo={generatedTvVideo}
      errorMessage={videoExportError}
      onStartExport={handleStartVideoExport}
      onCancelExport={handleCancelVideoExport}
      onResetResult={handleResetGeneratedVideo}
    />
    </>
  );
};
