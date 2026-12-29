import { ProductionEntry, RibbonCuttingEntry } from '../types';
import {
  PcpCapacityConfig,
  PcpEvaluatedOrder,
  PcpFitaRequirementSummary,
  PcpJumboStockItem,
  PcpLinkedProductionAllocation,
  PcpOrderItem,
  PcpPlanningComputation,
  PcpRecipeConfig,
  PcpResinGroupKey,
  PcpResinOriginBalance,
  PcpResinRequirementRow,
  PcpUnlinkedProductionEntry,
} from '../types/pcpPlanning';
import { StockManagementDataset } from '../types/stockManagement';
import {
  computeOverviewSummary,
  shiftIsoDate,
} from './stockManagementCalculations';
import { JUMBO_AVG_M2 } from './ribbonGoalsUtils';
import { extractThicknessFromExtrusionDescription } from './pcpExcelParser';
import {
  formatMaterialWithThickness,
  normalizeThicknessValue,
} from './extrusionMaterialUtils';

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

function classifyMaterialTypeFamily(materialType?: string | null): 'ATX' | 'LC' | null {
  const text = String(materialType || '').trim().toUpperCase();
  if (!text) return null;
  if (text.includes('ATX') || /\bAT\b/.test(text)) return 'ATX';
  if (text.includes('LC')) return 'LC';
  return null;
}

