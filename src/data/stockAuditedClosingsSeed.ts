import {
  StockMaterial,
  StockDailyClosing,
  StockMovementEntry,
  StockAuditEntry,
} from '../types/stockManagement';

/**
 * Matérias-primas e insumos do abastecimento inicial de 26/12/2026 informado pelo usuário
 * (já alinhados aos códigos oficiais do cadastro de dezembro):
 * - Buteno 20.40.10.10.0025 = 63.470 kg
 * - Metaloceno 20.40.10.30.0011 = 5.050 kg
 * - Hexeno 20.40.10.40.0010 = 10.875 kg
 * - Tubete 40.20.20.10.0151 = 7.380 kg (migrado de 40.20.20.10.0098)
 * - Auxiliar de fluxo 20.40.20.10.0014 = 490 kg (migrado de 20.40.30.01.0001)
 * - Vistamaxx 20.40.20.10.0003 = 3.979 kg
 */
export const USER_INITIAL_REPLENISHMENT_20261226: Record<string, { qtyKg: number; lot?: string; supplier: string }> = {
  '20.40.10.10.0025': { qtyKg: 63470, lot: 'LOTE-BUT-2026', supplier: 'BRASKEM / IMPORTADO' },
  '20.40.10.30.0011': { qtyKg: 5050, lot: 'LOTE-MET-2026', supplier: 'EXXONMOBIL / IMPORTADO' },
  '20.40.10.40.0010': { qtyKg: 10875, lot: 'LOTE-HEX-2026', supplier: 'DOW / IMPORTADO' },
  '40.20.20.10.0151': { qtyKg: 7380, lot: 'LOTE-TUB-2026', supplier: 'FORNECEDOR TUBETES' },
  '20.40.20.10.0014': { qtyKg: 490, lot: 'LOTE-ADIT-2026', supplier: 'POLIMAXX / AUX. FLUXO' },
  '20.40.20.10.0003': { qtyKg: 3979, lot: 'LOTE-VIST-2026', supplier: 'EXXONMOBIL CHEMICAL' },
};

/**
 * Consumo real apontado das máquinas em 26/12/2026 calculado a partir das receitas:
 * - Buteno: 238,69 kg (Cast 1 Diurno) + 2.616,18 kg (Cast 2 Noturno) = 2.854,87 kg (~2.854,9 kg)
 * - Metaloceno: 227,33 kg (Cast 1 Diurno) + 376,75 kg (Cast 2 Noturno) = 604,08 kg (~604,1 kg)
 * - Hexeno: 1.799,98 kg (Cast 1 Diurno) = 1.799,98 kg (~1.800,0 kg)
 * - Vistamaxx: 15,07 kg (Cast 2 Noturno) = 15,07 kg (~15,1 kg)
 * - Tubete: 0 kg
 * - Aux. de Fluxo: 0 kg
 */
export const APPOINTED_CONSUMPTION_20261226: Record<string, number> = {
  '20.40.10.10.0025': 2854.87,
  '20.40.10.30.0011': 604.08,
  '20.40.10.40.0010': 1799.98,
  '20.40.20.10.0003': 15.07,
  '40.20.20.10.0151': 0,
  '20.40.20.10.0014': 0,
};

/**
 * Constrói os 6 lançamentos de abastecimento oficial com data de 26/12/2026.
 */
export function buildInitialReplenishmentEntries(materials: StockMaterial[]): StockMovementEntry[] {
  const entries: StockMovementEntry[] = [];

  for (const [code, info] of Object.entries(USER_INITIAL_REPLENISHMENT_20261226)) {
    const mat = materials.find((m) => (m.code || '').trim() === code);
    if (!mat) continue;

    entries.push({
      id: `abast-init-20261226-${code.replace(/[^A-Za-z0-9]/g, '')}`,
      date: '2026-12-26',
      type: 'entrada_externa',
      materialId: mat.id,
      materialCodeSnapshot: mat.code,
      materialNameSnapshot: mat.name,
      materialCategorySnapshot: mat.category,
      unitSnapshot: mat.unit || 'kg',
      lotNumberSnapshot: info.lot,
      quantityKg: info.qtyKg,
      supplierOrOrigin: info.supplier,
      documentNF: 'ABAST-20261226',
      responsible: 'Carga Inicial / Abastecimento',
      reason: 'Abastecimento Estoque',
      notes: 'Carga inicial de abastecimento 26/12/2026 (contagem do usuário)',
      createdAt: '2026-12-26T08:00:00.000Z',
      createdBy: 'Sistema',
    });
  }

  return entries;
}

