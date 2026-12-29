import {
  StockMaterial,
  StockMaterialLot,
  StockDailyClosing,
  StockDailyClosingMaterialLine,
  StockMovementEntry,
  StockConsumptionComplement,
  StockOutputComplement,
  StockEremaProcessRecord,
  StockAuditEntry,
} from '../types/stockManagement';

export const OFFICIAL_STOCK_START_DATE = '2026-12-28';
export const OFFICIAL_BASELINE_TAG = '[BASE_OFICIAL_20261228_R1]';

/**
 * Contagem física inicial oficial de 28/12/2026 (saldo inicial oficial do controle de estoque):
 * - Buteno (20.40.10.10.0025): 81.245 kg (incl. LL318 agrupado lote final 062E = 56.495 kg após +4 big bags × 1.250 kg)
 * - Hexeno (20.40.10.40.0010): 8.475 kg
 * - Metaloceno (20.40.10.30.0011): 3.125 kg
 * - Vistamaxx (20.40.20.10.0003): 4.099 kg
 * - Aux. de Fluxo (20.40.20.10.0014): 500 kg
 * - Tubete (40.20.20.10.0151): 6.410 un (não somado em totais de kg)
 * - Eco B (30.20.10.26.0113): 40.652 kg
 * - Reciclado (20.40.10.41.0003): 7.410 kg
 *
 * Total em kg (excluindo Tubete em unidades): 145.506,0 kg
 */
export const OFFICIAL_INITIAL_STOCK_20261228: Record<
  string,
  { qty: number; unit: 'kg' | 'un'; lot?: string }
> = {
  '20.40.10.10.0025': { qty: 81245, unit: 'kg', lot: 'LL318 062E (56.495 kg)' },
  '20.40.10.40.0010': { qty: 8475, unit: 'kg', lot: 'LOTE-HEX-2026' },
  '20.40.10.30.0011': { qty: 3125, unit: 'kg', lot: 'LOTE-MET-2026' },
  '20.40.20.10.0003': { qty: 4099, unit: 'kg', lot: 'LOTE-VIST-2026' },
  '20.40.20.10.0014': { qty: 500, unit: 'kg', lot: 'LOTE-AUX-2026' },
  '40.20.20.10.0151': { qty: 6410, unit: 'un', lot: 'LOTE-TUB-2026' },
  '30.20.10.26.0113': { qty: 40652, unit: 'kg', lot: 'LOTE-ECOB-2026' },
  '20.40.10.41.0003': { qty: 7410, unit: 'kg', lot: 'LOTE-REC-2026' },
};

/**
 * Lotes oficiais vinculados à contagem inicial de 28/12/2026.
 * Buteno LL318 agrupado lote final 062E: 51.495 -> 56.495 kg (+4 big bags × 1.250 kg = +5.000 kg).
 */
export const OFFICIAL_INITIAL_LOTS_20261228: Record<string, StockMaterialLot[]> = {
  '20.40.10.10.0025': [
    {
      id: 'lot-init-20261228-buteno-ll318-062e',
      lotNumber: 'LL318 · 062E',
      supplier: 'Buteno Importado (LL318)',
      entryDate: OFFICIAL_STOCK_START_DATE,
      quantityKg: 56495,
      status: 'em_uso',
      notes:
        'Contagem inicial oficial 28/12/2026 — lote agrupado final 062E ajustado com +4 big bags × 1.250 kg (+5.000 kg): 51.495 → 56.495 kg (Buteno total: 81.245 kg).',
      createdAt: '2026-12-28T08:00:00.000Z',
      updatedAt: '2026-12-28T12:00:00.000Z',
    },
  ],
};

/**
 * Reconcilia de forma idempotente os lotes oficiais da contagem inicial de 28/12/2026
 * (garante Buteno LL318 · 062E = 56.495 kg sem apagar nem duplicar lotes adicionados pelo usuário).
 */
export function reconcileOfficialMaterialLots(materials: StockMaterial[]): {
  materials: StockMaterial[];
  changed: boolean;
} {
  let changed = false;
  const nextMaterials = (materials || []).map((mat) => {
    const codeKey = (mat.code || '').trim().toUpperCase();
    const officialLots = OFFICIAL_INITIAL_LOTS_20261228[codeKey];
    if (!officialLots || officialLots.length === 0) return mat;

    const currentLots = Array.isArray(mat.lots) ? [...mat.lots] : [];
    let matChanged = false;

    for (const offLot of officialLots) {
      const idx = currentLots.findIndex(
        (l) =>
          l.id === offLot.id ||
          (l.lotNumber || '').trim().toUpperCase() === offLot.lotNumber.trim().toUpperCase()
      );
      if (idx < 0) {
        currentLots.unshift(offLot);
        matChanged = true;
      } else {
        const cur = currentLots[idx];
        const needsUpdate =
          cur.id === offLot.id &&
          (cur.quantityKg !== offLot.quantityKg ||
            cur.lotNumber !== offLot.lotNumber ||
            cur.notes !== offLot.notes);
        if (needsUpdate) {
          currentLots[idx] = { ...cur, ...offLot };
          matChanged = true;
        }
      }
    }

    if (!matChanged) return mat;
    changed = true;
    return {
      ...mat,
      lots: currentLots,
      updatedAt: '2026-12-28T12:00:00.000Z',
    };
  });

  return { materials: nextMaterials, changed };
}

