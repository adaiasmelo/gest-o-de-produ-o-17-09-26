/**
 * Utilitários e regras para Gestão de Metas e Bônus de Produção
 * 
 * Regras Estritas:
 * 1. Perdas de Matéria-Prima (Extrusão):
 *    - ECOBM (Eco B de Manutenção) é perda de manutenção e NÃO desconta da meta do operador.
 *    - Apenas perdas de produção (Eco A > 8%, Eco BP marcado e Borra Total) contam para a tolerância de refugo.
 * 
 * 2. Paradas de Máquina (Extrusão Cast - a partir de 01/11/2026):
 *    - TODAS as paradas não-limpeza (manutenção, queda de energia, aquecimento de água, raio, processo, outros)
 *      descontam 100% do tempo produtivo (12h) para recalcular a meta justa de produção do operador.
 *    - A ÚNICA parada que penaliza a meta e gera desconto no bônus é a LIMPEZA DE MÁQUINA / MATRIZ que ultrapassar 30 minutos:
 *      • Até 30 min por parada individual de limpeza: abate normalmente do tempo de produção (12h).
 *      • Passou de 30 min na limpeza: o tempo excedente NÃO abate da meta e gera DESCONTO NO BÔNUS.
 *
 * 3. Paradas de Máquina (Corte de Fita e Erema - a partir de 01/11/2026):
 *    - A regra dos 30 min de limpeza NÃO se aplica a Corte de Fita nem à Erema.
 *    - TODAS as paradas registradas (Manutenção, Processo e Outros) descontam 100% do tempo produtivo,
 *      reduzindo proporcionalmente a meta do turno (12h na Erema, 8,8h na Fita).
 */

import {
  calculateProportionalRibbonGoals,
  getEremaStandardGoal,
  DEFAULT_EREMA_STANDARD_GOAL,
} from './ribbonStandardGoals';

export const BONUS_RULES_EFFECTIVE_DATE = '2026-11-01';

export interface ParsedStop {
  id: string;
  motivo: string;
  durationMinutes: number;
  de?: string;
  ate?: string;
  isAvulso?: boolean;
}

export const getDiffMinutesBetweenTimes = (startTimeStr: string, endTimeStr: string): number => {
  if (!startTimeStr || !endTimeStr) return 0;
  const [hStart, mStart] = startTimeStr.split(':').map(Number);
  const [hEnd, mEnd] = endTimeStr.split(':').map(Number);
  if (isNaN(hStart) || isNaN(mStart) || isNaN(hEnd) || isNaN(mEnd)) return 0;

  let startMin = hStart * 60 + mStart;
  let endMin = hEnd * 60 + mEnd;

  if (endMin < startMin) {
    endMin += 24 * 60;
  }
  return endMin - startMin;
};

/**
 * Identifica se a descrição da parada se refere à limpeza de máquina ou matriz.
 */
export const isCleaningStoppageReason = (text?: string): boolean => {
  if (!text) return false;
  const norm = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return (
    norm.includes('limpeza') ||
    norm.includes('limpar') ||
    norm.includes('matriz') ||
    norm.includes('cabecote') ||
    norm.includes('rosca') ||
    norm.includes('rolo') ||
    norm.includes('tela') ||
    norm.includes('bico')
  );
};

/**
 * Converte o motivo armazenado (JSON ou texto puro) em lista de paradas com duração calculada.
 */
