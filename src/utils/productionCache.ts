import { ProductionEntry, RibbonCuttingEntry } from '../types';

export interface GenericDocChange<T = Record<string, any>> {
  type: 'added' | 'modified' | 'removed';
  doc: {
    id: string;
    data: () => T;
  };
}

export const PROD_CACHE_KEY = 'manupackaging_production_v2';
export const PROD_CACHE_LEGACY_KEY = 'manupackaging_production';
export const PROD_LAST_SYNC_KEY = 'manupackaging_production_last_sync';
export const PROD_DELETED_IDS_KEY = 'manupackaging_production_deleted_ids';

export const RIBBON_CACHE_KEY = 'manupackaging_ribbon_v2';
export const RIBBON_LAST_SYNC_KEY = 'manupackaging_ribbon_last_sync';

export function getLocalDeletedProductionIds(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const val = localStorage.getItem(PROD_DELETED_IDS_KEY);
    if (!val) return [];
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordLocalDeletedProductionIds(ids: string[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !ids.length) return;
    const current = new Set(getLocalDeletedProductionIds());
    ids.forEach(id => { if (id) current.add(String(id)); });
    localStorage.setItem(PROD_DELETED_IDS_KEY, JSON.stringify(Array.from(current)));
  } catch (e) {
    console.warn('Erro ao salvar deleted IDs:', e);
  }
}

export function removeLocalDeletedProductionId(id: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage || !id) return;
    const current = new Set(getLocalDeletedProductionIds());
    if (current.has(String(id))) {
      current.delete(String(id));
      localStorage.setItem(PROD_DELETED_IDS_KEY, JSON.stringify(Array.from(current)));
    }
  } catch (e) {
    console.warn('Erro ao remover deleted ID:', e);
  }
}

export const PROD_CACHE_VERSION = 3;

export interface CachedProductionEnvelope {
  version: number;
  lastSyncTime: string | null;
  savedAt: number;
  entries: ProductionEntry[];
  isTruncated?: boolean;
}

export interface CachedRibbonEnvelope {
  version: number;
  lastSyncTime: string | null;
  savedAt: number;
  entries: RibbonCuttingEntry[];
}

// Cache em RAM garante que Smart TVs (com localStorage reduzido) nunca percam o cursor de sincronização delta
let memoryProductionEnvelope: CachedProductionEnvelope | null = null;
let memoryRibbonEnvelope: CachedRibbonEnvelope | null = null;

/**
 * Filtra e valida um apontamento garantindo que pertence ao período ativo (>= 2026)
 */
export function isValidProductionEntry(entry: any): entry is ProductionEntry {
  if (!entry || typeof entry !== 'object' || !entry.id || !entry.date) return false;
  const year = parseInt(String(entry.date).split('-')[0], 10);
  return !isNaN(year) && year >= 2026;
}

/**
 * Remove duplicatas de lançamentos usando ID primário e chave de negócio (data + máquina + turno + operador).
 * Se houver dois registros com dados conflitantes ou IDs gerados em aparelhos diferentes (ex: João Augusto duplicado),
 * preserva o mais recente ou mais completo.
 */