function shiftSortOrder(shift?: string): number {
  const s = String(shift || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (!s) return 9;
  if (s.includes('diurno') || s.includes('manha') || s.startsWith('1')) return 0;
  if (s.includes('tarde') || s.startsWith('2')) return 1;
  if (s.includes('noturno') || s.includes('noite') || s.startsWith('3')) return 2;
  return 5;
}

function extractExplicitOpRef(entry: ProductionEntry): string | undefined {
  const ext = entry as unknown as { op?: string; orderNumber?: string };
  if (ext.op && String(ext.op).trim()) return String(ext.op).trim();
  if (ext.orderNumber && String(ext.orderNumber).trim()) return String(ext.orderNumber).trim();

  if (Array.isArray(entry.extruderRecipes)) {
    for (const recipe of entry.extruderRecipes) {
      const label = String(recipe?.label || '').trim();
      if (!label) continue;
      const opPrefix = label.match(/\bOP\s*[-:#.]?\s*([A-Z0-9./-]+)/i);
      if (opPrefix && opPrefix[1]) return opPrefix[1].trim();
      if (/^\d{4,}$/.test(label)) return label;
    }
  }
  return undefined;
}

interface ProductionSlice {
  entryId: string;
  date: string;
  shift: string;
  operator: string;
  machine: 'Cast 1' | 'Cast 2';
  materialType: string;
  materialFamily: 'ATX' | 'LC' | null;
  thickness?: number;
  netKg: number;
  volumes: number;
  entryTotalNetKg: number;
  entryTotalVolumes: number;
  explicitOpRef?: string;
  explicitOpKey: string;
}

/**
 * Converte lançamentos de produção da extrusão em fatias (suportando apontamentos com 1 ou vários materiais no mesmo turno),
 * preservando exatamente o peso líquido (netWeight) e os volumes/pallets.
 */
function buildChronologicalExtrusionSlices(
  productionData: ProductionEntry[],
  deductionBaseDate?: string
): ProductionSlice[] {
  const eligible = (productionData || [])
    .filter((entry) => {
      if (!entry) return false;
      if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) return false;
      if (deductionBaseDate && entry.date && entry.date < deductionBaseDate) return false;
      const mach = normalizeMachineToExtrusion(entry.machine);
      if (!mach) return false;
      return (Number(entry.netWeight) || 0) > 0;
    })
    .sort((a, b) => {
      const dateCmp = String(a.date || '').localeCompare(String(b.date || ''));
      if (dateCmp !== 0) return dateCmp;
      const shiftCmp = shiftSortOrder(a.shift) - shiftSortOrder(b.shift);
      if (shiftCmp !== 0) return shiftCmp;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

  const slices: ProductionSlice[] = [];

  for (const entry of eligible) {
    const machine = normalizeMachineToExtrusion(entry.machine);
    if (!machine) continue;

    const entryTotalNetKg = Number(Math.max(0, Number(entry.netWeight) || 0).toFixed(2));
    if (entryTotalNetKg <= 0) continue;

    const entryTotalVolumes = Number(Math.max(0, Number(entry.volumes) || 0).toFixed(2));
    const entryThickness = normalizeThicknessValue(entry.thickness);
    const explicitOpRef = extractExplicitOpRef(entry);
    const explicitOpKey = normalizeOpKey(explicitOpRef);

    const validMats = Array.isArray(entry.materials)
      ? entry.materials.filter((m) => m && String(m.materialType || '').trim().length > 0)
      : [];

    if (validMats.length === 1) {
      const m = validMats[0];
      const matType = String(m.materialType || entry.materialType || '').trim();
      const thickness =
        normalizeThicknessValue(m.thickness) ??
        entryThickness ??
        extractThicknessFromExtrusionDescription(matType);
      const vols = Number(
        Math.max(0, Number(m.volumes) > 0 ? Number(m.volumes) : entryTotalVolumes).toFixed(2)
      );
      slices.push({
        entryId: entry.id,
        date: entry.date,
        shift: entry.shift || '—',
        operator: entry.operator || 'Não informado',
        machine,
        materialType: matType,
        materialFamily: classifyMaterialTypeFamily(matType),
        thickness,
        netKg: entryTotalNetKg,
        volumes: vols,
        entryTotalNetKg,
        entryTotalVolumes: vols > 0 ? vols : entryTotalVolumes,
        explicitOpRef,
        explicitOpKey,
      });
    } else if (validMats.length > 1) {
      const totalMatVols = validMats.reduce((s, m) => s + Math.max(0, Number(m.volumes) || 0), 0);
      let remainingEntryKg = entryTotalNetKg;

      validMats.forEach((m, idx) => {
        const isLast = idx === validMats.length - 1;
        const mVol = Math.max(0, Number(m.volumes) || 0);
        const weightRatio = totalMatVols > 0 ? mVol / totalMatVols : 1 / validMats.length;
        const sliceKg = isLast
          ? Number(Math.max(0, remainingEntryKg).toFixed(2))
          : Number(Math.min(remainingEntryKg, entryTotalNetKg * weightRatio).toFixed(2));
        remainingEntryKg = Number(Math.max(0, remainingEntryKg - sliceKg).toFixed(2));

        if (sliceKg <= 0) return;

        const matType = String(m.materialType || '').trim();
        const thickness =
          normalizeThicknessValue(m.thickness) ??
          (idx === 0 ? entryThickness : undefined) ??
          extractThicknessFromExtrusionDescription(matType);

        slices.push({
          entryId: entry.id,
          date: entry.date,
          shift: entry.shift || '—',
          operator: entry.operator || 'Não informado',
          machine,
          materialType: matType,
          materialFamily: classifyMaterialTypeFamily(matType),
          thickness,
          netKg: sliceKg,
          volumes: Number(mVol.toFixed(2)),
          entryTotalNetKg,
          entryTotalVolumes: totalMatVols > 0 ? Number(totalMatVols.toFixed(2)) : entryTotalVolumes,
          explicitOpRef,
          explicitOpKey,
        });
      });
    } else {
      const matType = String(entry.materialType || '').trim();
      const thickness = entryThickness ?? extractThicknessFromExtrusionDescription(matType);
      slices.push({
        entryId: entry.id,
        date: entry.date,
        shift: entry.shift || '—',
        operator: entry.operator || 'Não informado',
        machine,
        materialType: matType,
        materialFamily: classifyMaterialTypeFamily(matType),
        thickness,
        netKg: entryTotalNetKg,
        volumes: entryTotalVolumes,
        entryTotalNetKg,
        entryTotalVolumes,
        explicitOpRef,
        explicitOpKey,
      });
    }
  }

  return slices;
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
 * - Abatimento AUTOMÁTICO do já produzido em Extrusão (peso líquido dos apontamentos):
 *     1º pelo nº da OP quando presente no apontamento;
 *     2º por Máquina + Material (ATX/LC) + Espessura (µm) em ordem FIFO (OP mais antiga primeiro),
 *        limitado ao programado da OP e passando o excedente para a próxima OP compatível;
 *     lançamentos/excedentes que não casarem com nenhuma OP são listados para conferência sem descartar.
 * - Horizonte de cobertura em dias (capacidade diária Cast 1 / Cast 2; data ou capacidade na Fita)
 * - Receitas editáveis ATX / LC aplicadas somente ao saldo a produzir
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

  // 2. Extrusão — ordenar por data programada/prontidão (FIFO) e vincular automaticamente apontamentos
  const extrusionOrders = [...orders]
    .filter((o) => o.sector === 'extrusao')
    .sort(compareOrdersByDateThenRow);

  interface MutableExtrusionOpState {
    order: PcpOrderItem;
    opKey: string;
    machine: 'Cast 1' | 'Cast 2';
    family: 'ATX' | 'LC' | 'OUTRO';
    resolvedThickness?: number;
    programmedQty: number;
    allocatedKg: number;
    allocatedVolumes: number;
    remainingCapKg: number;
    linkedEntries: PcpLinkedProductionAllocation[];
    hasOpMatch: boolean;
    hasFifoMatch: boolean;
  }

  const opStates: MutableExtrusionOpState[] = extrusionOrders.map((order) => {
    const programmedQty = Number(Math.max(0, Number(order.qtyKg) || 0).toFixed(2));
    const machine: 'Cast 1' | 'Cast 2' = order.machine === 'Cast 2' ? 'Cast 2' : 'Cast 1';
    const isOrderAtx =
      order.extrusionType === 'ATX' || (order.extrusionType as unknown as string) === 'AT';
    const family: 'ATX' | 'LC' | 'OUTRO' = isOrderAtx
      ? 'ATX'
      : order.extrusionType === 'LC'
        ? 'LC'
        : 'OUTRO';
    const resolvedThickness =
      normalizeThicknessValue(order.thickness) ??
      extractThicknessFromExtrusionDescription(order.description);

    return {
      order,
      opKey: normalizeOpKey(order.op),
      machine,
      family,
      resolvedThickness,
      programmedQty,
      allocatedKg: 0,
      allocatedVolumes: 0,
      remainingCapKg: programmedQty,
      linkedEntries: [],
      hasOpMatch: false,
      hasFifoMatch: false,
    };
  });

  const slices = buildChronologicalExtrusionSlices(productionData, deductionBaseDate);
  const explicitOpSlices = slices.filter((s) => Boolean(s.explicitOpKey));
  const fifoSlices = slices.filter((s) => !s.explicitOpKey);
  const unlinkedExtrusionEntries: PcpUnlinkedProductionEntry[] = [];

  const allocateSliceToCandidates = (
    slice: ProductionSlice,
    candidates: MutableExtrusionOpState[],
    matchType: 'op_match' | 'fifo_machine_material_thickness',
    emptyReason: string,
    overflowReason: string,
    alreadyCompletedReason: string
  ) => {
    if (candidates.length === 0) {
      unlinkedExtrusionEntries.push({
        entryId: slice.entryId,
        date: slice.date,
        shift: slice.shift,
        operator: slice.operator,
        machine: slice.machine,
        materialType: slice.materialType || slice.materialFamily || 'Não informado',
        materialFamily: slice.materialFamily,
        thickness: slice.thickness,
        unlinkedKg: slice.netKg,
        unlinkedVolumes: slice.volumes,
        entryTotalNetKg: slice.entryTotalNetKg,
        partiallyLinkedKg: 0,
        explicitOpRef: slice.explicitOpRef,
        reason: emptyReason,
      });
      return;
    }

    let remainingKg = slice.netKg;
    let remainingVolumes = slice.volumes;
    const createdAllocations: PcpLinkedProductionAllocation[] = [];

    for (const opState of candidates) {
      if (remainingKg <= 0.01) break;
      if (opState.remainingCapKg <= 0.01) continue;

      const takeKg = Number(Math.min(remainingKg, opState.remainingCapKg).toFixed(2));
      const isConsumingAllRemaining = remainingKg - takeKg <= 0.01;
      const takeVolumes =
        slice.volumes <= 0
          ? 0
          : isConsumingAllRemaining
            ? Number(Math.max(0, remainingVolumes).toFixed(2))
            : Number(
                Math.min(remainingVolumes, (takeKg / slice.netKg) * slice.volumes).toFixed(2)
              );

      const alloc: PcpLinkedProductionAllocation = {
        entryId: slice.entryId,
        date: slice.date,
        shift: slice.shift,
        operator: slice.operator,
        machine: slice.machine,
        materialType: slice.materialType || slice.materialFamily || '—',
        materialFamily: slice.materialFamily,
        thickness: slice.thickness,
        allocatedKg: takeKg,
        allocatedVolumes: takeVolumes,
        entryTotalNetKg: slice.entryTotalNetKg,
        entryTotalVolumes: slice.entryTotalVolumes,
        isSplitAllocation: false,
        matchType,
        explicitOpRef: slice.explicitOpRef,
      };

      opState.allocatedKg = Number((opState.allocatedKg + takeKg).toFixed(2));
      opState.allocatedVolumes = Number((opState.allocatedVolumes + takeVolumes).toFixed(2));
      opState.remainingCapKg = Number(Math.max(0, opState.programmedQty - opState.allocatedKg).toFixed(2));
      opState.linkedEntries.push(alloc);
      if (matchType === 'op_match') opState.hasOpMatch = true;
      else opState.hasFifoMatch = true;

      createdAllocations.push(alloc);
      remainingKg = Number(Math.max(0, remainingKg - takeKg).toFixed(2));
      remainingVolumes = Number(Math.max(0, remainingVolumes - takeVolumes).toFixed(2));
    }

    const wasSplit = createdAllocations.length > 1 || (createdAllocations.length > 0 && remainingKg > 0.01);
    if (wasSplit) {
      for (const alloc of createdAllocations) {
        alloc.isSplitAllocation = true;
      }
    }

    if (remainingKg > 0.01) {
      const partiallyLinkedKg = Number(Math.max(0, slice.netKg - remainingKg).toFixed(2));
      unlinkedExtrusionEntries.push({
        entryId: slice.entryId,
        date: slice.date,
        shift: slice.shift,
        operator: slice.operator,
        machine: slice.machine,
        materialType: slice.materialType || slice.materialFamily || 'Não informado',
        materialFamily: slice.materialFamily,
        thickness: slice.thickness,
        unlinkedKg: remainingKg,
        unlinkedVolumes: Number(Math.max(0, remainingVolumes).toFixed(2)),
        entryTotalNetKg: slice.entryTotalNetKg,
        partiallyLinkedKg,
        explicitOpRef: slice.explicitOpRef,
        reason: partiallyLinkedKg > 0.01 ? overflowReason : alreadyCompletedReason,
      });
    }
  };

  // Passo 1: Vínculo direto pelo nº da OP quando informado no lançamento
  for (const slice of explicitOpSlices) {
    const exactMachineOps = opStates.filter(
      (op) => op.opKey === slice.explicitOpKey && op.machine === slice.machine
    );
    const anyMachineOps =
      exactMachineOps.length > 0
        ? exactMachineOps
        : opStates.filter((op) => op.opKey === slice.explicitOpKey);

    allocateSliceToCandidates(
      slice,
      anyMachineOps,
      'op_match',
      `OP ${slice.explicitOpRef} não encontrada na programação ativa`,
      `Excedente acima do programado da OP ${slice.explicitOpRef}`,
      `OP ${slice.explicitOpRef} já estava 100% concluída`
    );
  }

  // Passo 2: Vínculo automático FIFO por Máquina + Tipo de Material (ATX/LC) + Espessura (µm)
  for (const slice of fifoSlices) {
    if (!slice.materialFamily) {
      unlinkedExtrusionEntries.push({
        entryId: slice.entryId,
        date: slice.date,
        shift: slice.shift,
        operator: slice.operator,
        machine: slice.machine,
        materialType: slice.materialType || 'Não informado',
        materialFamily: null,
        thickness: slice.thickness,
        unlinkedKg: slice.netKg,
        unlinkedVolumes: slice.volumes,
        entryTotalNetKg: slice.entryTotalNetKg,
        partiallyLinkedKg: 0,
        reason: `Tipo de material fora do padrão ATX/LC (${slice.materialType || 'não informado'})`,
      });
      continue;
    }

    const sameMachineAndFamily = opStates.filter(
      (op) => op.machine === slice.machine && op.family === slice.materialFamily
    );

    const matLabel = formatMaterialWithThickness(slice.materialFamily, slice.thickness);

    if (slice.thickness === undefined) {
      // Não vincula lançamento sem espessura em OP que tem espessura definida (evita erro de cruzamento)
      const opsWithoutThickness = sameMachineAndFamily.filter(
        (op) => op.resolvedThickness === undefined
      );
      if (opsWithoutThickness.length === 0) {
        unlinkedExtrusionEntries.push({
          entryId: slice.entryId,
          date: slice.date,
          shift: slice.shift,
          operator: slice.operator,
          machine: slice.machine,
          materialType: slice.materialType || slice.materialFamily,
          materialFamily: slice.materialFamily,
          thickness: undefined,
          unlinkedKg: slice.netKg,
          unlinkedVolumes: slice.volumes,
          entryTotalNetKg: slice.entryTotalNetKg,
          partiallyLinkedKg: 0,
          reason:
            sameMachineAndFamily.length > 0
              ? `Espessura não informada no lançamento (OPs de ${slice.machine} · ${slice.materialFamily} exigem espessura)`
              : `Nenhuma OP compatível (${slice.machine} · ${slice.materialFamily}) na programação`,
        });
        continue;
      }

      allocateSliceToCandidates(
        slice,
        opsWithoutThickness,
        'fifo_machine_material_thickness',
        `Nenhuma OP compatível (${slice.machine} · ${slice.materialFamily}) na programação`,
        `Excedente após concluir todas as OPs compatíveis (${slice.machine} · ${slice.materialFamily})`,
        `Todas as OPs compatíveis (${slice.machine} · ${slice.materialFamily}) já foram concluídas`
      );
      continue;
    }

    const compatibleOps = sameMachineAndFamily.filter(
      (op) =>
        op.resolvedThickness !== undefined &&
        Math.abs(op.resolvedThickness - slice.thickness!) < 0.01
    );

    allocateSliceToCandidates(
      slice,
      compatibleOps,
      'fifo_machine_material_thickness',
      `Nenhuma OP compatível (${slice.machine} · ${matLabel}) na programação`,
      `Excedente após concluir todas as OPs compatíveis (${slice.machine} · ${matLabel})`,
      `Todas as OPs compatíveis (${slice.machine} · ${matLabel}) já foram concluídas`
    );
  }

  const machineAccumulatedRemaining: Record<'Cast 1' | 'Cast 2', number> = {
    'Cast 1': 0,
    'Cast 2': 0,
  };

  const evaluatedExtrusionOrders: PcpEvaluatedOrder[] = opStates.map((opState) => {
    const { order, machine, programmedQty } = opState;
    const capacityCap = machine === 'Cast 2' ? cast2CapacityWindowKg : cast1CapacityWindowKg;

    const alreadyProducedQty = Number(opState.allocatedKg.toFixed(2));
    const alreadyProducedVolumes = Number(opState.allocatedVolumes.toFixed(2));
    const remainingQty = Number(Math.max(0, programmedQty - alreadyProducedQty).toFixed(2));
    const isCompleted = programmedQty > 0 && remainingQty <= 0.01;
    const deductionSource: PcpEvaluatedOrder['deductionSource'] = opState.hasOpMatch
      ? 'op_match'
      : opState.hasFifoMatch
        ? 'fifo_machine_material_thickness'
        : 'none';

    // Acumula na janela de N dias da máquina SOMENTE o saldo restante (> 0). OP concluída sai da necessidade!
    const beforeAcc = machineAccumulatedRemaining[machine];
    let includedInPeriod = false;
    let isPartialInPeriod = false;
    let includedQtyInPeriod = 0;

    if (!isCompleted && remainingQty > 0 && beforeAcc < capacityCap) {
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

    machineAccumulatedRemaining[machine] = Number((beforeAcc + (isCompleted ? 0 : remainingQty)).toFixed(2));

    return {
      order,
      programmedQty,
      alreadyProducedQty,
      alreadyProducedVolumes,
      remainingQty,
      resolvedThickness: opState.resolvedThickness,
      isCompleted,
      deductionSource,
      linkedEntries: opState.linkedEntries,
      includedInPeriod,
      isPartialInPeriod,
      includedQtyInPeriod: Number(includedQtyInPeriod.toFixed(2)),
      cumulativeMachineQty: machineAccumulatedRemaining[machine],
    };
  });

  // Totais de extrusão no período selecionado (apenas saldo a produzir)
  let cast1RemainingKg = 0;
  let cast2RemainingKg = 0;
  let atxRemainingKg = 0;
  let lcRemainingKg = 0;
  let otherRemainingKg = 0;
  let extrusionOpsCount = 0;
  let completedExtrusionOpsCount = 0;
  let totalExtrusionAlreadyProducedKg = 0;
  let totalExtrusionAlreadyProducedVolumes = 0;
  let cast1MatchedProductionKg = 0;
  let cast2MatchedProductionKg = 0;

  for (const ev of evaluatedExtrusionOrders) {
    totalExtrusionAlreadyProducedKg += ev.alreadyProducedQty;
    totalExtrusionAlreadyProducedVolumes += ev.alreadyProducedVolumes;
    if (ev.order.machine === 'Cast 2') cast2MatchedProductionKg += ev.alreadyProducedQty;
    else cast1MatchedProductionKg += ev.alreadyProducedQty;

    if (ev.isCompleted) {
      completedExtrusionOpsCount++;
    }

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
  const unlinkedExtrusionKg = Number(
    unlinkedExtrusionEntries.reduce((s, u) => s + u.unlinkedKg, 0).toFixed(2)
  );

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

    const isCompleted = programmedQty > 0 && remainingQty <= 0.01;

    return {
      order,
      programmedQty,
      alreadyProducedQty: Number(alreadyProducedQty.toFixed(2)),
      alreadyProducedVolumes: 0,
      remainingQty,
      resolvedThickness: undefined,
      isCompleted,
      deductionSource,
      linkedEntries: [],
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
    unlinkedExtrusionEntries,
    periodTotals: {
      extrusionOpsCount,
      completedExtrusionOpsCount,
      cast1RemainingKg,
      cast2RemainingKg,
      atxRemainingKg,
      lcRemainingKg,
      otherRemainingKg,
      totalExtrusionRemainingKg,
      totalExtrusionAlreadyProducedKg: Number(totalExtrusionAlreadyProducedKg.toFixed(2)),
      totalExtrusionAlreadyProducedVolumes: Number(totalExtrusionAlreadyProducedVolumes.toFixed(2)),
      cast1MatchedProductionKg: Number(cast1MatchedProductionKg.toFixed(2)),
      cast2MatchedProductionKg: Number(cast2MatchedProductionKg.toFixed(2)),
      unlinkedExtrusionKg,
      unlinkedExtrusionEntriesCount: unlinkedExtrusionEntries.length,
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
