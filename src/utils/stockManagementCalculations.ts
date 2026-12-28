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
} from '../types/stockManagement';
import { parseRecipePercent, hasExtruderRecipeData } from '../components/ExtruderRecipeSection';

export const STOCK_GLOBAL_CUTOFF_DATE = '2026-12-26';

export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatKg(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} kg`;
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
  // Fallback por papel/nome sem quebrar caso usuário tenha recriado o material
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

/**
 * Extrai linhas integradas de consumo de máquinas (Cast 1 / Cast 2 / outras extrusoras)
 * diretamente dos apontamentos de produção (SOMENTE LEITURA) + complementos manuais da aba de estoque.
 *
 * Regras:
 * - Se o apontamento tiver `recycledUsed > 0`, usa esse valor como consumo REAL de EcoB reciclado EREMA.
 * - Se o apontamento tiver `extruderRecipes` com % preenchidas, calcula consumo TEÓRICO POR RECEITA:
 *   kgTotalApontado = netWeight + ecoA + ecoBP + ecoBM (total de massa processada pela máquina).
 * - Se houver múltiplas receitas no mesmo turno, calcula a média normalizada das receitas preenchidas.
 * - Complementos manuais da aba de estoque são somados separadamente com motivo obrigatório,
 *   NUNCA alterando o apontamento original.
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

  const inRange = (date: string) => {
    if (!date) return false;
    const d = date.slice(0, 10);
    // CORTE CRONOLÓGICO: estoque ignora totalmente apontamentos anteriores a 26/12/2026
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

    const net = Math.max(0, Number(entry.netWeight) || 0);
    const ecoA = Math.max(0, Number(entry.ecoA) || 0);
    const ecoB = Math.max(0, Number(entry.ecoBP) || 0) + Math.max(0, Number(entry.ecoBM) || 0);
    const totalProducedBasisKg = net + ecoA + ecoB;
    const realRecycledKg = Math.max(0, Number(entry.recycledUsed) || 0);

    if (totalProducedBasisKg <= 0 && realRecycledKg <= 0) continue;

    const filledRecipes = Array.isArray(entry.extruderRecipes)
      ? entry.extruderRecipes.filter((r) => hasExtruderRecipeData(r))
      : [];

    // 1. Consumo REAL de reciclado EREMA quando apontado diretamente no campo recycledUsed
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
        quantityKg: Number(realRecycledKg.toFixed(2)),
        totalProducedBasisKg,
        source: 'REAL',
        originEntryId: entry.id,
      });
    }

    // 2. Consumo TEÓRICO POR RECEITA das extrusoras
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

        // Se já existe consumo REAL de reciclado, evita duplicar reciclado na receita e distribui o saldo entre as demais resinas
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
          if (realRecycledKg > 0 && key === 'reciclado') return; // já computado como REAL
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

  // 3. Complementos/correções manuais lançados na aba de Estoque (nunca alteram apontamento original)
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
 * dos apontamentos existentes + complementos manuais da aba de estoque.
 */
export function buildIntegratedOutputs(
  productionData: ProductionEntry[],
  outputComplements: StockOutputComplement[],
  dateFrom?: string,
  dateTo?: string
): IntegratedOutputLine[] {
  const lines: IntegratedOutputLine[] = [];
  const inRange = (date: string) => {
    if (!date) return false;
    const minAllowed = dateFrom
      ? dateFrom < STOCK_GLOBAL_CUTOFF_DATE
        ? STOCK_GLOBAL_CUTOFF_DATE
        : dateFrom
      : STOCK_GLOBAL_CUTOFF_DATE;
    if (date < minAllowed) return false;
    if (dateTo && date > dateTo) return false;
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
  /** Se o usuário não lançou EcoB alimentado explicitamente mas houve produção EREMA, assume alimentado = produzido até ser informado */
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
  if (date < STOCK_GLOBAL_CUTOFF_DATE) {
    return {
      date,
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
    if (!entry || entry.date !== date) continue;
    if (entry.isNoWorkDay || entry.isStandaloneDowntime || entry.isMaintenanceEntry) continue;
    if (!isEremaMachine(entry.machine)) continue;
    producedFromProductionEntriesKg += Math.max(0, Number(entry.netWeight) || 0);
  }

  const dayRecords = (eremaRecords || []).filter((r) => r.date === date);
  const ecoBFedRecordedKg = dayRecords.reduce((s, r) => s + Math.max(0, Number(r.ecoBFedKg) || 0), 0);
  const manualProducedKg = dayRecords.reduce((s, r) => s + Math.max(0, Number(r.manualProducedKg) || 0), 0);
  const totalProducedEremaKg = producedFromProductionEntriesKg + manualProducedKg;

  const hasExplicitFedRecord = dayRecords.some((r) => Number(r.ecoBFedKg) > 0);
  const effectiveEcoBFedKg = hasExplicitFedRecord ? ecoBFedRecordedKg : totalProducedEremaKg;
  const lossKg = Number((effectiveEcoBFedKg - totalProducedEremaKg).toFixed(2));
  const yieldPct =
    effectiveEcoBFedKg > 0 ? Number(((totalProducedEremaKg / effectiveEcoBFedKg) * 100).toFixed(2)) : null;

  return {
    date,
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
 * Busca o fechamento fechado imediatamente anterior à data `targetDate`.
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
 * Calcula a prévia (ou fechamento completo) de conferência de um dia específico `date`,
 * respeitando estritamente as fórmulas sem dupla contagem.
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
  eremaSummary: DailyEremaSummary;
  outputsTotal: { acabadoKg: number; ecoAKg: number; ecoBKg: number; borraKg: number };
  consumptionTotalKg: number;
} {
  const { date, dataset, productionData, physicalCountsByMaterialId, selectedLotsByMaterialId } = params;
  const { materials, entries, consumptionComplements, outputComplements, eremaRecords, closings, config } = dataset;

  // Se a data de conferência for anterior ao corte 26/12/2026, retorna saldo zerado (histórico zerado)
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
    };
  }

  const prevClosing = findPreviousClosedDay(closings, date);

  // Saídas integradas do dia
  const dayOutputs = buildIntegratedOutputs(productionData, outputComplements, date, date);
  const acabadoKg = dayOutputs.reduce((s, o) => s + o.acabadoKg, 0);
  const ecoAKg = dayOutputs.reduce((s, o) => s + o.ecoAKg, 0);
  const ecoBGeneratedKg = dayOutputs.reduce((s, o) => s + o.ecoBKg, 0);
  const borraKg = dayOutputs.reduce((s, o) => s + o.borraKg, 0);

  // EREMA do dia
  const eremaSummary = getDailyEremaSummary(date, productionData, eremaRecords);

  // Consumo integrado das máquinas no dia
  const { lines: dayConsumptionLines } = buildIntegratedConsumption(
    productionData,
    materials,
    consumptionComplements,
    date,
    date
  );
  const consumptionByMatId: Record<string, number> = {};
  let consumptionTotalKg = 0;
  dayConsumptionLines.forEach((l) => {
    consumptionByMatId[l.materialId] = (consumptionByMatId[l.materialId] || 0) + l.quantityKg;
    consumptionTotalKg += l.quantityKg;
  });

  // Movimentações manuais (entradas externas, retorno EREMA manual, ajustes autorizados) do dia
  const dayEntries = (entries || []).filter((e) => e.date === date);
  const recycledMat = findRecycledEremaMaterial(materials);

  const lines: StockDailyClosingMaterialLine[] = [];
  let totalExternalEntriesKg = 0;
  let totalInitialStockKg = 0;
  let totalAuthorizedAdjustmentsKg = 0;
  let totalPhysicalFinalKg = 0;

  // Considera materiais ativos + materiais inativos que tenham saldo anterior ou movimento no dia
  const relevantMaterials = materials.filter((mat) => {
    if (mat.active) return true;
    const prevLine = prevClosing?.lines.find((l) => l.materialId === mat.id);
    const hasPrev = (prevLine?.physicalCountKg ?? 0) > 0;
    const hasMove =
      dayEntries.some((e) => e.materialId === mat.id) ||
      (consumptionByMatId[mat.id] || 0) !== 0 ||
      physicalCountsByMaterialId[mat.id] !== undefined;
    return hasPrev || hasMove;
  });

  for (const mat of relevantMaterials) {
    const prevLine = prevClosing?.lines.find((l) => l.materialId === mat.id);
    let initialKg = 0;
    let initialSource: 'fechamento_anterior' | 'zero_inicial' = 'zero_inicial';

    if (prevLine && prevLine.physicalCountKg !== null) {
      initialKg = Number(prevLine.physicalCountKg);
      initialSource = 'fechamento_anterior';
    } else if (date > STOCK_GLOBAL_CUTOFF_DATE) {
      // Se não há fechamento prévio formal, carrega o saldo teórico acumulado desde 26/12/2026 até o dia anterior
      const pastEntries = (entries || []).filter(
        (e) => e.materialId === mat.id && e.date >= STOCK_GLOBAL_CUTOFF_DATE && e.date < date
      );
      const pastExt = pastEntries
        .filter((e) => e.type === 'entrada_externa')
        .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
      const pastAdj = pastEntries
        .filter((e) => e.type === 'ajuste_autorizado')
        .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
      const pastRetManual = pastEntries
        .filter((e) => e.type === 'retorno_erema')
        .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

      if (mat.systemRole === 'ecob_pendente') {
        const pastOutputs = buildIntegratedOutputs(
          productionData,
          outputComplements,
          STOCK_GLOBAL_CUTOFF_DATE,
          date
        ).filter((o) => o.date < date);
        const pastEcoBGen = pastOutputs.reduce((s, o) => s + o.ecoBKg, 0);
        let pastEremaFed = 0;
        const pastDates = new Set<string>();
        (productionData || []).forEach((p) => {
          if (p.date && p.date >= STOCK_GLOBAL_CUTOFF_DATE && p.date < date && isEremaMachine(p.machine)) {
            pastDates.add(p.date);
          }
        });
        pastDates.forEach((d) => {
          pastEremaFed += getDailyEremaSummary(d, productionData, eremaRecords).effectiveEcoBFedKg;
        });
        initialKg = Number((pastExt + pastAdj + pastEcoBGen - pastEremaFed).toFixed(2));
      } else {
        let pastAutoRet = 0;
        if (recycledMat && mat.id === recycledMat.id) {
          const pastDates = new Set<string>();
          (productionData || []).forEach((p) => {
            if (p.date && p.date >= STOCK_GLOBAL_CUTOFF_DATE && p.date < date && isEremaMachine(p.machine)) {
              pastDates.add(p.date);
            }
          });
          pastDates.forEach((d) => {
            pastAutoRet += getDailyEremaSummary(d, productionData, eremaRecords).totalProducedEremaKg;
          });
        }
        const pastConsLines = buildIntegratedConsumption(
          productionData,
          materials,
          consumptionComplements,
          STOCK_GLOBAL_CUTOFF_DATE,
          date
        ).lines.filter((l) => l.materialId === mat.id && l.date < date);
        const pastCons = pastConsLines.reduce((s, l) => s + l.quantityKg, 0);

        initialKg = Number((pastExt + pastRetManual + pastAutoRet + pastAdj - pastCons).toFixed(2));
      }
    }

    const matEntries = dayEntries.filter((e) => e.materialId === mat.id);
    const externalEntriesKg = matEntries
      .filter((e) => e.type === 'entrada_externa')
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
    const manualEremaReturnKg = matEntries
      .filter((e) => e.type === 'retorno_erema')
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
    const authorizedAdjustmentsKg = matEntries
      .filter((e) => e.type === 'ajuste_autorizado')
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

    // Retorno automático da EREMA entra no material EcoB reciclado EREMA (utilizável)
    const autoEremaReturnKg =
      recycledMat && mat.id === recycledMat.id ? eremaSummary.totalProducedEremaKg : 0;
    const eremaReturnKg = Number((autoEremaReturnKg + manualEremaReturnKg).toFixed(2));

    let machineFlowInKg = 0;
    let machineFlowOutKg = 0;
    let theoreticalFinalKg = 0;

    if (mat.systemRole === 'ecob_pendente') {
      // Fórmula oficial EcoB pendente:
      // EcoB pendente teórico = EcoB pendente inicial + EcoB gerado nas máquinas - EcoB alimentado na EREMA (+ ajustes/entradas externas se houver)
      machineFlowInKg = Number(ecoBGeneratedKg.toFixed(2));
      machineFlowOutKg = Number(eremaSummary.effectiveEcoBFedKg.toFixed(2));
      theoreticalFinalKg = Number(
        (
          initialKg +
          externalEntriesKg +
          authorizedAdjustmentsKg +
          machineFlowInKg -
          machineFlowOutKg
        ).toFixed(2)
      );
    } else {
      // Fórmula oficial Materiais / Resinas / Reciclado EREMA:
      // Estoque teórico final = inicial + entradas externas + retorno EREMA + ajustes autorizados - consumo das máquinas
      // (Acabado / EcoA / EcoB NÃO são subtraídos de novo do estoque de resina!)
      machineFlowOutKg = Number((consumptionByMatId[mat.id] || 0).toFixed(2));
      theoreticalFinalKg = Number(
        (
          initialKg +
          externalEntriesKg +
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
      eremaReturnKg,
      authorizedAdjustmentsKg: Number(authorizedAdjustmentsKg.toFixed(2)),
      machineFlowInKg,
      machineFlowOutKg,
      theoreticalFinalKg,
      physicalCountKg,
      differenceKg,
      differencePct,
      status,
      alertMessage,
    });

    totalExternalEntriesKg += externalEntriesKg;
    totalInitialStockKg += initialKg;
    totalAuthorizedAdjustmentsKg += authorizedAdjustmentsKg;
    totalPhysicalFinalKg += physicalCountKg !== null ? physicalCountKg : theoreticalFinalKg;
  }

  // =========================================================================
  // CONFERÊNCIA DE MASSA DO DIA (CÁLCULO ÚNICO DE CONFORMIDADE)
  // Lado Esquerdo = Entradas externas + Estoque total inicial (resinas + reciclado + EcoB pendente) [+ ajustes autorizados]
  // Lado Direito  = Acabado + EcoA + Perda EREMA + Estoque total físico final
  // Diferença     = Lado Direito − Lado Esquerdo (divergência não explicada do dia)
  // =========================================================================
  const leftSideTotalKg = Number(
    (totalExternalEntriesKg + totalInitialStockKg + totalAuthorizedAdjustmentsKg).toFixed(2)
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
    eremaSummary,
    outputsTotal: {
      acabadoKg: Number(acabadoKg.toFixed(2)),
      ecoAKg: Number(ecoAKg.toFixed(2)),
      ecoBKg: Number(ecoBGeneratedKg.toFixed(2)),
      borraKg: Number(borraKg.toFixed(2)),
    },
    consumptionTotalKg: Number(consumptionTotalKg.toFixed(2)),
  };
}

export interface MaterialCurrentStockKPI {
  material: StockMaterial;
  currentKg: number;
  sourceLabel: string;
  belowMin: boolean;
  negative: boolean;
  activeLotsCount: number;
}

/**
 * Calcula KPIs atuais da Visão Geral + lista de alertas configuráveis.
 */
export function computeOverviewSummary(
  dataset: StockManagementDataset,
  productionData: ProductionEntry[]
): {
  materialKpis: MaterialCurrentStockKPI[];
  totalCurrentStockKg: number;
  totalExternalEntriesKg: number;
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
    .filter((c) => c.status === 'fechado')
    .sort((a, b) => b.date.localeCompare(a.date));
  const latestClosing = closedList[0] || null;

  // Janela aberta após o último fechamento a partir da data de corte 26/12/2026
  const afterDate = latestClosing ? latestClosing.date : '';
  const isAfterClosing = (d: string) => {
    if (d < STOCK_GLOBAL_CUTOFF_DATE) return false;
    return !afterDate ? d <= todayIso : d > afterDate && d <= todayIso;
  };

  // Período de exibição dos KPIs de fluxo: a partir do corte oficial 26/12/2026 até hoje (nada de acumulado antes do corte)
  const monthFrom = STOCK_GLOBAL_CUTOFF_DATE;

  const monthOutputs = buildIntegratedOutputs(productionData, outputComplements, monthFrom, todayIso);
  const totalAcabadoKg = monthOutputs.reduce((s, o) => s + o.acabadoKg, 0);
  const totalEcoAKg = monthOutputs.reduce((s, o) => s + o.ecoAKg, 0);
  const totalEcoBGeneratedKg = monthOutputs.reduce((s, o) => s + o.ecoBKg, 0);

  const { lines: monthConsumption } = buildIntegratedConsumption(
    productionData,
    materials,
    consumptionComplements,
    monthFrom,
    todayIso
  );
  const totalConsumptionKg = monthConsumption.reduce((s, l) => s + l.quantityKg, 0);

  const totalExternalEntriesKg = (entries || [])
    .filter((e) => e.type === 'entrada_externa' && e.date >= monthFrom && e.date <= todayIso)
    .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

  // EREMA no mês atual
  const uniqueDatesMonth = new Set<string>();
  (productionData || []).forEach((p) => {
    if (p.date && p.date >= monthFrom && p.date <= todayIso && isEremaMachine(p.machine)) {
      uniqueDatesMonth.add(p.date);
    }
  });
  (eremaRecords || []).forEach((r) => {
    if (r.date && r.date >= monthFrom && r.date <= todayIso) uniqueDatesMonth.add(r.date);
  });
  let totalEremaProducedKg = 0;
  let totalEremaLossKg = 0;
  uniqueDatesMonth.forEach((d) => {
    const s = getDailyEremaSummary(d, productionData, eremaRecords);
    totalEremaProducedKg += s.totalProducedEremaKg;
    totalEremaLossKg += s.lossKg;
  });

  // Cálculo do estoque atual estimado por material (último fechamento físico + movimentações posteriores)
  const openConsumption = buildIntegratedConsumption(
    productionData,
    materials,
    consumptionComplements,
    afterDate ? undefined : undefined,
    todayIso
  ).lines.filter((l) => isAfterClosing(l.date));

  const openOutputs = buildIntegratedOutputs(productionData, outputComplements, undefined, todayIso).filter((o) =>
    isAfterClosing(o.date)
  );
  const openEcoBGen = openOutputs.reduce((s, o) => s + o.ecoBKg, 0);

  const openDatesErema = new Set<string>();
  (productionData || []).forEach((p) => {
    if (p.date && isAfterClosing(p.date) && isEremaMachine(p.machine)) openDatesErema.add(p.date);
  });
  (eremaRecords || []).forEach((r) => {
    if (r.date && isAfterClosing(r.date)) openDatesErema.add(r.date);
  });
  let openEremaProduced = 0;
  let openEremaFed = 0;
  openDatesErema.forEach((d) => {
    const s = getDailyEremaSummary(d, productionData, eremaRecords);
    openEremaProduced += s.totalProducedEremaKg;
    openEremaFed += s.effectiveEcoBFedKg;
  });

  const recycledMat = findRecycledEremaMaterial(materials);
  const alerts: StockAlertItem[] = [];

  const materialKpis: MaterialCurrentStockKPI[] = materials
    .filter((m) => m.active)
    .map((mat) => {
      const baseLine = latestClosing?.lines.find((l) => l.materialId === mat.id);
      const baseKg = baseLine && baseLine.physicalCountKg !== null ? baseLine.physicalCountKg : 0;

      const matEntriesAfter = (entries || []).filter((e) => e.materialId === mat.id && isAfterClosing(e.date));
      const extAfter = matEntriesAfter
        .filter((e) => e.type === 'entrada_externa')
        .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
      const retManualAfter = matEntriesAfter
        .filter((e) => e.type === 'retorno_erema')
        .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
      const adjAfter = matEntriesAfter
        .filter((e) => e.type === 'ajuste_autorizado')
        .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);

      let currentKg = 0;
      let sourceLabel = latestClosing
        ? `Base ${formatDateBR(latestClosing.date)} + mov.`
        : 'Aguardando contagem inicial';

      if (mat.systemRole === 'ecob_pendente') {
        currentKg = baseKg + extAfter + adjAfter + openEcoBGen - openEremaFed;
        if (!latestClosing) sourceLabel = 'Ciclo EREMA / EcoB';
      } else {
        const autoRet = recycledMat && mat.id === recycledMat.id ? openEremaProduced : 0;

        if (!latestClosing && extAfter === 0 && retManualAfter === 0 && adjAfter === 0 && autoRet === 0) {
          currentKg = 0;
          sourceLabel = 'Sem abastecimento (0 kg)';
        } else {
          let consAfter = 0;
          if (latestClosing) {
            consAfter = openConsumption
              .filter((c) => c.materialId === mat.id)
              .reduce((s, c) => s + c.quantityKg, 0);
          } else {
            const earliestEntryDate =
              matEntriesAfter.length > 0
                ? matEntriesAfter.reduce((min, e) => (e.date < min ? e.date : min), matEntriesAfter[0].date)
                : '2026-12-26';
            consAfter = openConsumption
              .filter((c) => c.materialId === mat.id && c.date >= earliestEntryDate)
              .reduce((s, c) => s + c.quantityKg, 0);
            sourceLabel =
              extAfter > 0
                ? `Abastec. ${formatDateBR(earliestEntryDate)} - consumo`
                : autoRet > 0
                  ? 'Produzido EREMA'
                  : 'Base 0 kg';
          }
          currentKg = baseKg + extAfter + retManualAfter + autoRet + adjAfter - consAfter;
        }
      }

      currentKg = Number(currentKg.toFixed(2));
      const negative = currentKg < -0.01;
      const belowMin = mat.minStock > 0 && currentKg < mat.minStock;
      const activeLotsCount = (mat.lots || []).filter((l) => l.status === 'ativo' || l.status === 'em_uso').length;

      if (negative && config.alertNegativeStock) {
        alerts.push({
          id: `neg-${mat.id}`,
          severity: 'critico',
          category: 'estoque_negativo',
          title: `Estoque negativo: ${mat.name}`,
          description: `Saldo atual estimado em ${formatKg(currentKg)}. Verifique entradas, receitas ou realize contagem física.`,
          materialId: mat.id,
        });
      } else if (belowMin) {
        alerts.push({
          id: `min-${mat.id}`,
          severity: 'atencao',
          category: 'estoque_minimo',
          title: `Abaixo do mínimo: ${mat.name}`,
          description: `Saldo atual ${formatKg(currentKg)} está abaixo do estoque mínimo (${formatKg(mat.minStock)}).`,
          materialId: mat.id,
        });
      }

      return {
        material: mat,
        currentKg,
        sourceLabel,
        belowMin,
        negative,
        activeLotsCount,
      };
    });

  const totalCurrentStockKg = Number(materialKpis.reduce((s, k) => s + k.currentKg, 0).toFixed(2));
  const currentEcoBPendingKg =
    materialKpis.find((k) => k.material.systemRole === 'ecob_pendente')?.currentKg ?? 0;

  // Alerta de dia anterior não fechado / contagem não realizada
  const yesterdayClosing = (closings || []).find((c) => c.date === yesterdayIso);
  if (!yesterdayClosing) {
    if (config.alertUnclosedDay || config.alertUncountedDay) {
      alerts.push({
        id: `unclosed-${yesterdayIso}`,
        severity: 'atencao',
        category: 'fechamento_pendente',
        title: `Fechamento de ${formatDateBR(yesterdayIso)} pendente`,
        description: `A contagem física e conferência do dia anterior (${formatDateBR(yesterdayIso)}) ainda não foi fechada.`,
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

  // Alerta de divergência no último fechamento
  if (latestClosing) {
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
    totalExternalEntriesKg: Number(totalExternalEntriesKg.toFixed(2)),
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