export const parseStopsFromField = (motivo: string | undefined, totalMin: number): ParsedStop[] => {
  if (!motivo) {
    if (totalMin > 0) {
      return [{
        id: `stop-legacy-${Date.now()}`,
        motivo: 'Parada sem especificação',
        durationMinutes: totalMin,
        isAvulso: true
      }];
    }
    return [];
  }

  try {
    if (motivo.startsWith('[') && motivo.endsWith(']')) {
      const parsed = JSON.parse(motivo);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => {
          const written = (
            item.explicacao ||
            item.justification ||
            item.observacao ||
            item.observacoes ||
            item.descricao ||
            item.motivo ||
            item.keyword ||
            ''
          ).trim();
          const manual = Number(item.durationMinutes || item.minutos || item.minutes || 0);
          let duration = manual;
          if (!item.isAvulso && item.de && item.ate) {
            const diff = getDiffMinutesBetweenTimes(item.de, item.ate);
            if (diff > 0) duration = diff;
          }
          if (duration <= 0 && totalMin > 0 && !item.de && !item.ate) {
            duration = totalMin;
          }
          return {
            id: item.id || `stop-${idx}`,
            motivo: written || 'Parada',
            durationMinutes: duration,
            de: item.de || '',
            ate: item.ate || '',
            isAvulso: Boolean(item.isAvulso || (!item.de && !item.ate))
          };
        });
      }
    }
  } catch (e) {
    // fallback
  }

  return [{
    id: `stop-text-${Date.now()}`,
    motivo: motivo,
    durationMinutes: totalMin,
    isAvulso: true
  }];
};

export interface CleaningStopsEvaluation {
  cleaningStops: ParsedStop[];
  cleaningStopsOver30: ParsedStop[];
  hasCleaningOver30: boolean;
  maxCleaningRecorded: number;
  totalCleaningMinutes: number;
  statusText: string;
  details: string;
}

/**
 * Avalia as paradas de Extrusão segundo a regra:
 * - Apenas paradas de limpeza de matriz/máquina contam para perda de meta de parada.
 * - Cada parada individual não pode exceder 30 minutos (não é a soma!).
 */
export const evaluateCleaningStoppages = (allStops: ParsedStop[]): CleaningStopsEvaluation => {
  const cleaningStops = allStops.filter(s => isCleaningStoppageReason(s.motivo));
  const cleaningStopsOver30 = cleaningStops.filter(s => s.durationMinutes > 30);
  const hasCleaningOver30 = cleaningStopsOver30.length > 0;

  const maxCleaningRecorded = cleaningStops.length > 0
    ? Math.max(...cleaningStops.map(s => s.durationMinutes))
    : 0;

  const totalCleaningMinutes = cleaningStops.reduce((sum, s) => sum + s.durationMinutes, 0);

  let statusText = 'Sem paradas de limpeza';
  let details = 'Nenhuma parada de limpeza de matriz/máquina registrada.';

  if (cleaningStops.length > 0) {
    if (hasCleaningOver30) {
      const excesses = cleaningStopsOver30.map(s => `${s.durationMinutes} min (+${s.durationMinutes - 30}m)`).join(', ');
      statusText = `Excedeu 30 min por parada ⚠️ (${excesses}) [Desconto no Bônus]`;
      details = `${cleaningStopsOver30.length} parada(s) de limpeza de máquina/matriz excederam o limite individual de 30 minutos: ${excesses}. O tempo excedente não abate a meta de produção e gera desconto no bônus.`;
    } else {
      statusText = `OK ≤ 30 min (${cleaningStops.length}x, máx ${maxCleaningRecorded}m) ✅`;
      details = `Todas as ${cleaningStops.length} parada(s) de limpeza de máquina/matriz foram realizadas dentro do limite de até 30 minutos por parada.`;
    }
  }

  return {
    cleaningStops,
    cleaningStopsOver30,
    hasCleaningOver30,
    maxCleaningRecorded,
    totalCleaningMinutes,
    statusText,
    details
  };
};

export interface ExtrusionStoppageAbatementResult {
  totalStopMinutes: number;
  nonCleaningMinutes: number;
  cleaningTotalMinutes: number;
  allowedCleaningMinutes: number;
  excessCleaningMinutes: number;
  totalAbatedMinutes: number;
  effectiveOperatingHours: number;
  cleaningEval: CleaningStopsEvaluation;
}

