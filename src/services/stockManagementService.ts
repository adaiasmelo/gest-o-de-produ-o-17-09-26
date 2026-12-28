import {
  fetchKvCollectionFromSupabase,
  saveKvCollectionToSupabase,
  fetchSettingsKeyCachedFromSupabase,
  saveSettingsToSupabase,
  subscribeSupabaseTableChanges,
} from '../lib/supabase';
import {
  StockMaterial,
  StockMovementEntry,
  StockConsumptionComplement,
  StockOutputComplement,
  StockEremaProcessRecord,
  StockDailyClosing,
  StockAuditEntry,
  StockComplianceConfig,
  StockManagementDataset,
} from '../types/stockManagement';

import {
  buildFactorySeedMaterials,
  mergeFactorySeedMaterialsIdempotent,
  migrateStockRecordsToDecemberCatalog,
} from '../data/stockFactoryMaterialsSeed';
import {
  reconcileAuditedClosings,
  OFFICIAL_STOCK_START_DATE,
} from '../data/stockAuditedClosingsSeed';

export const STOCK_STORAGE_KEYS = {
  materials: 'manupack_stock_materials_v1',
  entries: 'manupack_stock_entries_v2',
  consumptionComplements: 'manupack_stock_consumption_complements_v2',
  outputComplements: 'manupack_stock_output_complements_v2',
  eremaRecords: 'manupack_stock_erema_records_v2',
  closings: 'manupack_stock_daily_closings_v2',
  auditLogs: 'manupack_stock_audit_logs_v2',
  config: 'manupack_stock_config_v1',
} as const;

export const STOCK_SUPABASE_KEYS = {
  materials: 'stock_mgmt_materials',
  entries: 'stock_mgmt_entries',
  consumptionComplements: 'stock_mgmt_consumption_complements',
  outputComplements: 'stock_mgmt_output_complements',
  eremaRecords: 'stock_mgmt_erema_records',
  closings: 'stock_mgmt_daily_closings',
  auditLogs: 'stock_mgmt_audit_logs',
  config: 'stock_mgmt_config',
} as const;

export const DEFAULT_STOCK_COMPLIANCE_CONFIG: StockComplianceConfig = {
  warningThresholdPct: 0.5,
  criticalThresholdPct: 1.0,
  alertNegativeStock: true,
  alertUncountedDay: true,
  alertUnclosedDay: true,
};

/**
 * Cadastro inicial oficial de dezembro com os 156 itens (cadastro-dezembro.csv):
 * Insumos = 116, Matéria-prima = 18, Produto acabado = 22.
 * Quantidades do CSV são ignoradas; saldos vêm exclusivamente dos lançamentos do sistema.
 */