export function deduplicateProductionEntries(entries: ProductionEntry[]): ProductionEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  
  const deletedSet = new Set(getLocalDeletedProductionIds());
  const idMap = new Map<string, ProductionEntry>();
  const businessMap = new Map<string, ProductionEntry>();

  // Ordena com os mais recentes (maior data ou updatedAt) primeiro
  const sorted = [...entries].filter(isValidProductionEntry).filter(e => !deletedSet.has(e.id)).sort((a, b) => {
    const timeA = a.updatedAt || a.date || '';
    const timeB = b.updatedAt || b.date || '';
    return timeB.localeCompare(timeA) || (b.id || '').localeCompare(a.id || '');
  });

  for (const entry of sorted) {
    if (!entry.id || idMap.has(entry.id) || deletedSet.has(entry.id)) {
      continue;
    }

    // Normaliza chave de negócio para evitar registros duplicados do mesmo operador no mesmo turno/máquina/dia
    const normDate = (entry.date || '').trim();
    const normMachine = (entry.machine || '').trim().toLowerCase();
    const normShift = (entry.shift || '').trim().toLowerCase();
    const normOperator = (entry.operator || '').trim().toUpperCase();

    // Se for dia sem produção ou manutenção explícita, inclui chave de motivo para permitir paradas distintas
    const isSpecial = entry.isNoWorkDay || entry.isMaintenanceEntry;
    const businessKey = isSpecial 
      ? `${normDate}_${normMachine}_${normShift}_${entry.id}` 
      : `${normDate}_${normMachine}_${normShift}_${normOperator}`;

    if (businessMap.has(businessKey)) {
      // Já existe um registro ativo para este operador neste turno e máquina na mesma data. Ignora duplicata!
      continue;
    }

    idMap.set(entry.id, entry);
    businessMap.set(businessKey, entry);
  }

  return Array.from(idMap.values()).sort(
    (a, b) => (b.date || '').localeCompare(a.date || '') || (b.id || '').localeCompare(a.id || '')
  );
}

/**
 * Carrega instantaneamente os dados de produção do localStorage (0ms de latência)
 * Executado na inicialização do estado para que o dashboard nunca apareça vazio.
 */
export function loadProductionCache(): {
  entries: ProductionEntry[];
  lastSyncTime: string | null;
  isLoadedFromCache: boolean;
  isComplete: boolean;
} {
  if (memoryProductionEnvelope && memoryProductionEnvelope.entries.length > 0 && memoryProductionEnvelope.isTruncated !== true) {
    return {
      entries: memoryProductionEnvelope.entries,
      lastSyncTime: memoryProductionEnvelope.lastSyncTime,
      isLoadedFromCache: true,
      isComplete: true
    };
  }

  if (typeof window === 'undefined' || !window.localStorage) {
    return { entries: [], lastSyncTime: null, isLoadedFromCache: false, isComplete: false };
  }

  try {
    // 1. Tentar formato estruturado com metadados de sincronização
    const v2Raw = localStorage.getItem(PROD_CACHE_KEY);
    if (v2Raw) {
      const parsed: CachedProductionEnvelope = JSON.parse(v2Raw);
      if (Array.isArray(parsed.entries) && parsed.entries.length > 0) {
        const validEntries = deduplicateProductionEntries(parsed.entries.filter(isValidProductionEntry));
        // Caches antigos (version < 3) podem ter sido truncados para 500 registros por QuotaExceededError;
        // força 1 única ressincronização completa para restaurar todo o histórico (Jan-Dez) e depois mantém delta leve.
        const isComplete =
          (parsed.version || 0) >= PROD_CACHE_VERSION &&
          parsed.isTruncated !== true;
        const resolvedLastSync = isComplete ? (parsed.lastSyncTime || localStorage.getItem(PROD_LAST_SYNC_KEY) || null) : null;
        if (isComplete) {
          memoryProductionEnvelope = {
            version: PROD_CACHE_VERSION,
            lastSyncTime: resolvedLastSync,
            savedAt: parsed.savedAt || Date.now(),
            entries: validEntries,
            isTruncated: false
          };
        }
        return {
          entries: validEntries,
          lastSyncTime: resolvedLastSync,
          isLoadedFromCache: true,
          isComplete
        };
      }
    }

    // 2. Fallback para formato legado simples (será migrado para v3 sem duplicidade no próximo save)
    const legacyRaw = localStorage.getItem(PROD_CACHE_LEGACY_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const validEntries = deduplicateProductionEntries(parsed.filter(isValidProductionEntry));
        return {
          entries: validEntries,
          lastSyncTime: null,
          isLoadedFromCache: true,
          isComplete: false
        };
      }
    }
  } catch (err) {
    console.warn('Falha ao ler cache de produção do localStorage:', err);
  }

  return { entries: [], lastSyncTime: null, isLoadedFromCache: false, isComplete: false };
}