/**
 * Calcula o tempo útil de produção (sobre jornada de 12h = 720 min) e a avaliação de limpeza:
 * - Todas as paradas que NÃO são de limpeza (Manutenção, Processo, Outros — queda de energia, aquecimento de água, raio, etc.)
 *   descontam 100% dos minutos da jornada de 12h.
 * - Paradas de limpeza (matriz, cabeçote, rosca, rolo, tela, bico):
 *   • Até 30 min por evento individual descontam do tempo de produção.
 *   • O tempo que exceder 30 min em cada limpeza NÃO desconta da meta e aciona desconto no bônus.
 */
export const evaluateExtrusionStoppageAbatement = (
  allStops: ParsedStop[],
  shiftHours = 12
): ExtrusionStoppageAbatementResult => {
  const cleaningEval = evaluateCleaningStoppages(allStops);
  let nonCleaningMinutes = 0;
  let cleaningTotalMinutes = 0;
  let allowedCleaningMinutes = 0;
  let excessCleaningMinutes = 0;

  allStops.forEach((s) => {
    const dur = Math.max(0, Number(s.durationMinutes) || 0);
    if (dur <= 0) return;
    if (isCleaningStoppageReason(s.motivo)) {
      cleaningTotalMinutes += dur;
      const allowed = Math.min(30, dur);
      allowedCleaningMinutes += allowed;
      excessCleaningMinutes += Math.max(0, dur - 30);
    } else {
      nonCleaningMinutes += dur;
    }
  });

  const totalStopMinutes = nonCleaningMinutes + cleaningTotalMinutes;
  const totalAbatedMinutes = nonCleaningMinutes + allowedCleaningMinutes;
  const effectiveOperatingHours = Math.max(0, shiftHours - totalAbatedMinutes / 60);

  return {
    totalStopMinutes,
    nonCleaningMinutes,
    cleaningTotalMinutes,
    allowedCleaningMinutes,
    excessCleaningMinutes,
    totalAbatedMinutes,
    effectiveOperatingHours,
    cleaningEval,
  };
};

/**
 * Avalia as perdas de refugo da Extrusão:
 * - Apenas perdas de produção (Eco A, Eco BP, Borra Total) contam para a meta.
 * - ECOBM (Manutenção) é expressamente isento da meta do operador.
 */
export const evaluateExtrusionLosses = (entry: {
  ecoA?: number;
  ecoBP?: number;
  ecoBM?: number;
  borraTotal?: number;
}) => {
  const ecoA = Number(entry.ecoA) || 0;
  const ecoBP = Number(entry.ecoBP) || 0;
  const borraTotal = Number(entry.borraTotal) || 0;
  const ecoBM = Number(entry.ecoBM) || 0;

  const evaluatedLossesKg = ecoA + ecoBP + borraTotal;

  return {
    evaluatedLossesKg,
    ecoBMKg: ecoBM,
    ecoAKg: ecoA,
    ecoBPKg: ecoBP,
    borraKg: borraTotal,
    hasEcoBM: ecoBM > 0
  };
};

/**
 * Converte peso de refugo/lixo de fita (kg) em m² com base no tipo de jumbo/micras.
 */
export const calculateTapeLostM2 = (weightKg: number, jumboType?: string): number => {
  if (!weightKg || weightKg <= 0) return 0;
  const clean = (jumboType || '').toUpperCase().replace(/\s+/g, '').trim();
  let micras = 40; // padrão médio de fita
  if (clean.includes('AR9')) micras = 45;
  else if (clean.includes('AA38') || clean.includes('AA40')) micras = 38;
  else if (clean.includes('AS50')) micras = 50;
  else if (clean.includes('HOTMALT') || clean.includes('HOTMAILT')) micras = 38;

  const gr = micras * 0.92;
  return (weightKg * 1000) / gr;
};

export interface RecalculatedRibbonTargetResult {
  nominalBaseTargetM2: number;
  targetDailyM2: number;
  deductedStoppageTargetM2: number;
  netWorkingHours: number;
  availabilityFactor: number;
  totalStopsMin: number;
  wasRecalculated: boolean;
}

/**
 * Recalcula automaticamente a meta justa do setor de Corte de Fita para apontamentos a partir de 01/11/2026,
 * considerando TODAS as paradas (Manutenção + Processo + Outros) sem aplicar limite de 30 min de limpeza.
 */