/**
 * Constrói o snapshot oficial de saldo inicial em 28/12/2026 (BATEU · 0,0 kg de divergência).
 */
export function buildOfficialBaselineClosing20261228(materials: StockMaterial[]): StockDailyClosing {
  const lines: StockDailyClosingMaterialLine[] = [];
  let totalKg = 0;

  for (const [code, info] of Object.entries(OFFICIAL_INITIAL_STOCK_20261228)) {
    const mat = materials.find((m) => (m.code || '').trim().toUpperCase() === code.toUpperCase());
    if (!mat) continue;

    lines.push({
      materialId: mat.id,
      materialCode: mat.code,
      materialName: mat.name,
      materialCategory: mat.category,
      unit: info.unit,
      systemRole: mat.systemRole,
      lotNumber: info.lot,
      initialKg: info.qty,
      initialSource: 'saldo_inicial_oficial',
      externalEntriesKg: 0,
      eremaReturnKg: 0,
      authorizedAdjustmentsKg: 0,
      machineFlowInKg: 0,
      machineFlowOutKg: 0,
      theoreticalFinalKg: info.qty,
      physicalCountKg: info.qty,
      differenceKg: 0,
      differencePct: 0,
      status: 'ok',
    });

    if (info.unit === 'kg') {
      totalKg += info.qty;
    }
  }

  const roundedTotalKg = Number(totalKg.toFixed(2));

  return {
    id: `closing_${OFFICIAL_STOCK_START_DATE}`,
    date: OFFICIAL_STOCK_START_DATE,
    status: 'fechado',
    lines,
    massBalance: {
      externalEntriesKg: 0,
      initialTotalStockKg: roundedTotalKg,
      authorizedAdjustmentsKg: 0,
      leftSideTotalKg: roundedTotalKg,
      acabadoKg: 0,
      ecoAKg: 0,
      ecoBGeneratedKg: 0,
      ecoBFedEremaKg: 0,
      eremaProducedKg: 0,
      eremaLossKg: 0,
      physicalFinalTotalStockKg: roundedTotalKg,
      rightSideTotalKg: roundedTotalKg,
      unexplainedDiffKg: 0,
      unexplainedDiffPct: 0,
      verdict: 'BATEU',
    },
    notes: `Saldo inicial oficial do controle de estoque (contagem física 28/12/2026 corrigida com +4 big bags de Buteno LL318 final 062E = +5.000 kg; Buteno total 81.245 kg, LL318 062E 56.495 kg). Histórico anterior zerado/ignorado. ${OFFICIAL_BASELINE_TAG}`,
    closedAt: '2026-12-28T08:00:00.000Z',
    closedBy: 'Contagem Inicial Oficial',
    reopenHistory: [],
    version: 1,
  };
}

export function buildOfficialStartAuditLogs(): StockAuditEntry[] {
  return [
    {
      id: 'audit-official-start-20261228-r1',
      timestamp: '2026-12-28T08:00:00.000Z',
      user: 'Sistema / Auditoria',
      action: 'fechamento_realizado',
      targetId: `closing_${OFFICIAL_STOCK_START_DATE}`,
      targetLabel: 'Saldo Inicial 28/12/2026',
      details:
        'Contagem inicial oficial de 28/12/2026 (histórico anterior zerado/ignorado sem alterar produção): Buteno 81.245 kg (LL318 final 062E = 56.495 kg com +4 big bags × 1.250 kg), Hexeno 8.475 kg, Metaloceno 3.125 kg, Vistamaxx 4.099 kg, Aux. Fluxo 500 kg, Tubete 6.410 un, Eco B 40.652 kg, Reciclado 7.410 kg. Divergência inicial: 0,0 kg.',
    },
  ];
}

