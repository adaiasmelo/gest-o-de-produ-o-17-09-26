import { ProductionEntry, RibbonCuttingEntry } from '../types';
import {
  PcpCapacityConfig,
  PcpEvaluatedOrder,
  PcpFitaRequirementSummary,
  PcpJumboStockItem,
  PcpOrderItem,
  PcpPlanningComputation,
  PcpRecipeConfig,
  PcpResinGroupKey,
  PcpResinOriginBalance,
  PcpResinRequirementRow,
} from '../types/pcpPlanning';
import { StockManagementDataset } from '../types/stockManagement';
import {
  computeOverviewSummary,
  shiftIsoDate,
} from './stockManagementCalculations';
import { JUMBO_AVG_M2 } from './ribbonGoalsUtils';

export const DEFAULT_PCP_RECIPES: PcpRecipeConfig = {
  ATX: {
    hexeno: 84.6,
    buteno: 5.0,
    metaloceno: 10.0,
    vistamaxx: 0.4,
  },
  LC: {
    buteno: 94.6,
    metaloceno: 5.0,
    vistamaxx: 0.4,
    hexeno: 0.0,
  },
};

export const DEFAULT_PCP_CAPACITIES: PcpCapacityConfig = {
  cast1KgPerDay: 20000,
  cast2KgPerDay: 20000,
  fitaM2PerDay: 35000,
  jumboAvgM2: Number(JUMBO_AVG_M2.toFixed(1)), // 10.265,6 m² padrão
  jumboStockUnitMode: 'm2',
  fitaHorizonMode: 'date',
  autoDeductExtrusionFifo: true,
};

