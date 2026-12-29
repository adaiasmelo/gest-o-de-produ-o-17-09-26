import { ProductionEntry, ExtruderInsumoKey } from '../types';
import {
  StockMaterial,
  StockMovementEntry,
  StockConsumptionComplement,
  StockOutputComplement,
  StockEremaProcessRecord,
  StockDailyClosing,
  StockDailyClosingMaterialLine,
  StockMassBalanceSummary,
  StockComplianceConfig,
  StockComplianceStatus,
  IntegratedConsumptionLine,
  IntegratedOutputLine,
  StockAlertItem,
  StockManagementDataset,
  TubeteConsumptionBreakdownItem,
  TubeteConsumptionPeriodSummary,
} from '../types/stockManagement';
import { parseRecipePercent, hasExtruderRecipeData } from '../components/ExtruderRecipeSection';

/** Data inicial oficial do controle de estoque (contagem física 28/12/2026 = saldo inicial) */
export const STOCK_GLOBAL_CUTOFF_DATE = '2026-12-28';

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Soma/subtrai dias de uma data ISO YYYY-MM-DD de forma segura em UTC (sem efeito de fuso/horário de verão). */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = (isoDate || '').slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeUnit(unit?: string | null): string {
  const u = (unit || 'kg').trim().toLowerCase();
  if (!u || u === 'kg' || u === 'kgs' || u === 'quilo' || u === 'quilos') return 'kg';
  if (u === 'un' || u === 'und' || u === 'unid' || u === 'unid.' || u === 'unidade' || u === 'unidades') {
    return 'un';
  }
  return u;
}

export function isKgUnit(unit?: string | null): boolean {
  return normalizeUnit(unit) === 'kg';
}

export function formatKg(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} kg`;
}

export function formatStockQty(
  val: number | null | undefined,
  unit?: string | null,
  decimals?: number
): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const norm = normalizeUnit(unit);
  if (norm === 'un') {
    const dec = decimals !== undefined ? decimals : Math.abs(val - Math.round(val)) < 0.001 ? 0 : 1;
    return `${val.toLocaleString('pt-BR', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    })} un`;
  }
  const dec = decimals !== undefined ? decimals : 1;
  return `${val.toLocaleString('pt-BR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })} ${norm}`;
}

export function formatPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val >= 0 ? '+' : ''}${val.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function formatDateBR(iso?: string): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function isEremaMachine(machine?: string): boolean {
  return (machine || '').toLowerCase().includes('erema');
}

export function findMaterialByRecipeKey(
  materials: StockMaterial[],
  recipeKey: ExtruderInsumoKey | 'ecob_pendente'
): StockMaterial | undefined {
  const normalizedKey = recipeKey === 'octeno' ? 'dosadores' : recipeKey;
  const direct = materials.find((m) => m.recipeKey === normalizedKey);
  if (direct) return direct;
  if (normalizedKey === 'ecob_pendente') {
    return materials.find((m) => m.systemRole === 'ecob_pendente');
  }
  if (normalizedKey === 'reciclado') {
    return materials.find((m) => m.systemRole === 'reciclado_erema');
  }
  return materials.find((m) => {
    const n = m.name.toLowerCase();
    if (normalizedKey === 'buteno') return n.includes('buteno');
    if (normalizedKey === 'metaloceno') return n.includes('metaloceno');
    if (normalizedKey === 'hexeno') return n.includes('hexeno');
    if (normalizedKey === 'agente_pega') return n.includes('pega') || n.includes('vistamax');
    if (normalizedKey === 'dosadores') return n.includes('aditivo') || n.includes('dosador') || n.includes('fluxo');
    return false;
  });
}

export function findEcoBPendingMaterial(materials: StockMaterial[]): StockMaterial | undefined {
  return materials.find((m) => m.systemRole === 'ecob_pendente') || findMaterialByRecipeKey(materials, 'ecob_pendente');
}

export function findRecycledEremaMaterial(materials: StockMaterial[]): StockMaterial | undefined {
  return materials.find((m) => m.systemRole === 'reciclado_erema') || findMaterialByRecipeKey(materials, 'reciclado');
}

export const OFFICIAL_PRIMARY_TUBETE_CODE = '40.20.20.10.0151';

/**
 * Localiza o material principal de Tubete controlado no estoque (40.20.20.10.0151 - SONOCO).
 */
export function findPrimaryTubeteMaterial(materials: StockMaterial[]): StockMaterial | undefined {
  const byCode = materials.find(
    (m) => (m.code || '').trim().toUpperCase() === OFFICIAL_PRIMARY_TUBETE_CODE
  );
  if (byCode) return byCode;
  const favTubete = materials.find(
    (m) => m.active && m.isFavorite && (m.name || '').toLowerCase().includes('tubete')
  );
  if (favTubete) return favTubete;
  return materials.find((m) => m.active && (m.name || '').toLowerCase().includes('tubete'));
}

/**
 * Extrai o uso real de tubetes de um apontamento de produção (somente leitura):
 * - tubetesVolumes: tubetes gerados pelos volumes produzidos (entry.tubetes ou soma de entry.materials[].tubetes)
 * - tubetesEcoB: tubetes destinados ao Eco B (entry.tubetesEcoB ou soma de entry.materials[].tubetesEcoB)
 * - totalTubetes = tubetesVolumes + tubetesEcoB
 */
export function extractEntryTubeteUsage(entry: ProductionEntry): {
  volumesCount: number;
  tubetesVolumes: number;
  tubetesEcoB: number;
  totalTubetes: number;
  tubeteLot?: string;
} {
  const mats = Array.isArray(entry.materials) ? entry.materials : [];
  const sumMatVol = mats.reduce((s, m) => s + Math.max(0, Number(m?.volumes) || 0), 0);
  const sumMatTub = mats.reduce((s, m) => s + Math.max(0, Number(m?.tubetes) || 0), 0);
  const sumMatEcoB = mats.reduce((s, m) => s + Math.max(0, Number(m?.tubetesEcoB) || 0), 0);

  const volumesCount = Math.max(0, Number(entry.volumes) || 0) || sumMatVol;
  const tubetesVolumes = Math.max(0, Number(entry.tubetes) || 0) || sumMatTub;
  const tubetesEcoB = Math.max(0, Number(entry.tubetesEcoB) || 0) || sumMatEcoB;
  const totalTubetes = Number((tubetesVolumes + tubetesEcoB).toFixed(2));

  let tubeteLot: string | undefined;
  if (Array.isArray(entry.extruderRecipes)) {
    const codeFound = entry.extruderRecipes
      .map((r) => (r?.tubeteCode || '').trim())
      .find((c) => c.length > 0);
    if (codeFound) tubeteLot = codeFound;
  }

  return {
    volumesCount: Number(volumesCount.toFixed(2)),
    tubetesVolumes: Number(tubetesVolumes.toFixed(2)),
    tubetesEcoB: Number(tubetesEcoB.toFixed(2)),
    totalTubetes,
    tubeteLot,
  };
}

export function createEmptyTubeteSummary(
  tubeteMat?: StockMaterial | null
): TubeteConsumptionPeriodSummary {
  return {
    materialId: tubeteMat?.id ?? null,
    materialCode: tubeteMat?.code || OFFICIAL_PRIMARY_TUBETE_CODE,
    materialName: tubeteMat?.name || 'TUBETE',
    totalVolumes: 0,
    totalTubetesVolumes: 0,
    totalTubetesEcoB: 0,
    totalManualComplements: 0,
    totalTubetes: 0,
    entries: [],
  };
}

/**
 * Consolida o consumo de tubetes (volumes + Eco B) por apontamento de produção no período [dateFrom, dateTo] (>= 28/12/2026).
 */
export function buildTubeteConsumptionSummary(
  productionData: ProductionEntry[],
  materials: StockMaterial[],
  consumptionComplements: StockConsumptionComplement[],
  dateFrom?: string,
  dateTo?: string
): TubeteConsumptionPeriodSummary {
  const tubeteMat = findPrimaryTubeteMaterial(materials);
  const empty = createEmptyTubeteSummary(tubeteMat);

  const normFrom = dateFrom ? dateFrom.slice(0, 10) : '';
  const normTo = dateTo ? dateTo.slice(0, 10) : '';
  if (normTo && normTo < STOCK_GLOBAL_CUTOFF_DATE) {
    return empty;
  }

  const minAllowed = normFrom
    ? normFrom < STOCK_GLOBAL_CUTOFF_DATE
      ? STOCK_GLOBAL_CUTOFF_DATE
      : normFrom
    : STOCK_GLOBAL_CUTOFF_DATE;

  const inRange = (date?: string) => {
    if (!date) return false;
    const d = date.slice(0, 10);
    if (d < minAllowed) return false;
    if (normTo && d > normTo) return false;
    return true;
  };

  const entries: TubeteConsumptionBreakdownItem[] = [];
  let totalVolumes = 0;
  let totalTubetesVolumes = 0;
  let totalTubetesEcoB = 0;

  for (const entry of productionData || []) {
    if (!entry || !entry.date || !inRange(entry.date)) continue;
    if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) continue;
    if (isEremaMachine(entry.machine)) continue;

    const usage = extractEntryTubeteUsage(entry);
    if (usage.totalTubetes <= 0) continue;

    totalVolumes += usage.volumesCount;
    totalTubetesVolumes += usage.tubetesVolumes;
    totalTubetesEcoB += usage.tubetesEcoB;

    entries.push({
      entryId: entry.id,
      date: entry.date.slice(0, 10),
      machine: entry.machine || 'Extrusão',
      shift: entry.shift || '—',
      operator: entry.operator || '—',
      volumesCount: usage.volumesCount,
      tubetesVolumes: usage.tubetesVolumes,
      tubetesEcoB: usage.tubetesEcoB,
      totalTubetes: usage.totalTubetes,
      tubeteLot: usage.tubeteLot,
    });
  }

  entries.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.machine.localeCompare(b.machine) ||
      a.shift.localeCompare(b.shift)
  );

  let totalManualComplements = 0;
  if (tubeteMat) {
    for (const comp of consumptionComplements || []) {
      if (!comp || !inRange(comp.date)) continue;
      if (comp.materialId === tubeteMat.id) {
        totalManualComplements += Number(comp.quantityKg) || 0;
      }
    }
  }

  const totalTubetes = Number(
    (totalTubetesVolumes + totalTubetesEcoB + totalManualComplements).toFixed(2)
  );

  return {
    materialId: tubeteMat?.id ?? null,
    materialCode: tubeteMat?.code || OFFICIAL_PRIMARY_TUBETE_CODE,
    materialName: tubeteMat?.name || 'TUBETE',
    totalVolumes: Number(totalVolumes.toFixed(2)),
    totalTubetesVolumes: Number(totalTubetesVolumes.toFixed(2)),
    totalTubetesEcoB: Number(totalTubetesEcoB.toFixed(2)),
    totalManualComplements: Number(totalManualComplements.toFixed(2)),
    totalTubetes,
    entries,
  };
}