/**
 * Salva os dados de produção no localStorage de forma enxuta (cópia única sem duplicar chave legada)
 * para evitar QuotaExceededError e preservar todos os meses do ano sem desperdício de egress no Supabase.
 */
export function saveProductionCache(entries: ProductionEntry[], lastSyncTime?: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;

  const deletedSet = new Set(getLocalDeletedProductionIds());
  const validEntries = entries.filter(isValidProductionEntry).filter(e => !deletedSet.has(e.id));
  const syncTime = lastSyncTime || new Date().toISOString();

  // Remove a chave legada duplicada para liberar imediatamente ~50% do espaço em localStorage
  try {
    localStorage.removeItem(PROD_CACHE_LEGACY_KEY);
  } catch {}

  const envelope: CachedProductionEnvelope = {
    version: PROD_CACHE_VERSION,
    lastSyncTime: syncTime,
    savedAt: Date.now(),
    entries: validEntries,
    isTruncated: false
  };

  // Sempre preserva cópia completa em memória RAM (evita loop de download completo em Smart TVs)
  memoryProductionEnvelope = envelope;

  try {
    localStorage.setItem(PROD_CACHE_KEY, JSON.stringify(envelope));
    localStorage.setItem(PROD_LAST_SYNC_KEY, syncTime);
  } catch (err: any) {
    // Tratar QuotaExceededError limpando caches temporários e secundários antes de tentar gravar tudo novamente
    if (err?.name === 'QuotaExceededError' || err?.code === 22) {
      console.warn('Quota de localStorage atingida ao salvar produção. Liberando caches secundários...');
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (
            key &&
            (key === PROD_CACHE_LEGACY_KEY ||
              key.startsWith('temp_') ||
              key.includes('_debug_') ||
              key.startsWith('cache_pdf_') ||
              key === 'sb_cache_training_records' ||
              key === 'sb_cache_operator_training_sheets' ||
              key === 'sb_cache_personnel_logs' ||
              key === 'sb_cache_stock_entries')
          ) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((k) => {
          try { localStorage.removeItem(k); } catch {}
        });

        // Tenta salvar novamente a base completa
        localStorage.setItem(PROD_CACHE_KEY, JSON.stringify(envelope));
        localStorage.setItem(PROD_LAST_SYNC_KEY, syncTime);
      } catch {
        // Último recurso: marca como truncado e sem lastSyncTime para nunca mascarar meses faltantes
        try {
          const partialEnvelope: CachedProductionEnvelope = {
            version: PROD_CACHE_VERSION,
            lastSyncTime: null,
            savedAt: Date.now(),
            entries: validEntries.slice(0, 500),
            isTruncated: true
          };
          localStorage.setItem(PROD_CACHE_KEY, JSON.stringify(partialEnvelope));
        } catch {}
      }
    }
  }
}

/**
 * Mescla incrementalmente as alterações recebidas do Firestore (snap.docChanges)
 * com o estado atual em cache na memória, evitando refazer o array inteiro se nada mudou.
 */