export const recalculateNov2026RibbonTargets = (entry: {
  date?: string;
  machine?: string;
  targetDailyM2?: number;
  nominalBaseTargetM2?: number;
  deductedStoppageTargetM2?: number;
  netWorkingHours?: number;
  availabilityFactor?: number;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
  stoppedMinutes?: number;
  jumboItems?: any[];
  isProportionalGoal?: boolean;
  isNoWorkDay?: boolean;
  isMaintenanceEntry?: boolean;
}): RecalculatedRibbonTargetResult => {
  const mach = (entry.machine || '').toLowerCase();
  const defaultMachineTarget = mach.includes('lintech') ? 50000 : mach.includes('wutec') || mach.includes('wultec') ? 40000 : 60000;

  const mMin = Number(entry.manutencaoMin) > 0
    ? Number(entry.manutencaoMin)
    : parseStopsFromField(entry.manutencaoMotivo, 0).reduce((s, p) => s + (p.durationMinutes || 0), 0);
  const pMin = Number(entry.processoMin) > 0
    ? Number(entry.processoMin)
    : parseStopsFromField(entry.processoMotivo, 0).reduce((s, p) => s + (p.durationMinutes || 0), 0);
  const oMin = Number(entry.outrosMin) > 0
    ? Number(entry.outrosMin)
    : parseStopsFromField(entry.outrosMotivo, 0).reduce((s, p) => s + (p.durationMinutes || 0), 0);

  const categorizedSum = mMin + pMin + oMin;
  const totalStopsMin = categorizedSum > 0 ? categorizedSum : (Number(entry.stoppedMinutes) || 0);

  const storedTarget = Number(entry.targetDailyM2) || 0;
  let nominalBase = Number(entry.nominalBaseTargetM2) || 0;
  if (nominalBase <= 0) {
    if (storedTarget > 0) {
      if (Number(entry.deductedStoppageTargetM2) > 0) {
        nominalBase = storedTarget + Number(entry.deductedStoppageTargetM2);
      } else if (entry.availabilityFactor && entry.availabilityFactor > 0 && entry.availabilityFactor < 1) {
        nominalBase = Math.round(storedTarget / entry.availabilityFactor);
      } else {
        nominalBase = storedTarget;
      }
    } else {
      nominalBase = defaultMachineTarget;
    }
  }

  const entryDate = entry.date || '';
  const isFromNov2026 = !entryDate || entryDate >= BONUS_RULES_EFFECTIVE_DATE;

  if (!isFromNov2026 || entry.isNoWorkDay || entry.isMaintenanceEntry) {
    const netH = Number(entry.netWorkingHours) || Math.max(0, Number((8.8 - totalStopsMin / 60).toFixed(2)));
    const avail = Number(entry.availabilityFactor) || (8.8 > 0 ? Math.min(1, Math.max(0, netH / 8.8)) : 1);
    const effective = storedTarget || nominalBase;
    return {
      nominalBaseTargetM2: nominalBase,
      targetDailyM2: effective,
      deductedStoppageTargetM2: Math.max(0, nominalBase - effective),
      netWorkingHours: netH,
      availabilityFactor: avail,
      totalStopsMin,
      wasRecalculated: false,
    };
  }

  if (entry.isProportionalGoal && Array.isArray(entry.jumboItems) && entry.jumboItems.length > 0) {
    const prop = calculateProportionalRibbonGoals({
      machine: entry.machine,
      items: entry.jumboItems,
      stoppedMinutes: totalStopsMin,
      fallbackTargetM2: nominalBase,
      defaultShiftHours: 8.8,
    });
    return {
      nominalBaseTargetM2: prop.nominalBaseTargetM2 || nominalBase,
      targetDailyM2: prop.totalCompositeTargetM2,
      deductedStoppageTargetM2: prop.deductedStoppageTargetM2,
      netWorkingHours: prop.netWorkingHours,
      availabilityFactor: prop.availabilityFactor,
      totalStopsMin,
      wasRecalculated: true,
    };
  }

  const grossShiftHours = 8.8;
  const stoppedHours = Number((totalStopsMin / 60).toFixed(2));
  const netWorkingHours = Math.max(0, Number((grossShiftHours - stoppedHours).toFixed(2)));
  const availabilityFactor = grossShiftHours > 0 ? Math.min(1, Math.max(0, netWorkingHours / grossShiftHours)) : 1;
  const adjustedTarget = Math.round(nominalBase * availabilityFactor);
  const deducted = Math.max(0, nominalBase - adjustedTarget);

  return {
    nominalBaseTargetM2: nominalBase,
    targetDailyM2: adjustedTarget,
    deductedStoppageTargetM2: deducted,
    netWorkingHours,
    availabilityFactor: Number(availabilityFactor.toFixed(3)),
    totalStopsMin,
    wasRecalculated: true,
  };
};

