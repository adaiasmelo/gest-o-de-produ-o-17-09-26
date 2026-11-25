import { UserActivityLog, UserActivityType } from '../types';

const ACTIVITY_CACHE_KEY = 'manupackaging_user_activity_logs_cache';
const MAX_LOCAL_CACHE = 80;

interface LastNavigationTracker {
  screen: string;
  subScreen?: string;
  timestamp: number;
}

let lastNavigation: LastNavigationTracker = {
  screen: '',
  subScreen: '',
  timestamp: 0
};

export const loadActivityLogsFromCache = (): UserActivityLog[] => {
  try {
    const raw = localStorage.getItem(ACTIVITY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn('Erro ao carregar cache de atividades:', e);
    return [];
  }
};

export const saveActivityLogsToCache = (logs: UserActivityLog[]) => {
  try {
    const trimmed = logs.slice(0, MAX_LOCAL_CACHE);
    localStorage.setItem(ACTIVITY_CACHE_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.warn('Erro ao salvar cache de atividades:', e);
  }
};

export interface RecordActivityParams {
  user?: {
    id?: string;
    name: string;
    registration: string;
    role: string;
  } | null;
  type: UserActivityType;
  screen: string;
  subScreen?: string;
  action: string;
  details?: string;
}

/**
 * Registra histórico de navegação de telas e ações 100% localmente no dispositivo
 * (zero escrita ou broadcast Realtime na tabela `settings` do Supabase).
 */
export const recordUserActivity = async ({
  user,
  type,
  screen,
  subScreen,
  action,
  details
}: RecordActivityParams): Promise<UserActivityLog | null> => {
  if (!user || !user.name) return null;

  const nowMs = Date.now();

  if (type === 'screen_view') {
    if (
      lastNavigation.screen === screen &&
      lastNavigation.subScreen === (subScreen || '') &&
      nowMs - lastNavigation.timestamp < 30000
    ) {
      return null;
    }
    lastNavigation = {
      screen,
      subScreen: subScreen || '',
      timestamp: nowMs
    };
  }

  const id = `${nowMs.toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
  const timestamp = new Date().toISOString();
  const device = typeof window !== 'undefined' && window.innerWidth < 768 ? 'Mobile' : 'Desktop';

  const newLog: UserActivityLog = {
    id,
    userId: user.id || user.registration,
    name: user.name,
    registration: user.registration,
    role: user.role,
    type,
    screen,
    subScreen: subScreen || undefined,
    action,
    details: details || undefined,
    timestamp,
    device
  };

  try {
    const cached = loadActivityLogsFromCache();
    const updated = [newLog, ...cached.filter(c => c.id !== id)].slice(0, MAX_LOCAL_CACHE);
    saveActivityLogsToCache(updated);
  } catch (err) {
    console.warn('Falha ao atualizar cache local de atividade:', err);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('user_activity_recorded', { detail: newLog }));
  }

  return newLog;
};

/**
 * Escuta histórico local de atividades (zero tráfego de rede / Realtime no Supabase).
 */
export const subscribeUserActivities = (
  onData: (logs: UserActivityLog[]) => void,
  _onError?: (error: any) => void
) => {
  const cached = loadActivityLogsFromCache();
  if (cached.length > 0) {
    onData(cached);
  }

  let isActive = true;

  const handleLocalEvent = (e: Event) => {
    const custom = e as CustomEvent<UserActivityLog>;
    if (custom.detail && isActive) {
      onData(loadActivityLogsFromCache());
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('user_activity_recorded', handleLocalEvent);
  }

  return () => {
    isActive = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('user_activity_recorded', handleLocalEvent);
    }
  };
};

/**
 * Limpa histórico local de atividades (zero escrita no Supabase).
 */
export const clearUserActivities = async (logsToDelete: UserActivityLog[]) => {
  if (logsToDelete.length === 0) return;
  saveActivityLogsToCache([]);
};