export function mergeProductionDocChanges(
  currentEntries: ProductionEntry[],
  docChanges: GenericDocChange[],
  options?: {
    sanitizeShift?: (shift: string, machine: string) => string;
    upgradeName?: (name: string) => string;
    isInitialSnapshot?: boolean;
    allLiveDocIds?: Set<string>;
  }
): {
  updatedEntries: ProductionEntry[];
  hasChanges: boolean;
  addedCount: number;
  modifiedCount: number;
  removedCount: number;
} {
  if (!docChanges || docChanges.length === 0) {
    return {
      updatedEntries: currentEntries,
      hasChanges: false,
      addedCount: 0,
      modifiedCount: 0,
      removedCount: 0
    };
  }

  const deletedSet = new Set(getLocalDeletedProductionIds());
  const entriesMap = new Map<string, ProductionEntry>();
  currentEntries.forEach(item => {
    if (item && item.id && !deletedSet.has(item.id)) {
      entriesMap.set(item.id, item);
    }
  });

  let hasChanges = false;
  let addedCount = 0;
  let modifiedCount = 0;
  let removedCount = 0;

  // No carregamento inicial, se fornecido conjunto com todos os IDs vivos do Firestore,
  // removemos do cache local qualquer apontamento que tenha sido deletado na nuvem enquanto offline.
  if (options?.isInitialSnapshot && options?.allLiveDocIds) {
    const liveIds = options.allLiveDocIds;
    for (const cachedId of Array.from(entriesMap.keys())) {
      if (!liveIds.has(cachedId)) {
        entriesMap.delete(cachedId);
        hasChanges = true;
        removedCount++;
      }
    }
  }

  const sanitizeShiftFn = options?.sanitizeShift || ((s) => s || '1º Turno');
  const upgradeNameFn = options?.upgradeName || ((n) => n || '');

  for (const change of docChanges) {
    const docId = change.doc.id;

    // Se o apontamento foi excluído pelo usuário na Gestão de Produção, nunca deve ser recriado!
    if (deletedSet.has(docId)) {
      if (entriesMap.has(docId)) {
        entriesMap.delete(docId);
        hasChanges = true;
        removedCount++;
      }
      continue;
    }

    if (change.type === 'removed') {
      if (entriesMap.has(docId)) {
        entriesMap.delete(docId);
        hasChanges = true;
        removedCount++;
      }
      continue;
    }

    // added ou modified
    const rawData = change.doc.data() as ProductionEntry;
    const sanitizedShift = sanitizeShiftFn(rawData.shift, rawData.machine);
    const upgradedOperator = upgradeNameFn(rawData.operator);

    const entry: ProductionEntry = {
      ...rawData,
      id: docId,
      shift: sanitizedShift,
      operator: upgradedOperator
    };

    if (!isValidProductionEntry(entry)) {
      if (entriesMap.has(docId)) {
        entriesMap.delete(docId);
        hasChanges = true;
      }
      continue;
    }

    const existing = entriesMap.get(docId);

    if (!existing) {
      entriesMap.set(docId, entry);
      hasChanges = true;
      addedCount++;
    } else {
      // Verificar se o documento realmente mudou para evitar render desnecessário
      const isIdentical = 
        (existing.updatedAt && entry.updatedAt && existing.updatedAt === entry.updatedAt) ||
        (
          existing.netWeight === entry.netWeight &&
          existing.grossWeight === entry.grossWeight &&
          existing.operator === entry.operator &&
          existing.shift === entry.shift &&
          existing.machine === entry.machine &&
          existing.date === entry.date &&
          existing.borraTotal === entry.borraTotal &&
          existing.ecoA === entry.ecoA &&
          existing.ecoBP === entry.ecoBP &&
          existing.ecoBM === entry.ecoBM &&
          existing.volumes === entry.volumes &&
          existing.tubetes === entry.tubetes &&
          existing.manutencaoMin === entry.manutencaoMin &&
          existing.processoMin === entry.processoMin &&
          existing.outrosMin === entry.outrosMin &&
          existing.manutencaoMotivo === entry.manutencaoMotivo &&
          existing.processoMotivo === entry.processoMotivo &&
          existing.outrosMotivo === entry.outrosMotivo
        );

      if (!isIdentical) {
        entriesMap.set(docId, entry);
        hasChanges = true;
        modifiedCount++;
      }
    }
  }

  if (!hasChanges) {
    return {
      updatedEntries: currentEntries,
      hasChanges: false,
      addedCount: 0,
      modifiedCount: 0,
      removedCount: 0
    };
  }

  const rawList = Array.from(entriesMap.values());
  const updatedEntries = deduplicateProductionEntries(rawList);

  return {
    updatedEntries,
    hasChanges: true,
    addedCount,
    modifiedCount,
    removedCount
  };
}