export interface EremaProductivityEvaluation {
  baseGoalKg: number;
  effectiveGoalKg: number;
  deductedStoppageKg: number;
  netWeightKg: number;
  manutMin: number;
  procMin: number;
  outMin: number;
  totalStopsMin: number;
  deductibleStopsMin: number;
  effectiveOperatingHours: number;
  attainmentPercent: number;
  isGoalMet: boolean;
}

/**
 * Avalia a meta e o abatimento integral de paradas da Erema (Reciclagem):
 * - A partir de 01/11/2026: TODAS as paradas (Manutenção + Processo + Outros) descontam 100% da jornada de 12h.
 * - A regra dos 30 min de limpeza NÃO se aplica à Erema.
 */
export const evaluateEremaProductivityAndStops = (entry: {
  date?: string;
  eremaDailyGoal?: number;
  kgPerHour?: number;
  netWeight?: number;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
}): EremaProductivityEvaluation => {
  const configuredDefault = getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL;
  const baseGoalKg =
    Number(entry.eremaDailyGoal) > 0
      ? Number(entry.eremaDailyGoal)
      : (Number(entry.kgPerHour) > 0 ? Number(entry.kgPerHour) * 12 : configuredDefault);

  const manutMin = Number(entry.manutencaoMin) > 0
    ? Number(entry.manutencaoMin)
    : parseStopsFromField(entry.manutencaoMotivo, 0).reduce((s, p) => s + (p.durationMinutes || 0), 0);
  const procMin = Number(entry.processoMin) > 0
    ? Number(entry.processoMin)
    : parseStopsFromField(entry.processoMotivo, 0).reduce((s, p) => s + (p.durationMinutes || 0), 0);
  const outMin = Number(entry.outrosMin) > 0
    ? Number(entry.outrosMin)
    : parseStopsFromField(entry.outrosMotivo, 0).reduce((s, p) => s + (p.durationMinutes || 0), 0);

  const totalStopsMin = manutMin + procMin + outMin;
  const entryDate = entry.date || '';
  const isFromNov2026 = !entryDate || entryDate >= BONUS_RULES_EFFECTIVE_DATE;

  const deductibleStopsMin = isFromNov2026 ? totalStopsMin : (manutMin + outMin);
  const effectiveOperatingHours = Math.max(0, 12 - deductibleStopsMin / 60);
  const deductedStoppageKg = Math.round(baseGoalKg * (deductibleStopsMin / 720));
  const effectiveGoalKg = Math.max(0, baseGoalKg - deductedStoppageKg);

  const netWeightKg = Number(entry.netWeight) || 0;
  const attainmentPercent = effectiveGoalKg > 0 ? (netWeightKg / effectiveGoalKg) * 100 : (netWeightKg > 0 ? 100 : 0);
  const isGoalMet = (effectiveGoalKg === 0 && netWeightKg >= 0) || (netWeightKg >= effectiveGoalKg && netWeightKg > 0);

  return {
    baseGoalKg,
    effectiveGoalKg,
    deductedStoppageKg,
    netWeightKg,
    manutMin,
    procMin,
    outMin,
    totalStopsMin,
    deductibleStopsMin,
    effectiveOperatingHours,
    attainmentPercent,
    isGoalMet,
  };
};