export function buildResetStockAuditLogs(): StockAuditEntry[] {
  return [
    {
      id: 'audit-reset-history-20261226',
      timestamp: '2026-12-26T08:00:00.000Z',
      user: 'Sistema / Auditoria',
      action: 'config_atualizada',
      targetId: 'stock_reset',
      targetLabel: 'Gestão de Estoque',
      details: 'Histórico anterior de estoque zerado. Carga inicial de abastecimento em 26/12/2026.',
    },
    {
      id: 'audit-abast-init-20261226',
      timestamp: '2026-12-26T08:05:00.000Z',
      user: 'Sistema / Auditoria',
      action: 'entrada_criada',
      targetId: 'abast-init-20261226',
      targetLabel: 'Abastecimento 26/12/2026',
      details: 'Abastecimento inicial registrado para Buteno (63.470 kg), Hexeno (10.875 kg), Tubete (7.380 kg), Metaloceno (5.050 kg), Vistamaxx (3.979 kg) e Aditivo (490 kg).',
    },
  ];
}

/**
 * Reconciliação com regra de reset:
 * - Zera todo o histórico de estoque (fechamentos, contagens e saldos anteriores removidos).
 * - Registra os 6 abastecimentos de 26/12/2026 se ainda não existirem.
 * - Mantém os abastecimentos cadastrados sem duplicar.
 */
export function reconcileAuditedClosings(
  existingClosings: StockDailyClosing[],
  existingAuditLogs: StockAuditEntry[],
  materials: StockMaterial[],
  existingEntries?: StockMovementEntry[]
): {
  closings: StockDailyClosing[];
  auditLogs: StockAuditEntry[];
  entries: StockMovementEntry[];
  changed: boolean;
} {
  let changed = false;

  // 1. ZERA todo o histórico de fechamentos anteriores (conforme solicitado pelo usuário)
  // Preserva apenas se o usuário re-fechar a partir de agora com timestamp novo (após a carga inicial)
  let closings: StockDailyClosing[] = [];
  if (existingClosings && existingClosings.length > 0) {
    const hasOldTestClosing = existingClosings.some(
      (c) => c.date === '2026-12-25' || (c.date === '2026-12-26' && (c.id === 'closing_2026-12-26' || !c.notes?.includes('refechamento_pos_carga')))
    );
    if (hasOldTestClosing) {
      closings = [];
      changed = true;
    } else {
      closings = existingClosings;
    }
  }

  // 2. Garante a carga inicial de abastecimento em 26/12/2026
  let entries = [...(existingEntries || [])];
  const initialEntries = buildInitialReplenishmentEntries(materials);

  for (const initE of initialEntries) {
    const exists = entries.some(
      (e) =>
        e.id === initE.id ||
        (e.date === initE.date &&
          (e.materialCodeSnapshot === initE.materialCodeSnapshot || e.materialId === initE.materialId) &&
          Math.abs(e.quantityKg - initE.quantityKg) < 0.1)
    );
    if (!exists) {
      entries.push(initE);
      changed = true;
    }
  }

  // 3. Auditoria do reset e carga inicial
  let auditLogs = [...(existingAuditLogs || [])];
  const resetLogs = buildResetStockAuditLogs();
  for (const rLog of resetLogs) {
    if (!auditLogs.some((l) => l.id === rLog.id)) {
      auditLogs = [rLog, ...auditLogs];
      changed = true;
    }
  }

  return { closings, auditLogs, entries, changed };
}