function normalizeOpKey(op?: string | null): string {
  if (!op) return '';
  return String(op)
    .trim()
    .toUpperCase()
    .replace(/^OP\s*[-:#.]?\s*/i, '')
    .replace(/^0+(?=\d)/, '')
    .replace(/\s+/g, '');
}

function normalizeMachineToExtrusion(machine?: string): 'Cast 1' | 'Cast 2' | null {
  const m = (machine || '').trim().toLowerCase();
  if (!m || m.includes('erema')) return null;
  if (m.includes('cast 2') || m.includes('cast2') || m === 'c2') return 'Cast 2';
  if (m.includes('cast 1') || m.includes('cast1') || m === 'c1' || m.includes('extrus')) return 'Cast 1';
  return null;
}

function classifyProductionEntryFamily(entry: ProductionEntry): 'ATX' | 'LC' | null {
  const candidates: string[] = [];
  if (entry.materialType) candidates.push(entry.materialType);
  if (Array.isArray(entry.materials)) {
    for (const m of entry.materials) {
      if (m?.materialType) candidates.push(m.materialType);
    }
  }
  const joined = candidates.join(' ').toUpperCase();
  if (!joined) return null;
  if (joined.includes('ATX') || /\bAT\b/.test(joined)) return 'ATX';
  if (joined.includes('LC')) return 'LC';
  return null;
}

function compareOrdersByDateThenRow(a: PcpOrderItem, b: PcpOrderItem): number {
  const da = a.scheduledDate || '9999-12-31';
  const db = b.scheduledDate || '9999-12-31';
  if (da !== db) return da.localeCompare(db);
  return a.rowIndex - b.rowIndex;
}

/**
 * Classifica um material do cadastro oficial de Gestão de Estoque em grupo de resina PCP
 * preservando a separação explícita Nacional × Importado.
 */
function classifyStockResin(
  code: string,
  name: string
): { groupKey: PcpResinGroupKey; origin: 'Nacional' | 'Importado' | 'Padrão' } | null {
  const c = (code || '').trim().toUpperCase();
  const n = (name || '').toUpperCase();

  // Códigos oficiais da Gestão de Estoque (Nacional × Importado separados)
  if (c === '20.40.10.10.0024') return { groupKey: 'buteno', origin: 'Nacional' };
  if (c === '20.40.10.10.0025') return { groupKey: 'buteno', origin: 'Importado' };
  if (c === '20.40.10.40.0009') return { groupKey: 'hexeno', origin: 'Nacional' };
  if (c === '20.40.10.40.0010') return { groupKey: 'hexeno', origin: 'Importado' };
  if (c === '20.40.10.30.0010') return { groupKey: 'metaloceno', origin: 'Nacional' };
  if (c === '20.40.10.30.0011') return { groupKey: 'metaloceno', origin: 'Importado' };
  if (c === '20.40.10.30.0008') return { groupKey: 'metaloceno', origin: 'Importado' };
  if (c === '20.40.20.10.0003') return { groupKey: 'vistamaxx', origin: 'Padrão' };

  // Fallback por descrição para itens cadastrados manualmente
  const origin: 'Nacional' | 'Importado' | 'Padrão' = n.includes('NACIONAL')
    ? 'Nacional'
    : n.includes('IMPORTAD') || n.includes('LUMICENE')
      ? 'Importado'
      : 'Padrão';

  if (n.includes('BUTENO')) return { groupKey: 'buteno', origin };
  if (n.includes('HEXENO')) return { groupKey: 'hexeno', origin };
  if (n.includes('METALOCENO')) return { groupKey: 'metaloceno', origin };
  if (n.includes('VISTAMAXX') || n.includes('VISTAMAX')) return { groupKey: 'vistamaxx', origin: 'Padrão' };

  return null;
}

function isJumboStockMaterial(code: string, name: string): boolean {
  const c = (code || '').trim().toUpperCase();
  const n = (name || '').toUpperCase();
  if (n.includes('JUMBINHO')) return false;
  if (c.startsWith('20.10.20.') || c.startsWith('20.10.30.') || c.startsWith('20.10.40.')) {
    return true;
  }
  return n.includes('JUMBO') && (n.includes('FITA') || n.includes('AS 50') || n.includes('AR9') || n.includes('HM') || n.includes('ACRIL'));
}

/**
 * Soma a produção de Fita PP registrada nos apontamentos por número de OP.
 */
function buildRibbonProducedByOpMap(
  ribbonEntries: RibbonCuttingEntry[],
  deductionBaseDate?: string
): Map<string, number> {
  const map = new Map<string, number>();

  for (const entry of ribbonEntries || []) {
    if (deductionBaseDate && entry.date && entry.date < deductionBaseDate) continue;

    if (Array.isArray(entry.jumboItems) && entry.jumboItems.length > 0) {
      let hasItemOrder = false;
      for (const item of entry.jumboItems) {
        const key = normalizeOpKey(item.orderNumber || entry.orderNumber);
        const qty = Math.max(0, Number(item.producedM2) || 0);
        if (key && qty > 0) {
          map.set(key, Number(((map.get(key) || 0) + qty).toFixed(2)));
          hasItemOrder = true;
        }
      }
      if (hasItemOrder) continue;
    }

    const key = normalizeOpKey(entry.orderNumber);
    const qty = Math.max(0, Number(entry.producedM2) || 0);
    if (key && qty > 0) {
      map.set(key, Number(((map.get(key) || 0) + qty).toFixed(2)));
    }
  }

  return map;
}

/**
 * Calcula o planejamento completo do PCP (Extrusão + Fita PP), cruzando:
 * - Programação importada do Excel do PCP
 * - Abatimento do já produzido (apontamentos reais do sistema + overrides manuais)
 * - Horizonte de cobertura em dias (capacidade diária Cast 1 / Cast 2; data ou capacidade na Fita)
 * - Receitas editáveis AT / LC
 * - Saldo atual MATRIZ e GALPÃO (DEP:401) lido em modo somente-leitura da Gestão de Estoque
 */
export function computePcpPlanning(params: {
  orders: PcpOrderItem[];
  coverageDays: number;
  recipes: PcpRecipeConfig;
  capacities: PcpCapacityConfig;
  deductionBaseDate: string;
  manualProducedOverrides: Record<string, number>;
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  stockDataset: StockManagementDataset;
}): PcpPlanningComputation {
  const {
    orders,
    recipes,
    capacities,
    deductionBaseDate,
    manualProducedOverrides,
    productionData,
    ribbonEntries,
    stockDataset,
  } = params;

  const coverageDays = Math.max(1, Math.min(60, Math.round(Number(params.coverageDays) || 1)));
  const cast1Daily = Math.max(1, Number(capacities.cast1KgPerDay) || 20000);
  const cast2Daily = Math.max(1, Number(capacities.cast2KgPerDay) || 20000);
  const fitaDaily = Math.max(1, Number(capacities.fitaM2PerDay) || 35000);
  const jumboAvgM2 = Math.max(100, Number(capacities.jumboAvgM2) || JUMBO_AVG_M2);

  const cast1CapacityWindowKg = Number((cast1Daily * coverageDays).toFixed(2));
  const cast2CapacityWindowKg = Number((cast2Daily * coverageDays).toFixed(2));

  // 1. Snapshot somente-leitura dos saldos atuais da Gestão de Estoque (MATRIZ + GALPÃO DEP:401)
  const stockOverview = computeOverviewSummary(stockDataset, productionData);

  // 2. Extrusão — ordenar por data programada/prontidão e abater já produzido
  const extrusionOrders = [...orders]
    .filter((o) => o.sector === 'extrusao')
    .sort(compareOrdersByDateThenRow);

  // Acumula produção real de extrusão desde deductionBaseDate por máquina e família (ATX/LC/ANY)
  const machinePool: Record<'Cast 1' | 'Cast 2', { ATX: number; LC: number; ANY: number; total: number }> = {
    'Cast 1': { ATX: 0, LC: 0, ANY: 0, total: 0 },
    'Cast 2': { ATX: 0, LC: 0, ANY: 0, total: 0 },
  };
  // Também tenta casar OP direta caso exista referência na receita ou campo extendido
  const extrusionProducedByOp = new Map<string, number>();

  for (const entry of productionData || []) {
    if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) continue;
    if (deductionBaseDate && entry.date && entry.date < deductionBaseDate) continue;
    const mach = normalizeMachineToExtrusion(entry.machine);
    if (!mach) continue;

    const producedKg = Math.max(0, Number(entry.netWeight) || 0);
    if (producedKg <= 0) continue;

    // Verifica referência explícita a OP (se presente no registro estendido ou label de receita)
    const explicitOp =
      (entry as unknown as { op?: string; orderNumber?: string }).op ||
      (entry as unknown as { op?: string; orderNumber?: string }).orderNumber ||
      (Array.isArray(entry.extruderRecipes)
        ? entry.extruderRecipes.find((r) => r?.label && /\bOP\b|\d{4,}/i.test(r.label))?.label
        : undefined);
    const opKey = normalizeOpKey(explicitOp);
    if (opKey) {
      extrusionProducedByOp.set(opKey, Number(((extrusionProducedByOp.get(opKey) || 0) + producedKg).toFixed(2)));
    }

    const fam = classifyProductionEntryFamily(entry);
    if (fam === 'ATX') machinePool[mach].ATX += producedKg;
    else if (fam === 'LC') machinePool[mach].LC += producedKg;
    else machinePool[mach].ANY += producedKg;
    machinePool[mach].total += producedKg;
  }

  const remainingFifoPool: Record<'Cast 1' | 'Cast 2', { ATX: number; LC: number; ANY: number }> = {
    'Cast 1': {
      ATX: Number(machinePool['Cast 1'].ATX.toFixed(2)),
      LC: Number(machinePool['Cast 1'].LC.toFixed(2)),
      ANY: Number(machinePool['Cast 1'].ANY.toFixed(2)),
    },
    'Cast 2': {
      ATX: Number(machinePool['Cast 2'].ATX.toFixed(2)),
      LC: Number(machinePool['Cast 2'].LC.toFixed(2)),
      ANY: Number(machinePool['Cast 2'].ANY.toFixed(2)),
    },
  };

  const machineAccumulatedRemaining: Record<'Cast 1' | 'Cast 2', number> = {
    'Cast 1': 0,
    'Cast 2': 0,
  };

  const evaluatedExtrusionOrders: PcpEvaluatedOrder[] = extrusionOrders.map((order) => {
    const programmedQty = Math.max(0, Number(order.qtyKg) || 0);
    const mach: 'Cast 1' | 'Cast 2' = order.machine === 'Cast 2' ? 'Cast 2' : 'Cast 1';
    const capacityCap = mach === 'Cast 2' ? cast2CapacityWindowKg : cast1CapacityWindowKg;

    let alreadyProducedQty = 0;
    let deductionSource: PcpEvaluatedOrder['deductionSource'] = 'none';

    const hasManual = Object.prototype.hasOwnProperty.call(manualProducedOverrides, order.id);
    if (hasManual && Number.isFinite(manualProducedOverrides[order.id])) {
      alreadyProducedQty = Math.max(0, Math.min(programmedQty, manualProducedOverrides[order.id]));
      deductionSource = 'manual';
    } else {
      const opKey = normalizeOpKey(order.op);
      const directOpKg = opKey ? extrusionProducedByOp.get(opKey) || 0 : 0;
      if (directOpKg > 0) {
        alreadyProducedQty = Math.min(programmedQty, directOpKg);
        extrusionProducedByOp.set(opKey, Math.max(0, directOpKg - alreadyProducedQty));
        deductionSource = 'op_match';
      } else if (capacities.autoDeductExtrusionFifo) {
        // Deduz FIFO da produção registrada naquela máquina desde a data base da programação
        let need = programmedQty;
        let taken = 0;
        const pool = remainingFifoPool[mach];

        const isOrderAtx =
          order.extrusionType === 'ATX' || (order.extrusionType as unknown as string) === 'AT';

        if (isOrderAtx && pool.ATX > 0) {
          const take = Math.min(need, pool.ATX);
          pool.ATX = Number((pool.ATX - take).toFixed(2));
          taken += take;
          need -= take;
        } else if (order.extrusionType === 'LC' && pool.LC > 0) {
          const take = Math.min(need, pool.LC);
          pool.LC = Number((pool.LC - take).toFixed(2));
          taken += take;
          need -= take;
        }

        if (need > 0 && pool.ANY > 0) {
          const take = Math.min(need, pool.ANY);
          pool.ANY = Number((pool.ANY - take).toFixed(2));
          taken += take;
          need -= take;
        }

        if (taken > 0) {
          alreadyProducedQty = Number(taken.toFixed(2));
          deductionSource = 'fifo_machine';
        }
      }
    }

    const remainingQty = Number(Math.max(0, programmedQty - alreadyProducedQty).toFixed(2));

    // Acumula na janela de N dias da máquina (Cast 1 / Cast 2)
    const beforeAcc = machineAccumulatedRemaining[mach];
    let includedInPeriod = false;
    let isPartialInPeriod = false;
    let includedQtyInPeriod = 0;

    if (remainingQty > 0 && beforeAcc < capacityCap) {
      const availableCapacity = Number((capacityCap - beforeAcc).toFixed(2));
      if (remainingQty <= availableCapacity + 0.01) {
        includedInPeriod = true;
        includedQtyInPeriod = remainingQty;
      } else {
        includedInPeriod = true;
        isPartialInPeriod = true;
        includedQtyInPeriod = availableCapacity;
      }
    }

    machineAccumulatedRemaining[mach] = Number((beforeAcc + remainingQty).toFixed(2));

    return {
      order,
      programmedQty,
      alreadyProducedQty: Number(alreadyProducedQty.toFixed(2)),
      remainingQty,
      deductionSource,
      includedInPeriod,
      isPartialInPeriod,
      includedQtyInPeriod: Number(includedQtyInPeriod.toFixed(2)),
      cumulativeMachineQty: machineAccumulatedRemaining[mach],
    };
  });

  // Totais de extrusão no período selecionado
  let cast1RemainingKg = 0;
  let cast2RemainingKg = 0;
  let atxRemainingKg = 0;
  let lcRemainingKg = 0;
  let otherRemainingKg = 0;
  let extrusionOpsCount = 0;
  let totalExtrusionAlreadyProducedKg = 0;

  for (const ev of evaluatedExtrusionOrders) {
    totalExtrusionAlreadyProducedKg += ev.alreadyProducedQty;
    if (!ev.includedInPeriod || ev.includedQtyInPeriod <= 0) continue;
    extrusionOpsCount++;
    if (ev.order.machine === 'Cast 2') cast2RemainingKg += ev.includedQtyInPeriod;
    else cast1RemainingKg += ev.includedQtyInPeriod;

    const isOrderAtx =
      ev.order.extrusionType === 'ATX' || (ev.order.extrusionType as unknown as string) === 'AT';
    if (isOrderAtx) atxRemainingKg += ev.includedQtyInPeriod;
    else if (ev.order.extrusionType === 'LC') lcRemainingKg += ev.includedQtyInPeriod;
    else otherRemainingKg += ev.includedQtyInPeriod;
  }

  cast1RemainingKg = Number(cast1RemainingKg.toFixed(2));
  cast2RemainingKg = Number(cast2RemainingKg.toFixed(2));
  atxRemainingKg = Number(atxRemainingKg.toFixed(2));
  lcRemainingKg = Number(lcRemainingKg.toFixed(2));
  otherRemainingKg = Number(otherRemainingKg.toFixed(2));
  const totalExtrusionRemainingKg = Number((atxRemainingKg + lcRemainingKg + otherRemainingKg).toFixed(2));

  // 3. Necessidade de Resinas (Receitas ATX e LC editáveis) × Estoque MATRIZ (Nacional × Importado separados) × Galpão
  const resinOriginsByGroup: Record<PcpResinGroupKey, PcpResinOriginBalance[]> = {
    buteno: [],
    hexeno: [],
    metaloceno: [],
    vistamaxx: [],
  };

  for (const kpi of stockOverview.materialKpis) {
    const classified = classifyStockResin(kpi.material.code, kpi.material.name);
    if (!classified) continue;
    resinOriginsByGroup[classified.groupKey].push({
      materialId: kpi.material.id,
      code: kpi.material.code,
      name: kpi.material.name,
      origin: classified.origin,
      matrizKg: kpi.matrizKg,
      galpaoKg: kpi.galpaoKg,
      totalKg: kpi.totalKg,
      sourceLabel: kpi.sourceLabel,
    });
  }

  // Ordena Nacional primeiro, depois Importado, depois código
  const originWeight: Record<string, number> = { Nacional: 0, Importado: 1, Padrão: 2 };
  (Object.keys(resinOriginsByGroup) as PcpResinGroupKey[]).forEach((k) => {
    resinOriginsByGroup[k].sort((a, b) => {
      const ow = (originWeight[a.origin] ?? 9) - (originWeight[b.origin] ?? 9);
      if (ow !== 0) return ow;
      return a.code.localeCompare(b.code);
    });
  });

  const resinDefs: Array<{ groupKey: PcpResinGroupKey; groupLabel: string }> = [
    { groupKey: 'buteno', groupLabel: 'Buteno (PEBDL)' },
    { groupKey: 'hexeno', groupLabel: 'Hexeno (ATX)' },
    { groupKey: 'metaloceno', groupLabel: 'Metaloceno' },
    { groupKey: 'vistamaxx', groupLabel: 'Vistamaxx (Cola / Adesivo)' },
  ];

  const resinRows: PcpResinRequirementRow[] = resinDefs.map(({ groupKey, groupLabel }) => {
    const atxPercent = Math.max(0, Number(recipes.ATX[groupKey]) || 0);
    const lcPercent = Math.max(0, Number(recipes.LC[groupKey]) || 0);

    const necessityFromATXKg = Number(((atxRemainingKg * atxPercent) / 100).toFixed(2));
    const necessityFromLCKg = Number(((lcRemainingKg * lcPercent) / 100).toFixed(2));
    const totalNecessityKg = Number((necessityFromATXKg + necessityFromLCKg).toFixed(2));
    const dailyConsumptionEstimateKg = Number((totalNecessityKg / coverageDays).toFixed(2));

    const origins = resinOriginsByGroup[groupKey];
    const matrizTotalKg = Number(origins.reduce((s, o) => s + o.matrizKg, 0).toFixed(2));
    const galpaoTotalKg = Number(origins.reduce((s, o) => s + o.galpaoKg, 0).toFixed(2));
    const combinedTotalKg = Number((matrizTotalKg + galpaoTotalKg).toFixed(2));

    const orderKg = Number(Math.max(0, totalNecessityKg - matrizTotalKg).toFixed(2));
    const coveredByMatriz = orderKg <= 0.01;
    const matrizCoverageDays =
      dailyConsumptionEstimateKg > 0.01
        ? Number((Math.max(0, matrizTotalKg) / dailyConsumptionEstimateKg).toFixed(1))
        : null;

    return {
      groupKey,
      groupLabel,
      atxPercent,
      lcPercent,
      necessityFromATXKg,
      necessityFromLCKg,
      totalNecessityKg,
      dailyConsumptionEstimateKg,
      origins,
      matrizTotalKg,
      galpaoTotalKg,
      combinedTotalKg,
      orderKg,
      coveredByMatriz,
      matrizCoverageDays,
    };
  });

  // 4. Fita PP (Slitting de Jumbo — ZERO cálculo de resina)
  const fitaOrders = [...orders]
    .filter((o) => o.sector === 'fita')
    .sort(compareOrdersByDateThenRow);

  const ribbonProducedMap = buildRibbonProducedByOpMap(ribbonEntries, deductionBaseDate);

  // Determina horizonte de data para Fita PP (ancorado na data base ou na primeira OP com data)
  const firstFitaDate = fitaOrders.find((o) => o.scheduledDate)?.scheduledDate;
  const fitaAnchorDate = firstFitaDate && (!deductionBaseDate || firstFitaDate >= deductionBaseDate)
    ? firstFitaDate
    : deductionBaseDate || firstFitaDate;
  const fitaHorizonEndDate = fitaAnchorDate ? shiftIsoDate(fitaAnchorDate, coverageDays - 1) : undefined;
  const hasFitaDates = fitaOrders.some((o) => Boolean(o.scheduledDate));
  const useFitaDateHorizon = capacities.fitaHorizonMode === 'date' && hasFitaDates && Boolean(fitaHorizonEndDate);
  const fitaCapacityWindowM2 = Number((fitaDaily * coverageDays).toFixed(2));

  let fitaAccumulatedM2 = 0;
  const evaluatedFitaOrders: PcpEvaluatedOrder[] = fitaOrders.map((order) => {
    const programmedQty = Math.max(0, Number(order.qtyM2) || 0);
    let alreadyProducedQty = 0;
    let deductionSource: PcpEvaluatedOrder['deductionSource'] = 'none';

    const hasManual = Object.prototype.hasOwnProperty.call(manualProducedOverrides, order.id);
    if (hasManual && Number.isFinite(manualProducedOverrides[order.id])) {
      alreadyProducedQty = Math.max(0, Math.min(programmedQty, manualProducedOverrides[order.id]));
      deductionSource = 'manual';
    } else {
      const opKey = normalizeOpKey(order.op);
      const matchedM2 = opKey ? ribbonProducedMap.get(opKey) || 0 : 0;
      if (matchedM2 > 0) {
        alreadyProducedQty = Math.min(programmedQty, matchedM2);
        ribbonProducedMap.set(opKey, Math.max(0, matchedM2 - alreadyProducedQty));
        deductionSource = 'op_match';
      }
    }

    const remainingQty = Number(Math.max(0, programmedQty - alreadyProducedQty).toFixed(2));
    const beforeAcc = fitaAccumulatedM2;
    let includedInPeriod = false;
    let isPartialInPeriod = false;
    let includedQtyInPeriod = 0;

    if (remainingQty > 0) {
      if (useFitaDateHorizon && fitaHorizonEndDate) {
        if (!order.scheduledDate || order.scheduledDate <= fitaHorizonEndDate) {
          includedInPeriod = true;
          includedQtyInPeriod = remainingQty;
        }
      } else if (beforeAcc < fitaCapacityWindowM2) {
        const avail = Number((fitaCapacityWindowM2 - beforeAcc).toFixed(2));
        if (remainingQty <= avail + 0.01) {
          includedInPeriod = true;
          includedQtyInPeriod = remainingQty;
        } else {
          includedInPeriod = true;
          isPartialInPeriod = true;
          includedQtyInPeriod = avail;
        }
      }
    }

    fitaAccumulatedM2 = Number((beforeAcc + remainingQty).toFixed(2));

    return {
      order,
      programmedQty,
      alreadyProducedQty: Number(alreadyProducedQty.toFixed(2)),
      remainingQty,
      deductionSource,
      includedInPeriod,
      isPartialInPeriod,
      includedQtyInPeriod: Number(includedQtyInPeriod.toFixed(2)),
      cumulativeMachineQty: fitaAccumulatedM2,
    };
  });

  // Estoque atual de jumbos na Matriz e Galpão (somente leitura da Gestão de Estoque)
  const jumboItems: PcpJumboStockItem[] = stockOverview.materialKpis
    .filter((kpi) => isJumboStockMaterial(kpi.material.code, kpi.material.name))
    .map((kpi) => {
      const multiplier = capacities.jumboStockUnitMode === 'jumbos' ? jumboAvgM2 : 1;
      const matrizM2 = Number((kpi.matrizKg * multiplier).toFixed(2));
      const galpaoM2 = Number((kpi.galpaoKg * multiplier).toFixed(2));
      return {
        materialId: kpi.material.id,
        code: kpi.material.code,
        name: kpi.material.name,
        rawMatrizQty: kpi.matrizKg,
        rawGalpaoQty: kpi.galpaoKg,
        matrizM2,
        galpaoM2,
        totalM2: Number((matrizM2 + galpaoM2).toFixed(2)),
        unit: kpi.material.unit,
        sourceLabel: kpi.sourceLabel,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));

  const totalProgrammedM2 = Number(
    evaluatedFitaOrders.reduce((s, e) => s + e.programmedQty, 0).toFixed(2)
  );
  const totalAlreadyProducedM2 = Number(
    evaluatedFitaOrders.reduce((s, e) => s + e.alreadyProducedQty, 0).toFixed(2)
  );
  const fitaInPeriod = evaluatedFitaOrders.filter((e) => e.includedInPeriod && e.includedQtyInPeriod > 0);
  const totalRemainingM2InPeriod = Number(
    fitaInPeriod.reduce((s, e) => s + e.includedQtyInPeriod, 0).toFixed(2)
  );
  const totalUnitsInPeriod = Number(
    fitaInPeriod.reduce((s, e) => s + e.order.qtyUnits, 0).toFixed(0)
  );
  const dailyConsumptionEstimateM2 = Number((totalRemainingM2InPeriod / coverageDays).toFixed(2));

  const matrizTotalM2 = Number(jumboItems.reduce((s, j) => s + j.matrizM2, 0).toFixed(2));
  const galpaoTotalM2 = Number(jumboItems.reduce((s, j) => s + j.galpaoM2, 0).toFixed(2));
  const fitaOrderM2 = Number(Math.max(0, totalRemainingM2InPeriod - matrizTotalM2).toFixed(2));
  const fitaOrderJumbos = fitaOrderM2 > 0 ? Number((fitaOrderM2 / jumboAvgM2).toFixed(2)) : 0;
  const fitaCoveredByMatriz = fitaOrderM2 <= 0.01;
  const fitaCoverageDays =
    dailyConsumptionEstimateM2 > 0.01
      ? Number((Math.max(0, matrizTotalM2) / dailyConsumptionEstimateM2).toFixed(1))
      : null;

  const fitaSummary: PcpFitaRequirementSummary = {
    ordersCountInPeriod: fitaInPeriod.length,
    totalProgrammedM2,
    totalAlreadyProducedM2,
    totalRemainingM2InPeriod,
    totalUnitsInPeriod,
    dailyConsumptionEstimateM2,
    jumboItems,
    matrizTotalM2,
    galpaoTotalM2,
    orderM2: fitaOrderM2,
    orderJumbos: fitaOrderJumbos,
    coveredByMatriz: fitaCoveredByMatriz,
    matrizCoverageDays: fitaCoverageDays,
    horizonEndDate: useFitaDateHorizon ? fitaHorizonEndDate : undefined,
  };

  // Data mais recente de atualização do estoque de referência
  const latestLogisticsDate = stockDataset.logisticsImports?.[0]?.countDate;
  const latestClosingDate = stockOverview.latestClosing?.date;
  const stockSnapshotDate =
    latestLogisticsDate && latestClosingDate
      ? latestLogisticsDate >= latestClosingDate
        ? latestLogisticsDate
        : latestClosingDate
      : latestLogisticsDate || latestClosingDate;

  return {
    coverageDays,
    cast1CapacityWindowKg,
    cast2CapacityWindowKg,
    evaluatedExtrusionOrders,
    evaluatedFitaOrders,
    periodTotals: {
      extrusionOpsCount,
      cast1RemainingKg,
      cast2RemainingKg,
      atxRemainingKg,
      lcRemainingKg,
      otherRemainingKg,
      totalExtrusionRemainingKg,
      totalExtrusionAlreadyProducedKg: Number(totalExtrusionAlreadyProducedKg.toFixed(2)),
      cast1MatchedProductionKg: Number(machinePool['Cast 1'].total.toFixed(2)),
      cast2MatchedProductionKg: Number(machinePool['Cast 2'].total.toFixed(2)),
      fitaOpsCount: fitaInPeriod.length,
      fitaRemainingM2: totalRemainingM2InPeriod,
      fitaAlreadyProducedM2: totalAlreadyProducedM2,
    },
    resinRows,
    fitaSummary,
    stockSnapshotDate,
  };
}

export function formatPcpNumber(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPcpKg(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${formatPcpNumber(val, decimals)} kg`;
}

export function formatPcpM2(val: number | null | undefined, decimals = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${formatPcpNumber(val, decimals)} m²`;
}

export function getNextRequisitionNumber(
  existingHistory: Array<{ sequence?: number; year?: number }>,
  referenceDateIso: string
): { number: string; sequence: number; year: number } {
  const year = Number((referenceDateIso || '').slice(0, 4)) || new Date().getFullYear();
  const maxSeq = (existingHistory || [])
    .filter((r) => (r.year || year) === year)
    .reduce((max, r) => Math.max(max, Number(r.sequence) || 0), 0);
  const sequence = maxSeq + 1;
  const padded = String(sequence).padStart(4, '0');
  return {
    number: `REQ-PCP-${padded}/${year}`,
    sequence,
    year,
  };
}