export function createInitialStockMaterials(): StockMaterial[] {
  return buildFactorySeedMaterials();
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadLocalStockDataset(): StockManagementDataset {
  const storedMaterials = readLocalJson<StockMaterial[] | null>(STOCK_STORAGE_KEYS.materials, null);
  const merged =
    Array.isArray(storedMaterials) && storedMaterials.length > 0
      ? mergeFactorySeedMaterialsIdempotent(storedMaterials)
      : { materials: buildFactorySeedMaterials(), addedCount: 156, changed: true };

  if (merged.changed) {
    writeLocalJson(STOCK_STORAGE_KEYS.materials, merged.materials);
  }

  const storedConfig = readLocalJson<Partial<StockComplianceConfig> | null>(STOCK_STORAGE_KEYS.config, null);
  const rawClosings = readLocalJson<StockDailyClosing[]>(STOCK_STORAGE_KEYS.closings, []);
  const rawAudit = readLocalJson<StockAuditEntry[]>(STOCK_STORAGE_KEYS.auditLogs, []);
  const rawEntries = readLocalJson<StockMovementEntry[]>(STOCK_STORAGE_KEYS.entries, []);
  const rawConsumption = readLocalJson<StockConsumptionComplement[]>(STOCK_STORAGE_KEYS.consumptionComplements, []);
  const rawOutputs = readLocalJson<StockOutputComplement[]>(STOCK_STORAGE_KEYS.outputComplements, []);
  const rawErema = readLocalJson<StockEremaProcessRecord[]>(STOCK_STORAGE_KEYS.eremaRecords, []);

  // 1. Transfere referências de saldos/movimentações/fechamentos para os códigos/unidades oficiais do cadastro de dezembro (156)
  const migrated = migrateStockRecordsToDecemberCatalog({
    materials: merged.materials,
    entries: rawEntries,
    consumptionComplements: rawConsumption,
    outputComplements: rawOutputs,
    closings: rawClosings,
  });

  // 2. Reconciliação oficial da data inicial 28/12/2026 (zera histórico anterior a 28/12 e fixa saldo inicial oficial)
  const reconciled = reconcileAuditedClosings(
    migrated.closings,
    rawAudit,
    merged.materials,
    migrated.entries,
    migrated.consumptionComplements,
    migrated.outputComplements,
    rawErema
  );

  if (migrated.changed || reconciled.changed) {
    writeLocalJson(STOCK_STORAGE_KEYS.closings, reconciled.closings);
    writeLocalJson(STOCK_STORAGE_KEYS.auditLogs, reconciled.auditLogs);
    writeLocalJson(STOCK_STORAGE_KEYS.entries, reconciled.entries);
    writeLocalJson(STOCK_STORAGE_KEYS.consumptionComplements, reconciled.consumptionComplements);
    writeLocalJson(STOCK_STORAGE_KEYS.outputComplements, reconciled.outputComplements);
    writeLocalJson(STOCK_STORAGE_KEYS.eremaRecords, reconciled.eremaRecords);
  }

  return {
    materials: merged.materials,
    entries: reconciled.entries,
    consumptionComplements: reconciled.consumptionComplements,
    outputComplements: reconciled.outputComplements,
    eremaRecords: reconciled.eremaRecords,
    closings: reconciled.closings,
    auditLogs: reconciled.auditLogs,
    config: { ...DEFAULT_STOCK_COMPLIANCE_CONFIG, ...(storedConfig || {}) },
  };
}

export async function fetchRemoteStockDataset(): Promise<StockManagementDataset> {
  const local = loadLocalStockDataset();
  try {
    const [
      remoteMaterials,
      remoteEntries,
      remoteConsumption,
      remoteOutputs,
      remoteErema,
      remoteClosings,
      remoteAudit,
      remoteConfig,
    ] = await Promise.all([
      fetchKvCollectionFromSupabase<StockMaterial>(STOCK_SUPABASE_KEYS.materials),
      fetchKvCollectionFromSupabase<StockMovementEntry>(STOCK_SUPABASE_KEYS.entries),
      fetchKvCollectionFromSupabase<StockConsumptionComplement>(STOCK_SUPABASE_KEYS.consumptionComplements),
      fetchKvCollectionFromSupabase<StockOutputComplement>(STOCK_SUPABASE_KEYS.outputComplements),
      fetchKvCollectionFromSupabase<StockEremaProcessRecord>(STOCK_SUPABASE_KEYS.eremaRecords),
      fetchKvCollectionFromSupabase<StockDailyClosing>(STOCK_SUPABASE_KEYS.closings),
      fetchKvCollectionFromSupabase<StockAuditEntry>(STOCK_SUPABASE_KEYS.auditLogs),
      fetchSettingsKeyCachedFromSupabase<StockComplianceConfig>(STOCK_SUPABASE_KEYS.config),
    ]);

    const baseMaterials =
      Array.isArray(remoteMaterials) && remoteMaterials.length > 0 ? remoteMaterials : local.materials;
    const mergedMaterials = mergeFactorySeedMaterialsIdempotent(baseMaterials);

    const baseEntries =
      Array.isArray(remoteEntries) && remoteEntries.length > 0 ? remoteEntries : local.entries;
    const baseConsumption =
      Array.isArray(remoteConsumption) && remoteConsumption.length > 0
        ? remoteConsumption
        : local.consumptionComplements;
    const baseOutputs =
      Array.isArray(remoteOutputs) && remoteOutputs.length > 0 ? remoteOutputs : local.outputComplements;
    const baseClosings =
      Array.isArray(remoteClosings) && remoteClosings.length > 0 ? remoteClosings : local.closings;
    const baseAudit =
      Array.isArray(remoteAudit) && remoteAudit.length > 0 ? remoteAudit : local.auditLogs;

    const baseErema =
      Array.isArray(remoteErema) && remoteErema.length > 0 ? remoteErema : local.eremaRecords;

    const migrated = migrateStockRecordsToDecemberCatalog({
      materials: mergedMaterials.materials,
      entries: baseEntries,
      consumptionComplements: baseConsumption,
      outputComplements: baseOutputs,
      closings: baseClosings,
    });

    const reconciled = reconcileAuditedClosings(
      migrated.closings,
      baseAudit,
      mergedMaterials.materials,
      migrated.entries,
      migrated.consumptionComplements,
      migrated.outputComplements,
      baseErema
    );

    const dataset: StockManagementDataset = {
      materials: mergedMaterials.materials,
      entries: reconciled.entries,
      consumptionComplements: reconciled.consumptionComplements,
      outputComplements: reconciled.outputComplements,
      eremaRecords: reconciled.eremaRecords,
      closings: reconciled.closings,
      auditLogs: reconciled.auditLogs,
      config: remoteConfig ? { ...DEFAULT_STOCK_COMPLIANCE_CONFIG, ...remoteConfig } : local.config,
    };

    // Espelha localmente para carregamento instantâneo
    writeLocalJson(STOCK_STORAGE_KEYS.materials, dataset.materials);
    writeLocalJson(STOCK_STORAGE_KEYS.entries, dataset.entries);
    writeLocalJson(STOCK_STORAGE_KEYS.consumptionComplements, dataset.consumptionComplements);
    writeLocalJson(STOCK_STORAGE_KEYS.outputComplements, dataset.outputComplements);
    writeLocalJson(STOCK_STORAGE_KEYS.eremaRecords, dataset.eremaRecords);
    writeLocalJson(STOCK_STORAGE_KEYS.closings, dataset.closings);
    writeLocalJson(STOCK_STORAGE_KEYS.auditLogs, dataset.auditLogs);
    writeLocalJson(STOCK_STORAGE_KEYS.config, dataset.config);

    // Persiste cadastro atualizado (156 itens + unidade un p/ Tubete) e base oficial 28/12 no remoto quando houver alteração
    if (!Array.isArray(remoteMaterials) || remoteMaterials.length === 0 || mergedMaterials.changed) {
      saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.materials, dataset.materials).catch(() => {});
    }

    if (migrated.changed || reconciled.changed) {
      saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.entries, dataset.entries).catch(() => {});
      saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.closings, dataset.closings).catch(() => {});
      saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.auditLogs, dataset.auditLogs).catch(() => {});
      saveKvCollectionToSupabase(
        STOCK_SUPABASE_KEYS.consumptionComplements,
        dataset.consumptionComplements
      ).catch(() => {});
      saveKvCollectionToSupabase(
        STOCK_SUPABASE_KEYS.outputComplements,
        dataset.outputComplements
      ).catch(() => {});
      saveKvCollectionToSupabase(
        STOCK_SUPABASE_KEYS.eremaRecords,
        dataset.eremaRecords
      ).catch(() => {});
    }

    return dataset;
  } catch (err) {
    console.warn('[Gestão de Estoque] Usando cache local:', err);
    return local;
  }
}