/**
 * Cache para Corte de Fita (Ribbon Cutting)
 */
export function loadRibbonCache(): {
  entries: RibbonCuttingEntry[];
  lastSyncTime: string | null;
  isLoadedFromCache: boolean;
} {
  if (memoryRibbonEnvelope && memoryRibbonEnvelope.entries.length > 0) {
    return {
      entries: memoryRibbonEnvelope.entries,
      lastSyncTime: memoryRibbonEnvelope.lastSyncTime,
      isLoadedFromCache: true
    };
  }

  if (typeof window === 'undefined' || !window.localStorage) {
    return { entries: [], lastSyncTime: null, isLoadedFromCache: false };
  }

  try {
    const raw = localStorage.getItem(RIBBON_CACHE_KEY);
    if (raw) {
      const parsed: CachedRibbonEnvelope = JSON.parse(raw);
      if (Array.isArray(parsed.entries) && parsed.entries.length > 0) {
        const sorted = parsed.entries.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        const resolvedLastSync = parsed.lastSyncTime || localStorage.getItem(RIBBON_LAST_SYNC_KEY) || null;
        memoryRibbonEnvelope = {
          version: 2,
          lastSyncTime: resolvedLastSync,
          savedAt: parsed.savedAt || Date.now(),
          entries: sorted
        };
        return {
          entries: sorted,
          lastSyncTime: resolvedLastSync,
          isLoadedFromCache: true
        };
      }
    }
  } catch (err) {
    console.warn('Falha ao ler cache de corte de fita:', err);
  }

  return { entries: [], lastSyncTime: null, isLoadedFromCache: false };
}

export function saveRibbonCache(entries: RibbonCuttingEntry[], lastSyncTime?: string): void {
  const syncTime = lastSyncTime || new Date().toISOString();
  const envelope: CachedRibbonEnvelope = {
    version: 2,
    lastSyncTime: syncTime,
    savedAt: Date.now(),
    entries
  };
  memoryRibbonEnvelope = envelope;

  if (typeof window === 'undefined' || !window.localStorage) return;

  try {
    localStorage.setItem(RIBBON_CACHE_KEY, JSON.stringify(envelope));
    localStorage.setItem(RIBBON_LAST_SYNC_KEY, syncTime);
  } catch (_) {}
}

export function mergeRibbonDocChanges(
  currentEntries: RibbonCuttingEntry[],
  docChanges: GenericDocChange[]
): {
  updatedEntries: RibbonCuttingEntry[];
  hasChanges: boolean;
} {
  if (!docChanges || docChanges.length === 0) {
    return { updatedEntries: currentEntries, hasChanges: false };
  }

  const map = new Map<string, RibbonCuttingEntry>();
  currentEntries.forEach(item => {
    if (item && item.id) map.set(item.id, item);
  });

  let hasChanges = false;

  for (const change of docChanges) {
    const docId = change.doc.id;
    if (change.type === 'removed') {
      if (map.has(docId)) {
        map.delete(docId);
        hasChanges = true;
      }
      continue;
    }

    const data = { ...change.doc.data(), id: docId } as RibbonCuttingEntry;
    const existing = map.get(docId);

    if (!existing || JSON.stringify(existing) !== JSON.stringify(data)) {
      map.set(docId, data);
      hasChanges = true;
    }
  }

  if (!hasChanges) {
    return { updatedEntries: currentEntries, hasChanges: false };
  }

  const updatedEntries = Array.from(map.values()).sort(
    (a, b) => (b.date || '').localeCompare(a.date || '')
  );

  return { updatedEntries, hasChanges: true };
}