export interface TapeProductivityEvaluation {
  targetDailyM2: number;
  nominalBaseTargetM2: number;
  deductedStoppageTargetM2: number;
  totalStopsMin: number;
  netWorkingHours: number;
  producedM2: number;
  lossTipo1M2: number;
  lossTipo2M2: number;
  lossWasteKg: number;
  lossWasteM2: number;
  totalLossM2: number;
  netProducedM2: number;
  isTargetMet: boolean;
  attainmentPercent: number;
  lossPercentOfTarget: number;
  statusBadge: string;
  summaryText: string;
}

/**
 * Avalia o cumprimento da meta diária de fita (em m²) com recálculo retroativo das paradas (>= 01/11/2026)
 * e o abatimento de perdas (Tipo 1, Tipo 2 e Lixo). Regra dos 30 min de limpeza NÃO se aplica.
 */
export const evaluateTapeProductivityAndLosses = (entry: {
  date?: string;
  targetDailyM2?: number;
  nominalBaseTargetM2?: number;
  deductedStoppageTargetM2?: number;
  netWorkingHours?: number;
  availabilityFactor?: number;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
  stoppedMinutes?: number;
  jumboItems?: any[];
  isProportionalGoal?: boolean;
  isNoWorkDay?: boolean;
  isMaintenanceEntry?: boolean;
  producedM2?: number;
  m2Tipo1?: number;
  m2Tipo2?: number;
  wasteWeight?: number;
  jumboType?: string;
  machine?: string;
}): TapeProductivityEvaluation => {
  const recalc = recalculateNov2026RibbonTargets(entry);
  const target = recalc.targetDailyM2;

  const produced = Number(entry.producedM2) || 0;
  const lossTipo1 = Number(entry.m2Tipo1) || 0;
  const lossTipo2 = Number(entry.m2Tipo2) || 0;
  const lossWasteKg = Number(entry.wasteWeight) || 0;
  const lossWasteM2 = calculateTapeLostM2(lossWasteKg, entry.jumboType);
  const totalLoss = lossTipo1 + lossTipo2 + lossWasteM2;
  const netProduced = Math.max(0, produced - totalLoss);

  const isTargetMet = produced >= target;
  const attainmentPercent = target > 0 ? (produced / target) * 100 : 0;
  const lossPercentOfTarget = target > 0 ? (totalLoss / target) * 100 : 0;

  let statusBadge = isTargetMet ? `BATEU ✅ (${attainmentPercent.toFixed(0)}%)` : `NÃO BATEU ❌ (${attainmentPercent.toFixed(0)}%)`;
  if (totalLoss > (target * 0.05)) { // se perdas > 5% da meta
    statusBadge += ' [PERDA ELEVADA ⚠️]';
  }

  const summaryText = `Meta: ${target.toLocaleString('pt-BR')} m² | Prod: ${produced.toLocaleString('pt-BR')} m² | Perdas: ${totalLoss.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m² (T1: ${lossTipo1.toLocaleString('pt-BR')} m², T2: ${lossTipo2.toLocaleString('pt-BR')} m², Lixo: ${lossWasteM2.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m² / ${lossWasteKg.toFixed(1)}kg)`;

  return {
    targetDailyM2: target,
    nominalBaseTargetM2: recalc.nominalBaseTargetM2,
    deductedStoppageTargetM2: recalc.deductedStoppageTargetM2,
    totalStopsMin: recalc.totalStopsMin,
    netWorkingHours: recalc.netWorkingHours,
    producedM2: produced,
    lossTipo1M2: lossTipo1,
    lossTipo2M2: lossTipo2,
    lossWasteKg,
    lossWasteM2,
    totalLossM2: totalLoss,
    netProducedM2: netProduced,
    isTargetMet,
    attainmentPercent,
    lossPercentOfTarget,
    statusBadge,
    summaryText
  };
};