/**
 * Extrai linhas integradas de consumo de máquinas (Cast 1 / Cast 2 / outras extrusoras)
 * diretamente dos apontamentos de produção (SOMENTE LEITURA) + complementos manuais da aba de estoque.
 * Respeita estritamente o corte cronológico oficial (>= 28/12/2026).
 */
export function buildIntegratedConsumption(
  productionData: ProductionEntry[],
  materials: StockMaterial[],
  consumptionComplements: StockConsumptionComplement[],
  dateFrom?: string,
  dateTo?: string
): {
  lines: IntegratedConsumptionLine[];
  entriesWithoutRecipe: ProductionEntry[];
} {
  const lines: IntegratedConsumptionLine[] = [];
  const entriesWithoutRecipe: ProductionEntry[] = [];

  const normFrom = dateFrom ? dateFrom.slice(0, 10) : '';
  const normTo = dateTo ? dateTo.slice(0, 10) : '';

  if (normTo && normTo < STOCK_GLOBAL_CUTOFF_DATE) {
    return { lines, entriesWithoutRecipe };
  }

  const inRange = (date: string) => {
    if (!date) return false;
    const d = date.slice(0, 10);
    const minAllowed = normFrom
      ? normFrom < STOCK_GLOBAL_CUTOFF_DATE
        ? STOCK_GLOBAL_CUTOFF_DATE
        : normFrom
      : STOCK_GLOBAL_CUTOFF_DATE;
    if (d < minAllowed) return false;
    if (normTo && d > normTo) return false;
    return true;
  };

  const tubeteMat = findPrimaryTubeteMaterial(materials);

  for (const entry of productionData || []) {
    if (!entry || !entry.date || !inRange(entry.date)) continue;
    if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) continue;
    if (isEremaMachine(entry.machine)) continue;

    const net = Math.max(0, Number(entry.netWeight) || 0);
    const ecoA = Math.max(0, Number(entry.ecoA) || 0);
    const ecoB = Math.max(0, Number(entry.ecoBP) || 0) + Math.max(0, Number(entry.ecoBM) || 0);
    const totalProducedBasisKg = net + ecoA + ecoB;
    const realRecycledKg = Math.max(0, Number(entry.recycledUsed) || 0);
    const tubeteUsage = extractEntryTubeteUsage(entry);

    if (totalProducedBasisKg <= 0 && realRecycledKg <= 0 && tubeteUsage.totalTubetes <= 0) continue;

    const filledRecipes = Array.isArray(entry.extruderRecipes)
      ? entry.extruderRecipes.filter((r) => hasExtruderRecipeData(r))
      : [];

    if (tubeteUsage.totalTubetes > 0 && tubeteMat) {
      const volPart =
        tubeteUsage.volumesCount > 0
          ? `${tubeteUsage.tubetesVolumes} un (${tubeteUsage.volumesCount} vol)`
          : `${tubeteUsage.tubetesVolumes} un (vol)`;
      lines.push({
        id: `real-tubete-${entry.id}`,
        date: entry.date,
        machine: entry.machine || 'Extrusão',
        shift: entry.shift || '—',
        operator: entry.operator || '—',
        recipeLabel: `Apontamento Tubete: ${volPart} + ${tubeteUsage.tubetesEcoB} un Eco B`,
        materialId: tubeteMat.id,
        materialCode: tubeteMat.code,
        materialName: tubeteMat.name,
        unit: normalizeUnit(tubeteMat.unit || 'un'),
        lotNumber: tubeteUsage.tubeteLot,
        quantityKg: tubeteUsage.totalTubetes,
        volumesCount: tubeteUsage.volumesCount,
        tubeteVolumesQty: tubeteUsage.tubetesVolumes,
        tubeteEcoBQty: tubeteUsage.tubetesEcoB,
        source: 'REAL',
        originEntryId: entry.id,
      });
    }

    const recycledMat = findRecycledEremaMaterial(materials);
    if (realRecycledKg > 0 && recycledMat) {
      lines.push({
        id: `real-rec-${entry.id}`,
        date: entry.date,
        machine: entry.machine || 'Extrusão',
        shift: entry.shift || '—',
        operator: entry.operator || '—',
        recipeLabel: 'Apontamento Direto (Reciclado Utilizado)',
        materialId: recycledMat.id,
        materialCode: recycledMat.code,
        materialName: recycledMat.name,
        unit: normalizeUnit(recycledMat.unit || 'kg'),
        quantityKg: Number(realRecycledKg.toFixed(2)),
        totalProducedBasisKg,
        source: 'REAL',
        originEntryId: entry.id,
      });
    }

    if (filledRecipes.length > 0 && totalProducedBasisKg > 0) {
      const aggByKey: Record<string, { pctSum: number; lot?: string }> = {};
      let validRecipesCount = 0;

      filledRecipes.forEach((recipe) => {
        const rowSums: Array<{ key: ExtruderInsumoKey; pct: number; lot?: string }> = [];
        let recipeTotalPct = 0;
        (recipe.rows || []).forEach((row) => {
          const p =
            parseRecipePercent(row.extA) +
            parseRecipePercent(row.extB) +
            parseRecipePercent(row.extC) +
            parseRecipePercent(row.extD);
          if (p > 0) {
            rowSums.push({ key: row.tipo, pct: p, lot: row.lote?.trim() || undefined });
            recipeTotalPct += p;
          }
        });
        if (recipeTotalPct > 0) {
          validRecipesCount += 1;
          rowSums.forEach(({ key, pct, lot }) => {
            const normalizedPct = (pct / recipeTotalPct) * 100;
            const normKey = key === 'octeno' ? 'dosadores' : key;
            if (!aggByKey[normKey]) aggByKey[normKey] = { pctSum: 0, lot };
            aggByKey[normKey].pctSum += normalizedPct;
            if (lot && !aggByKey[normKey].lot) aggByKey[normKey].lot = lot;
          });
        }
      });

      if (validRecipesCount > 0) {
        const avgEntries = Object.entries(aggByKey).map(([k, v]) => ({
          key: k as ExtruderInsumoKey,
          pct: v.pctSum / validRecipesCount,
          lot: v.lot,
        }));

        const remainingBasisKg =
          realRecycledKg > 0 ? Math.max(0, totalProducedBasisKg - realRecycledKg) : totalProducedBasisKg;
        const nonRecPctTotal =
          realRecycledKg > 0
            ? avgEntries.filter((x) => x.key !== 'reciclado').reduce((s, x) => s + x.pct, 0)
            : 100;

        const recipeLabel = filledRecipes
          .map((r, i) => r.label || `Receita #${i + 1}`)
          .join(' + ');

        avgEntries.forEach(({ key, pct, lot }) => {
          if (realRecycledKg > 0 && key === 'reciclado') return;
          const mat = findMaterialByRecipeKey(materials, key);
          if (!mat) return;
          const effectivePct =
            realRecycledKg > 0 && nonRecPctTotal > 0 ? (pct / nonRecPctTotal) * 100 : pct;
          const qtyKg =
            realRecycledKg > 0
              ? (remainingBasisKg * effectivePct) / 100
              : (totalProducedBasisKg * pct) / 100;

          if (qtyKg > 0.001) {
            lines.push({
              id: `recipe-${entry.id}-${key}`,
              date: entry.date,
              machine: entry.machine || 'Extrusão',
              shift: entry.shift || '—',
              operator: entry.operator || '—',
              recipeLabel,
              materialId: mat.id,
              materialCode: mat.code,
              materialName: mat.name,
              unit: normalizeUnit(mat.unit || 'kg'),
              lotNumber: lot,
              quantityKg: Number(qtyKg.toFixed(2)),
              recipePct: Number(pct.toFixed(2)),
              totalProducedBasisKg,
              source: 'TEORICO_RECEITA',
              originEntryId: entry.id,
            });
          }
        });
      } else if (realRecycledKg <= 0) {
        entriesWithoutRecipe.push(entry);
      }
    } else if (totalProducedBasisKg > 0) {
      entriesWithoutRecipe.push(entry);
    }
  }

  for (const comp of consumptionComplements || []) {
    if (!comp || !inRange(comp.date)) continue;
    const mat = materials.find((m) => m.id === comp.materialId);
    lines.push({
      id: `comp-${comp.id}`,
      date: comp.date,
      machine: comp.machine || 'Geral',
      shift: comp.shift || '—',
      operator: comp.responsible || '—',
      recipeLabel: comp.reason || 'Complemento / Correção Manual',
      materialId: comp.materialId,
      materialCode: mat?.code ?? comp.materialCodeSnapshot,
      materialName: mat?.name ?? comp.materialNameSnapshot,
      unit: normalizeUnit(mat?.unit ?? comp.unitSnapshot ?? 'kg'),
      lotNumber: comp.lotNumberSnapshot,
      quantityKg: Number(comp.quantityKg) || 0,
      source: 'COMPLEMENTO_MANUAL',
      originEntryId: comp.id,
      reason: comp.reason,
    });
  }

  lines.sort((a, b) => b.date.localeCompare(a.date) || a.machine.localeCompare(b.machine));
  return { lines, entriesWithoutRecipe };
}

