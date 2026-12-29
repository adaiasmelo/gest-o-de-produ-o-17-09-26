import {
  fetchSettingsKeyCachedFromSupabase,
  isSupabaseOfflineActive,
  saveSettingsToSupabase,
} from '../lib/supabase';
import { PcpDataset } from '../types/pcpPlanning';
import { DEFAULT_PCP_CAPACITIES, DEFAULT_PCP_RECIPES } from '../utils/pcpPlanningCalculations';
import { getLocalIsoDate } from '../utils/stockManagementCalculations';

const PCP_LOCAL_STORAGE_KEY = 'manupack_pcp_planning_dataset_v1';
const PCP_SUPABASE_SETTINGS_KEY = 'pcp_planning_dataset_v1';

export function createInitialPcpDataset(): PcpDataset {
  const today = getLocalIsoDate();
  return {
    activeOrders: [],
    activeLoadId: null,
    activeFileName: null,
    activeFileDate: null,
    deductionBaseDate: today,
    manualProducedOverrides: {},
    recipes: {
      ATX: { ...DEFAULT_PCP_RECIPES.ATX },
      LC: { ...DEFAULT_PCP_RECIPES.LC },
    },
    capacities: { ...DEFAULT_PCP_CAPACITIES },
    loadHistory: [],
    requisitionHistory: [],
    updatedAt: new Date().toISOString(),
  };
}

function normalizeDataset(raw: Partial<PcpDataset> | null | undefined): PcpDataset {
  const base = createInitialPcpDataset();
  if (!raw || typeof raw !== 'object') return base;
  const rawRecipes = raw.recipes as
    | (Partial<PcpDataset['recipes']> & { AT?: PcpDataset['recipes']['ATX'] })
    | undefined;

  const normalizedOrders = Array.isArray(raw.activeOrders)
    ? raw.activeOrders.map((o) => ({
        ...o,
        extrusionType:
          (o.extrusionType as unknown as string) === 'AT' ? 'ATX' : o.extrusionType,
      }))
    : [];

  const normalizedLoadHistory = Array.isArray(raw.loadHistory)
    ? raw.loadHistory.map((item) => {
        const legacySum = item.summary as typeof item.summary & { totalKgAT?: number };
        return {
          ...item,
          summary: {
            ...legacySum,
            totalKgATX:
              typeof legacySum.totalKgATX === 'number'
                ? legacySum.totalKgATX
                : Number(legacySum.totalKgAT) || 0,
          },
        };
      })
    : [];

  const normalizedReqHistory = Array.isArray(raw.requisitionHistory)
    ? raw.requisitionHistory.map((req) => {
        const legacyExt = req.extrusionTotals as typeof req.extrusionTotals & {
          atRemainingKg?: number;
        };
        return {
          ...req,
          extrusionTotals: {
            ...legacyExt,
            atxRemainingKg:
              typeof legacyExt.atxRemainingKg === 'number'
                ? legacyExt.atxRemainingKg
                : Number(legacyExt.atRemainingKg) || 0,
          },
          resinLines: Array.isArray(req.resinLines)
            ? req.resinLines.map((line) => ({
                ...line,
                groupLabel: line.groupLabel.replace('(ATEX)', '(ATX)'),
              }))
            : [],
        };
      })
    : [];

  return {
    activeOrders: normalizedOrders,
    activeLoadId: raw.activeLoadId ?? null,
    activeFileName: raw.activeFileName ?? null,
    activeFileDate: raw.activeFileDate ?? null,
    deductionBaseDate: raw.deductionBaseDate || base.deductionBaseDate,
    manualProducedOverrides:
      raw.manualProducedOverrides && typeof raw.manualProducedOverrides === 'object'
        ? raw.manualProducedOverrides
        : {},
    recipes: {
      ATX: {
        ...DEFAULT_PCP_RECIPES.ATX,
        ...(rawRecipes?.ATX || rawRecipes?.AT || {}),
      },
      LC: {
        ...DEFAULT_PCP_RECIPES.LC,
        ...(rawRecipes?.LC || {}),
      },
    },
    capacities: {
      ...DEFAULT_PCP_CAPACITIES,
      ...(raw.capacities || {}),
    },
    loadHistory: normalizedLoadHistory,
    requisitionHistory: normalizedReqHistory,
    updatedAt: raw.updatedAt || base.updatedAt,
  };
}

export function loadLocalPcpDataset(): PcpDataset {
  if (typeof window === 'undefined') return createInitialPcpDataset();
  try {
    const raw = localStorage.getItem(PCP_LOCAL_STORAGE_KEY);
    if (!raw) return createInitialPcpDataset();
    return normalizeDataset(JSON.parse(raw));
  } catch {
    return createInitialPcpDataset();
  }
}

export function saveLocalPcpDataset(dataset: PcpDataset): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PCP_LOCAL_STORAGE_KEY, JSON.stringify(dataset));
  } catch {
    // ignore storage quota errors
  }
}

export async function savePcpDataset(dataset: PcpDataset): Promise<void> {
  const stamped: PcpDataset = {
    ...dataset,
    updatedAt: new Date().toISOString(),
  };
  saveLocalPcpDataset(stamped);
  if (isSupabaseOfflineActive()) return;
  try {
    await saveSettingsToSupabase(PCP_SUPABASE_SETTINGS_KEY, stamped);
  } catch {
    // mantém persistência local sem interromper fluxo do usuário
  }
}

let lastPcpRemoteFetchAt = 0;
const PCP_REMOTE_FETCH_COOLDOWN_MS = 60_000;

export async function fetchRemotePcpDataset(force = false): Promise<PcpDataset> {
  const local = loadLocalPcpDataset();
  if (isSupabaseOfflineActive()) return local;

  const now = Date.now();
  if (!force && lastPcpRemoteFetchAt > 0 && now - lastPcpRemoteFetchAt < PCP_REMOTE_FETCH_COOLDOWN_MS) {
    return local;
  }
  lastPcpRemoteFetchAt = now;

  try {
    const remote = await fetchSettingsKeyCachedFromSupabase<Partial<PcpDataset>>(
      PCP_SUPABASE_SETTINGS_KEY,
      force
    );
    if (!remote) return local;
    const normalized = normalizeDataset(remote);
    // Preserva o mais recente entre local e remoto
    if (local.updatedAt && normalized.updatedAt && local.updatedAt > normalized.updatedAt) {
      return local;
    }
    saveLocalPcpDataset(normalized);
    return normalized;
  } catch {
    return local;
  }
}