export async function saveStockMaterials(items: StockMaterial[]): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.materials, items);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.materials, items).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar materiais no Supabase:', err);
  });
}

export async function saveStockEntries(items: StockMovementEntry[]): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.entries, items);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.entries, items).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar entradas no Supabase:', err);
  });
}

export async function saveStockConsumptionComplements(items: StockConsumptionComplement[]): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.consumptionComplements, items);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.consumptionComplements, items).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar complementos de consumo no Supabase:', err);
  });
}

export async function saveStockOutputComplements(items: StockOutputComplement[]): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.outputComplements, items);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.outputComplements, items).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar complementos de saídas no Supabase:', err);
  });
}

export async function saveStockEremaRecords(items: StockEremaProcessRecord[]): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.eremaRecords, items);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.eremaRecords, items).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar registros EREMA no Supabase:', err);
  });
}

export async function saveStockClosings(items: StockDailyClosing[]): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.closings, items);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.closings, items).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar fechamentos no Supabase:', err);
  });
}

export async function saveStockAuditLogs(items: StockAuditEntry[]): Promise<void> {
  const trimmed = items.slice(0, 400);
  writeLocalJson(STOCK_STORAGE_KEYS.auditLogs, trimmed);
  await saveKvCollectionToSupabase(STOCK_SUPABASE_KEYS.auditLogs, trimmed).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar auditoria no Supabase:', err);
  });
}