/**
 * Extrai saídas/classificação do produzido (Acabado cliente, EcoA Curitiba, EcoB EREMA)
 * dos apontamentos existentes + complementos manuais da aba de estoque (>= 28/12/2026).
 */
export function buildIntegratedOutputs(
  productionData: ProductionEntry[],
  outputComplements: StockOutputComplement[],
  dateFrom?: string,
  dateTo?: string
): IntegratedOutputLine[] {
  const lines: IntegratedOutputLine[] = [];
  const normFrom = dateFrom ? dateFrom.slice(0, 10) : '';
  const normTo = dateTo ? dateTo.slice(0, 10) : '';

  if (normTo && normTo < STOCK_GLOBAL_CUTOFF_DATE) {
    return lines;
  }

  const inRange = (date: string) => {
    if (!date) return false;
    const d = date.slice(0, 10);
    const minAllowed = normFrom
      ? normFrom < STOCK_GLOBAL_CUTOFF_DATE
        ? STOCK_GLOBAL_CUTOFF_DATE
        : normFrom
      : STOCK_GLOBAL_CUTOFF_DATE;
    if (d < minAllowed) return false;
    if (normTo && d > normTo) return false;
    return true;
  };

  for (const entry of productionData || []) {
    if (!entry || !entry.date || !inRange(entry.date)) continue;
    if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) continue;
    if (isEremaMachine(entry.machine)) continue;

    const acabadoKg = Math.max(0, Number(entry.netWeight) || 0);
    const ecoAKg = Math.max(0, Number(entry.ecoA) || 0);
    const ecoBKg = Math.max(0, Number(entry.ecoBP) || 0) + Math.max(0, Number(entry.ecoBM) || 0);
    const borraKg = Math.max(0, Number(entry.borraTotal) || 0);

    if (acabadoKg + ecoAKg + ecoBKg + borraKg <= 0) continue;

    lines.push({
      id: `out-prod-${entry.id}`,
      date: entry.date,
      machine: entry.machine || 'Extrusão',
      shift: entry.shift || '—',
      operator: entry.operator || '—',
      acabadoKg,
      ecoAKg,
      ecoBKg,
      borraKg,
      source: 'APONTAMENTO',
    });
  }

  for (const comp of outputComplements || []) {
    if (!comp || !inRange(comp.date)) continue;
    lines.push({
      id: `out-comp-${comp.id}`,
      date: comp.date,
      machine: comp.machine || 'Manual',
      shift: comp.shift || '—',
      operator: comp.responsible || '—',
      acabadoKg: comp.category === 'acabado' ? Number(comp.quantityKg) || 0 : 0,
      ecoAKg: comp.category === 'ecoA' ? Number(comp.quantityKg) || 0 : 0,
      ecoBKg: comp.category === 'ecoB' ? Number(comp.quantityKg) || 0 : 0,
      borraKg: 0,
      source: 'COMPLEMENTO_MANUAL',
      notes: comp.reason,
    });
  }

  lines.sort((a, b) => b.date.localeCompare(a.date) || a.machine.localeCompare(b.machine));
  return lines;
}

export interface DailyEremaSummary {
  date: string;
  producedFromProductionEntriesKg: number;
  manualProducedKg: number;
  totalProducedEremaKg: number;
  ecoBFedRecordedKg: number;
  effectiveEcoBFedKg: number;
  hasExplicitFedRecord: boolean;
  lossKg: number;
  yieldPct: number | null;
}

export function getDailyEremaSummary(
  date: string,
  productionData: ProductionEntry[],
  eremaRecords: StockEremaProcessRecord[]
): DailyEremaSummary {
  const d = (date || '').slice(0, 10);
  if (!d || d < STOCK_GLOBAL_CUTOFF_DATE) {
    return {
      date: d,
      producedFromProductionEntriesKg: 0,
      manualProducedKg: 0,
      totalProducedEremaKg: 0,
      ecoBFedRecordedKg: 0,
      effectiveEcoBFedKg: 0,
      hasExplicitFedRecord: false,
      lossKg: 0,
      yieldPct: null,
    };
  }

  let producedFromProductionEntriesKg = 0;
  for (const entry of productionData || []) {
    if (!entry || (entry.date || '').slice(0, 10) !== d) continue;
    if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) continue;
    if (!isEremaMachine(entry.machine)) continue;
    producedFromProductionEntriesKg += Math.max(0, Number(entry.netWeight) || 0);
  }

  const dayRecords = (eremaRecords || []).filter((r) => (r.date || '').slice(0, 10) === d);
  const ecoBFedRecordedKg = dayRecords.reduce((s, r) => s + Math.max(0, Number(r.ecoBFedKg) || 0), 0);
  const manualProducedKg = dayRecords.reduce((s, r) => s + Math.max(0, Number(r.manualProducedKg) || 0), 0);
  const totalProducedEremaKg = producedFromProductionEntriesKg + manualProducedKg;

  const hasExplicitFedRecord = dayRecords.some((r) => Number(r.ecoBFedKg) > 0);
  const effectiveEcoBFedKg = hasExplicitFedRecord ? ecoBFedRecordedKg : totalProducedEremaKg;
  const lossKg = Number((effectiveEcoBFedKg - totalProducedEremaKg).toFixed(2));
  const yieldPct =
    effectiveEcoBFedKg > 0 ? Number(((totalProducedEremaKg / effectiveEcoBFedKg) * 100).toFixed(2)) : null;

  return {
    date: d,
    producedFromProductionEntriesKg,
    manualProducedKg,
    totalProducedEremaKg,
    ecoBFedRecordedKg,
    effectiveEcoBFedKg,
    hasExplicitFedRecord,
    lossKg,
    yieldPct,
  };
}

/**
 * Consolida a operação EREMA em um intervalo de datas [dateFrom, dateTo] inclusive (>= 28/12/2026),
 * suportando tanto fechamentos diários (D-1) quanto períodos acumulados quando houver dias sem contagem.
 */
export function getRangeEremaSummary(
  dateFrom: string,
  dateTo: string,
  productionData: ProductionEntry[],
  eremaRecords: StockEremaProcessRecord[]
): DailyEremaSummary {
  const minD = dateFrom < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : dateFrom;
  if (!dateTo || dateTo < minD) {
    return {
      date: dateTo || minD,
      producedFromProductionEntriesKg: 0,
      manualProducedKg: 0,
      totalProducedEremaKg: 0,
      ecoBFedRecordedKg: 0,
      effectiveEcoBFedKg: 0,
      hasExplicitFedRecord: false,
      lossKg: 0,
      yieldPct: null,
    };
  }

  const uniqueDates = new Set<string>();
  (productionData || []).forEach((p) => {
    const d = (p.date || '').slice(0, 10);
    if (d && d >= minD && d <= dateTo && isEremaMachine(p.machine)) {
      uniqueDates.add(d);
    }
  });
  (eremaRecords || []).forEach((r) => {
    const d = (r.date || '').slice(0, 10);
    if (d && d >= minD && d <= dateTo) uniqueDates.add(d);
  });

  let producedFromProductionEntriesKg = 0;
  let manualProducedKg = 0;
  let totalProducedEremaKg = 0;
  let ecoBFedRecordedKg = 0;
  let effectiveEcoBFedKg = 0;
  let hasExplicitFedRecord = false;

  uniqueDates.forEach((d) => {
    const s = getDailyEremaSummary(d, productionData, eremaRecords);
    producedFromProductionEntriesKg += s.producedFromProductionEntriesKg;
    manualProducedKg += s.manualProducedKg;
    totalProducedEremaKg += s.totalProducedEremaKg;
    ecoBFedRecordedKg += s.ecoBFedRecordedKg;
    effectiveEcoBFedKg += s.effectiveEcoBFedKg;
    if (s.hasExplicitFedRecord) hasExplicitFedRecord = true;
  });

  const lossKg = Number((effectiveEcoBFedKg - totalProducedEremaKg).toFixed(2));
  const yieldPct =
    effectiveEcoBFedKg > 0 ? Number(((totalProducedEremaKg / effectiveEcoBFedKg) * 100).toFixed(2)) : null;

  return {
    date: dateTo,
    producedFromProductionEntriesKg: Number(producedFromProductionEntriesKg.toFixed(2)),
    manualProducedKg: Number(manualProducedKg.toFixed(2)),
    totalProducedEremaKg: Number(totalProducedEremaKg.toFixed(2)),
    ecoBFedRecordedKg: Number(ecoBFedRecordedKg.toFixed(2)),
    effectiveEcoBFedKg: Number(effectiveEcoBFedKg.toFixed(2)),
    hasExplicitFedRecord,
    lossKg,
    yieldPct,
  };
}

