import { Employee, ProductionEntry, RibbonCuttingEntry, OperatorPenalty, Shift } from '../types';
import { GOAL_VALUE } from '../constants';
import { getRibbonTotalGoal, getRibbonMachineGoal, calcJumboUnits } from './ribbonGoalsUtils';
import {
  extractMonthStopOccurrences,
  PLANT_MACHINE_SPECS,
  PlantMachineId,
  PlantStopOccurrence,
} from './plantAvailabilityUtils';
import { buildAnnualOperatorShiftHints, classifyAnnualShiftBinary } from './shiftUtils';

export interface AnnualMonthPoint {
  monthNum: number;
  monthKey: string; // '2026-01' .. '2026-12'
  label: string; // 'Jan' .. 'Dez'
  cast1Kg: number;
  cast2Kg: number;
  eremaKg: number;
  extrusaoKg: number;
  cast1T: number;
  cast2T: number;
  eremaT: number;
  extrusaoT: number;
  ghezziM2: number;
  lintechM2: number;
  wultecM2: number;
  fitaTotalM2: number;
  fitaTotalKm2: number;
  extrusaoGoalKg: number;
  eremaGoalKg: number;
  fitaGoalM2: number;
  extrusaoGoalPct: number;
  eremaGoalPct: number;
  fitaGoalPct: number;
}

export interface AnnualMachineSummary {
  id: PlantMachineId | 'Extrusão';
  label: string;
  sector: 'Extrusão' | 'Reciclagem' | 'Corte de Fita';
  unit: 'kg' | 'm²';
  totalValue: number;
  annualGoal: number;
  goalAttainmentPct: number;
  sectorSharePct: number;
  activeMonths: number;
  avgMonthly: number;
  color: string;
  subBreakdown?: string;
}

export interface AnnualDowntimeMachineRow {
  machine: PlantMachineId;
  label: string;
  sector: 'Extrusão' | 'Reciclagem' | 'Corte de Fita';
  manutHours: number;
  processoHours: number;
  outrosHours: number;
  totalHours: number;
  totalMinutes: number;
  eventsCount: number;
}

export interface AnnualDowntimeReasonRow {
  rank: number;
  reason: string;
  shortReason: string;
  category: 'Manutenção' | 'Processo' | 'Outros';
  hours: number;
  minutes: number;
  count: number;
  sharePct: number;
  topMachine: string;
}

export interface AnnualMachineDowntimeReasons {
  machine: PlantMachineId;
  label: string;
  sector: 'Extrusão' | 'Reciclagem' | 'Corte de Fita';
  totalHours: number;
  totalMinutes: number;
  eventsCount: number;
  reasons: AnnualDowntimeReasonRow[];
}

export interface AnnualOperatorRankRow {
  rank: number;
  name: string;
  machine: string;
  totalValue: number; // kg ou m²
  unit: 'kg' | 'm²';
  shiftsCount: number;
  sharePct: number;
}

export interface Annual2026Dataset {
  year: number;
  hasData: boolean;
  firstDateBR: string;
  lastDateBR: string;
  activeMonthsExtrusion: number;
  activeMonthsErema: number;
  activeMonthsRibbon: number;
  activeDaysExtrusion: number;
  activeDaysErema: number;
  activeDaysRibbon: number;
  totalProdEntries: number;
  totalRibbonEntries: number;

  // Totais & médias
  extrusionTotalKg: number;
  cast1TotalKg: number;
  cast2TotalKg: number;
  extrusionMonthlyAvgKg: number;
  extrusionDailyAvgKg: number;

  eremaTotalKg: number;
  eremaMonthlyAvgKg: number;
  eremaDailyAvgKg: number;

  ribbonTotalM2: number;
  ghezziTotalM2: number;
  lintechTotalM2: number;
  wultecTotalM2: number;
  ribbonMonthlyAvgM2: number;
  ribbonDailyAvgM2: number;
  ribbonTotalJumbos: number;
  ribbonTotalRolls: number;

  // Série mensal Jan–Dez
  monthly: AnnualMonthPoint[];

  // Melhor mês, pior mês e recorde diário
  bestMonthExtrusion: { label: string; monthKey: string; totalKg: number } | null;
  worstMonthExtrusion: { label: string; monthKey: string; totalKg: number } | null;
  bestMonthRibbon: { label: string; monthKey: string; totalM2: number } | null;
  worstMonthRibbon: { label: string; monthKey: string; totalM2: number } | null;
  recordDayExtrusion: { date: string; dateBR: string; totalKg: number; cast1Kg: number; cast2Kg: number } | null;
  recordDayRibbon: { date: string; dateBR: string; totalM2: number } | null;

  // Metas / Eficiência
  extrusionAnnualGoalKg: number;
  extrusionGoalPct: number;
  eremaAnnualGoalKg: number;
  eremaGoalPct: number;
  ribbonAnnualGoalM2: number;
  ribbonGoalPct: number;
  overallPlantGoalPct: number;
  machineSummaries: AnnualMachineSummary[];

  // Paradas de máquina
  totalStoppedHours: number;
  totalStoppedMinutes: number;
  totalStopEvents: number;
  manutHours: number;
  processoHours: number;
  outrosHours: number;
  manutSharePct: number;
  processoSharePct: number;
  outrosSharePct: number;
  downtimeByMachine: AnnualDowntimeMachineRow[];
  topDowntimeReasons: AnnualDowntimeReasonRow[];
  downtimeReasonsByMachine: AnnualMachineDowntimeReasons[];

  // Perdas (Eco A, Eco B, Borra, Não Conforme)
  ecoAKg: number;
  ecoBPKg: number;
  ecoBMKg: number;
  ecoBTotalKg: number;
  borraKg: number;
  totalLossKg: number; // Eco B + Borra (padrão oficial da extrusão)
  extrusionLossPct: number;
  extrusionYieldPct: number;
  ecoAPct: number;
  ribbonRejectedM2: number;
  ribbonWasteKg: number;
  ribbonRejectPct: number;

  // Ranking de operadores do ano
  topExtrusionOperators: AnnualOperatorRankRow[];
  topEremaOperators: AnnualOperatorRankRow[];
  topRibbonOperators: AnnualOperatorRankRow[];

  // Produção por turno (Diurno vs Noturno) no ano de 2026
  shiftComparison: AnnualShiftComparison;
}