/**
 * Reconciliação oficial da data inicial 28/12/2026:
 * - Zera/remove histórico de estoque anterior a 28/12/2026 (fechamentos, entradas, complementos e EREMA de estoque),
 *   sem tocar em nenhum apontamento de produção.
 * - Garante o fechamento oficial de saldo inicial em 28/12/2026 (BATEU, sem divergência) com os 8 saldos exatos
 *   (Buteno 81.245 kg incl. LL318 062E = 56.495 kg) e Tubete em unidades ('un'), preservando qualquer fechamento
 *   posterior (>= 29/12) ou reabertura intencional após a aplicação da base oficial.
 */
export function reconcileAuditedClosings(
  existingClosings: StockDailyClosing[],
  existingAuditLogs: StockAuditEntry[],
  materials: StockMaterial[],
  existingEntries?: StockMovementEntry[],
  existingConsumptionComplements?: StockConsumptionComplement[],
  existingOutputComplements?: StockOutputComplement[],
  existingEremaRecords?: StockEremaProcessRecord[]
): {
  closings: StockDailyClosing[];
  auditLogs: StockAuditEntry[];
  entries: StockMovementEntry[];
  consumptionComplements: StockConsumptionComplement[];
  outputComplements: StockOutputComplement[];
  eremaRecords: StockEremaProcessRecord[];
  changed: boolean;
} {
  let changed = false;

  // 1. Remove qualquer fechamento anterior a 28/12/2026
  const validClosings = (existingClosings || []).filter((c) => {
    const keep = (c.date || '').slice(0, 10) >= OFFICIAL_STOCK_START_DATE;
    if (!keep) changed = true;
    return keep;
  });

  // Garante o saldo inicial oficial atualizado de 28/12/2026 (tag R1 com Buteno 81.245 kg / LL318 062E 56.495 kg)
  const existing28Idx = validClosings.findIndex((c) => c.date === OFFICIAL_STOCK_START_DATE);
  const existing28 = existing28Idx >= 0 ? validClosings[existing28Idx] : null;
  const hasOfficialBaseline28 = Boolean(
    existing28 && existing28.notes && existing28.notes.includes(OFFICIAL_BASELINE_TAG)
  );

  let closings: StockDailyClosing[];
  if (!hasOfficialBaseline28) {
    const official28 = buildOfficialBaselineClosing20261228(materials);
    if (existing28Idx >= 0) {
      closings = validClosings.map((c, idx) => (idx === existing28Idx ? official28 : c));
    } else {
      closings = [official28, ...validClosings];
    }
    changed = true;
  } else {
    closings = validClosings;
  }

  // 2. Remove entradas/abastecimentos anteriores a 28/12/2026 e cargas teste antigas de 26/12
  const entries = (existingEntries || []).filter((e) => {
    const d = (e.date || '').slice(0, 10);
    const isOldSeed = (e.id || '').startsWith('abast-init-20261226-');
    const keep = d >= OFFICIAL_STOCK_START_DATE && !isOldSeed;
    if (!keep) changed = true;
    return keep;
  });

  // 3. Remove complementos de estoque e registros manuais de EREMA anteriores a 28/12/2026
  const consumptionComplements = (existingConsumptionComplements || []).filter((c) => {
    const keep = (c.date || '').slice(0, 10) >= OFFICIAL_STOCK_START_DATE;
    if (!keep) changed = true;
    return keep;
  });

  const outputComplements = (existingOutputComplements || []).filter((o) => {
    const keep = (o.date || '').slice(0, 10) >= OFFICIAL_STOCK_START_DATE;
    if (!keep) changed = true;
    return keep;
  });

  const eremaRecords = (existingEremaRecords || []).filter((r) => {
    const keep = (r.date || '').slice(0, 10) >= OFFICIAL_STOCK_START_DATE;
    if (!keep) changed = true;
    return keep;
  });

  // 4. Limpa logs de seed antigos (26/12 e versão anterior de 28/12) e registra o marco oficial atualizado
  const LEGACY_AUDIT_IDS = new Set([
    'audit-reset-history-20261226',
    'audit-abast-init-20261226',
    'audit-official-start-20261228',
  ]);
  let auditLogs = (existingAuditLogs || []).filter((l) => {
    const isLegacy =
      LEGACY_AUDIT_IDS.has(l.id) ||
      (l.timestamp || '').slice(0, 10) < OFFICIAL_STOCK_START_DATE ||
      (l.details || '').includes('NAO_BATEU');
    if (isLegacy) changed = true;
    return !isLegacy;
  });

  const officialLogs = buildOfficialStartAuditLogs();
  for (const log of officialLogs) {
    if (!auditLogs.some((l) => l.id === log.id)) {
      auditLogs = [log, ...auditLogs];
      changed = true;
    }
  }

  return {
    closings,
    auditLogs,
    entries,
    consumptionComplements,
    outputComplements,
    eremaRecords,
    changed,
  };
}