export function evaluateDivergenceStatus(
  diffKg: number | null,
  diffPct: number | null,
  theoreticalKg: number,
  physicalKg: number | null,
  config: StockComplianceConfig
): { status: StockComplianceStatus; alertMessage?: string } {
  if (physicalKg === null) {
    return { status: 'atencao', alertMessage: 'Contagem física pendente' };
  }
  if (theoreticalKg < -0.001 || physicalKg < -0.001) {
    return { status: 'critico', alertMessage: 'Estoque negativo detectado' };
  }
  if (theoreticalKg === 0) {
    if (Math.abs(physicalKg) > 0.001) {
      return {
        status: 'critico',
        alertMessage: 'Teórico zerado com saldo físico diferente de zero',
      };
    }
    return { status: 'ok' };
  }

  const absPct = Math.abs(diffPct ?? 0);
  if (absPct > config.criticalThresholdPct) {
    return {
      status: 'critico',
      alertMessage: `Divergência acima do limite crítico (${config.criticalThresholdPct}%)`,
    };
  }
  if (absPct > config.warningThresholdPct) {
    return {
      status: 'atencao',
      alertMessage: `Divergência acima do limite de atenção (${config.warningThresholdPct}%)`,
    };
  }
  if (diffKg !== null && Math.abs(diffKg) <= 0.01) {
    return { status: 'ok' };
  }
  return { status: 'ok' };
}

/**
 * Busca o fechamento fechado imediatamente anterior à data `targetDate` (>= 28/12/2026).
 */