export interface AnnualShiftComparison {
  extrusion: {
    diurnoKg: number;
    noturnoKg: number;
    totalKg: number;
    diurnoPct: number;
    noturnoPct: number;
    diffKg: number;
    winner: 'Diurno' | 'Noturno' | 'Empate';
    diurnoShifts: number;
    noturnoShifts: number;
  };
  ribbon: {
    diurnoM2: number;
    noturnoM2: number;
    totalM2: number;
    diurnoPct: number;
    noturnoPct: number;
    diffM2: number;
    winner: 'Diurno' | 'Noturno' | 'Empate';
    diurnoShifts: number;
    noturnoShifts: number;
  };
}

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const YEAR_STR = '2026';

const formatDateBR = (iso: string): string => {
  if (!iso || iso.length < 10) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

const normalizeProdMachine = (raw?: string): 'Cast 1' | 'Cast 2' | 'Erema' | null => {
  const m = (raw || '').trim().toLowerCase();
  if (!m) return null;
  if (m.includes('erema')) return 'Erema';
  if (m.includes('cast 1') || m.includes('cast1') || m.includes('extrusora 1') || m.includes('extrusora1')) return 'Cast 1';
  if (m.includes('cast 2') || m.includes('cast2') || m.includes('extrusora 2') || m.includes('extrusora2')) return 'Cast 2';
  return null;
};

const normalizeRibbonMachine = (raw?: string): 'Ghezzi' | 'Lintech' | 'Wultec' | null => {
  const m = (raw || '').trim().toLowerCase();
  if (!m) return null;
  if (m.includes('ghezzi') || m.includes('gehl') || m.includes('ghezze') || m.includes('giese') || m.includes('geze')) return 'Ghezzi';
  if (m.includes('lintech') || m.includes('lintec')) return 'Lintech';
  if (m.includes('wultec') || m.includes('ultech') || m.includes('ultec') || m.includes('wutec') || m.includes('utec') || m.includes('uteck') || m.includes('otec') || m.includes('oltech')) return 'Wultec';
  return null;
};

const getRibbonRollsCount = (r: RibbonCuttingEntry): number => {
  if (r.rollsCount && r.rollsCount > 0) return r.rollsCount;
  const t12 = (r.rollsTipo1 || 0) + (r.rollsTipo2 || 0);
  if (t12 > 0) return t12;
  if (r.jumboItems && r.jumboItems.length > 0) {
    return r.jumboItems.reduce(
      (acc, it) => acc + (it.rollsCount || (it.rollsTipo1 || 0) + (it.rollsTipo2 || 0) || 0),
      0
    );
  }
  return 0;
};

const stripAccents = (str: string): string =>
  str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Agrupa descrições detalhadas de paradas em motivos limpos e consolidáveis no acumulado anual
 * (ex.: "Limpeza de Matriz — troca de cor" -> "Limpeza de Matriz").
 */
const consolidateDowntimeReason = (
  rawReason: string | undefined,
  category: 'Manutenção' | 'Processo' | 'Outros'
): { key: string; display: string } => {
  const cleaned = (rawReason || '').replace(/\s+/g, ' ').trim();
  const basePart = cleaned.split(/\s+[—–-]\s+/)[0]?.trim() || cleaned;
  const norm = stripAccents(basePart);

  if (!norm) {
    if (category === 'Manutenção') return { key: 'MANUTENCAO CORRETIVA', display: 'Manutenção Corretiva' };
    if (category === 'Processo') return { key: 'SETUP / PROCESSO', display: 'Setup / Processo' };
    return { key: 'OUTROS MOTIVOS', display: 'Outros Motivos' };
  }

  if (norm.includes('limpeza') && (norm.includes('matriz') || norm.includes('labio') || norm.includes('cabecote'))) {
    return { key: 'LIMPEZA DE MATRIZ', display: 'Limpeza de Matriz' };
  }
  if (norm.includes('limpeza')) {
    return { key: 'LIMPEZA DE MAQUINA', display: 'Limpeza de Máquina' };
  }
  if (norm.includes('troca de tela') || norm.includes('troca tela')) {
    return { key: 'TROCA DE TELA', display: 'Troca de Tela' };
  }
  if (norm.includes('setup') || norm.includes('troca de produto') || norm.includes('troca de material') || norm.includes('troca de bobina') || norm.includes('troca de jumbo')) {
    return { key: 'SETUP / TROCA', display: 'Setup / Troca de Produto' };
  }
  if (norm.includes('energia') || norm.includes('queda de luz') || norm.includes('pico de luz')) {
    return { key: 'FALTA DE ENERGIA', display: 'Falta / Queda de Energia' };
  }
  if (norm.includes('preventiva')) {
    return { key: 'MANUTENCAO PREVENTIVA', display: 'Manutenção Preventiva' };
  }
  if (norm.includes('eletric') || norm.includes('inversor') || norm.includes('sensor') || norm.includes('resistencia')) {
    return { key: 'MANUTENCAO ELETRICA', display: 'Manutenção Elétrica' };
  }
  if (norm.includes('mecanic') || norm.includes('rolamento') || norm.includes('correia') || norm.includes('motor') || norm.includes('redutor') || norm.includes('faca')) {
    return { key: 'MANUTENCAO MECANICA', display: 'Manutenção Mecânica' };
  }
  if (norm.includes('sem operacao') || norm.includes('dia sem operacao') || norm.includes('feriado') || norm.includes('parada programada')) {
    return { key: 'PARADA PROGRAMADA', display: 'Parada Programada / Sem Operação' };
  }
  if (norm.includes('falta de material') || norm.includes('materia prima') || norm.includes('falta de jumbo') || norm.includes('falta de resina')) {
    return { key: 'FALTA DE MATERIAL', display: 'Falta de Matéria-Prima / Jumbo' };
  }

  const display = basePart.length > 34 ? `${basePart.slice(0, 32)}…` : basePart;
  return { key: norm.toUpperCase(), display };
};

export function computeAnnual2026Dataset(params: {
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  goals: Record<string, number>;
  eremaGoals?: Record<string, number>;
  ribbonGoals?: Record<string, any>;
  availableShifts?: Shift[];
  employees?: Employee[];
  operatorPenalties?: OperatorPenalty[];
}): Annual2026Dataset {
  const {
    productionData,
    ribbonEntries,
    goals,
    eremaGoals = {},
    ribbonGoals = {},
    availableShifts = [],
    employees = [],
    operatorPenalties = [],
  } = params;

  const yearProd = (productionData || []).filter(
    (e) => e && typeof e.date === 'string' && e.date >= `${YEAR_STR}-01-01` && e.date <= `${YEAR_STR}-12-31`
  );
  const yearRibbon = (ribbonEntries || []).filter(
    (r) => r && typeof r.date === 'string' && r.date >= `${YEAR_STR}-01-01` && r.date <= `${YEAR_STR}-12-31`
  );

  // Cobertura real de datas lançadas em 2026
  let minDate = '';
  let maxDate = '';
  const trackDate = (d: string) => {
    const clean = d.slice(0, 10);
    if (!minDate || clean < minDate) minDate = clean;
    if (!maxDate || clean > maxDate) maxDate = clean;
  };

  // Inicializa 12 meses de 2026
  const monthly: AnnualMonthPoint[] = MONTH_LABELS.map((label, idx) => {
    const monthNum = idx + 1;
    const monthKey = `${YEAR_STR}-${String(monthNum).padStart(2, '0')}`;
    const extrusaoGoalKg = goals[monthKey] || GOAL_VALUE;
    const eremaGoalKg = eremaGoals[monthKey] && eremaGoals[monthKey] > 0 ? eremaGoals[monthKey] : 70000;
    const fitaGoalM2 = getRibbonTotalGoal(ribbonGoals, monthKey);
    return {
      monthNum,
      monthKey,
      label,
      cast1Kg: 0,
      cast2Kg: 0,
      eremaKg: 0,
      extrusaoKg: 0,
      cast1T: 0,
      cast2T: 0,
      eremaT: 0,
      extrusaoT: 0,
      ghezziM2: 0,
      lintechM2: 0,
      wultecM2: 0,
      fitaTotalM2: 0,
      fitaTotalKm2: 0,
      extrusaoGoalKg,
      eremaGoalKg,
      fitaGoalM2,
      extrusaoGoalPct: 0,
      eremaGoalPct: 0,
      fitaGoalPct: 0,
    };
  });

  const activeDaysExtSet = new Set<string>();
  const activeDaysEremaSet = new Set<string>();
  const activeDaysRibbonSet = new Set<string>();

  const dailyExtrusionMap: Record<string, { totalKg: number; cast1Kg: number; cast2Kg: number }> = {};
  const dailyRibbonMap: Record<string, number> = {};

  let cast1TotalKg = 0;
  let cast2TotalKg = 0;
  let extrusionTotalKg = 0;
  let eremaTotalKg = 0;

  let ecoAKg = 0;
  let ecoBPKg = 0;
  let ecoBMKg = 0;
  let borraKg = 0;

  // Classificação oficial binária de turno (DIURNO vs NOTURNO exclusivamente),
  // cobrindo variações de texto, turnos numerados, horários de paradas e vínculo de operador.
  const annualShiftLookupCtx = buildAnnualOperatorShiftHints(
    [...yearProd, ...yearRibbon],
    employees,
    availableShifts
  );

  let extDiurnoKg = 0;
  let extNoturnoKg = 0;
  let extDiurnoShifts = 0;
  let extNoturnoShifts = 0;

  let ribDiurnoM2 = 0;
  let ribNoturnoM2 = 0;
  let ribDiurnoShifts = 0;
  let ribNoturnoShifts = 0;

  // Mapas de operadores (Extrusão Cast 1/2, Erema, Corte de Fita)
  const extOpMap: Record<string, { totalKg: number; count: number; machineCount: Record<string, number> }> = {};
  const eremaOpMap: Record<string, { totalKg: number; count: number; machineCount: Record<string, number> }> = {};
  const ribbonOpMap: Record<string, { totalM2: number; count: number; machineCount: Record<string, number> }> = {};

  yearProd.forEach((e) => {
    trackDate(e.date);
    const monthIdx = parseInt(e.date.slice(5, 7), 10) - 1;
    if (monthIdx < 0 || monthIdx > 11) return;

    const net = Number(e.netWeight || 0);
    const mNorm = normalizeProdMachine(e.machine);
    const isErema = mNorm === 'Erema' || (e.machine || '').toLowerCase().includes('erema');

    if (isErema) {
      eremaTotalKg += net;
      monthly[monthIdx].eremaKg += net;
      if (net > 0) activeDaysEremaSet.add(e.date.slice(0, 10));
    } else {
      extrusionTotalKg += net;
      monthly[monthIdx].extrusaoKg += net;
      if (mNorm === 'Cast 1') {
        cast1TotalKg += net;
        monthly[monthIdx].cast1Kg += net;
      } else if (mNorm === 'Cast 2') {
        cast2TotalKg += net;
        monthly[monthIdx].cast2Kg += net;
      }
      if (net > 0) {
        const shiftPeriod = classifyAnnualShiftBinary(e, annualShiftLookupCtx);
        if (shiftPeriod === 'NOTURNO') {
          extNoturnoKg += net;
          extNoturnoShifts += 1;
        } else {
          extDiurnoKg += net;
          extDiurnoShifts += 1;
        }
        const dKey = e.date.slice(0, 10);
        activeDaysExtSet.add(dKey);
        if (!dailyExtrusionMap[dKey]) {
          dailyExtrusionMap[dKey] = { totalKg: 0, cast1Kg: 0, cast2Kg: 0 };
        }
        dailyExtrusionMap[dKey].totalKg += net;
        if (mNorm === 'Cast 1') dailyExtrusionMap[dKey].cast1Kg += net;
        if (mNorm === 'Cast 2') dailyExtrusionMap[dKey].cast2Kg += net;
      }
    }

    ecoAKg += Number(e.ecoA || 0);
    ecoBPKg += Number(e.ecoBP || 0);
    ecoBMKg += Number(e.ecoBM || 0);
    borraKg += Number(e.borraTotal || 0);

    if (e.operator && e.operator.trim() && net > 0) {
      const opName = e.operator.trim();
      const targetMap = isErema ? eremaOpMap : extOpMap;
      if (!targetMap[opName]) {
        targetMap[opName] = { totalKg: 0, count: 0, machineCount: {} };
      }
      const hasUnperformedCleaning =
        (e as any).bonusOccurrence?.type === 'parada_limpeza_nao_realizada' ||
        (e as any).bonusOccurrenceType === 'parada_limpeza_nao_realizada' ||
        (e as any).infractionType?.includes('Parada de Limpeza Não Realizada');
      const rankingNet = hasUnperformedCleaning ? net * 0.5 : net;
      targetMap[opName].totalKg += rankingNet;
      targetMap[opName].count += 1;
      const mLabel = mNorm || (isErema ? 'Erema' : 'Extrusão');
      targetMap[opName].machineCount[mLabel] = (targetMap[opName].machineCount[mLabel] || 0) + 1;
    }
  });

  // Corte de Fita 2026
  let ribbonTotalM2 = 0;
  let ghezziTotalM2 = 0;
  let lintechTotalM2 = 0;
  let wultecTotalM2 = 0;
  let ribbonRejectedM2 = 0;
  let ribbonWasteKg = 0;
  let ribbonJumboM2 = 0;
  let ribbonTotalRolls = 0;

  yearRibbon.forEach((r) => {
    trackDate(r.date);
    const monthIdx = parseInt(r.date.slice(5, 7), 10) - 1;
    if (monthIdx < 0 || monthIdx > 11) return;

    const prod = Number(r.producedM2 || 0);
    const rej = Number(r.rejectedM2 || 0);
    const waste = Number(r.wasteWeight || 0);
    const jumbo = Number(r.jumboM2 || 0);
    const rolls = getRibbonRollsCount(r);
    const mNorm = normalizeRibbonMachine(r.machine);

    ribbonTotalM2 += prod;
    ribbonRejectedM2 += rej;
    ribbonWasteKg += waste;
    ribbonJumboM2 += jumbo;
    ribbonTotalRolls += rolls;
    monthly[monthIdx].fitaTotalM2 += prod;

    if (mNorm === 'Ghezzi') {
      ghezziTotalM2 += prod;
      monthly[monthIdx].ghezziM2 += prod;
    } else if (mNorm === 'Lintech') {
      lintechTotalM2 += prod;
      monthly[monthIdx].lintechM2 += prod;
    } else if (mNorm === 'Wultec') {
      wultecTotalM2 += prod;
      monthly[monthIdx].wultecM2 += prod;
    }

    if (prod > 0) {
      const shiftPeriod = classifyAnnualShiftBinary(r, annualShiftLookupCtx);
      if (shiftPeriod === 'NOTURNO') {
        ribNoturnoM2 += prod;
        ribNoturnoShifts += 1;
      } else {
        ribDiurnoM2 += prod;
        ribDiurnoShifts += 1;
      }
      const dKey = r.date.slice(0, 10);
      activeDaysRibbonSet.add(dKey);
      dailyRibbonMap[dKey] = (dailyRibbonMap[dKey] || 0) + prod;
    }

    if (r.operator && r.operator.trim() && prod > 0) {
      const opName = r.operator.trim();
      if (!ribbonOpMap[opName]) {
        ribbonOpMap[opName] = { totalM2: 0, count: 0, machineCount: {} };
      }
      ribbonOpMap[opName].totalM2 += prod;
      ribbonOpMap[opName].count += 1;
      const mLabel = mNorm || r.machine || 'Corte de Fita';
      ribbonOpMap[opName].machineCount[mLabel] = (ribbonOpMap[opName].machineCount[mLabel] || 0) + 1;
    }
  });

  // Consolida séries mensais e metas anuais (ponderadas pelos meses com produção ativa)
  let extrusionAnnualGoalKg = 0;
  let eremaAnnualGoalKg = 0;
  let ribbonAnnualGoalM2 = 0;
  let ghezziAnnualGoalM2 = 0;
  let lintechAnnualGoalM2 = 0;
  let wultecAnnualGoalM2 = 0;

  let activeMonthsExtrusion = 0;
  let activeMonthsErema = 0;
  let activeMonthsRibbon = 0;
  let activeMonthsGhezzi = 0;
  let activeMonthsLintech = 0;
  let activeMonthsWultec = 0;

  monthly.forEach((m) => {
    m.cast1T = Number((m.cast1Kg / 1000).toFixed(1));
    m.cast2T = Number((m.cast2Kg / 1000).toFixed(1));
    m.eremaT = Number((m.eremaKg / 1000).toFixed(1));
    m.extrusaoT = Number((m.extrusaoKg / 1000).toFixed(1));
    m.fitaTotalKm2 = Number((m.fitaTotalM2 / 1000).toFixed(1));

    m.extrusaoGoalPct = m.extrusaoGoalKg > 0 ? (m.extrusaoKg / m.extrusaoGoalKg) * 100 : 0;
    m.eremaGoalPct = m.eremaGoalKg > 0 ? (m.eremaKg / m.eremaGoalKg) * 100 : 0;
    m.fitaGoalPct = m.fitaGoalM2 > 0 ? (m.fitaTotalM2 / m.fitaGoalM2) * 100 : 0;

    if (m.extrusaoKg > 0) {
      activeMonthsExtrusion += 1;
      extrusionAnnualGoalKg += m.extrusaoGoalKg;
    }
    if (m.eremaKg > 0) {
      activeMonthsErema += 1;
      eremaAnnualGoalKg += m.eremaGoalKg;
    }
    if (m.fitaTotalM2 > 0) {
      activeMonthsRibbon += 1;
      ribbonAnnualGoalM2 += m.fitaGoalM2;
    }
    if (m.ghezziM2 > 0) {
      activeMonthsGhezzi += 1;
      ghezziAnnualGoalM2 += getRibbonMachineGoal(ribbonGoals, m.monthKey, 'ghezzi');
    }
    if (m.lintechM2 > 0) {
      activeMonthsLintech += 1;
      lintechAnnualGoalM2 += getRibbonMachineGoal(ribbonGoals, m.monthKey, 'lintech');
    }
    if (m.wultecM2 > 0) {
      activeMonthsWultec += 1;
      wultecAnnualGoalM2 += getRibbonMachineGoal(ribbonGoals, m.monthKey, 'wultec');
    }
  });

  // Melhor e pior mês (somente meses com produção > 0)
  const activeExtMonths = monthly.filter((m) => m.extrusaoKg > 0);
  const sortedExtMonths = [...activeExtMonths].sort((a, b) => b.extrusaoKg - a.extrusaoKg);
  const bestMonthExtrusion = sortedExtMonths[0]
    ? { label: sortedExtMonths[0].label, monthKey: sortedExtMonths[0].monthKey, totalKg: sortedExtMonths[0].extrusaoKg }
    : null;
  const worstMonthExtrusion = sortedExtMonths.length > 0
    ? {
        label: sortedExtMonths[sortedExtMonths.length - 1].label,
        monthKey: sortedExtMonths[sortedExtMonths.length - 1].monthKey,
        totalKg: sortedExtMonths[sortedExtMonths.length - 1].extrusaoKg,
      }
    : null;

  const activeRibMonths = monthly.filter((m) => m.fitaTotalM2 > 0);
  const sortedRibMonths = [...activeRibMonths].sort((a, b) => b.fitaTotalM2 - a.fitaTotalM2);
  const bestMonthRibbon = sortedRibMonths[0]
    ? { label: sortedRibMonths[0].label, monthKey: sortedRibMonths[0].monthKey, totalM2: sortedRibMonths[0].fitaTotalM2 }
    : null;
  const worstMonthRibbon = sortedRibMonths.length > 0
    ? {
        label: sortedRibMonths[sortedRibMonths.length - 1].label,
        monthKey: sortedRibMonths[sortedRibMonths.length - 1].monthKey,
        totalM2: sortedRibMonths[sortedRibMonths.length - 1].fitaTotalM2,
      }
    : null;

  // Recordes em 1 dia
  let recordDayExtrusion: Annual2026Dataset['recordDayExtrusion'] = null;
  Object.entries(dailyExtrusionMap).forEach(([date, d]) => {
    if (!recordDayExtrusion || d.totalKg > recordDayExtrusion.totalKg) {
      recordDayExtrusion = {
        date,
        dateBR: formatDateBR(date),
        totalKg: d.totalKg,
        cast1Kg: d.cast1Kg,
        cast2Kg: d.cast2Kg,
      };
    }
  });

  let recordDayRibbon: Annual2026Dataset['recordDayRibbon'] = null;
  Object.entries(dailyRibbonMap).forEach(([date, totalM2]) => {
    if (!recordDayRibbon || totalM2 > recordDayRibbon.totalM2) {
      recordDayRibbon = {
        date,
        dateBR: formatDateBR(date),
        totalM2,
      };
    }
  });

  // Percentuais de meta atingida no ano
  const extrusionGoalPct = extrusionAnnualGoalKg > 0 ? (extrusionTotalKg / extrusionAnnualGoalKg) * 100 : 0;
  const eremaGoalPct = eremaAnnualGoalKg > 0 ? (eremaTotalKg / eremaAnnualGoalKg) * 100 : 0;
  const ribbonGoalPct = ribbonAnnualGoalM2 > 0 ? (ribbonTotalM2 / ribbonAnnualGoalM2) * 100 : 0;

  const activeSectorPcts = [
    activeMonthsExtrusion > 0 ? extrusionGoalPct : null,
    activeMonthsErema > 0 ? eremaGoalPct : null,
    activeMonthsRibbon > 0 ? ribbonGoalPct : null,
  ].filter((v): v is number => v !== null);
  const overallPlantGoalPct =
    activeSectorPcts.length > 0
      ? activeSectorPcts.reduce((acc, v) => acc + v, 0) / activeSectorPcts.length
      : 0;

  const totalKgPlanta = cast1TotalKg + cast2TotalKg + eremaTotalKg;
  const totalM2Planta = ghezziTotalM2 + lintechTotalM2 + wultecTotalM2;

  const cast1ShareOfExt = extrusionTotalKg > 0 ? Math.round((cast1TotalKg / extrusionTotalKg) * 100) : 0;
  const cast2ShareOfExt = extrusionTotalKg > 0 ? Math.round((cast2TotalKg / extrusionTotalKg) * 100) : 0;
  const fmtTShort = (kg: number) =>
    (kg / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const machineSummaries: AnnualMachineSummary[] = [
    {
      id: 'Extrusão',
      label: 'Extrusão (Cast 01 + Cast 02)',
      sector: 'Extrusão',
      unit: 'kg',
      totalValue: extrusionTotalKg,
      annualGoal: extrusionAnnualGoalKg,
      goalAttainmentPct: extrusionGoalPct,
      sectorSharePct: totalKgPlanta > 0 ? (extrusionTotalKg / totalKgPlanta) * 100 : 0,
      activeMonths: activeMonthsExtrusion,
      avgMonthly: activeMonthsExtrusion > 0 ? extrusionTotalKg / activeMonthsExtrusion : 0,
      color: '#005A7D',
      subBreakdown: `Cast 01: ${fmtTShort(cast1TotalKg)} T (${cast1ShareOfExt}%) · Cast 02: ${fmtTShort(cast2TotalKg)} T (${cast2ShareOfExt}%)`,
    },
    {
      id: 'Erema',
      label: 'Erema',
      sector: 'Reciclagem',
      unit: 'kg',
      totalValue: eremaTotalKg,
      annualGoal: eremaAnnualGoalKg,
      goalAttainmentPct: eremaAnnualGoalKg > 0 ? (eremaTotalKg / eremaAnnualGoalKg) * 100 : 0,
      sectorSharePct: totalKgPlanta > 0 ? (eremaTotalKg / totalKgPlanta) * 100 : 0,
      activeMonths: activeMonthsErema,
      avgMonthly: activeMonthsErema > 0 ? eremaTotalKg / activeMonthsErema : 0,
      color: '#0D9488',
    },
    {
      id: 'Ghezzi',
      label: 'Ghezzi',
      sector: 'Corte de Fita',
      unit: 'm²',
      totalValue: ghezziTotalM2,
      annualGoal: ghezziAnnualGoalM2,
      goalAttainmentPct: ghezziAnnualGoalM2 > 0 ? (ghezziTotalM2 / ghezziAnnualGoalM2) * 100 : 0,
      sectorSharePct: totalM2Planta > 0 ? (ghezziTotalM2 / totalM2Planta) * 100 : 0,
      activeMonths: activeMonthsGhezzi,
      avgMonthly: activeMonthsGhezzi > 0 ? ghezziTotalM2 / activeMonthsGhezzi : 0,
      color: '#003E58',
    },
    {
      id: 'Lintech',
      label: 'Lintech',
      sector: 'Corte de Fita',
      unit: 'm²',
      totalValue: lintechTotalM2,
      annualGoal: lintechAnnualGoalM2,
      goalAttainmentPct: lintechAnnualGoalM2 > 0 ? (lintechTotalM2 / lintechAnnualGoalM2) * 100 : 0,
      sectorSharePct: totalM2Planta > 0 ? (lintechTotalM2 / totalM2Planta) * 100 : 0,
      activeMonths: activeMonthsLintech,
      avgMonthly: activeMonthsLintech > 0 ? lintechTotalM2 / activeMonthsLintech : 0,
      color: '#65A30D',
    },
    {
      id: 'Wultec',
      label: 'Wultec',
      sector: 'Corte de Fita',
      unit: 'm²',
      totalValue: wultecTotalM2,
      annualGoal: wultecAnnualGoalM2,
      goalAttainmentPct: wultecAnnualGoalM2 > 0 ? (wultecTotalM2 / wultecAnnualGoalM2) * 100 : 0,
      sectorSharePct: totalM2Planta > 0 ? (wultecTotalM2 / totalM2Planta) * 100 : 0,
      activeMonths: activeMonthsWultec,
      avgMonthly: activeMonthsWultec > 0 ? wultecTotalM2 / activeMonthsWultec : 0,
      color: '#D97706',
    },
  ];

  // Paradas de máquina nos 12 meses de 2026 usando o mesmo extrator oficial do sistema
  const all2026Occurrences: PlantStopOccurrence[] = [];
  for (let m = 1; m <= 12; m++) {
    const ym = `${YEAR_STR}-${String(m).padStart(2, '0')}`;
    const { occurrences } = extractMonthStopOccurrences(yearProd, yearRibbon, ym, availableShifts);
    for (let i = 0; i < occurrences.length; i++) {
      all2026Occurrences.push(occurrences[i]);
    }
  }

  let totalStoppedMinutes = 0;
  let manutMinutes = 0;
  let processoMinutes = 0;
  let outrosMinutes = 0;

  const machineDowntimeMap: Record<PlantMachineId, { manutMin: number; procMin: number; outrosMin: number; count: number }> = {
    'Cast 1': { manutMin: 0, procMin: 0, outrosMin: 0, count: 0 },
    'Cast 2': { manutMin: 0, procMin: 0, outrosMin: 0, count: 0 },
    Erema: { manutMin: 0, procMin: 0, outrosMin: 0, count: 0 },
    Ghezzi: { manutMin: 0, procMin: 0, outrosMin: 0, count: 0 },
    Lintech: { manutMin: 0, procMin: 0, outrosMin: 0, count: 0 },
    Wultec: { manutMin: 0, procMin: 0, outrosMin: 0, count: 0 },
  };

  const reasonGroups: Record<
    string,
    {
      display: string;
      category: 'Manutenção' | 'Processo' | 'Outros';
      minutes: number;
      count: number;
      machineMin: Record<string, number>;
    }
  > = {};

  const machineReasonGroups: Record<
    PlantMachineId,
    Record<
      string,
      {
        display: string;
        category: 'Manutenção' | 'Processo' | 'Outros';
        minutes: number;
        count: number;
      }
    >
  > = {
    'Cast 1': {},
    'Cast 2': {},
    Erema: {},
    Ghezzi: {},
    Lintech: {},
    Wultec: {},
  };

  all2026Occurrences.forEach((occ) => {
    const mins = Math.max(0, Number(occ.minutes || 0));
    if (mins <= 0) return;

    totalStoppedMinutes += mins;
    if (occ.category === 'Manutenção') manutMinutes += mins;
    else if (occ.category === 'Processo') processoMinutes += mins;
    else outrosMinutes += mins;

    const mBucket = machineDowntimeMap[occ.machine];
    if (mBucket) {
      if (occ.category === 'Manutenção') mBucket.manutMin += mins;
      else if (occ.category === 'Processo') mBucket.procMin += mins;
      else mBucket.outrosMin += mins;
      mBucket.count += 1;
    }

    const { key, display } = consolidateDowntimeReason(occ.reason, occ.category);
    if (!reasonGroups[key]) {
      reasonGroups[key] = {
        display,
        category: occ.category,
        minutes: 0,
        count: 0,
        machineMin: {},
      };
    }
    reasonGroups[key].minutes += mins;
    reasonGroups[key].count += 1;
    reasonGroups[key].machineMin[occ.machine] = (reasonGroups[key].machineMin[occ.machine] || 0) + mins;

    const mReasons = machineReasonGroups[occ.machine];
    if (mReasons) {
      if (!mReasons[key]) {
        mReasons[key] = {
          display,
          category: occ.category,
          minutes: 0,
          count: 0,
        };
      }
      mReasons[key].minutes += mins;
      mReasons[key].count += 1;
    }
  });

  const downtimeByMachine: AnnualDowntimeMachineRow[] = PLANT_MACHINE_SPECS.map((spec) => {
    const b = machineDowntimeMap[spec.id];
    const totalMin = b.manutMin + b.procMin + b.outrosMin;
    return {
      machine: spec.id,
      label: spec.id === 'Cast 1' ? 'Cast 01' : spec.id === 'Cast 2' ? 'Cast 02' : spec.id,
      sector: spec.sector,
      manutHours: Number((b.manutMin / 60).toFixed(1)),
      processoHours: Number((b.procMin / 60).toFixed(1)),
      outrosHours: Number((b.outrosMin / 60).toFixed(1)),
      totalHours: Number((totalMin / 60).toFixed(1)),
      totalMinutes: totalMin,
      eventsCount: b.count,
    };
  });

  const downtimeReasonsByMachine: AnnualMachineDowntimeReasons[] = PLANT_MACHINE_SPECS.map((spec) => {
    const b = machineDowntimeMap[spec.id];
    const totalMin = b.manutMin + b.procMin + b.outrosMin;
    const machineLabel = spec.id === 'Cast 1' ? 'Cast 01' : spec.id === 'Cast 2' ? 'Cast 02' : spec.id;
    const reasons: AnnualDowntimeReasonRow[] = Object.values(machineReasonGroups[spec.id] || {})
      .sort((a, bRow) => bRow.minutes - a.minutes || bRow.count - a.count)
      .slice(0, 6)
      .map((g, idx) => ({
        rank: idx + 1,
        reason: g.display,
        shortReason: g.display,
        category: g.category,
        hours: Number((g.minutes / 60).toFixed(1)),
        minutes: g.minutes,
        count: g.count,
        sharePct: totalMin > 0 ? Number(((g.minutes / totalMin) * 100).toFixed(1)) : 0,
        topMachine: machineLabel,
      }));
    return {
      machine: spec.id,
      label: machineLabel,
      sector: spec.sector,
      totalHours: Number((totalMin / 60).toFixed(1)),
      totalMinutes: totalMin,
      eventsCount: b.count,
      reasons,
    };
  });

  const topDowntimeReasons: AnnualDowntimeReasonRow[] = Object.values(reasonGroups)
    .sort((a, b) => b.minutes - a.minutes || b.count - a.count)
    .slice(0, 7)
    .map((g, idx) => {
      let topMachine = '—';
      let maxM = -1;
      Object.entries(g.machineMin).forEach(([m, v]) => {
        if (v > maxM) {
          maxM = v;
          topMachine = m === 'Cast 1' ? 'Cast 01' : m === 'Cast 2' ? 'Cast 02' : m;
        }
      });
      return {
        rank: idx + 1,
        reason: g.display,
        shortReason: g.display.length > 22 ? `${g.display.slice(0, 20)}…` : g.display,
        category: g.category,
        hours: Number((g.minutes / 60).toFixed(1)),
        minutes: g.minutes,
        count: g.count,
        sharePct: totalStoppedMinutes > 0 ? Number(((g.minutes / totalStoppedMinutes) * 100).toFixed(1)) : 0,
        topMachine,
      };
    });

  // Perdas (Eco A, Eco B, Borra, Não Conforme)
  const ecoBTotalKg = ecoBPKg + ecoBMKg;
  const totalLossKg = ecoBTotalKg + borraKg;
  const totalGrossExt = extrusionTotalKg + totalLossKg;
  const extrusionLossPct = totalGrossExt > 0 ? (totalLossKg / totalGrossExt) * 100 : 0;
  const extrusionYieldPct = totalGrossExt > 0 ? 100 - extrusionLossPct : 0;
  const totalGrossWithEcoA = extrusionTotalKg + ecoAKg + totalLossKg;
  const ecoAPct = totalGrossWithEcoA > 0 ? (ecoAKg / totalGrossWithEcoA) * 100 : 0;
  const ribbonRejectPct =
    ribbonTotalM2 + ribbonRejectedM2 > 0
      ? (ribbonRejectedM2 / (ribbonTotalM2 + ribbonRejectedM2)) * 100
      : 0;

  // Ranking anual de operadores (com penalidades do ano 2026 aplicadas quando existirem)
  const pickPrimaryMachine = (mc: Record<string, number>, fallback: string): string => {
    let best = fallback;
    let maxC = -1;
    Object.entries(mc).forEach(([m, c]) => {
      if (c > maxC) {
        maxC = c;
        best = m === 'Cast 1' ? 'Cast 01' : m === 'Cast 2' ? 'Cast 02' : m;
      }
    });
    return best;
  };

  // Operadores desligados ocultados exclusivamente da exibição no Ranking Anual 2026 da Gestão à Vista
  // (nenhum lançamento ou total de produção do sistema é alterado)
  const normalizeOperatorKey = (raw: string): string =>
    (raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const EXCLUDED_ANNUAL_RANKING_OPERATORS = new Set<string>([
    'edilson da silva bentes',
  ]);

  const isExcludedFromAnnualRanking = (name: string): boolean =>
    EXCLUDED_ANNUAL_RANKING_OPERATORS.has(normalizeOperatorKey(name));

  const buildKgOperatorRanking = (
    source: Record<string, { totalKg: number; count: number; machineCount: Record<string, number> }>,
    fallbackMachine: string,
    limit: number
  ): AnnualOperatorRankRow[] => {
    const raw = Object.entries(source)
      .filter(([name]) => !isExcludedFromAnnualRanking(name))
      .map(([name, d]) => {
        const yearPenalties = (operatorPenalties || []).filter((p) => {
          if (!p || !p.operator) return false;
          const sameName = p.operator.trim().toLowerCase() === name.trim().toLowerCase();
          const sameYear = p.date ? p.date.startsWith(YEAR_STR) : true;
          return sameName && sameYear;
        });
        let kgDed = 0;
        let pctDed = 0;
        let disqualified = false;
        yearPenalties.forEach((p) => {
          if (p.penaltyType === 'deduction_kg') kgDed += Number(p.deductionValue || 0);
          else if (p.penaltyType === 'deduction_percent') pctDed += Number(p.deductionValue || 0);
          else if (p.penaltyType === 'disqualify') disqualified = true;
        });
        let adj = Math.max(0, d.totalKg - kgDed);
        if (pctDed > 0) adj = Math.max(0, adj * (1 - Math.min(100, pctDed) / 100));
        return {
          name,
          machine: pickPrimaryMachine(d.machineCount, fallbackMachine),
          totalValue: disqualified ? 0 : adj,
          shiftsCount: d.count,
        };
      })
      .filter((o) => o.totalValue > 0)
      .sort((a, b) => b.totalValue - a.totalValue);

    const sectorSum = raw.reduce((acc, o) => acc + o.totalValue, 0);
    return raw.slice(0, limit).map((o, idx) => ({
      rank: idx + 1,
      name: o.name,
      machine: o.machine,
      totalValue: o.totalValue,
      unit: 'kg',
      shiftsCount: o.shiftsCount,
      sharePct: sectorSum > 0 ? Number(((o.totalValue / sectorSum) * 100).toFixed(1)) : 0,
    }));
  };

  const topExtrusionOperators = buildKgOperatorRanking(extOpMap, 'Extrusão', 6);
  const topEremaOperators = buildKgOperatorRanking(eremaOpMap, 'Erema', 3);

  const rawRibbonOps = Object.entries(ribbonOpMap)
    .filter(([name]) => !isExcludedFromAnnualRanking(name))
    .map(([name, d]) => ({
      name,
      machine: pickPrimaryMachine(d.machineCount, 'Corte de Fita'),
      totalValue: d.totalM2,
      shiftsCount: d.count,
    }))
    .filter((o) => o.totalValue > 0)
    .sort((a, b) => b.totalValue - a.totalValue);
  const ribbonOpSum = rawRibbonOps.reduce((acc, o) => acc + o.totalValue, 0);
  const topRibbonOperators: AnnualOperatorRankRow[] = rawRibbonOps.slice(0, 4).map((o, idx) => ({
    rank: idx + 1,
    name: o.name,
    machine: o.machine,
    totalValue: o.totalValue,
    unit: 'm²',
    shiftsCount: o.shiftsCount,
    sharePct: ribbonOpSum > 0 ? Number(((o.totalValue / ribbonOpSum) * 100).toFixed(1)) : 0,
  }));

  return {
    year: 2026,
    hasData: yearProd.length > 0 || yearRibbon.length > 0,
    firstDateBR: formatDateBR(minDate),
    lastDateBR: formatDateBR(maxDate),
    activeMonthsExtrusion,
    activeMonthsErema,
    activeMonthsRibbon,
    activeDaysExtrusion: activeDaysExtSet.size,
    activeDaysErema: activeDaysEremaSet.size,
    activeDaysRibbon: activeDaysRibbonSet.size,
    totalProdEntries: yearProd.length,
    totalRibbonEntries: yearRibbon.length,

    extrusionTotalKg,
    cast1TotalKg,
    cast2TotalKg,
    extrusionMonthlyAvgKg: activeMonthsExtrusion > 0 ? extrusionTotalKg / activeMonthsExtrusion : 0,
    extrusionDailyAvgKg: activeDaysExtSet.size > 0 ? extrusionTotalKg / activeDaysExtSet.size : 0,

    eremaTotalKg,
    eremaMonthlyAvgKg: activeMonthsErema > 0 ? eremaTotalKg / activeMonthsErema : 0,
    eremaDailyAvgKg: activeDaysEremaSet.size > 0 ? eremaTotalKg / activeDaysEremaSet.size : 0,

    ribbonTotalM2,
    ghezziTotalM2,
    lintechTotalM2,
    wultecTotalM2,
    ribbonMonthlyAvgM2: activeMonthsRibbon > 0 ? ribbonTotalM2 / activeMonthsRibbon : 0,
    ribbonDailyAvgM2: activeDaysRibbonSet.size > 0 ? ribbonTotalM2 / activeDaysRibbonSet.size : 0,
    ribbonTotalJumbos: calcJumboUnits(ribbonJumboM2 > 0 ? ribbonJumboM2 : ribbonTotalM2),
    ribbonTotalRolls,

    monthly,

    bestMonthExtrusion,
    worstMonthExtrusion,
    bestMonthRibbon,
    worstMonthRibbon,
    recordDayExtrusion,
    recordDayRibbon,

    extrusionAnnualGoalKg,
    extrusionGoalPct,
    eremaAnnualGoalKg,
    eremaGoalPct,
    ribbonAnnualGoalM2,
    ribbonGoalPct,
    overallPlantGoalPct,
    machineSummaries,

    totalStoppedHours: Number((totalStoppedMinutes / 60).toFixed(1)),
    totalStoppedMinutes,
    totalStopEvents: all2026Occurrences.length,
    manutHours: Number((manutMinutes / 60).toFixed(1)),
    processoHours: Number((processoMinutes / 60).toFixed(1)),
    outrosHours: Number((outrosMinutes / 60).toFixed(1)),
    manutSharePct: totalStoppedMinutes > 0 ? Number(((manutMinutes / totalStoppedMinutes) * 100).toFixed(1)) : 0,
    processoSharePct: totalStoppedMinutes > 0 ? Number(((processoMinutes / totalStoppedMinutes) * 100).toFixed(1)) : 0,
    outrosSharePct: totalStoppedMinutes > 0 ? Number(((outrosMinutes / totalStoppedMinutes) * 100).toFixed(1)) : 0,
    downtimeByMachine,
    topDowntimeReasons,
    downtimeReasonsByMachine,

    ecoAKg,
    ecoBPKg,
    ecoBMKg,
    ecoBTotalKg,
    borraKg,
    totalLossKg,
    extrusionLossPct,
    extrusionYieldPct,
    ecoAPct,
    ribbonRejectedM2,
    ribbonWasteKg,
    ribbonRejectPct,

    topExtrusionOperators,
    topEremaOperators,
    topRibbonOperators,

    shiftComparison: {
      extrusion: {
        diurnoKg: extDiurnoKg,
        noturnoKg: extNoturnoKg,
        totalKg: extDiurnoKg + extNoturnoKg,
        diurnoPct:
          extDiurnoKg + extNoturnoKg > 0
            ? Number(((extDiurnoKg / (extDiurnoKg + extNoturnoKg)) * 100).toFixed(1))
            : 0,
        noturnoPct:
          extDiurnoKg + extNoturnoKg > 0
            ? Number(((extNoturnoKg / (extDiurnoKg + extNoturnoKg)) * 100).toFixed(1))
            : 0,
        diffKg: Math.abs(extDiurnoKg - extNoturnoKg),
        winner:
          extDiurnoKg + extNoturnoKg <= 0 || Math.abs(extDiurnoKg - extNoturnoKg) < 0.01
            ? 'Empate'
            : extDiurnoKg > extNoturnoKg
            ? 'Diurno'
            : 'Noturno',
        diurnoShifts: extDiurnoShifts,
        noturnoShifts: extNoturnoShifts,
      },
      ribbon: {
        diurnoM2: ribDiurnoM2,
        noturnoM2: ribNoturnoM2,
        totalM2: ribDiurnoM2 + ribNoturnoM2,
        diurnoPct:
          ribDiurnoM2 + ribNoturnoM2 > 0
            ? Number(((ribDiurnoM2 / (ribDiurnoM2 + ribNoturnoM2)) * 100).toFixed(1))
            : 0,
        noturnoPct:
          ribDiurnoM2 + ribNoturnoM2 > 0
            ? Number(((ribNoturnoM2 / (ribDiurnoM2 + ribNoturnoM2)) * 100).toFixed(1))
            : 0,
        diffM2: Math.abs(ribDiurnoM2 - ribNoturnoM2),
        winner:
          ribDiurnoM2 + ribNoturnoM2 <= 0 || Math.abs(ribDiurnoM2 - ribNoturnoM2) < 0.01
            ? 'Empate'
            : ribDiurnoM2 > ribNoturnoM2
            ? 'Diurno'
            : 'Noturno',
        diurnoShifts: ribDiurnoShifts,
        noturnoShifts: ribNoturnoShifts,
      },
    },
  };
}