export async function saveStockConfig(config: StockComplianceConfig): Promise<void> {
  writeLocalJson(STOCK_STORAGE_KEYS.config, config);
  await saveSettingsToSupabase(STOCK_SUPABASE_KEYS.config, config).catch((err) => {
    console.warn('[Gestão de Estoque] Falha ao salvar configuração de estoque no Supabase:', err);
  });
}

export function subscribeStockRealtime(
  onRemoteUpdate: (key: keyof StockManagementDataset, payload: any) => void
): (() => void) | null {
  const kvIdToField: Record<string, keyof StockManagementDataset> = {
    [`kv_${STOCK_SUPABASE_KEYS.materials}`]: 'materials',
    [`kv_${STOCK_SUPABASE_KEYS.entries}`]: 'entries',
    [`kv_${STOCK_SUPABASE_KEYS.consumptionComplements}`]: 'consumptionComplements',
    [`kv_${STOCK_SUPABASE_KEYS.outputComplements}`]: 'outputComplements',
    [`kv_${STOCK_SUPABASE_KEYS.eremaRecords}`]: 'eremaRecords',
    [`kv_${STOCK_SUPABASE_KEYS.closings}`]: 'closings',
    [`kv_${STOCK_SUPABASE_KEYS.auditLogs}`]: 'auditLogs',
    [STOCK_SUPABASE_KEYS.config]: 'config',
  };

  return subscribeSupabaseTableChanges('realtime_stock_management', ['settings'], (_table, payload) => {
    const row = payload?.new;
    if (!row || typeof row.id !== 'string') return;
    const field = kvIdToField[row.id];
    if (!field) return;
    if (field === 'config' && row.data) {
      onRemoteUpdate('config', { ...DEFAULT_STOCK_COMPLIANCE_CONFIG, ...row.data });
    } else if (row.data && Array.isArray(row.data.items)) {
      if (field === 'materials') {
        onRemoteUpdate('materials', mergeFactorySeedMaterialsIdempotent(row.data.items).materials);
      } else if (
        field === 'closings' ||
        field === 'entries' ||
        field === 'consumptionComplements' ||
        field === 'outputComplements' ||
        field === 'eremaRecords'
      ) {
        const filtered = row.data.items.filter(
          (item: any) => !item?.date || String(item.date).slice(0, 10) >= OFFICIAL_STOCK_START_DATE
        );
        onRemoteUpdate(field, filtered);
      } else {
        onRemoteUpdate(field, row.data.items);
      }
    }
  });
}