export function findPreviousClosedDay(
  closings: StockDailyClosing[],
  targetDate: string
): StockDailyClosing | undefined {
  return [...(closings || [])]
    .filter((c) => c.status === 'fechado' && c.date < targetDate && c.date >= STOCK_GLOBAL_CUTOFF_DATE)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

/**
 * Calcula a prévia (ou fechamento completo) de conferência de um dia específico `date`:
 * - Antes de 28/12/2026: ignorado/zerado (sem divergência).
 * - Em 28/12/2026: data inicial oficial do controle (contagem física = saldo inicial, sem desconto de produção no dia).
 * - A partir de 29/12/2026:
 *   - Desconto de consumo / produção / EREMA usa a produção do dia anterior (D-1).
 *   - Se houver dias sem contagem/fechamento, acumula toda a produção desde a data do último fechamento
 *     até o dia anterior à contagem atual (`[prevClosing.date, date - 1]`).
 * - Itens em unidade (ex.: Tubete 'un') são conferidos individualmente na tabela, mas NÃO são somados nos totais em kg.
 */
export function computeDailyClosingPreview(params: {
  date: string;
  dataset: StockManagementDataset;
  productionData: ProductionEntry[];
  physicalCountsByMaterialId: Record<string, number | null>;
  selectedLotsByMaterialId?: Record<string, { lotId?: string; lotNumber?: string }>;
}): {
  lines: StockDailyClosingMaterialLine[];
  massBalance: StockMassBalanceSummary;
  previousClosingDate: string | null;
  productionPeriodFrom: string | null;
  productionPeriodTo: string | null;
  eremaSummary: DailyEremaSummary;
  outputsTotal: { acabadoKg: number; ecoAKg: number; ecoBKg: number; borraKg: number };
  consumptionTotalKg: number;
  tubeteConsumption: TubeteConsumptionPeriodSummary;
} {
  const { date, dataset, productionData, physicalCountsByMaterialId, selectedLotsByMaterialId } = params;
  const { materials, entries, consumptionComplements, outputComplements, eremaRecords, closings, config } = dataset;
  const primaryTubeteMat = findPrimaryTubeteMaterial(materials);

  // 1. Datas anteriores ao início oficial (28/12/2026): histórico zerado/ignorado
  if (date < STOCK_GLOBAL_CUTOFF_DATE) {
    return {
      lines: materials.map((m) => ({
        materialId: m.id,
        materialCode: m.code,
        materialName: m.name,
        materialCategory: m.category,
        unit: m.unit || 'kg',
        systemRole: m.systemRole,
        initialKg: 0,
        initialSource: 'zero_inicial',
        externalEntriesKg: 0,
        eremaReturnKg: 0,
        authorizedAdjustmentsKg: 0,
        machineFlowInKg: 0,
        machineFlowOutKg: 0,
        theoreticalFinalKg: 0,
        physicalCountKg: null,
        galpaoKg: Number((m.galpaoQty ?? 0).toFixed(2)),
        differenceKg: null,
        differencePct: null,
        status: 'ok',
      })),
      massBalance: {
        externalEntriesKg: 0,
        initialTotalStockKg: 0,
        authorizedAdjustmentsKg: 0,
        leftSideTotalKg: 0,
        acabadoKg: 0,
        ecoAKg: 0,
        ecoBGeneratedKg: 0,
        ecoBFedEremaKg: 0,
        eremaProducedKg: 0,
        eremaLossKg: 0,
        physicalFinalTotalStockKg: 0,
        rightSideTotalKg: 0,
        unexplainedDiffKg: 0,
        unexplainedDiffPct: null,
        verdict: 'BATEU',
      },
      previousClosingDate: null,
      productionPeriodFrom: null,
      productionPeriodTo: null,
      eremaSummary: {
        date,
        producedFromProductionEntriesKg: 0,
        manualProducedKg: 0,
        totalProducedEremaKg: 0,
        ecoBFedRecordedKg: 0,
        effectiveEcoBFedKg: 0,
        hasExplicitFedRecord: false,
        lossKg: 0,
        yieldPct: null,
      },
      outputsTotal: { acabadoKg: 0, ecoAKg: 0, ecoBKg: 0, borraKg: 0 },
      consumptionTotalKg: 0,
      tubeteConsumption: createEmptyTubeteSummary(primaryTubeteMat),
    };
  }

  // 2. Data inicial oficial (28/12/2026): contagem física lançada = saldo inicial (sem desconto de produção e sem divergência)
  if (date === STOCK_GLOBAL_CUTOFF_DATE) {
    const lines: StockDailyClosingMaterialLine[] = [];
    let totalInitialKg = 0;
    let totalPhysicalKg = 0;

    for (const mat of materials) {
      if (!mat.active && physicalCountsByMaterialId[mat.id] === undefined) continue;
      const rawPhys = physicalCountsByMaterialId[mat.id];
      const physicalCountKg =
        rawPhys !== undefined && rawPhys !== null && Number.isFinite(rawPhys)
          ? Number(rawPhys.toFixed(2))
          : null;
      const baseQty = physicalCountKg !== null ? physicalCountKg : 0;
      const lotSel = selectedLotsByMaterialId?.[mat.id];

      lines.push({
        materialId: mat.id,
        materialCode: mat.code,
        materialName: mat.name,
        materialCategory: mat.category,
        unit: mat.unit || 'kg',
        systemRole: mat.systemRole,
        lotId: lotSel?.lotId,
        lotNumber: lotSel?.lotNumber,
        initialKg: baseQty,
        initialSource: 'saldo_inicial_oficial',
        externalEntriesKg: 0,
        stockExitsKg: 0,
        eremaReturnKg: 0,
        authorizedAdjustmentsKg: 0,
        machineFlowInKg: 0,
        machineFlowOutKg: 0,
        theoreticalFinalKg: baseQty,
        physicalCountKg,
        galpaoKg: Number((mat.galpaoQty ?? 0).toFixed(2)),
        differenceKg: physicalCountKg !== null ? 0 : null,
        differencePct: physicalCountKg !== null ? 0 : null,
        status: physicalCountKg !== null ? 'ok' : 'atencao',
        alertMessage: physicalCountKg !== null ? undefined : 'Contagem física pendente',
      });

      if (isKgUnit(mat.unit)) {
        totalInitialKg += baseQty;
        totalPhysicalKg += baseQty;
      }
    }

    const roundedKg = Number(totalInitialKg.toFixed(2));
    return {
      lines,
      massBalance: {
        externalEntriesKg: 0,
        stockExitsKg: 0,
        initialTotalStockKg: roundedKg,
        authorizedAdjustmentsKg: 0,
        leftSideTotalKg: roundedKg,
        acabadoKg: 0,
        ecoAKg: 0,
        ecoBGeneratedKg: 0,
        ecoBFedEremaKg: 0,
        eremaProducedKg: 0,
        eremaLossKg: 0,
        physicalFinalTotalStockKg: Number(totalPhysicalKg.toFixed(2)),
        rightSideTotalKg: Number(totalPhysicalKg.toFixed(2)),
        unexplainedDiffKg: 0,
        unexplainedDiffPct: 0,
        verdict: 'BATEU',
      },
      previousClosingDate: null,
      productionPeriodFrom: null,
      productionPeriodTo: null,
      eremaSummary: {
        date,
        producedFromProductionEntriesKg: 0,
        manualProducedKg: 0,
        totalProducedEremaKg: 0,
        ecoBFedRecordedKg: 0,
        effectiveEcoBFedKg: 0,
        hasExplicitFedRecord: false,
        lossKg: 0,
        yieldPct: null,
      },
      outputsTotal: { acabadoKg: 0, ecoAKg: 0, ecoBKg: 0, borraKg: 0 },
      consumptionTotalKg: 0,
      tubeteConsumption: createEmptyTubeteSummary(primaryTubeteMat),
    };
  }

  // 3. A partir de 29/12/2026:
  //    - Janela de produção/consumo/EREMA = [prevClosing.date (ou 28/12), date - 1]
  //    - Em dias consecutivos (ex.: 29/12 com fechamento em 28/12) -> exatamente produção de 28/12 (D-1)
  //    - Havendo dias sem contagem (ex.: 31/12 com último fechamento em 28/12) -> acumula 28/12, 29/12 e 30/12
  const prevClosing = findPreviousClosedDay(closings, date);
  const prodFrom = prevClosing ? prevClosing.date : STOCK_GLOBAL_CUTOFF_DATE;
  const prodTo = shiftIsoDate(date, -1);
  const hasValidProdWindow = prodTo >= prodFrom && prodTo >= STOCK_GLOBAL_CUTOFF_DATE;

  // Saídas integradas do período [prodFrom, prodTo]
  const periodOutputs = hasValidProdWindow
    ? buildIntegratedOutputs(productionData, outputComplements, prodFrom, prodTo)
    : [];
  const acabadoKg = periodOutputs.reduce((s, o) => s + o.acabadoKg, 0);
  const ecoAKg = periodOutputs.reduce((s, o) => s + o.ecoAKg, 0);
  const ecoBGeneratedKg = periodOutputs.reduce((s, o) => s + o.ecoBKg, 0);
  const borraKg = periodOutputs.reduce((s, o) => s + o.borraKg, 0);

  // EREMA consolidada do período [prodFrom, prodTo]
  const eremaSummary = hasValidProdWindow
    ? getRangeEremaSummary(prodFrom, prodTo, productionData, eremaRecords)
    : {
        date: prodTo,
        producedFromProductionEntriesKg: 0,
        manualProducedKg: 0,
        totalProducedEremaKg: 0,
        ecoBFedRecordedKg: 0,
        effectiveEcoBFedKg: 0,
        hasExplicitFedRecord: false,
        lossKg: 0,
        yieldPct: null,
      };

  // Consumo integrado das máquinas no período [prodFrom, prodTo] (inclui resinas/reciclado em kg e Tubete em un)
  const { lines: periodConsumptionLines } = hasValidProdWindow
    ? buildIntegratedConsumption(productionData, materials, consumptionComplements, prodFrom, prodTo)
    : { lines: [] as IntegratedConsumptionLine[] };

  const tubeteConsumption = hasValidProdWindow
    ? buildTubeteConsumptionSummary(productionData, materials, consumptionComplements, prodFrom, prodTo)
    : createEmptyTubeteSummary(primaryTubeteMat);

  const consumptionByMatId: Record<string, number> = {};
  let consumptionTotalKg = 0;
  periodConsumptionLines.forEach((l) => {
    consumptionByMatId[l.materialId] = (consumptionByMatId[l.materialId] || 0) + l.quantityKg;
    if (isKgUnit(l.unit)) {
      consumptionTotalKg += l.quantityKg;
    }
  });

  // Movimentações manuais (abastecimentos / entradas externas / retorno manual / ajustes) no intervalo até `date`
  // Se o fechamento anterior for o saldo inicial oficial de 28/12 (que tem 0 entradas), inclui entradas de >= 28/12 até `date`.
  // Para fechamentos seguintes (> 28/12), inclui entradas estritamente posteriores ao fechamento anterior (> prevClosing.date && <= date).
  const periodEntries = (entries || []).filter((e) => {
    const d = (e.date || '').slice(0, 10);
    if (!d || d < STOCK_GLOBAL_CUTOFF_DATE || d > date) return false;
    if (prevClosing && prevClosing.date > STOCK_GLOBAL_CUTOFF_DATE) {
      return d > prevClosing.date;
    }
    return true;
  });

  const recycledMat = findRecycledEremaMaterial(materials);

  const lines: StockDailyClosingMaterialLine[] = [];
  let totalExternalEntriesKg = 0;
  let totalStockExitsKg = 0;
  let totalInitialStockKg = 0;
  let totalAuthorizedAdjustmentsKg = 0;
  let totalPhysicalFinalKg = 0;

  const relevantMaterials = materials.filter((mat) => {
    if (mat.active) return true;
    const prevLine = prevClosing?.lines.find((l) => l.materialId === mat.id);
    const hasPrev = (prevLine?.physicalCountKg ?? 0) > 0;
    const hasMove =
      periodEntries.some((e) => e.materialId === mat.id) ||
      (consumptionByMatId[mat.id] || 0) !== 0 ||
      physicalCountsByMaterialId[mat.id] !== undefined;
    return hasPrev || hasMove;
  });

  for (const mat of relevantMaterials) {
    const prevLine = prevClosing?.lines.find((l) => l.materialId === mat.id);
    let initialKg = 0;
    let initialSource: 'fechamento_anterior' | 'zero_inicial' | 'saldo_inicial_oficial' = 'zero_inicial';

    if (prevLine && prevLine.physicalCountKg !== null) {
      initialKg = Number(prevLine.physicalCountKg);
      initialSource =
        prevClosing?.date === STOCK_GLOBAL_CUTOFF_DATE ? 'saldo_inicial_oficial' : 'fechamento_anterior';
    }

    const matEntries = periodEntries.filter((e) => e.materialId === mat.id);
    const externalEntriesKg = matEntries
      .filter((e) => e.type === 'entrada_externa')
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
    const stockExitsKg = matEntries
      .filter((e) => e.type === 'saida_estoque')
      .reduce((s, e) => s + Math.abs(Number(e.quantityKg) || 0), 0);
    const manualEremaReturnKg = matEntries
      .filter((e) => e.type === 'retorno_erema')
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
    const authorizedAdjustmentsKg = matEntries
      .filter((e) => e.type === 'ajuste_autorizado')
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

    const autoEremaReturnKg =
      recycledMat && mat.id === recycledMat.id ? eremaSummary.totalProducedEremaKg : 0;
    const eremaReturnKg = Number((autoEremaReturnKg + manualEremaReturnKg).toFixed(2));

    let machineFlowInKg = 0;
    let machineFlowOutKg = 0;
    let theoreticalFinalKg = 0;

    if (mat.systemRole === 'ecob_pendente') {
      machineFlowInKg = Number(ecoBGeneratedKg.toFixed(2));
      machineFlowOutKg = Number(eremaSummary.effectiveEcoBFedKg.toFixed(2));
      theoreticalFinalKg = Number(
        (
          initialKg +
          externalEntriesKg -
          stockExitsKg +
          authorizedAdjustmentsKg +
          machineFlowInKg -
          machineFlowOutKg
        ).toFixed(2)
      );
    } else {
      machineFlowOutKg = Number((consumptionByMatId[mat.id] || 0).toFixed(2));
      theoreticalFinalKg = Number(
        (
          initialKg +
          externalEntriesKg -
          stockExitsKg +
          eremaReturnKg +
          authorizedAdjustmentsKg -
          machineFlowOutKg
        ).toFixed(2)
      );
    }

    const rawPhys = physicalCountsByMaterialId[mat.id];
    const physicalCountKg =
      rawPhys !== undefined && rawPhys !== null && Number.isFinite(rawPhys)
        ? Number(rawPhys.toFixed(2))
        : null;

    const differenceKg =
      physicalCountKg !== null ? Number((physicalCountKg - theoreticalFinalKg).toFixed(2)) : null;

    const differencePct =
      differenceKg !== null && theoreticalFinalKg !== 0
        ? Number(((differenceKg / theoreticalFinalKg) * 100).toFixed(2))
        : null;

    const { status, alertMessage } = evaluateDivergenceStatus(
      differenceKg,
      differencePct,
      theoreticalFinalKg,
      physicalCountKg,
      config
    );

    const lotSel = selectedLotsByMaterialId?.[mat.id];

    lines.push({
      materialId: mat.id,
      materialCode: mat.code,
      materialName: mat.name,
      materialCategory: mat.category,
      unit: mat.unit || 'kg',
      systemRole: mat.systemRole,
      lotId: lotSel?.lotId,
      lotNumber: lotSel?.lotNumber,
      initialKg,
      initialSource,
      externalEntriesKg: Number(externalEntriesKg.toFixed(2)),
      stockExitsKg: Number(stockExitsKg.toFixed(2)),
      eremaReturnKg,
      authorizedAdjustmentsKg: Number(authorizedAdjustmentsKg.toFixed(2)),
      machineFlowInKg,
      machineFlowOutKg,
      theoreticalFinalKg,
      physicalCountKg,
      galpaoKg: Number((mat.galpaoQty ?? 0).toFixed(2)),
      differenceKg,
      differencePct,
      status,
      alertMessage,
    });

    // Somente itens em kg entram no balanço de massa em kg (Tubetes em 'un' NÃO são somados como kg)
    if (isKgUnit(mat.unit)) {
      totalExternalEntriesKg += externalEntriesKg;
      totalStockExitsKg += stockExitsKg;
      totalInitialStockKg += initialKg;
      totalAuthorizedAdjustmentsKg += authorizedAdjustmentsKg;
      totalPhysicalFinalKg += physicalCountKg !== null ? physicalCountKg : theoreticalFinalKg;
    }
  }

  const leftSideTotalKg = Number(
    (totalExternalEntriesKg + totalInitialStockKg - totalStockExitsKg + totalAuthorizedAdjustmentsKg).toFixed(2)
  );
  const rightSideTotalKg = Number(
    (acabadoKg + ecoAKg + eremaSummary.lossKg + totalPhysicalFinalKg).toFixed(2)
  );
  const unexplainedDiffKg = Number((rightSideTotalKg - leftSideTotalKg).toFixed(2));
  const unexplainedDiffPct =
    leftSideTotalKg > 0 ? Number(((unexplainedDiffKg / leftSideTotalKg) * 100).toFixed(2)) : null;

  let verdict: 'BATEU' | 'ATENCAO' | 'NAO_BATEU' = 'BATEU';
  if (leftSideTotalKg === 0 && Math.abs(unexplainedDiffKg) > 0.01) {
    verdict = 'NAO_BATEU';
  } else if (unexplainedDiffPct !== null) {
    const absMassPct = Math.abs(unexplainedDiffPct);
    if (absMassPct > config.criticalThresholdPct) {
      verdict = 'NAO_BATEU';
    } else if (absMassPct > config.warningThresholdPct) {
      verdict = 'ATENCAO';
    }
  }

  const massBalance: StockMassBalanceSummary = {
    externalEntriesKg: Number(totalExternalEntriesKg.toFixed(2)),
    stockExitsKg: Number(totalStockExitsKg.toFixed(2)),
    initialTotalStockKg: Number(totalInitialStockKg.toFixed(2)),
    authorizedAdjustmentsKg: Number(totalAuthorizedAdjustmentsKg.toFixed(2)),
    leftSideTotalKg,
    acabadoKg: Number(acabadoKg.toFixed(2)),
    ecoAKg: Number(ecoAKg.toFixed(2)),
    ecoBGeneratedKg: Number(ecoBGeneratedKg.toFixed(2)),
    ecoBFedEremaKg: Number(eremaSummary.effectiveEcoBFedKg.toFixed(2)),
    eremaProducedKg: Number(eremaSummary.totalProducedEremaKg.toFixed(2)),
    eremaLossKg: Number(eremaSummary.lossKg.toFixed(2)),
    physicalFinalTotalStockKg: Number(totalPhysicalFinalKg.toFixed(2)),
    rightSideTotalKg,
    unexplainedDiffKg,
    unexplainedDiffPct,
    verdict,
  };

  return {
    lines,
    massBalance,
    previousClosingDate: prevClosing?.date || null,
    productionPeriodFrom: hasValidProdWindow ? prodFrom : null,
    productionPeriodTo: hasValidProdWindow ? prodTo : null,
    eremaSummary,
    outputsTotal: {
      acabadoKg: Number(acabadoKg.toFixed(2)),
      ecoAKg: Number(ecoAKg.toFixed(2)),
      ecoBKg: Number(ecoBGeneratedKg.toFixed(2)),
      borraKg: Number(borraKg.toFixed(2)),
    },
    consumptionTotalKg: Number(consumptionTotalKg.toFixed(2)),
    tubeteConsumption,
  };
}

/**
 * Reconcilia de forma idempotente apenas a linha de Tubete em fechamentos já salvos (>= 29/12/2026)
 * nos quais o consumo de tubete ainda estava zerado (machineFlowOutKg === 0) apesar de haver
 * apontamentos de produção com consumo de tubete (volumes + Eco B) no período do fechamento.
 * NÃO altera nenhum outro material, NÃO altera contagem física nem o balanço de massa em kg.
 */
export function reconcileClosedDaysTubeteConsumption(
  closings: StockDailyClosing[],
  materials: StockMaterial[],
  productionData: ProductionEntry[],
  consumptionComplements: StockConsumptionComplement[],
  config: StockComplianceConfig
): { closings: StockDailyClosing[]; changed: boolean } {
  const tubeteMat = findPrimaryTubeteMaterial(materials);
  if (!tubeteMat || !Array.isArray(closings) || closings.length === 0) {
    return { closings, changed: false };
  }

  let changed = false;
  const nextClosings = closings.map((closing) => {
    const cleanDate = (closing.date || '').slice(0, 10);
    if (closing.status !== 'fechado' || !cleanDate || cleanDate <= STOCK_GLOBAL_CUTOFF_DATE) {
      return closing;
    }

    const tubIdx = (closing.lines || []).findIndex(
      (l) =>
        l.materialId === tubeteMat.id ||
        (l.materialCode || '').trim().toUpperCase() === OFFICIAL_PRIMARY_TUBETE_CODE
    );
    if (tubIdx < 0) return closing;

    const tubLine = closing.lines[tubIdx];
    // Só atualiza se o consumo de tubete estava zerado no snapshot antigo
    if (Math.abs(Number(tubLine.machineFlowOutKg) || 0) > 0.001) {
      return closing;
    }

    const prevClosing = findPreviousClosedDay(closings, cleanDate);
    const prodFrom = prevClosing ? prevClosing.date : STOCK_GLOBAL_CUTOFF_DATE;
    const prodTo = shiftIsoDate(cleanDate, -1);
    if (!prodTo || prodTo < prodFrom || prodTo < STOCK_GLOBAL_CUTOFF_DATE) {
      return closing;
    }

    const tubSummary = buildTubeteConsumptionSummary(
      productionData,
      materials,
      consumptionComplements,
      prodFrom,
      prodTo
    );
    if (tubSummary.totalTubetes <= 0) {
      return closing;
    }

    const machineFlowOutKg = Number(tubSummary.totalTubetes.toFixed(2));
    const theoreticalFinalKg = Number(
      (
        (Number(tubLine.initialKg) || 0) +
        (Number(tubLine.externalEntriesKg) || 0) -
        (Number(tubLine.stockExitsKg) || 0) +
        (Number(tubLine.eremaReturnKg) || 0) +
        (Number(tubLine.authorizedAdjustmentsKg) || 0) -
        machineFlowOutKg
      ).toFixed(2)
    );
    const physicalCountKg = tubLine.physicalCountKg;
    const differenceKg =
      physicalCountKg !== null ? Number((physicalCountKg - theoreticalFinalKg).toFixed(2)) : null;
    const differencePct =
      differenceKg !== null && theoreticalFinalKg !== 0
        ? Number(((differenceKg / theoreticalFinalKg) * 100).toFixed(2))
        : null;
    const { status, alertMessage } = evaluateDivergenceStatus(
      differenceKg,
      differencePct,
      theoreticalFinalKg,
      physicalCountKg,
      config
    );

    const updatedLines = closing.lines.map((l, idx) =>
      idx === tubIdx
        ? {
            ...l,
            machineFlowOutKg,
            theoreticalFinalKg,
            differenceKg,
            differencePct,
            status,
            alertMessage,
          }
        : l
    );

    changed = true;
    return {
      ...closing,
      lines: updatedLines,
    };
  });

  return { closings: nextClosings, changed };
}

export interface MaterialCurrentStockKPI {
  material: StockMaterial;
  /** Saldo na MATRIZ (fábrica) — mantido como currentKg para compatibilidade */
  currentKg: number;
  matrizKg: number;
  galpaoKg: number;
  totalKg: number;
  sourceLabel: string;
  belowMin: boolean;
  negative: boolean;
  activeLotsCount: number;
}

export interface NonKgStockItemSummary {
  materialId: string;
  code: string;
  name: string;
  qty: number;
  matrizQty: number;
  galpaoQty: number;
  totalQty: number;
  unit: string;
}

/**
 * Calcula KPIs atuais da Visão Geral + lista de alertas configuráveis.
 * Respeita integralmente a data inicial oficial 28/12/2026 e a separação MATRIZ × GALPÃO (DEP:401):
 * - Ignora fechamentos/alertas/divergências anteriores a 28/12/2026 (incl. 27/12 pendente e NAO_BATEU anterior).
 * - Em 28/12/2026, mantém exatamente os saldos iniciais oficiais (sem descontar produção do próprio dia).
 * - A partir de 29/12/2026, desconta a produção a partir do último fechamento (ou última carga logística) até o dia anterior (D-1).
 * - Total em kg exclui itens em unidade (ex.: Tubete 'un').
 */
export function computeOverviewSummary(
  dataset: StockManagementDataset,
  productionData: ProductionEntry[]
): {
  materialKpis: MaterialCurrentStockKPI[];
  totalCurrentStockKg: number;
  totalMatrizStockKg: number;
  totalGalpaoStockKg: number;
  totalCombinedStockKg: number;
  nonKgActiveItems: NonKgStockItemSummary[];
  totalExternalEntriesKg: number;
  totalStockExitsKg: number;
  totalConsumptionKg: number;
  totalAcabadoKg: number;
  totalEcoAKg: number;
  totalEcoBGeneratedKg: number;
  currentEcoBPendingKg: number;
  totalEremaProducedKg: number;
  totalEremaLossKg: number;
  latestClosing: StockDailyClosing | null;
  overallStatus: StockComplianceStatus;
  alerts: StockAlertItem[];
  yesterdayIso: string;
} {
  const { materials, entries, consumptionComplements, outputComplements, eremaRecords, closings, config } = dataset;
  const yesterdayIso = getLocalIsoDate(-1);
  const todayIso = getLocalIsoDate(0);

  const closedList = [...(closings || [])]
    .filter((c) => c.status === 'fechado' && (c.date || '').slice(0, 10) >= STOCK_GLOBAL_CUTOFF_DATE)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latestClosing = closedList[0] || null;

  // Janela de fluxos acumulados exibidos nos cards do período:
  // A partir de 29/12, considera produção até o dia anterior (D-1), nunca anterior a 28/12.
  const hasFlowWindow = todayIso > STOCK_GLOBAL_CUTOFF_DATE && yesterdayIso >= STOCK_GLOBAL_CUTOFF_DATE;
  const flowFrom = STOCK_GLOBAL_CUTOFF_DATE;
  const flowTo = yesterdayIso;

  const periodOutputs = hasFlowWindow
    ? buildIntegratedOutputs(productionData, outputComplements, flowFrom, flowTo)
    : [];
  const totalAcabadoKg = periodOutputs.reduce((s, o) => s + o.acabadoKg, 0);
  const totalEcoAKg = periodOutputs.reduce((s, o) => s + o.ecoAKg, 0);
  const totalEcoBGeneratedKg = periodOutputs.reduce((s, o) => s + o.ecoBKg, 0);

  const { lines: periodConsumption } = hasFlowWindow
    ? buildIntegratedConsumption(productionData, materials, consumptionComplements, flowFrom, flowTo)
    : { lines: [] as IntegratedConsumptionLine[] };
  // Total em kg exclui itens em unidades (ex.: Tubete 'un')
  const totalConsumptionKg = periodConsumption
    .filter((l) => isKgUnit(l.unit))
    .reduce((s, l) => s + l.quantityKg, 0);

  const matUnitById = new Map<string, string>();
  materials.forEach((m) => matUnitById.set(m.id, m.unit || 'kg'));

  const totalExternalEntriesKg = (entries || [])
    .filter((e) => {
      const d = (e.date || '').slice(0, 10);
      if (e.type !== 'entrada_externa' || d < STOCK_GLOBAL_CUTOFF_DATE || d > todayIso) return false;
      const u = matUnitById.get(e.materialId) || e.unitSnapshot || 'kg';
      return isKgUnit(u);
    })
    .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

  const totalStockExitsKg = (entries || [])
    .filter((e) => {
      const d = (e.date || '').slice(0, 10);
      if (e.type !== 'saida_estoque' || d < STOCK_GLOBAL_CUTOFF_DATE || d > todayIso) return false;
      const u = matUnitById.get(e.materialId) || e.unitSnapshot || 'kg';
      return isKgUnit(u);
    })
    .reduce((s, e) => s + Math.abs(Number(e.quantityKg) || 0), 0);

  const periodErema = hasFlowWindow
    ? getRangeEremaSummary(flowFrom, flowTo, productionData, eremaRecords)
    : {
        date: flowTo,
        producedFromProductionEntriesKg: 0,
        manualProducedKg: 0,
        totalProducedEremaKg: 0,
        ecoBFedRecordedKg: 0,
        effectiveEcoBFedKg: 0,
        hasExplicitFedRecord: false,
        lossKg: 0,
        yieldPct: null,
      };
  const totalEremaProducedKg = periodErema.totalProducedEremaKg;
  const totalEremaLossKg = periodErema.lossKg;

  // Janela aberta pós-último fechamento (regra D-1: produção desde último fechamento até ontem)
  const openProdFrom = latestClosing ? latestClosing.date : STOCK_GLOBAL_CUTOFF_DATE;
  const openProdTo = yesterdayIso;
  const hasOpenProdWindow =
    todayIso > STOCK_GLOBAL_CUTOFF_DATE &&
    openProdTo >= openProdFrom &&
    openProdTo >= STOCK_GLOBAL_CUTOFF_DATE;

  const openConsumption = hasOpenProdWindow
    ? buildIntegratedConsumption(productionData, materials, consumptionComplements, openProdFrom, openProdTo).lines
    : [];

  const openOutputs = hasOpenProdWindow
    ? buildIntegratedOutputs(productionData, outputComplements, openProdFrom, openProdTo)
    : [];
  const openEcoBGen = openOutputs.reduce((s, o) => s + o.ecoBKg, 0);

  const openErema = hasOpenProdWindow
    ? getRangeEremaSummary(openProdFrom, openProdTo, productionData, eremaRecords)
    : {
        date: openProdTo,
        producedFromProductionEntriesKg: 0,
        manualProducedKg: 0,
        totalProducedEremaKg: 0,
        ecoBFedRecordedKg: 0,
        effectiveEcoBFedKg: 0,
        hasExplicitFedRecord: false,
        lossKg: 0,
        yieldPct: null,
      };
  const openEremaProduced = openErema.totalProducedEremaKg;
  const openEremaFed = openErema.effectiveEcoBFedKg;

  const isOpenEntryDate = (d: string) => {
    const clean = (d || '').slice(0, 10);
    if (!clean || clean < STOCK_GLOBAL_CUTOFF_DATE || clean > todayIso) return false;
    if (!latestClosing) return true;
    if (latestClosing.date === STOCK_GLOBAL_CUTOFF_DATE) return clean >= STOCK_GLOBAL_CUTOFF_DATE;
    return clean > latestClosing.date;
  };

  const recycledMat = findRecycledEremaMaterial(materials);
  const alerts: StockAlertItem[] = [];

  const materialKpis: MaterialCurrentStockKPI[] = materials
    .filter((m) => m.active)
    .map((mat) => {
      const logDate = (mat.lastLogisticsDate || '').slice(0, 10);
      const useLogisticsAsMatrizAnchor =
        Boolean(logDate) &&
        typeof mat.matrizQty === 'number' &&
        Number.isFinite(mat.matrizQty) &&
        (!latestClosing || logDate >= latestClosing.date);

      let currentKg = 0;
      let sourceLabel = '';

      if (useLogisticsAsMatrizAnchor) {
        const logEntriesAfter = (entries || []).filter((e) => {
          const d = (e.date || '').slice(0, 10);
          return e.materialId === mat.id && d > logDate && d <= todayIso;
        });
        const extAfter = logEntriesAfter
          .filter((e) => e.type === 'entrada_externa')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
        const exitsAfter = logEntriesAfter
          .filter((e) => e.type === 'saida_estoque')
          .reduce((s, e) => s + Math.abs(Number(e.quantityKg) || 0), 0);
        const retManualAfter = logEntriesAfter
          .filter((e) => e.type === 'retorno_erema')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
        const adjAfter = logEntriesAfter
          .filter((e) => e.type === 'ajuste_autorizado')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

        const hasProdAfterLog =
          todayIso > logDate && yesterdayIso >= logDate && yesterdayIso >= STOCK_GLOBAL_CUTOFF_DATE;

        if (mat.systemRole === 'ecob_pendente') {
          const ecoBGenAfter = hasProdAfterLog
            ? buildIntegratedOutputs(productionData, outputComplements, logDate, yesterdayIso).reduce(
                (s, o) => s + o.ecoBKg,
                0
              )
            : 0;
          const eremaFedAfter = hasProdAfterLog
            ? getRangeEremaSummary(logDate, yesterdayIso, productionData, eremaRecords).effectiveEcoBFedKg
            : 0;
          currentKg =
            (mat.matrizQty ?? 0) + extAfter - exitsAfter + adjAfter + ecoBGenAfter - eremaFedAfter;
        } else {
          const autoRetAfter =
            hasProdAfterLog && recycledMat && mat.id === recycledMat.id
              ? getRangeEremaSummary(logDate, yesterdayIso, productionData, eremaRecords)
                  .totalProducedEremaKg
              : 0;
          const consAfter = hasProdAfterLog
            ? buildIntegratedConsumption(
                productionData,
                materials,
                consumptionComplements,
                logDate,
                yesterdayIso
              )
                .lines.filter((c) => c.materialId === mat.id)
                .reduce((s, c) => s + c.quantityKg, 0)
            : 0;
          currentKg =
            (mat.matrizQty ?? 0) +
            extAfter -
            exitsAfter +
            retManualAfter +
            autoRetAfter +
            adjAfter -
            consAfter;
        }

        sourceLabel =
          hasProdAfterLog || extAfter !== 0 || exitsAfter !== 0 || adjAfter !== 0
            ? `Logística ${formatDateBR(logDate)} + mov.`
            : `Logística ${formatDateBR(logDate)}`;
      } else {
        const baseLine = latestClosing?.lines.find((l) => l.materialId === mat.id);
        const baseQty = baseLine && baseLine.physicalCountKg !== null ? baseLine.physicalCountKg : 0;

        const matEntriesAfter = (entries || []).filter(
          (e) => e.materialId === mat.id && isOpenEntryDate(e.date)
        );
        const extAfter = matEntriesAfter
          .filter((e) => e.type === 'entrada_externa')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
        const exitsAfter = matEntriesAfter
          .filter((e) => e.type === 'saida_estoque')
          .reduce((s, e) => s + Math.abs(Number(e.quantityKg) || 0), 0);
        const retManualAfter = matEntriesAfter
          .filter((e) => e.type === 'retorno_erema')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
        const adjAfter = matEntriesAfter
          .filter((e) => e.type === 'ajuste_autorizado')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

        sourceLabel = latestClosing
          ? latestClosing.date === STOCK_GLOBAL_CUTOFF_DATE &&
            !hasOpenProdWindow &&
            extAfter === 0 &&
            exitsAfter === 0 &&
            adjAfter === 0
            ? `Saldo inicial ${formatDateBR(latestClosing.date)}`
            : `Base ${formatDateBR(latestClosing.date)} + mov.`
          : 'Aguardando contagem inicial';

        if (mat.systemRole === 'ecob_pendente') {
          currentKg = baseQty + extAfter - exitsAfter + adjAfter + openEcoBGen - openEremaFed;
          if (!latestClosing) sourceLabel = 'Ciclo EREMA / EcoB';
        } else {
          const autoRet = recycledMat && mat.id === recycledMat.id ? openEremaProduced : 0;

          if (
            !latestClosing &&
            extAfter === 0 &&
            exitsAfter === 0 &&
            retManualAfter === 0 &&
            adjAfter === 0 &&
            autoRet === 0
          ) {
            currentKg = 0;
            sourceLabel = `Sem lançamento (0 ${normalizeUnit(mat.unit)})`;
          } else {
            const consAfter = openConsumption
              .filter((c) => c.materialId === mat.id)
              .reduce((s, c) => s + c.quantityKg, 0);
            currentKg = baseQty + extAfter - exitsAfter + retManualAfter + autoRet + adjAfter - consAfter;
          }
        }
      }

      const matrizKg = Number(currentKg.toFixed(2));
      const galpaoKg = Number((mat.galpaoQty ?? 0).toFixed(2));
      const totalKg = Number((matrizKg + galpaoKg).toFixed(2));
      const negative = matrizKg < -0.01;
      const belowMin = mat.minStock > 0 && matrizKg < mat.minStock;
      const activeLotsCount = (mat.lots || []).filter((l) => l.status === 'ativo' || l.status === 'em_uso').length;

      if (negative && config.alertNegativeStock) {
        alerts.push({
          id: `neg-${mat.id}`,
          severity: 'critico',
          category: 'estoque_negativo',
          title: `Estoque negativo: ${mat.name}`,
          description: `Saldo atual na Matriz estimado em ${formatStockQty(matrizKg, mat.unit)}. Verifique entradas, receitas ou realize contagem física.`,
          materialId: mat.id,
        });
      } else if (belowMin) {
        alerts.push({
          id: `min-${mat.id}`,
          severity: 'atencao',
          category: 'estoque_minimo',
          title: `Abaixo do mínimo: ${mat.name}`,
          description: `Saldo atual na Matriz ${formatStockQty(matrizKg, mat.unit)} está abaixo do estoque mínimo (${formatStockQty(mat.minStock, mat.unit)}).`,
          materialId: mat.id,
        });
      }

      return {
        material: mat,
        currentKg: matrizKg,
        matrizKg,
        galpaoKg,
        totalKg,
        sourceLabel,
        belowMin,
        negative,
        activeLotsCount,
      };
    });

  // Totais em kg excluem itens em unidades (ex.: Tubete 'un')
  const kgMaterialKpis = materialKpis.filter((k) => isKgUnit(k.material.unit));
  const totalMatrizStockKg = Number(
    kgMaterialKpis.reduce((s, k) => s + k.matrizKg, 0).toFixed(2)
  );
  const totalGalpaoStockKg = Number(
    kgMaterialKpis.reduce((s, k) => s + k.galpaoKg, 0).toFixed(2)
  );
  const totalCombinedStockKg = Number((totalMatrizStockKg + totalGalpaoStockKg).toFixed(2));
  const totalCurrentStockKg = totalMatrizStockKg;

  const nonKgActiveItems: NonKgStockItemSummary[] = materialKpis
    .filter((k) => !isKgUnit(k.material.unit) && (Math.abs(k.matrizKg) > 0.001 || Math.abs(k.galpaoKg) > 0.001))
    .map((k) => ({
      materialId: k.material.id,
      code: k.material.code,
      name: k.material.name,
      qty: k.matrizKg,
      matrizQty: k.matrizKg,
      galpaoQty: k.galpaoKg,
      totalQty: k.totalKg,
      unit: normalizeUnit(k.material.unit),
    }));

  const currentEcoBPendingKg =
    materialKpis.find((k) => k.material.systemRole === 'ecob_pendente')?.currentKg ?? 0;

  // Alerta de dia anterior não fechado: SOMENTE para datas >= 28/12/2026 (nunca alertar 27/12 ou anteriores!)
  if (yesterdayIso >= STOCK_GLOBAL_CUTOFF_DATE) {
    const yesterdayClosing = (closings || []).find((c) => c.date === yesterdayIso);
    if (!yesterdayClosing) {
      if (config.alertUnclosedDay || config.alertUncountedDay) {
        alerts.push({
          id: `unclosed-${yesterdayIso}`,
          severity: 'atencao',
          category: 'fechamento_pendente',
          title: `Fechamento de ${formatDateBR(yesterdayIso)} pendente`,
          description: `A contagem física e conferência de ${formatDateBR(yesterdayIso)} ainda não foi fechada.`,
          date: yesterdayIso,
        });
      }
    } else if (yesterdayClosing.status === 'reaberto' && config.alertUnclosedDay) {
      alerts.push({
        id: `reopened-${yesterdayIso}`,
        severity: 'atencao',
        category: 'fechamento_pendente',
        title: `Fechamento de ${formatDateBR(yesterdayIso)} reaberto`,
        description: 'Este fechamento foi reaberto e aguarda nova conferência e gravação definitiva.',
        date: yesterdayIso,
      });
    }
  }

  // Alerta de divergência no último fechamento oficial (>= 28/12/2026)
  if (latestClosing && latestClosing.date >= STOCK_GLOBAL_CUTOFF_DATE) {
    if (latestClosing.massBalance.verdict === 'NAO_BATEU') {
      alerts.push({
        id: `div-crit-${latestClosing.date}`,
        severity: 'critico',
        category: 'divergencia',
        title: `Divergência crítica no fechamento de ${formatDateBR(latestClosing.date)}`,
        description: `Conferência de massa NÃO BATEU: diferença de ${formatKg(latestClosing.massBalance.unexplainedDiffKg)} (${formatPct(latestClosing.massBalance.unexplainedDiffPct)}).`,
        date: latestClosing.date,
      });
    } else if (latestClosing.massBalance.verdict === 'ATENCAO') {
      alerts.push({
        id: `div-warn-${latestClosing.date}`,
        severity: 'atencao',
        category: 'divergencia',
        title: `Atenção no fechamento de ${formatDateBR(latestClosing.date)}`,
        description: `Diferença de ${formatKg(latestClosing.massBalance.unexplainedDiffKg)} (${formatPct(latestClosing.massBalance.unexplainedDiffPct)}) acima do limite de atenção (${config.warningThresholdPct}%).`,
        date: latestClosing.date,
      });
    }
  }

  let overallStatus: StockComplianceStatus = 'ok';
  if (alerts.some((a) => a.severity === 'critico')) {
    overallStatus = 'critico';
  } else if (alerts.some((a) => a.severity === 'atencao')) {
    overallStatus = 'atencao';
  }

  return {
    materialKpis,
    totalCurrentStockKg,
    totalMatrizStockKg,
    totalGalpaoStockKg,
    totalCombinedStockKg,
    nonKgActiveItems,
    totalExternalEntriesKg: Number(totalExternalEntriesKg.toFixed(2)),
    totalStockExitsKg: Number(totalStockExitsKg.toFixed(2)),
    totalConsumptionKg: Number(totalConsumptionKg.toFixed(2)),
    totalAcabadoKg: Number(totalAcabadoKg.toFixed(2)),
    totalEcoAKg: Number(totalEcoAKg.toFixed(2)),
    totalEcoBGeneratedKg: Number(totalEcoBGeneratedKg.toFixed(2)),
    currentEcoBPendingKg,
    totalEremaProducedKg: Number(totalEremaProducedKg.toFixed(2)),
    totalEremaLossKg: Number(totalEremaLossKg.toFixed(2)),
    latestClosing,
    overallStatus,
    alerts,
    yesterdayIso,
  };
}
