import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ProductionEntry,
  RibbonCuttingEntry,
  Employee,
  Vacation,
  StockEntry,
  OperatorPenalty,
  MaintenanceIssue,
  SystemUser,
} from '../types';
import { calcJumboUnits, formatJumboUnits, getRibbonTotalGoal } from './ribbonGoalsUtils';
import { calculateOeeMetrics } from './exportOeeReportPDF';
import { extractStopKeyword } from '../components/WeeklyProductionSummaryModal';
import {
  getRibbonEffectiveCategoryStops,
  isRibbonStopExcludedFromAbatement,
  isStopNoGoalAbatement,
} from './bonusRuleHelpers';
import { getRibbonShiftConfigForDate } from './ribbonStandardGoals';
import {
  renderGroupedBarComboChart,
  renderAreaLineTrendChart,
  renderDualDonutChart,
  renderStackedBarChart,
  renderParetoChart,
  renderOperatorScatterChart,
  renderHorizontalRankingChart,
  renderMassBalanceWaterfallChart,
  renderOeeBarsAndRadarChart,
} from './weeklyReportCharts';

export interface WeeklyCompleteReportParams {
  weekStart: string; // YYYY-MM-DD (Segunda-feira)
  weekEnd: string;   // YYYY-MM-DD (Domingo)
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  goals: Record<string, number>;
  ribbonGoals: Record<string, number>;
  eremaGoals: Record<string, number>;
  extrusionWasteLimit: number;
  extrusionWasteLimits: Record<string, number>;
  employees: Employee[];
  vacations: Vacation[];
  stockEntries: StockEntry[];
  operatorPenalties: OperatorPenalty[];
  maintenanceIssues: MaintenanceIssue[];
  loggedUser: SystemUser | null;
  systemLogo?: string | null;
  systemName?: string;
}

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAY_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const formatDateBR = (ymd: string): string => {
  if (!ymd || !ymd.includes('-')) return ymd || '-';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
};

const formatDateShort = (ymd: string): string => {
  if (!ymd || !ymd.includes('-')) return ymd || '-';
  const [, m, d] = ymd.split('-');
  return `${d}/${m}`;
};

const formatKg = (val: number | null | undefined): string => {
  const n = Number(val || 0);
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} Kg`;
};

const formatTons = (kg: number | null | undefined): string => {
  const t = Number(kg || 0) / 1000;
  return `${t.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} T`;
};

const formatM2 = (val: number | null | undefined): string => {
  const n = Number(val || 0);
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} m²`;
};

const formatHoursMin = (min: number | null | undefined): string => {
  const total = Math.round(Number(min || 0));
  if (total <= 0) return '0h 00m';
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
};

const formatPct = (val: number | null | undefined, dec = 1): string => {
  const n = Number(val || 0);
  return `${n.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec })}%`;
};

const formatDeltaPct = (curr: number, prev: number): string => {
  if (!prev || prev <= 0) return curr > 0 ? '+100,0%' : '0,0%';
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
};

function build7DaysList(weekStart: string): Array<{ date: string; dayShort: string; dayFull: string; label: string }> {
  const [y, m, d] = weekStart.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  const list: Array<{ date: string; dayShort: string; dayFull: string; label: string }> = [];
  const pad = (n: number) => String(n).padStart(2, '0');
  for (let i = 0; i < 7; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const iso = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    const wd = dt.getDay();
    list.push({
      date: iso,
      dayShort: WEEKDAY_SHORT[wd],
      dayFull: WEEKDAY_FULL[wd],
      label: `${WEEKDAY_SHORT[wd]} ${formatDateShort(iso)}`,
    });
  }
  return list;
}

function shiftDateISO(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function getJumboMicras(jumboType: string): number {
  if (!jumboType) return 40;
  const clean = jumboType.toUpperCase().replace(/\s+/g, '').trim();
  if (clean.includes('AR9')) return 45;
  if (clean.includes('AA38') || clean.includes('AA40')) return 38;
  if (clean.includes('AS50')) return 50;
  if (clean.includes('HOTMALT') || clean.includes('HOTMAILT') || clean.includes('HOTMELT')) return 38;
  return 40;
}

function calcRibbonWasteM2(weightKg: number, jumboType: string): number {
  if (!weightKg) return 0;
  const micras = getJumboMicras(jumboType) || 40;
  const gr = micras * 0.92;
  return (weightKg * 1000) / gr;
}

function getRibbonEntryWasteM2(e: RibbonCuttingEntry): number {
  if (e.jumboItems && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc, it) => {
      return acc + calcRibbonWasteM2(Number(it.wasteWeight || 0), it.jumboType || e.jumboType || '');
    }, 0);
  }
  return calcRibbonWasteM2(Number(e.wasteWeight || 0), e.jumboType || '');
}

function matchRibbonMachine(machineName: string | undefined): 'Ghezzi' | 'Lintech' | 'Wultec' {
  const m = (machineName || '').toLowerCase().trim();
  if (m.includes('lintec') || m.includes('lintech')) return 'Lintech';
  if (m.includes('wultec') || m.includes('ultech') || m.includes('ultec') || m.includes('wutec') || m.includes('utec') || m.includes('uteck')) {
    return 'Wultec';
  }
  return 'Ghezzi';
}

function parseStopItems(
  rawMotive: string | undefined,
  fallbackMin: number,
  category: 'Manutenção' | 'Processo' | 'Outros' | 'Sem Trabalho'
): Array<{ keyword: string; durationMin: number; description: string; rawText: string; noGoalAbatement: boolean }> {
  const results: Array<{ keyword: string; durationMin: number; description: string; rawText: string; noGoalAbatement: boolean }> = [];
  if (!rawMotive && fallbackMin <= 0) return results;

  const getDiffMin = (de: string, ate: string) => {
    if (!de || !ate) return 0;
    try {
      const [h1, m1] = de.split(':').map(Number);
      const [h2, m2] = ate.split(':').map(Number);
      if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
      let diff = h2 * 60 + m2 - (h1 * 60 + m1);
      if (diff < 0) diff += 1440;
      return diff;
    } catch {
      return 0;
    }
  };

  const trimmed = (rawMotive || '').trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr) && arr.length > 0) {
        arr.forEach((it: any) => {
          const de = (it.de || '').trim();
          const ate = (it.ate || '').trim();
          const mot = (it.motivo || it.keyword || '').trim();
          const exp = (it.explicacao || it.justification || it.observacao || it.descricao || '').trim();
          const mins =
            Number(it.durationMinutes || it.minutos || it.minutes || 0) ||
            (de && ate ? getDiffMin(de, ate) : 0) ||
            (fallbackMin > 0 ? Math.round(fallbackMin / arr.length) : 0);
          results.push({
            keyword: extractStopKeyword(mot, exp, category),
            durationMin: mins,
            description: exp || mot || category,
            rawText: `${mot} ${exp}`.trim(),
            noGoalAbatement: isStopNoGoalAbatement(it),
          });
        });
        return results;
      }
    } catch {}
  }

  results.push({
    keyword: extractStopKeyword(trimmed, '', category),
    durationMin: fallbackMin,
    description: trimmed || `${category} não especificada`,
    rawText: trimmed,
    noGoalAbatement: false,
  });
  return results;
}

const drawHeader = (
  doc: jsPDF,
  sectionTitle: string,
  refPeriod: string,
  systemLogo?: string | null,
  accentRgb: [number, number, number] = [37, 99, 235]
) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.rect(14, 9, pageWidth - 28, 3.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('MANUPACKAGING', 14, 19.5);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('SISTEMA DE GESTÃO E CONTROLE DE PRODUÇÃO • RELATÓRIO SEMANAL COMPLETO', 14, 24.5);

  const logoSize = 12;
  const logoX = pageWidth - 14 - logoSize;
  const logoY = 14;
  const rightTextX = logoX - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.text(sectionTitle, rightTextX, 19.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`SEMANA (SEG–DOM): ${refPeriod}`, rightTextX, 24.5, { align: 'right' });

  const logoSrc =
    systemLogo || 'https://static.wixstatic.com/media/765089_472b535780514937a09c07be49495392~mv2.png';
  if (logoSrc) {
    try {
      let fmt = 'PNG';
      if (logoSrc.includes('data:image/jpeg') || logoSrc.includes('.jpg') || logoSrc.includes('.jpeg')) fmt = 'JPEG';
      else if (logoSrc.includes('data:image/webp') || logoSrc.includes('.webp')) fmt = 'WEBP';
      doc.addImage(logoSrc, fmt, logoX, logoY, logoSize, logoSize);
    } catch {}
  }

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, 28, pageWidth - 14, 28);
};

const drawSectorBanner = (
  doc: jsPDF,
  yPos: number,
  sectorTag: string,
  sectorHeading: string,
  rgb: [number, number, number]
): number => {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  doc.roundedRect(14, yPos, pageWidth - 28, 12, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(224, 242, 254);
  doc.text(sectorTag, 18, yPos + 4.8);
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text(sectorHeading, 18, yPos + 9.6);
  return yPos + 16;
};

export const generateWeeklyCompleteReportPDF = async (
  params: WeeklyCompleteReportParams
): Promise<jsPDF> => {
  const {
    weekStart,
    weekEnd,
    productionData,
    ribbonEntries,
    goals,
    ribbonGoals,
    eremaGoals,
    extrusionWasteLimit,
    extrusionWasteLimits,
    employees,
    vacations,
    stockEntries,
    operatorPenalties,
    maintenanceIssues,
    loggedUser,
    systemLogo,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentW = pageWidth - 28;
  const nowFull = new Date().toLocaleString('pt-BR');
  const refPeriod = `${formatDateBR(weekStart)} a ${formatDateBR(weekEnd)}`;

  // Previous week (Seg a Dom anterior) for WoW comparison
  const prevWeekStart = shiftDateISO(weekStart, -7);
  const prevWeekEnd = shiftDateISO(weekEnd, -7);
  const weekDays = build7DaysList(weekStart);
  const prevWeekDays = build7DaysList(prevWeekStart);

  // Month reference for proportional weekly goals
  const weekMidMonth = weekDays[3].date.slice(0, 7); // Thursday defines ISO week's main month
  const [mYear, mNum] = weekMidMonth.split('-').map(Number);
  const daysInWeekMonth = new Date(mYear, mNum, 0).getDate();

  const monthlyExtGoal = goals[weekMidMonth] || 1200000;
  const weeklyExtGoal = (monthlyExtGoal / daysInWeekMonth) * 7;
  const dailyExtGoal = monthlyExtGoal / daysInWeekMonth;

  const monthlyEremaGoal = eremaGoals[weekMidMonth] || 100000;
  const weeklyEremaGoal = (monthlyEremaGoal / daysInWeekMonth) * 7;

  const monthlyRibGoal = getRibbonTotalGoal(ribbonGoals, weekMidMonth);
  const weeklyRibGoal = (monthlyRibGoal / daysInWeekMonth) * 7;
  // Corte de Fita opera primordialmente em dias úteis (Seg-Sex = 5 dias) ou 7 dias conforme meta mensal/22 dias úteis
  const dailyRibGoal = monthlyRibGoal / 22;

  const activeWasteLimit =
    extrusionWasteLimits[weekMidMonth] !== undefined
      ? extrusionWasteLimits[weekMidMonth]
      : extrusionWasteLimit || 8.0;

  // Filter datasets for Current Week & Previous Week
  const extWeek = productionData.filter(
    (e) => e && typeof e.date === 'string' && e.date >= weekStart && e.date <= weekEnd
  );
  const extPrev = productionData.filter(
    (e) => e && typeof e.date === 'string' && e.date >= prevWeekStart && e.date <= prevWeekEnd
  );

  const ribWeek = ribbonEntries.filter(
    (e) => e && typeof e.date === 'string' && e.date >= weekStart && e.date <= weekEnd
  );
  const ribPrev = ribbonEntries.filter(
    (e) => e && typeof e.date === 'string' && e.date >= prevWeekStart && e.date <= prevWeekEnd
  );

  // ==================== AGGREGATE EXTRUSION & EREMA ====================
  const isErema = (m: string) => (m || '').toLowerCase().includes('erema');
  const normalizeCastMachine = (m: string) => {
    const low = (m || '').toLowerCase();
    if (low.includes('erema')) return 'Erema';
    if (low.includes('2')) return 'Cast 2';
    return 'Cast 1';
  };

  interface ExtAgg {
    grossKg: number;
    taraKg: number;
    netKg: number;
    volumes: number;
    tubetes: number;
    tubetesEcoB: number;
    ecoA: number;
    ecoBP: number;
    ecoBM: number;
    borra: number;
    manutMin: number;
    procMin: number;
    outrosMin: number;
    noWorkMin: number;
    eremaNetKg: number;
    eremaBags: number;
    recycledUsedKg: number;
    kgPerHourSum: number;
    kgPerHourCount: number;
    entriesCount: number;
  }

  const initExtAgg = (): ExtAgg => ({
    grossKg: 0,
    taraKg: 0,
    netKg: 0,
    volumes: 0,
    tubetes: 0,
    tubetesEcoB: 0,
    ecoA: 0,
    ecoBP: 0,
    ecoBM: 0,
    borra: 0,
    manutMin: 0,
    procMin: 0,
    outrosMin: 0,
    noWorkMin: 0,
    eremaNetKg: 0,
    eremaBags: 0,
    recycledUsedKg: 0,
    kgPerHourSum: 0,
    kgPerHourCount: 0,
    entriesCount: 0,
  });

  const extCurrAgg = initExtAgg();
  const extPrevAgg = initExtAgg();

  const extDailyMap: Record<
    string,
    {
      cast1Kg: number;
      cast2Kg: number;
      totalCastKg: number;
      eremaKg: number;
      volumes: number;
      ecoA: number;
      ecoBP: number;
      ecoBM: number;
      borra: number;
      stopMin: number;
    }
  > = {};
  weekDays.forEach((d) => {
    extDailyMap[d.date] = {
      cast1Kg: 0,
      cast2Kg: 0,
      totalCastKg: 0,
      eremaKg: 0,
      volumes: 0,
      ecoA: 0,
      ecoBP: 0,
      ecoBM: 0,
      borra: 0,
      stopMin: 0,
    };
  });

  const extPrevDailyKg = prevWeekDays.map((d) => {
    let tot = 0;
    extPrev.forEach((e) => {
      if (e.date === d.date && !isErema(e.machine)) tot += Number(e.netWeight || 0);
    });
    return tot;
  });

  const extMachineMap: Record<
    'Cast 1' | 'Cast 2' | 'Erema',
    {
      name: string;
      gross: number;
      tara: number;
      net: number;
      volumes: number;
      tubetes: number;
      ecoA: number;
      ecoBP: number;
      ecoBM: number;
      borra: number;
      manut: number;
      proc: number;
      outros: number;
      noWork: number;
      kgPerHourSum: number;
      kgPerHourCount: number;
      bags: number;
    }
  > = {
    'Cast 1': { name: 'Cast 1', gross: 0, tara: 0, net: 0, volumes: 0, tubetes: 0, ecoA: 0, ecoBP: 0, ecoBM: 0, borra: 0, manut: 0, proc: 0, outros: 0, noWork: 0, kgPerHourSum: 0, kgPerHourCount: 0, bags: 0 },
    'Cast 2': { name: 'Cast 2', gross: 0, tara: 0, net: 0, volumes: 0, tubetes: 0, ecoA: 0, ecoBP: 0, ecoBM: 0, borra: 0, manut: 0, proc: 0, outros: 0, noWork: 0, kgPerHourSum: 0, kgPerHourCount: 0, bags: 0 },
    Erema: { name: 'Erema 1', gross: 0, tara: 0, net: 0, volumes: 0, tubetes: 0, ecoA: 0, ecoBP: 0, ecoBM: 0, borra: 0, manut: 0, proc: 0, outros: 0, noWork: 0, kgPerHourSum: 0, kgPerHourCount: 0, bags: 0 },
  };

  const extShiftMap: Record<
    string,
    { shift: string; net: number; gross: number; volumes: number; ecoA: number; ecoBP: number; ecoBM: number; borra: number; stopMin: number; entries: number }
  > = {};

  const extMaterialMap: Record<string, { material: string; volumes: number; tubetes: number; tubetesEcoB: number; count: number }> = {};

  const extOpMap: Record<
    string,
    {
      name: string;
      entries: number;
      net: number;
      volumes: number;
      ecoA: number;
      ecoBP: number;
      ecoBM: number;
      borra: number;
      stopMin: number;
      bonusOccurrences: number;
    }
  > = {};

  const eremaOpMap: Record<
    string,
    { name: string; entries: number; net: number; bags: number; ecoBP: number; ecoBM: number; borra: number; stopMin: number }
  > = {};

  const extStopParetoMap: Record<string, { label: string; category: string; minutes: number; count: number }> = {};

  const accumulateExtAgg = (list: ProductionEntry[], agg: ExtAgg, isCurrent: boolean) => {
    list.forEach((e) => {
      const mKey = normalizeCastMachine(e.machine);
      const net = Number(e.netWeight || 0);
      const gross = Number(e.grossWeight || 0);
      const tara = Number(e.tara || 0);
      const vols = Number(e.volumes || 0);
      const tubs = Number(e.tubetes || 0);
      const tubsEcoB = Number(e.tubetesEcoB || 0);
      const ecoA = Number(e.ecoA || 0);
      const ecoBP = Number(e.ecoBP || 0);
      const ecoBM = Number(e.ecoBM || 0);
      const borra = Number(e.borraTotal || 0);
      const mMin = Number(e.manutencaoMin || 0);
      const pMin = Number(e.processoMin || 0);
      let oMin = Number(e.outrosMin || 0);
      let nwMin = 0;
      if (e.isNoWorkDay) {
        nwMin = oMin > 0 ? oMin : 720;
        oMin = 0;
      }

      if (mKey === 'Erema') {
        agg.eremaNetKg += net;
        agg.eremaBags += Number(e.recycledBags || (net > 0 ? net / 1100 : 0));
      } else {
        agg.grossKg += gross;
        agg.taraKg += tara;
        agg.netKg += net;
        agg.volumes += vols;
        agg.tubetes += tubs;
        agg.tubetesEcoB += tubsEcoB;
        agg.ecoA += ecoA;
        agg.ecoBP += ecoBP;
        agg.ecoBM += ecoBM;
        agg.borra += borra;
        agg.manutMin += mMin;
        agg.procMin += pMin;
        agg.outrosMin += oMin;
        agg.noWorkMin += nwMin;
        agg.recycledUsedKg += Number(e.recycledUsed || 0);
        if (e.kgPerHour && e.kgPerHour > 0) {
          agg.kgPerHourSum += Number(e.kgPerHour);
          agg.kgPerHourCount += 1;
        }
        agg.entriesCount += 1;
      }

      if (!isCurrent) return;

      // Daily Map
      const dayBucket = extDailyMap[e.date];
      if (dayBucket) {
        if (mKey === 'Cast 1') {
          dayBucket.cast1Kg += net;
          dayBucket.totalCastKg += net;
        } else if (mKey === 'Cast 2') {
          dayBucket.cast2Kg += net;
          dayBucket.totalCastKg += net;
        } else {
          dayBucket.eremaKg += net;
        }
        if (mKey !== 'Erema') {
          dayBucket.volumes += vols;
          dayBucket.ecoA += ecoA;
          dayBucket.ecoBP += ecoBP;
          dayBucket.ecoBM += ecoBM;
          dayBucket.borra += borra;
          dayBucket.stopMin += mMin + pMin + oMin + nwMin;
        }
      }

      // Machine Map
      const mm = extMachineMap[mKey];
      mm.gross += gross;
      mm.tara += tara;
      mm.net += net;
      mm.volumes += vols;
      mm.tubetes += tubs;
      mm.ecoA += ecoA;
      mm.ecoBP += ecoBP;
      mm.ecoBM += ecoBM;
      mm.borra += borra;
      mm.manut += mMin;
      mm.proc += pMin;
      mm.outros += oMin;
      mm.noWork += nwMin;
      if (mKey === 'Erema') {
        mm.bags += Number(e.recycledBags || (net > 0 ? net / 1100 : 0));
      }
      if (e.kgPerHour && e.kgPerHour > 0) {
        mm.kgPerHourSum += Number(e.kgPerHour);
        mm.kgPerHourCount += 1;
      }

      // Shift Map (Extrusion Cast 1 & 2)
      if (mKey !== 'Erema') {
        const sKey = (e.shift || 'Não Informado').trim();
        if (!extShiftMap[sKey]) {
          extShiftMap[sKey] = { shift: sKey, net: 0, gross: 0, volumes: 0, ecoA: 0, ecoBP: 0, ecoBM: 0, borra: 0, stopMin: 0, entries: 0 };
        }
        const sh = extShiftMap[sKey];
        sh.net += net;
        sh.gross += gross;
        sh.volumes += vols;
        sh.ecoA += ecoA;
        sh.ecoBP += ecoBP;
        sh.ecoBM += ecoBM;
        sh.borra += borra;
        sh.stopMin += mMin + pMin + oMin + nwMin;
        sh.entries += 1;

        // Material Map
        if (e.materials && e.materials.length > 0) {
          e.materials.forEach((mat) => {
            const mt = (mat.materialType || 'Outros').trim();
            if (!extMaterialMap[mt]) extMaterialMap[mt] = { material: mt, volumes: 0, tubetes: 0, tubetesEcoB: 0, count: 0 };
            extMaterialMap[mt].volumes += Number(mat.volumes || 0);
            extMaterialMap[mt].tubetes += Number(mat.tubetes || 0);
            extMaterialMap[mt].tubetesEcoB += Number(mat.tubetesEcoB || 0);
            extMaterialMap[mt].count += 1;
          });
        } else if (e.materialType) {
          const mt = e.materialType.trim();
          if (!extMaterialMap[mt]) extMaterialMap[mt] = { material: mt, volumes: 0, tubetes: 0, tubetesEcoB: 0, count: 0 };
          extMaterialMap[mt].volumes += vols;
          extMaterialMap[mt].tubetes += tubs;
          extMaterialMap[mt].tubetesEcoB += tubsEcoB;
          extMaterialMap[mt].count += 1;
        }
      }

      // Operator Map
      const opName = (e.operator || 'Sem Operador').trim().toUpperCase();
      if (opName && !opName.includes('SEM TRABALHO')) {
        if (mKey === 'Erema') {
          if (!eremaOpMap[opName]) {
            eremaOpMap[opName] = { name: opName, entries: 0, net: 0, bags: 0, ecoBP: 0, ecoBM: 0, borra: 0, stopMin: 0 };
          }
          eremaOpMap[opName].entries += 1;
          eremaOpMap[opName].net += net;
          eremaOpMap[opName].bags += Number(e.recycledBags || (net > 0 ? net / 1100 : 0));
          eremaOpMap[opName].ecoBP += ecoBP;
          eremaOpMap[opName].ecoBM += ecoBM;
          eremaOpMap[opName].borra += borra;
          eremaOpMap[opName].stopMin += mMin + pMin + oMin + nwMin;
        } else {
          if (!extOpMap[opName]) {
            extOpMap[opName] = { name: opName, entries: 0, net: 0, volumes: 0, ecoA: 0, ecoBP: 0, ecoBM: 0, borra: 0, stopMin: 0, bonusOccurrences: 0 };
          }
          extOpMap[opName].entries += 1;
          extOpMap[opName].net += net;
          extOpMap[opName].volumes += vols;
          extOpMap[opName].ecoA += ecoA;
          extOpMap[opName].ecoBP += ecoBP;
          extOpMap[opName].ecoBM += ecoBM;
          extOpMap[opName].borra += borra;
          extOpMap[opName].stopMin += mMin + pMin + oMin + nwMin;
          if (e.bonusOccurrence?.enabled || e.hasPenalty) extOpMap[opName].bonusOccurrences += 1;
        }
      }

      // Stop Pareto
      if (e.isNoWorkDay) {
        const kw = extractStopKeyword(e.noWorkReason || '', '', 'Sem Trabalho');
        const pk = `Sem Trabalho|${kw}`;
        if (!extStopParetoMap[pk]) extStopParetoMap[pk] = { label: kw, category: 'Sem Trabalho', minutes: 0, count: 0 };
        extStopParetoMap[pk].minutes += nwMin;
        extStopParetoMap[pk].count += 1;
      } else {
        parseStopItems(e.manutencaoMotivo, mMin, 'Manutenção').forEach((sp) => {
          const pk = `Manutenção|${sp.keyword}`;
          if (!extStopParetoMap[pk]) extStopParetoMap[pk] = { label: sp.keyword, category: 'Manutenção', minutes: 0, count: 0 };
          extStopParetoMap[pk].minutes += sp.durationMin;
          extStopParetoMap[pk].count += 1;
        });
        parseStopItems(e.processoMotivo, pMin, 'Processo').forEach((sp) => {
          const pk = `Processo|${sp.keyword}`;
          if (!extStopParetoMap[pk]) extStopParetoMap[pk] = { label: sp.keyword, category: 'Processo', minutes: 0, count: 0 };
          extStopParetoMap[pk].minutes += sp.durationMin;
          extStopParetoMap[pk].count += 1;
        });
        parseStopItems(e.outrosMotivo, oMin, 'Outros').forEach((sp) => {
          const pk = `Outros|${sp.keyword}`;
          if (!extStopParetoMap[pk]) extStopParetoMap[pk] = { label: sp.keyword, category: 'Outros', minutes: 0, count: 0 };
          extStopParetoMap[pk].minutes += sp.durationMin;
          extStopParetoMap[pk].count += 1;
        });
      }
    });
  };

  accumulateExtAgg(extWeek, extCurrAgg, true);
  accumulateExtAgg(extPrev, extPrevAgg, false);

  const extCurrTotalRefuse = extCurrAgg.ecoBP + extCurrAgg.ecoBM + extCurrAgg.borra;
  const extCurrTotalLossInclEcoA = extCurrTotalRefuse + extCurrAgg.ecoA;
  const extCurrLossPct =
    extCurrAgg.netKg + extCurrTotalRefuse > 0
      ? (extCurrTotalRefuse / (extCurrAgg.netKg + extCurrTotalRefuse)) * 100
      : 0;
  const extCurrStopsTotalMin = extCurrAgg.manutMin + extCurrAgg.procMin + extCurrAgg.outrosMin + extCurrAgg.noWorkMin;
  const extWeekPlannedMin = 2 * 7 * 1440; // Cast 1 + Cast 2: 24h x 7 days
  const extAvailPct =
    extWeekPlannedMin > 0 ? Math.max(0, Math.min(100, ((extWeekPlannedMin - extCurrStopsTotalMin) / extWeekPlannedMin) * 100)) : 100;

  // ==================== AGGREGATE RIBBON CUTTING ====================
  interface RibAgg {
    prodNet: number;
    rejected: number;
    prodGross: number;
    wasteKg: number;
    wasteM2: number;
    jumboM2: number;
    rolls: number;
    rollsTipo1: number;
    rollsTipo2: number;
    m2Tipo1: number;
    m2Tipo2: number;
    manutMin: number;
    procMin: number;
    outrosMin: number;
    noWorkMin: number;
    totalStopsMin: number;
  }

  const initRibAgg = (): RibAgg => ({
    prodNet: 0,
    rejected: 0,
    prodGross: 0,
    wasteKg: 0,
    wasteM2: 0,
    jumboM2: 0,
    rolls: 0,
    rollsTipo1: 0,
    rollsTipo2: 0,
    m2Tipo1: 0,
    m2Tipo2: 0,
    manutMin: 0,
    procMin: 0,
    outrosMin: 0,
    noWorkMin: 0,
    totalStopsMin: 0,
  });

  const ribCurrAgg = initRibAgg();
  const ribPrevAgg = initRibAgg();

  const ribDailyMap: Record<
    string,
    { ghezzi: number; lintech: number; wultec: number; net: number; rejected: number; gross: number; rolls: number; jumboM2: number; wasteKg: number; stopMin: number }
  > = {};
  weekDays.forEach((d) => {
    ribDailyMap[d.date] = { ghezzi: 0, lintech: 0, wultec: 0, net: 0, rejected: 0, gross: 0, rolls: 0, jumboM2: 0, wasteKg: 0, stopMin: 0 };
  });

  const ribPrevDailyM2 = prevWeekDays.map((d) => {
    let tot = 0;
    ribPrev.forEach((e) => {
      if (e.date === d.date) tot += Number(e.producedM2 || 0);
    });
    return tot;
  });

  const ribMacMap: Record<'Ghezzi' | 'Lintech' | 'Wultec', RibAgg & { name: string }> = {
    Ghezzi: { ...initRibAgg(), name: 'Ghezzi' },
    Lintech: { ...initRibAgg(), name: 'Lintech' },
    Wultec: { ...initRibAgg(), name: 'Wultec' },
  };

  const ribJumboTypeMap: Record<string, { type: string; jumboM2: number; producedM2: number; rolls: number; wasteKg: number }> = {};
  const ribFormatMap: Record<string, { format: string; rolls: number; producedM2: number; orderCount: number }> = {};
  const ribOpMap: Record<
    string,
    { name: string; entries: number; prodGross: number; rejected: number; prodNet: number; rolls: number; jumboM2: number; wasteKg: number; wasteM2: number; manut: number; proc: number; outros: number; stops: number; bonusOcc: number }
  > = {};
  const ribStopParetoMap: Record<string, { label: string; category: string; minutes: number; count: number }> = {};

  const accumulateRibAgg = (list: RibbonCuttingEntry[], agg: RibAgg, isCurrent: boolean) => {
    list.forEach((e) => {
      const mKey = matchRibbonMachine(e.machine);
      const pNet = Number(e.producedM2 || 0);
      const pRej = Number(e.rejectedM2 || 0);
      const pGross = pNet + pRej;
      const wKg = Number(e.wasteWeight || 0);
      const wM2 = getRibbonEntryWasteM2(e);
      const jM2 = Number(e.jumboM2 || 0);
      const rCount = Number(e.rollsCount || 0);
      const rT1 = Number(e.rollsTipo1 || 0);
      const rT2 = Number(e.rollsTipo2 || 0);
      const m2T1 = Number(e.m2Tipo1 || 0);
      const m2T2 = Number(e.m2Tipo2 || 0);
      const eff = getRibbonEffectiveCategoryStops(e);
      const manut = eff.manutMin;
      const proc = eff.procMin;
      let outros = eff.outrosMin;
      let nwMin = 0;
      let totStop = eff.totalDeductibleMin;
      if (e.isNoWorkDay) {
        nwMin = totStop > 0 ? totStop : getRibbonShiftConfigForDate(e.date).usefulMinutes;
        outros = 0;
        totStop = nwMin;
      }

      agg.prodNet += pNet;
      agg.rejected += pRej;
      agg.prodGross += pGross;
      agg.wasteKg += wKg;
      agg.wasteM2 += wM2;
      agg.jumboM2 += jM2;
      agg.rolls += rCount;
      agg.rollsTipo1 += rT1;
      agg.rollsTipo2 += rT2;
      agg.m2Tipo1 += m2T1;
      agg.m2Tipo2 += m2T2;
      agg.manutMin += manut;
      agg.procMin += proc;
      agg.outrosMin += outros;
      agg.noWorkMin += nwMin;
      agg.totalStopsMin += totStop;

      if (!isCurrent) return;

      const dBucket = ribDailyMap[e.date];
      if (dBucket) {
        if (mKey === 'Ghezzi') dBucket.ghezzi += pNet;
        else if (mKey === 'Lintech') dBucket.lintech += pNet;
        else dBucket.wultec += pNet;
        dBucket.net += pNet;
        dBucket.rejected += pRej;
        dBucket.gross += pGross;
        dBucket.rolls += rCount;
        dBucket.jumboM2 += jM2;
        dBucket.wasteKg += wKg;
        dBucket.stopMin += totStop;
      }

      const mm = ribMacMap[mKey];
      mm.prodNet += pNet;
      mm.rejected += pRej;
      mm.prodGross += pGross;
      mm.wasteKg += wKg;
      mm.wasteM2 += wM2;
      mm.jumboM2 += jM2;
      mm.rolls += rCount;
      mm.rollsTipo1 += rT1;
      mm.rollsTipo2 += rT2;
      mm.m2Tipo1 += m2T1;
      mm.m2Tipo2 += m2T2;
      mm.manutMin += manut;
      mm.procMin += proc;
      mm.outrosMin += outros;
      mm.noWorkMin += nwMin;
      mm.totalStopsMin += totStop;

      // Jumbo Types & Roll Formats
      if (e.jumboItems && e.jumboItems.length > 0) {
        e.jumboItems.forEach((it) => {
          const jt = (it.jumboType || e.jumboType || 'Padrão').trim().toUpperCase();
          if (!ribJumboTypeMap[jt]) ribJumboTypeMap[jt] = { type: jt, jumboM2: 0, producedM2: 0, rolls: 0, wasteKg: 0 };
          ribJumboTypeMap[jt].jumboM2 += Number(it.jumboM2 || 0);
          ribJumboTypeMap[jt].producedM2 += Number(it.producedM2 || 0);
          ribJumboTypeMap[jt].rolls += Number(it.rollsCount || 0);
          ribJumboTypeMap[jt].wasteKg += Number(it.wasteWeight || 0);

          const fmtLbl =
            it.formatLabel ||
            (it.rollWidth && it.rollLength ? `${it.rollWidth}mm × ${it.rollLength}m` : '');
          if (fmtLbl) {
            if (!ribFormatMap[fmtLbl]) ribFormatMap[fmtLbl] = { format: fmtLbl, rolls: 0, producedM2: 0, orderCount: 0 };
            ribFormatMap[fmtLbl].rolls += Number(it.rollsCount || 0);
            ribFormatMap[fmtLbl].producedM2 += Number(it.producedM2 || 0);
            ribFormatMap[fmtLbl].orderCount += 1;
          }
        });
      } else {
        const jt = (e.jumboType || 'Padrão').trim().toUpperCase();
        if (!ribJumboTypeMap[jt]) ribJumboTypeMap[jt] = { type: jt, jumboM2: 0, producedM2: 0, rolls: 0, wasteKg: 0 };
        ribJumboTypeMap[jt].jumboM2 += jM2;
        ribJumboTypeMap[jt].producedM2 += pNet;
        ribJumboTypeMap[jt].rolls += rCount;
        ribJumboTypeMap[jt].wasteKg += wKg;

        if (e.rollWidth && e.rollLength) {
          const fmtLbl = `${e.rollWidth}mm × ${e.rollLength}m`;
          if (!ribFormatMap[fmtLbl]) ribFormatMap[fmtLbl] = { format: fmtLbl, rolls: 0, producedM2: 0, orderCount: 0 };
          ribFormatMap[fmtLbl].rolls += rCount;
          ribFormatMap[fmtLbl].producedM2 += pNet;
          ribFormatMap[fmtLbl].orderCount += 1;
        }
      }

      // Operator
      const opName = (e.operator || 'Sem Operador').trim().toUpperCase();
      if (opName && !opName.includes('SEM TRABALHO')) {
        if (!ribOpMap[opName]) {
          ribOpMap[opName] = {
            name: opName,
            entries: 0,
            prodGross: 0,
            rejected: 0,
            prodNet: 0,
            rolls: 0,
            jumboM2: 0,
            wasteKg: 0,
            wasteM2: 0,
            manut: 0,
            proc: 0,
            outros: 0,
            stops: 0,
            bonusOcc: 0,
          };
        }
        const op = ribOpMap[opName];
        op.entries += 1;
        op.prodGross += pGross;
        op.rejected += pRej;
        op.prodNet += pNet;
        op.rolls += rCount;
        op.jumboM2 += jM2;
        op.wasteKg += wKg;
        op.wasteM2 += wM2;
        op.manut += manut;
        op.proc += proc;
        op.outros += outros;
        op.stops += totStop;
        if (e.hasBonusOccurrence || e.bonusOccurrence?.enabled) op.bonusOcc += 1;
      }

      // Stop Pareto
      if (e.isNoWorkDay) {
        const kw = extractStopKeyword(e.noWorkReason || '', '', 'Sem Trabalho');
        const pk = `Sem Trabalho|${kw}`;
        if (!ribStopParetoMap[pk]) ribStopParetoMap[pk] = { label: kw, category: 'Sem Trabalho', minutes: 0, count: 0 };
        ribStopParetoMap[pk].minutes += nwMin;
        ribStopParetoMap[pk].count += 1;
      } else {
        parseStopItems(e.manutencaoMotivo, manut, 'Manutenção').forEach((sp) => {
          if (sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date)) return;
          const pk = `Manutenção|${sp.keyword}`;
          if (!ribStopParetoMap[pk]) ribStopParetoMap[pk] = { label: sp.keyword, category: 'Manutenção', minutes: 0, count: 0 };
          ribStopParetoMap[pk].minutes += sp.durationMin;
          ribStopParetoMap[pk].count += 1;
        });
        parseStopItems(e.processoMotivo, proc, 'Processo').forEach((sp) => {
          if (sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date)) return;
          const pk = `Processo|${sp.keyword}`;
          if (!ribStopParetoMap[pk]) ribStopParetoMap[pk] = { label: sp.keyword, category: 'Processo', minutes: 0, count: 0 };
          ribStopParetoMap[pk].minutes += sp.durationMin;
          ribStopParetoMap[pk].count += 1;
        });
        parseStopItems(e.outrosMotivo || e.stoppedReason, outros, 'Outros').forEach((sp) => {
          if (sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date)) return;
          const pk = `Outros|${sp.keyword}`;
          if (!ribStopParetoMap[pk]) ribStopParetoMap[pk] = { label: sp.keyword, category: 'Outros', minutes: 0, count: 0 };
          ribStopParetoMap[pk].minutes += sp.durationMin;
          ribStopParetoMap[pk].count += 1;
        });
      }
    });
  };

  accumulateRibAgg(ribWeek, ribCurrAgg, true);
  accumulateRibAgg(ribPrev, ribPrevAgg, false);

  const ribYieldPct =
    ribCurrAgg.prodGross > 0 ? (ribCurrAgg.prodNet / ribCurrAgg.prodGross) * 100 : 100;
  const ribSingleMachineWeekPlannedMin = (() => {
    const dayKeys = Object.keys(ribDailyMap).sort();
    const weekdayKeys = dayKeys.filter((d) => {
      const dow = new Date(`${d}T12:00:00`).getDay();
      return dow >= 1 && dow <= 5;
    });
    if (weekdayKeys.length > 0) {
      return weekdayKeys.reduce((sum, d) => sum + getRibbonShiftConfigForDate(d).usefulMinutes, 0);
    }
    return 5 * getRibbonShiftConfigForDate(weekEnd).usefulMinutes;
  })();
  const ribWeekPlannedMin = 3 * ribSingleMachineWeekPlannedMin;
  const ribAvailPct =
    ribWeekPlannedMin > 0
      ? Math.max(0, Math.min(100, ((ribWeekPlannedMin - ribCurrAgg.totalStopsMin) / ribWeekPlannedMin) * 100))
      : 100;

  // OEE calculation strictly for this week's entries
  const weeklyOee = calculateOeeMetrics({
    productionData: extWeek,
    ribbonEntries: ribWeek,
    period: refPeriod,
  });

  // Maintenance Issues in Week
  const weekMaintIssues = (maintenanceIssues || []).filter((iss) => {
    const dt = (iss.createdAt || '').slice(0, 10);
    return dt >= weekStart && dt <= weekEnd;
  });
  const pendingMaintIssues = (maintenanceIssues || []).filter((i) => i.status !== 'Resolvido');

  // Stock entry (latest up to weekEnd, fallback to latest overall)
  const sortedStock = [...(stockEntries || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const weekStock = sortedStock.find((s) => s.date <= weekEnd) || sortedStock[0] || null;

  // Personnel & Vacations & Penalties in Week
  const activeEmployees = (employees || []).filter(
    (e) => e.status !== 'Desligado' && e.status !== 'Vaga Excluída' && !e.isSilenced
  );
  const weekVacations = (vacations || []).filter(
    (v) => v.startDate <= weekEnd && v.endDate >= weekStart
  );
  const weekPenalties = (operatorPenalties || []).filter(
    (p) => p.date >= weekStart && p.date <= weekEnd
  );

  // ==================== RENDER HIGH-RES CHARTS ====================
  const extPctGoal = weeklyExtGoal > 0 ? (extCurrAgg.netKg / weeklyExtGoal) * 100 : 0;
  const eremaPctGoal = weeklyEremaGoal > 0 ? (extCurrAgg.eremaNetKg / weeklyEremaGoal) * 100 : 0;
  const ribPctGoal = weeklyRibGoal > 0 ? (ribCurrAgg.prodNet / weeklyRibGoal) * 100 : 0;

  const chart1ExecOverview = renderGroupedBarComboChart({
    title: '1. Desempenho Geral da Semana: Atingimento de Meta (%) vs Disponibilidade (%)',
    subtitle: `Comparativo entre setores industriais na semana (${refPeriod})`,
    labels: ['Extrusão (Cast 1+2)', 'Reciclagem (Erema)', 'Corte de Fita (Total)', 'OEE Médio Planta'],
    series: [
      {
        name: 'Atingimento de Meta (%)',
        color: '#2563eb',
        values: [extPctGoal, eremaPctGoal, ribPctGoal, weeklyOee.plantAverage.oeePct],
      },
      {
        name: 'Disponibilidade (%)',
        color: '#10b981',
        values: [
          extAvailPct,
          Math.max(0, 100 - (extMachineMap.Erema.manut + extMachineMap.Erema.proc + extMachineMap.Erema.outros) / (7 * 14.4)),
          ribAvailPct,
          weeklyOee.plantAverage.availabilityPct,
        ],
      },
    ],
    targetLineValue: 100,
    targetLineLabel: 'Meta 100%',
    unit: '%',
  });

  const chart2ExtDaily = renderGroupedBarComboChart({
    title: '2. Produção Diária de Extrusão (Segunda a Domingo): Cast 1 vs Cast 2 vs Erema',
    subtitle: 'Volume líquido produzido por equipamento em cada dia da semana (Kg)',
    labels: weekDays.map((d) => d.label),
    series: [
      { name: 'Cast 1 (Kg)', color: '#2563eb', values: weekDays.map((d) => extDailyMap[d.date].cast1Kg) },
      { name: 'Cast 2 (Kg)', color: '#0ea5e9', values: weekDays.map((d) => extDailyMap[d.date].cast2Kg) },
      { name: 'Erema Reciclagem (Kg)', color: '#10b981', values: weekDays.map((d) => extDailyMap[d.date].eremaKg) },
    ],
    targetLineValue: dailyExtGoal,
    targetLineLabel: 'Meta Diária Cast 1+2',
    unit: 'Kg',
  });

  const chart3ExtTrend = renderAreaLineTrendChart({
    title: '3. Evolução Temporal (Linha & Área): Semana Atual vs Semana Anterior vs Refugo',
    subtitle: 'Comparativo diário Segunda a Domingo de Produção Líquida (Cast 1+2) e Perdas (Eco B + Borra)',
    labels: weekDays.map((d) => d.label),
    lines: [
      {
        name: 'Semana Atual — Cast 1+2 (Kg)',
        color: '#2563eb',
        values: weekDays.map((d) => extDailyMap[d.date].totalCastKg),
        fillArea: true,
      },
      {
        name: 'Semana Anterior — Cast 1+2 (Kg)',
        color: '#64748b',
        values: extPrevDailyKg,
        dashed: true,
      },
      {
        name: 'Perdas / Refugos Totais (Kg)',
        color: '#e11d48',
        values: weekDays.map((d) => extDailyMap[d.date].ecoBP + extDailyMap[d.date].ecoBM + extDailyMap[d.date].borra),
      },
    ],
    unit: 'Kg',
  });

  const extShiftList = Object.values(extShiftMap).sort((a, b) => b.net - a.net);
  const chart4ExtShifts = renderStackedBarChart({
    title: '4. Desempenho por Turno Operacional — Extrusão (Empilhado)',
    subtitle: 'Produção Líquida vs Resíduos (Eco A, Eco B Produção, Eco B Manutenção e Borra)',
    labels: extShiftList.map((s) => s.shift),
    segments: [
      { name: 'Prod. Líquida', color: '#2563eb', values: extShiftList.map((s) => s.net) },
      { name: 'Eco A', color: '#0ea5e9', values: extShiftList.map((s) => s.ecoA) },
      { name: 'Eco B Prod.', color: '#f59e0b', values: extShiftList.map((s) => s.ecoBP) },
      { name: 'Eco B Manut.', color: '#f97316', values: extShiftList.map((s) => s.ecoBM) },
      { name: 'Borra', color: '#e11d48', values: extShiftList.map((s) => s.borra) },
    ],
    unit: 'Kg',
  });

  const extMatList = Object.values(extMaterialMap).sort((a, b) => b.volumes - a.volumes);
  const chart5ExtDonuts = renderDualDonutChart({
    title: '5. Composição de Materiais & Origem das Perdas (Gráficos de Rosca)',
    subtitle: 'Esquerda: Mix de Formulações Produzidas (Volumes) | Direita: Decomposição dos Resíduos (Kg)',
    leftTitle: 'Mix de Materiais / Formulações',
    leftItems: extMatList.map((m) => ({ label: m.material, value: m.volumes })),
    leftUnit: 'vol',
    rightTitle: 'Composição das Perdas / Resíduos',
    rightItems: [
      { label: 'Eco A (Rebobinado)', value: extCurrAgg.ecoA, color: '#0ea5e9' },
      { label: 'Eco B Produção', value: extCurrAgg.ecoBP, color: '#f59e0b' },
      { label: 'Eco B Manutenção', value: extCurrAgg.ecoBM, color: '#f97316' },
      { label: 'Borra de Extrusão', value: extCurrAgg.borra, color: '#e11d48' },
    ],
    rightUnit: 'Kg',
  });

  const extOpList = Object.values(extOpMap).sort((a, b) => b.net - a.net);
  const chart6ExtScatter = renderOperatorScatterChart({
    title: '6. Matriz de Eficiência dos Operadores — Extrusão (Gráfico de Dispersão / Bolhas)',
    subtitle: 'Eixo X: Produção Líquida (Kg) • Eixo Y: Taxa de Perda (%) • Diâmetro da Bolha: Tempo de Paradas',
    points: extOpList.map((op) => {
      const ref = op.ecoBP + op.ecoBM + op.borra;
      const lossPct = op.net + ref > 0 ? (ref / (op.net + ref)) * 100 : 0;
      return { name: op.name, xProd: op.net, yLossPct: lossPct, stopMinutes: op.stopMin };
    }),
    xUnit: 'Kg',
  });

  const chart7ExtOpRank = renderHorizontalRankingChart({
    title: '7. Ranking de Produtividade por Operador — Extrusão (Barras Horizontais)',
    subtitle: 'Produção Líquida acumulada na semana comparada ao volume de perdas geradas (Kg)',
    items: extOpList.map((op) => ({
      label: op.name,
      primary: op.net,
      secondary: op.ecoBP + op.ecoBM + op.borra,
      extraText: `${formatTons(op.net)} (${formatHoursMin(op.stopMin)} par.)`,
    })),
    primaryName: 'Produção Líquida (Kg)',
    secondaryName: 'Refugos / Perdas (Kg)',
    primaryColor: '#2563eb',
    secondaryColor: '#e11d48',
    unit: 'Kg',
  });

  const extParetoList = Object.values(extStopParetoMap)
    .filter((i) => i.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  const chart8ExtPareto = renderParetoChart({
    title: '8. Pareto ABC dos Motivos de Parada — Setor Extrusão & Reciclagem',
    subtitle: 'Principais causas de indisponibilidade ordenadas por impacto (minutos) + curva acumulada %',
    items: extParetoList.map((p) => ({ label: p.label, value: p.minutes, count: p.count })),
    unit: 'min',
    barColor: '#dc2626',
  });

  const chart9MassBalance = renderMassBalanceWaterfallChart({
    title: '9. Balanço de Massa & Circularidade Semanal (Fluxo Extrusão → Reciclagem Erema)',
    subtitle: 'Correlação entre peso bruto extrudado, segregação de resíduos e recuperação em pellets na Erema',
    grossKg: extCurrAgg.grossKg,
    ecoAKg: extCurrAgg.ecoA,
    ecoBPKg: extCurrAgg.ecoBP,
    ecoBMKg: extCurrAgg.ecoBM,
    borraKg: extCurrAgg.borra,
    netCastKg: extCurrAgg.netKg,
    eremaRecycledKg: extCurrAgg.eremaNetKg,
  });

  const chart10RibDaily = renderGroupedBarComboChart({
    title: '10. Produção Diária de Corte de Fita (Segunda a Domingo): Ghezzi vs Lintech vs Wultec',
    subtitle: 'Área líquida convertida (m²) por máquina em cada dia da semana',
    labels: weekDays.map((d) => d.label),
    series: [
      { name: 'Ghezzi (m²)', color: '#10b981', values: weekDays.map((d) => ribDailyMap[d.date].ghezzi) },
      { name: 'Lintech (m²)', color: '#2563eb', values: weekDays.map((d) => ribDailyMap[d.date].lintech) },
      { name: 'Wultec (m²)', color: '#7c3aed', values: weekDays.map((d) => ribDailyMap[d.date].wultec) },
    ],
    targetLineValue: dailyRibGoal,
    targetLineLabel: 'Meta Diária Útil Fita',
    unit: 'm²',
  });

  const chart11RibTrend = renderAreaLineTrendChart({
    title: '11. Evolução Temporal do Corte de Fita: Semana Atual vs Semana Anterior (m²)',
    subtitle: 'Comparativo diário Segunda a Domingo de área líquida convertida e não conformidades',
    labels: weekDays.map((d) => d.label),
    lines: [
      {
        name: 'Semana Atual — Líquido (m²)',
        color: '#0d9488',
        values: weekDays.map((d) => ribDailyMap[d.date].net),
        fillArea: true,
      },
      {
        name: 'Semana Anterior — Líquido (m²)',
        color: '#64748b',
        values: ribPrevDailyM2,
        dashed: true,
      },
      {
        name: 'Não Conforme (m²)',
        color: '#e11d48',
        values: weekDays.map((d) => ribDailyMap[d.date].rejected),
      },
    ],
    unit: 'm²',
  });

  const ribJumboList = Object.values(ribJumboTypeMap).sort((a, b) => b.jumboM2 - a.jumboM2);
  const chart12RibDonuts = renderDualDonutChart({
    title: '12. Participação por Máquina & Consumo de Jumbos — Corte de Fita (Rosca)',
    subtitle: 'Esquerda: Volume Líquido por Máquina (m²) | Direita: Consumo por Tipo de Jumbo (m²)',
    leftTitle: 'Produção por Máquina (m²)',
    leftItems: [
      { label: 'Ghezzi', value: ribMacMap.Ghezzi.prodNet, color: '#10b981' },
      { label: 'Lintech', value: ribMacMap.Lintech.prodNet, color: '#2563eb' },
      { label: 'Wultec', value: ribMacMap.Wultec.prodNet, color: '#7c3aed' },
    ],
    leftUnit: 'm²',
    rightTitle: 'Consumo por Tipo de Jumbo (m²)',
    rightItems: ribJumboList.map((j) => ({ label: j.type, value: j.jumboM2 })),
    rightUnit: 'm²',
  });

  const ribOpList = Object.values(ribOpMap).sort((a, b) => b.prodNet - a.prodNet);
  const chart13RibOpRank = renderHorizontalRankingChart({
    title: '13. Ranking de Produtividade por Operador — Corte de Fita (Barras Horizontais)',
    subtitle: 'Área líquida convertida vs não conformidade acumulada na semana (m²)',
    items: ribOpList.map((op) => ({
      label: op.name,
      primary: op.prodNet,
      secondary: op.rejected,
      extraText: `${op.rolls.toLocaleString('pt-BR')} rolos`,
    })),
    primaryName: 'Produção Líquida (m²)',
    secondaryName: 'Não Conforme (m²)',
    primaryColor: '#0d9488',
    secondaryColor: '#e11d48',
    unit: 'm²',
  });

  const ribParetoList = Object.values(ribStopParetoMap)
    .filter((i) => i.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
  const chart14RibPareto = renderParetoChart({
    title: '14. Pareto ABC dos Motivos de Parada — Setor Corte de Fita',
    subtitle: 'Principais causas de parada nas cortadeiras ordenadas por impacto (minutos)',
    items: ribParetoList.map((p) => ({ label: p.label, value: p.minutes, count: p.count })),
    unit: 'min',
    barColor: '#f59e0b',
  });

  const chart15OeeRadar = renderOeeBarsAndRadarChart({
    title: '15. Eficiência OEE Integrada da Planta: A × P × Q & Gráfico Radar (Todas as Máquinas)',
    subtitle: 'Análise combinada de Disponibilidade, Desempenho, Qualidade e OEE Global na semana',
    machines: weeklyOee.machines.map((m) => ({
      name: m.name,
      availabilityPct: m.availabilityPct,
      performancePct: m.performancePct,
      qualityPct: m.qualityPct,
      oeePct: m.oeePct,
    })),
  });

  const allMachinesStopLabels = [
    { name: 'Cast 1', manut: extMachineMap['Cast 1'].manut, proc: extMachineMap['Cast 1'].proc, outros: extMachineMap['Cast 1'].outros, nw: extMachineMap['Cast 1'].noWork },
    { name: 'Cast 2', manut: extMachineMap['Cast 2'].manut, proc: extMachineMap['Cast 2'].proc, outros: extMachineMap['Cast 2'].outros, nw: extMachineMap['Cast 2'].noWork },
    { name: 'Erema', manut: extMachineMap.Erema.manut, proc: extMachineMap.Erema.proc, outros: extMachineMap.Erema.outros, nw: extMachineMap.Erema.noWork },
    { name: 'Ghezzi', manut: ribMacMap.Ghezzi.manutMin, proc: ribMacMap.Ghezzi.procMin, outros: ribMacMap.Ghezzi.outrosMin, nw: ribMacMap.Ghezzi.noWorkMin },
    { name: 'Lintech', manut: ribMacMap.Lintech.manutMin, proc: ribMacMap.Lintech.procMin, outros: ribMacMap.Lintech.outrosMin, nw: ribMacMap.Lintech.noWorkMin },
    { name: 'Wultec', manut: ribMacMap.Wultec.manutMin, proc: ribMacMap.Wultec.procMin, outros: ribMacMap.Wultec.outrosMin, nw: ribMacMap.Wultec.noWorkMin },
  ];

  const chart16PlantStops = renderStackedBarChart({
    title: '16. Decomposição de Paradas por Equipamento e Natureza (Horas na Semana)',
    subtitle: 'Manutenção Corretiva vs Processo/Setup vs Outros vs Sem Trabalho (Todas as 6 Máquinas)',
    labels: allMachinesStopLabels.map((m) => m.name),
    segments: [
      { name: 'Manutenção (h)', color: '#dc2626', values: allMachinesStopLabels.map((m) => Number((m.manut / 60).toFixed(1))) },
      { name: 'Processo (h)', color: '#f59e0b', values: allMachinesStopLabels.map((m) => Number((m.proc / 60).toFixed(1))) },
      { name: 'Outros (h)', color: '#64748b', values: allMachinesStopLabels.map((m) => Number((m.outros / 60).toFixed(1))) },
      { name: 'Sem Trabalho (h)', color: '#cbd5e1', values: allMachinesStopLabels.map((m) => Number((m.nw / 60).toFixed(1))) },
    ],
    unit: 'h',
  });

  // ==================== BUILD PDF PAGES ====================
  let yPos = 34;

  const ensureSpace = (
    needed: number,
    sectionHdr: string,
    accent: [number, number, number] = [37, 99, 235]
  ) => {
    if (yPos + needed > pageHeight - 16) {
      doc.addPage();
      yPos = 34;
      drawHeader(doc, sectionHdr, refPeriod, systemLogo, accent);
    }
  };

  const addSectionTitle = (
    title: string,
    sectionHdr: string,
    accent: [number, number, number] = [37, 99, 235]
  ) => {
    ensureSpace(16, sectionHdr, accent);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, 14, yPos);
    yPos += 4;
  };

  const addChartImage = (
    imgData: string,
    heightMm: number,
    sectionHdr: string,
    accent: [number, number, number] = [37, 99, 235]
  ) => {
    ensureSpace(heightMm + 6, sectionHdr, accent);
    doc.addImage(imgData, 'JPEG', 14, yPos, contentW, heightMm, undefined, 'FAST');
    yPos += heightMm + 6;
  };

  // --------------------------------------------------------------------------
  // PÁGINA 1: CAPA EXECUTIVA DA SEMANA (SEGUNDA A DOMINGO)
  // --------------------------------------------------------------------------
  drawHeader(doc, 'PAINEL EXECUTIVO SEMANAL (SEG A DOM)', refPeriod, systemLogo, [37, 99, 235]);

  // Bloco de Identificação Executiva
  doc.setFillColor(248, 250, 252);
  doc.rect(14, yPos, contentW, 21, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(14, yPos, contentW, 21, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('RELATÓRIO SEMANAL COMPLETO DE PRODUÇÃO, PRODUTIVIDADE & INDICADORES', 18, yPos + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`Período Completo (Segunda a Domingo): ${refPeriod}  •  Setores: Extrusão, Reciclagem Erema e Corte de Fita`, 18, yPos + 12);
  doc.text(
    `Emitido por: ${loggedUser?.name || 'Sistema'} (${loggedUser?.role || 'Gestão'}) em ${nowFull}`,
    18,
    yPos + 17.5
  );
  yPos += 26;

  addSectionTitle('I. CONSOLIDAÇÃO EXECUTIVA POR SETOR — SEMANA ATUAL VS SEMANA ANTERIOR', 'PAINEL EXECUTIVO SEMANAL (SEG A DOM)');

  const execSummaryBody = [
    [
      'EXTRUSÃO (CAST 1 & 2)',
      `${formatKg(extCurrAgg.netKg)} (${formatTons(extCurrAgg.netKg)})`,
      formatKg(weeklyExtGoal),
      formatPct(extPctGoal),
      formatKg(extPrevAgg.netKg),
      formatDeltaPct(extCurrAgg.netKg, extPrevAgg.netKg),
      formatPct(extAvailPct),
    ],
    [
      'RECICLAGEM (EREMA 1)',
      `${formatKg(extCurrAgg.eremaNetKg)} (${extCurrAgg.eremaBags.toFixed(1)} bags)`,
      formatKg(weeklyEremaGoal),
      formatPct(eremaPctGoal),
      formatKg(extPrevAgg.eremaNetKg),
      formatDeltaPct(extCurrAgg.eremaNetKg, extPrevAgg.eremaNetKg),
      formatPct(
        Math.max(
          0,
          100 - ((extMachineMap.Erema.manut + extMachineMap.Erema.proc + extMachineMap.Erema.outros) / (7 * 14.4))
        )
      ),
    ],
    [
      'CORTE DE FITA (LÍQUIDO)',
      `${formatM2(ribCurrAgg.prodNet)} (${ribCurrAgg.rolls.toLocaleString('pt-BR')} rolos)`,
      formatM2(weeklyRibGoal),
      formatPct(ribPctGoal),
      formatM2(ribPrevAgg.prodNet),
      formatDeltaPct(ribCurrAgg.prodNet, ribPrevAgg.prodNet),
      formatPct(ribAvailPct),
    ],
    [
      'OEE GLOBAL DA PLANTA',
      formatPct(weeklyOee.plantAverage.oeePct),
      '85,0% (World Class)',
      formatPct((weeklyOee.plantAverage.oeePct / 85) * 100),
      '-',
      weeklyOee.plantAverage.statusLabel,
      formatPct(weeklyOee.plantAverage.availabilityPct),
    ],
  ];

  autoTable(doc, {
    startY: yPos,
    head: [['SETOR INDUSTRIAL', 'REALIZADO SEMANA', 'META SEMANAL*', 'ATING. (%)', 'SEMANA ANTERIOR', 'VAR. WoW (%)', 'DISPONIB. (%)']],
    body: execSummaryBody,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 7.2, cellPadding: 2.8, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'left', cellWidth: 42 },
      1: { fontStyle: 'bold', textColor: [37, 99, 235], cellWidth: 36 },
      3: { fontStyle: 'bold' },
      5: { fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const s = String(data.cell.raw || '');
        if (s.startsWith('+')) data.cell.styles.textColor = [5, 150, 105];
        else if (s.startsWith('-')) data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 3;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `* Meta Semanal calculada proporcionalmente à meta mensal vigente (${daysInWeekMonth} dias). Intervalo de apuração rigoroso de Segunda-feira a Domingo.`,
    14,
    yPos + 2
  );
  yPos += 7;

  // Quick Multi-Sector Snapshot Grid
  const snapBody = [
    [
      'Volumes Extrusão / Tubetes',
      `${extCurrAgg.volumes.toLocaleString('pt-BR')} vol / ${extCurrAgg.tubetes.toLocaleString('pt-BR')} tub.`,
      'Refugo Extrusão (Eco B + Borra)',
      `${formatKg(extCurrTotalRefuse)} (${formatPct(extCurrLossPct, 2)})`,
    ],
    [
      'Eco A (Rebobinado) / Eco B',
      `${formatKg(extCurrAgg.ecoA)} / ${formatKg(extCurrAgg.ecoBP + extCurrAgg.ecoBM)}`,
      'Jumbos Fita / Lixo Fita',
      `${formatJumboUnits(calcJumboUnits(ribCurrAgg.jumboM2))} (${formatM2(ribCurrAgg.jumboM2)}) / ${formatKg(ribCurrAgg.wasteKg)}`,
    ],
    [
      'Não Conforme Fita (T1 / T2)',
      `${formatM2(ribCurrAgg.rejected)} (Rendimento ${formatPct(ribYieldPct)})`,
      'Paradas Totais Planta (Semana)',
      `${formatHoursMin(extCurrStopsTotalMin + extMachineMap.Erema.manut + extMachineMap.Erema.proc + extMachineMap.Erema.outros + ribCurrAgg.totalStopsMin)}`,
    ],
    [
      'Solic. Manutenção (Semana / Abertas)',
      `${weekMaintIssues.length} na semana / ${pendingMaintIssues.length} em aberto`,
      'Equipe Ativa / Férias na Semana',
      `${activeEmployees.length} colaboradores / ${weekVacations.length} em férias`,
    ],
  ];

  autoTable(doc, {
    startY: yPos,
    body: snapBody,
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 2.5 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 46 },
      1: { fontStyle: 'bold', textColor: [30, 41, 59], cellWidth: 45 },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 48 },
      3: { fontStyle: 'bold', textColor: [37, 99, 235], cellWidth: 43 },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  addChartImage(chart1ExecOverview, 72, 'PAINEL EXECUTIVO SEMANAL (SEG A DOM)');

  // --------------------------------------------------------------------------
  // SEÇÃO A: SETOR DE EXTRUSÃO (CAST 1 & CAST 2)
  // --------------------------------------------------------------------------
  doc.addPage();
  yPos = 34;
  drawHeader(doc, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)', refPeriod, systemLogo, [37, 99, 235]);
  yPos = drawSectorBanner(
    doc,
    yPos,
    'SEÇÃO A • DIVISÃO POR SETOR',
    'SETOR DE EXTRUSÃO — PRODUTIVIDADE, PERDAS, TURNOS, OPERADORES & PARADAS',
    [37, 99, 235]
  );

  // A.1 Indicadores Consolidados da Extrusão
  const extAvgKgH = extCurrAgg.kgPerHourCount > 0 ? extCurrAgg.kgPerHourSum / extCurrAgg.kgPerHourCount : 0;
  const extKpiBody = [
    ['Peso Bruto Total', formatKg(extCurrAgg.grossKg), 'Tara Total (Tubetes/Paletes)', formatKg(extCurrAgg.taraKg)],
    ['Produção Líquida (Cast 1+2)', `${formatKg(extCurrAgg.netKg)} (${formatTons(extCurrAgg.netKg)})`, 'Meta Semanal Proporcional', `${formatKg(weeklyExtGoal)} (${formatPct(extPctGoal)})`],
    ['Volumes / Tubetes Totais', `${extCurrAgg.volumes.toLocaleString('pt-BR')} vol / ${extCurrAgg.tubetes.toLocaleString('pt-BR')} tub.`, 'Taxa Média Produtiva (Kg/h)', extAvgKgH > 0 ? `${extAvgKgH.toFixed(1)} Kg/h` : `${(extCurrAgg.netKg / Math.max(1, (extWeekPlannedMin - extCurrStopsTotalMin) / 60)).toFixed(1)} Kg/h`],
    ['Eco A (Rebobinado)', formatKg(extCurrAgg.ecoA), 'Eco B Produção + Manutenção', `${formatKg(extCurrAgg.ecoBP)} + ${formatKg(extCurrAgg.ecoBM)}`],
    ['Resíduo Borra', formatKg(extCurrAgg.borra), 'Taxa de Perda (Meta ≤ ' + activeWasteLimit + '%)', `${formatPct(extCurrLossPct, 2)} (${formatKg(extCurrTotalRefuse)})`],
    ['Paradas (Manut / Proc / Outros)', `${formatHoursMin(extCurrAgg.manutMin)} / ${formatHoursMin(extCurrAgg.procMin)} / ${formatHoursMin(extCurrAgg.outrosMin)}`, 'Reciclado Consumido Blend', formatKg(extCurrAgg.recycledUsedKg)],
  ];

  autoTable(doc, {
    startY: yPos,
    body: extKpiBody,
    theme: 'grid',
    styles: { fontSize: 7.3, cellPadding: 2.3 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [239, 246, 255], cellWidth: 46 },
      1: { fontStyle: 'bold', textColor: [30, 58, 138], cellWidth: 45 },
      2: { fontStyle: 'bold', fillColor: [239, 246, 255], cellWidth: 48 },
      3: { fontStyle: 'bold', textColor: [15, 23, 42], cellWidth: 43 },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  // A.2 Produção Diária Segunda a Domingo
  addSectionTitle('A.1 PRODUÇÃO DIÁRIA DA EXTRUSÃO (SEGUNDA A DOMINGO)', 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
  const extDailyRows = weekDays.map((d) => {
    const row = extDailyMap[d.date];
    const refDay = row.ecoBP + row.ecoBM + row.borra;
    const pctLossDay = row.totalCastKg + refDay > 0 ? (refDay / (row.totalCastKg + refDay)) * 100 : 0;
    return [
      `${d.dayShort} ${formatDateShort(d.date)}`,
      formatKg(row.cast1Kg),
      formatKg(row.cast2Kg),
      `${formatKg(row.totalCastKg)}`,
      row.volumes.toLocaleString('pt-BR'),
      formatKg(row.ecoA),
      formatKg(row.ecoBP),
      formatKg(row.ecoBM),
      formatKg(row.borra),
      formatPct(pctLossDay, 1),
      formatHoursMin(row.stopMin),
    ];
  });
  const extDailyFoot = [[
    'TOTAL SEMANA',
    formatKg(extMachineMap['Cast 1'].net),
    formatKg(extMachineMap['Cast 2'].net),
    formatKg(extCurrAgg.netKg),
    extCurrAgg.volumes.toLocaleString('pt-BR'),
    formatKg(extCurrAgg.ecoA),
    formatKg(extCurrAgg.ecoBP),
    formatKg(extCurrAgg.ecoBM),
    formatKg(extCurrAgg.borra),
    formatPct(extCurrLossPct, 1),
    formatHoursMin(extCurrStopsTotalMin),
  ]];

  autoTable(doc, {
    startY: yPos,
    head: [['DIA (SEG–DOM)', 'CAST 1', 'CAST 2', 'TOTAL CAST', 'VOL.', 'ECO A', 'ECO BP', 'ECO BM', 'BORRA', 'PERDA %', 'PARADAS']],
    body: extDailyRows,
    foot: extDailyFoot,
    theme: 'grid',
    headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontSize: 6.7, fontStyle: 'bold', halign: 'center' },
    footStyles: { fillColor: [219, 234, 254], textColor: [15, 23, 42], fontSize: 6.7, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.6, cellPadding: 2.1, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'left', cellWidth: 21 },
      3: { fontStyle: 'bold', textColor: [37, 99, 235] },
      9: { fontStyle: 'bold', textColor: [220, 38, 38] },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  addChartImage(chart2ExtDaily, 68, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
  addChartImage(chart3ExtTrend, 66, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');

  // A.3 Desempenho por Máquina (Cast 1 vs Cast 2)
  addSectionTitle('A.2 DESEMPENHO DETALHADO POR MÁQUINA — EXTRUSÃO', 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
  const castMachinesRows = (['Cast 1', 'Cast 2'] as const).map((k) => {
    const m = extMachineMap[k];
    const ref = m.ecoBP + m.ecoBM + m.borra;
    const lossPct = m.net + ref > 0 ? (ref / (m.net + ref)) * 100 : 0;
    const stopTot = m.manut + m.proc + m.outros + m.noWork;
    const avail = Math.max(0, Math.min(100, ((7 * 1440 - stopTot) / (7 * 1440)) * 100));
    const oeeMac = weeklyOee.machines.find((o) => o.name === k);
    return [
      m.name,
      formatKg(m.gross),
      formatKg(m.net),
      m.volumes.toLocaleString('pt-BR'),
      formatKg(m.ecoA),
      formatKg(ref),
      formatPct(lossPct, 1),
      formatHoursMin(m.manut),
      formatHoursMin(m.proc),
      formatHoursMin(m.outros + m.noWork),
      formatPct(avail),
      oeeMac ? formatPct(oeeMac.oeePct) : '-',
    ];
  });

  autoTable(doc, {
    startY: yPos,
    head: [['MÁQUINA', 'BRUTO', 'LÍQUIDO', 'VOLUMES', 'ECO A', 'REFUGO (ECO B+BORRA)', 'PERDA %', 'MANUT.', 'PROC.', 'OUTR./S.T.', 'DISPONIB.', 'OEE']],
    body: castMachinesRows,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 6.7, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.7, cellPadding: 2.3, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'left' },
      2: { fontStyle: 'bold', textColor: [37, 99, 235] },
      10: { fontStyle: 'bold', textColor: [5, 150, 105] },
      11: { fontStyle: 'bold', textColor: [124, 58, 237] },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  // A.4 Turnos + Materiais + Gráficos
  if (extShiftList.length > 0) {
    addSectionTitle('A.3 PRODUTIVIDADE POR TURNO OPERACIONAL — EXTRUSÃO', 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
    const shiftRows = extShiftList.map((s) => {
      const ref = s.ecoBP + s.ecoBM + s.borra;
      const lossP = s.net + ref > 0 ? (ref / (s.net + ref)) * 100 : 0;
      const share = extCurrAgg.netKg > 0 ? (s.net / extCurrAgg.netKg) * 100 : 0;
      return [
        s.shift.toUpperCase(),
        String(s.entries),
        formatKg(s.net),
        formatPct(share),
        s.volumes.toLocaleString('pt-BR'),
        formatKg(s.ecoA),
        formatKg(s.ecoBP),
        formatKg(s.ecoBM),
        formatKg(s.borra),
        formatPct(lossP),
        formatHoursMin(s.stopMin),
      ];
    });
    autoTable(doc, {
      startY: yPos,
      head: [['TURNO', 'LANÇ.', 'LÍQUIDO', 'PART. %', 'VOLUMES', 'ECO A', 'ECO BP', 'ECO BM', 'BORRA', 'PERDA %', 'PARADAS']],
      body: shiftRows,
      theme: 'grid',
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontSize: 6.8, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 6.8, cellPadding: 2.2, halign: 'center' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left' }, 2: { fontStyle: 'bold', textColor: [37, 99, 235] } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
    addChartImage(chart4ExtShifts, 66, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
  }

  addChartImage(chart5ExtDonuts, 70, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');

  if (extMatList.length > 0) {
    addSectionTitle('A.4 MIX DE MATERIAIS / FORMULAÇÕES PRODUZIDAS NA SEMANA', 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
    const totMatVols = extMatList.reduce((a, b) => a + b.volumes, 0);
    autoTable(doc, {
      startY: yPos,
      head: [['MATERIAL / FORMULAÇÃO', 'REGISTROS', 'VOLUMES', 'PARTICIPAÇÃO (%)', 'TUBETES', 'TUBETES ECO B']],
      body: extMatList.map((m) => [
        m.material.toUpperCase(),
        String(m.count),
        m.volumes.toLocaleString('pt-BR'),
        totMatVols > 0 ? formatPct((m.volumes / totMatVols) * 100) : '0,0%',
        m.tubetes.toLocaleString('pt-BR'),
        m.tubetesEcoB.toLocaleString('pt-BR'),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7.2, cellPadding: 2.3, halign: 'center' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left' } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  // A.5 Operadores Extrusão + Dispersão + Ranking + Pareto de Paradas
  if (extOpList.length > 0) {
    addSectionTitle('A.5 RANKING DETALHADO DE OPERADORES — SETOR EXTRUSÃO', 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
    const opRows = extOpList.map((op, i) => {
      const ref = op.ecoBP + op.ecoBM + op.borra;
      const lossP = op.net + ref > 0 ? (ref / (op.net + ref)) * 100 : 0;
      const share = extCurrAgg.netKg > 0 ? (op.net / extCurrAgg.netKg) * 100 : 0;
      return [
        `${i + 1}º ${op.name}`,
        String(op.entries),
        formatKg(op.net),
        formatPct(share),
        op.volumes.toLocaleString('pt-BR'),
        formatKg(op.ecoA),
        formatKg(op.ecoBP + op.ecoBM),
        formatKg(op.borra),
        formatPct(lossP),
        formatHoursMin(op.stopMin),
        op.bonusOccurrences > 0 ? `${op.bonusOccurrences} oc.` : '-',
      ];
    });
    autoTable(doc, {
      startY: yPos,
      head: [['OPERADOR', 'LANÇ.', 'LÍQUIDO', 'PART. %', 'VOL.', 'ECO A', 'ECO B TOT.', 'BORRA', 'PERDA %', 'PARADAS', 'OCOR. BÔNUS']],
      body: opRows,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontSize: 6.7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 6.6, cellPadding: 2.1, halign: 'center' },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'left', cellWidth: 38 },
        2: { fontStyle: 'bold', textColor: [37, 99, 235] },
        8: { fontStyle: 'bold', textColor: [220, 38, 38] },
      },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
    addChartImage(chart6ExtScatter, 68, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
    addChartImage(chart7ExtOpRank, 68, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
  }

  addChartImage(chart8ExtPareto, 68, 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
  if (extParetoList.length > 0) {
    addSectionTitle('A.6 PRINCIPAIS MOTIVOS DE PARADA — EXTRUSÃO & RECICLAGEM', 'SETOR DE EXTRUSÃO (CAST 1 & CAST 2)');
    const totExtStopMin = extParetoList.reduce((a, b) => a + b.minutes, 0);
    autoTable(doc, {
      startY: yPos,
      head: [['RANK', 'MOTIVO / CAUSA RAIZ', 'CATEGORIA', 'OCORRÊNCIAS', 'TEMPO TOTAL', 'PARTICIPAÇÃO (%)']],
      body: extParetoList.slice(0, 12).map((p, idx) => [
        `${idx + 1}º`,
        p.label,
        p.category.toUpperCase(),
        `${p.count}x`,
        formatHoursMin(p.minutes),
        totExtStopMin > 0 ? formatPct((p.minutes / totExtStopMin) * 100) : '0,0%',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [220, 38, 38], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7, cellPadding: 2.1, halign: 'center' },
      columnStyles: { 1: { fontStyle: 'bold', halign: 'left', cellWidth: 62 } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  // --------------------------------------------------------------------------
  // SEÇÃO B: SETOR DE RECICLAGEM (EREMA 1) & BALANÇO DE MASSA
  // --------------------------------------------------------------------------
  doc.addPage();
  yPos = 34;
  drawHeader(doc, 'SETOR DE RECICLAGEM (EREMA) & CIRCULARIDADE', refPeriod, systemLogo, [16, 185, 129]);
  yPos = drawSectorBanner(
    doc,
    yPos,
    'SEÇÃO B • DIVISÃO POR SETOR',
    'SETOR DE RECICLAGEM (EREMA 1) & BALANÇO DE MASSA / CIRCULARIDADE',
    [16, 185, 129]
  );

  const ecoBWeekTotal = extCurrAgg.ecoBP + extCurrAgg.ecoBM;
  const circPct = ecoBWeekTotal > 0 ? (extCurrAgg.eremaNetKg / ecoBWeekTotal) * 100 : 0;
  const eremaStopTot = extMachineMap.Erema.manut + extMachineMap.Erema.proc + extMachineMap.Erema.outros + extMachineMap.Erema.noWork;
  const eremaAvailPct = Math.max(0, Math.min(100, ((7 * 1440 - eremaStopTot) / (7 * 1440)) * 100));

  autoTable(doc, {
    startY: yPos,
    body: [
      ['Pellets Recuperados (Erema 1)', `${formatKg(extCurrAgg.eremaNetKg)} (${formatTons(extCurrAgg.eremaNetKg)})`, 'Bags / Pallets Gerados', `${extCurrAgg.eremaBags.toFixed(1)} bags (~1.100 Kg/un)`],
      ['Meta Semanal Referência', `${formatKg(weeklyEremaGoal)} (${formatPct(eremaPctGoal)})`, 'Eco B Gerado nas Extrusoras', formatKg(ecoBWeekTotal)],
      ['Taxa de Circularidade (Erema / Eco B)', formatPct(circPct), 'Saldo Acumulado Eco B vs Erema', formatKg(ecoBWeekTotal - extCurrAgg.eremaNetKg)],
      ['Paradas Erema (Semana)', formatHoursMin(eremaStopTot), 'Disponibilidade Erema 1', formatPct(eremaAvailPct)],
    ],
    theme: 'grid',
    styles: { fontSize: 7.4, cellPadding: 2.5 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [236, 253, 245], cellWidth: 50 },
      1: { fontStyle: 'bold', textColor: [5, 150, 105], cellWidth: 42 },
      2: { fontStyle: 'bold', fillColor: [236, 253, 245], cellWidth: 50 },
      3: { fontStyle: 'bold', textColor: [15, 23, 42], cellWidth: 40 },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  addChartImage(chart9MassBalance, 68, 'SETOR DE RECICLAGEM (EREMA) & CIRCULARIDADE', [16, 185, 129]);

  const eremaOps = Object.values(eremaOpMap).sort((a, b) => b.net - a.net);
  if (eremaOps.length > 0) {
    addSectionTitle('B.1 PRODUTIVIDADE POR OPERADOR — RECICLAGEM (EREMA 1)', 'SETOR DE RECICLAGEM (EREMA) & CIRCULARIDADE', [16, 185, 129]);
    autoTable(doc, {
      startY: yPos,
      head: [['OPERADOR EREMA', 'LANÇ.', 'PELLETS RECUPERADOS', 'BAGS EST.', 'PART. (%)', 'PARADAS']],
      body: eremaOps.map((op, i) => [
        `${i + 1}º ${op.name}`,
        String(op.entries),
        formatKg(op.net),
        op.bags.toFixed(1),
        extCurrAgg.eremaNetKg > 0 ? formatPct((op.net / extCurrAgg.eremaNetKg) * 100) : '0,0%',
        formatHoursMin(op.stopMin),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [16, 185, 129], textColor: [255, 255, 255], fontSize: 7.2, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7.2, cellPadding: 2.3, halign: 'center' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left' }, 2: { fontStyle: 'bold', textColor: [5, 150, 105] } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  // --------------------------------------------------------------------------
  // SEÇÃO C: SETOR DE CORTE DE FITA ADESIVA (GHEZZI, LINTECH & WULTEC)
  // --------------------------------------------------------------------------
  doc.addPage();
  yPos = 34;
  drawHeader(doc, 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', refPeriod, systemLogo, [13, 148, 136]);
  yPos = drawSectorBanner(
    doc,
    yPos,
    'SEÇÃO C • DIVISÃO POR SETOR',
    'SETOR DE CORTE DE FITA ADESIVA — PRODUTIVIDADE, JUMBOS, FORMATOS, OPERADORES & PARADAS',
    [13, 148, 136]
  );

  // C.1 KPIs Corte de Fita
  autoTable(doc, {
    startY: yPos,
    body: [
      ['Produção Bruta Total (m²)', formatM2(ribCurrAgg.prodGross), 'Não Conforme Total (m²)', `${formatM2(ribCurrAgg.rejected)} (T1: ${formatM2(ribCurrAgg.m2Tipo1)} | T2: ${formatM2(ribCurrAgg.m2Tipo2)})`],
      ['Produção Líquida Conforme (m²)', formatM2(ribCurrAgg.prodNet), 'Meta Semanal Proporcional', `${formatM2(weeklyRibGoal)} (${formatPct(ribPctGoal)})`],
      ['Rolos Cortados (Total)', `${ribCurrAgg.rolls.toLocaleString('pt-BR')} un (T1: ${ribCurrAgg.rollsTipo1} | T2: ${ribCurrAgg.rollsTipo2})`, 'Rendimento / Qualidade Fita', formatPct(ribYieldPct)],
      ['Jumbos Consumidos', `${formatJumboUnits(calcJumboUnits(ribCurrAgg.jumboM2))} (${formatM2(ribCurrAgg.jumboM2)})`, 'Lixo / Resíduo Gerado', `${formatKg(ribCurrAgg.wasteKg)} (~${formatM2(ribCurrAgg.wasteM2)})`],
      ['Paradas (Manut / Proc / Outros)', `${formatHoursMin(ribCurrAgg.manutMin)} / ${formatHoursMin(ribCurrAgg.procMin)} / ${formatHoursMin(ribCurrAgg.outrosMin)}`, 'Disponibilidade Semanal Fita', formatPct(ribAvailPct)],
    ],
    theme: 'grid',
    styles: { fontSize: 7.2, cellPadding: 2.3 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [240, 253, 250], cellWidth: 46 },
      1: { fontStyle: 'bold', textColor: [15, 118, 110], cellWidth: 45 },
      2: { fontStyle: 'bold', fillColor: [240, 253, 250], cellWidth: 46 },
      3: { fontStyle: 'bold', textColor: [15, 23, 42], cellWidth: 45 },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  // C.2 Diário Segunda a Domingo Corte de Fita
  addSectionTitle('C.1 PRODUÇÃO DIÁRIA DO CORTE DE FITA (SEGUNDA A DOMINGO)', 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
  const ribDailyRows = weekDays.map((d) => {
    const r = ribDailyMap[d.date];
    const yld = r.gross > 0 ? (r.net / r.gross) * 100 : 100;
    return [
      `${d.dayShort} ${formatDateShort(d.date)}`,
      formatM2(r.ghezzi),
      formatM2(r.lintech),
      formatM2(r.wultec),
      formatM2(r.net),
      formatM2(r.rejected),
      r.rolls.toLocaleString('pt-BR'),
      formatM2(r.jumboM2),
      formatKg(r.wasteKg),
      r.gross > 0 ? formatPct(yld) : '-',
      formatHoursMin(r.stopMin),
    ];
  });
  const ribDailyFoot = [[
    'TOTAL SEMANA',
    formatM2(ribMacMap.Ghezzi.prodNet),
    formatM2(ribMacMap.Lintech.prodNet),
    formatM2(ribMacMap.Wultec.prodNet),
    formatM2(ribCurrAgg.prodNet),
    formatM2(ribCurrAgg.rejected),
    ribCurrAgg.rolls.toLocaleString('pt-BR'),
    formatM2(ribCurrAgg.jumboM2),
    formatKg(ribCurrAgg.wasteKg),
    formatPct(ribYieldPct),
    formatHoursMin(ribCurrAgg.totalStopsMin),
  ]];

  autoTable(doc, {
    startY: yPos,
    head: [['DIA (SEG–DOM)', 'GHEZZI', 'LINTECH', 'WULTEC', 'TOTAL LÍQ.', 'NÃO CONF.', 'ROLOS', 'JUMBOS', 'LIXO (KG)', 'REND. %', 'PARADAS']],
    body: ribDailyRows,
    foot: ribDailyFoot,
    theme: 'grid',
    headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255], fontSize: 6.5, fontStyle: 'bold', halign: 'center' },
    footStyles: { fillColor: [204, 251, 241], textColor: [15, 23, 42], fontSize: 6.5, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.4, cellPadding: 2.0, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'left', cellWidth: 21 },
      4: { fontStyle: 'bold', textColor: [13, 148, 136] },
      5: { textColor: [220, 38, 38] },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  addChartImage(chart10RibDaily, 68, 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
  addChartImage(chart11RibTrend, 66, 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);

  // C.3 Desempenho por Máquina Corte de Fita
  addSectionTitle('C.2 DESEMPENHO CONSOLIDADO POR EQUIPAMENTO — CORTE DE FITA', 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
  const ribMacRows = (['Ghezzi', 'Lintech', 'Wultec'] as const).map((k) => {
    const m = ribMacMap[k];
    const yld = m.prodGross > 0 ? (m.prodNet / m.prodGross) * 100 : 100;
    const avail = ribSingleMachineWeekPlannedMin > 0
      ? Math.max(0, Math.min(100, ((ribSingleMachineWeekPlannedMin - m.totalStopsMin) / ribSingleMachineWeekPlannedMin) * 100))
      : 100;
    const oeeM = weeklyOee.machines.find((o) => o.name === k);
    return [
      m.name.toUpperCase(),
      formatM2(m.prodGross),
      formatM2(m.rejected),
      formatM2(m.prodNet),
      m.rolls.toLocaleString('pt-BR'),
      formatJumboUnits(calcJumboUnits(m.jumboM2)),
      formatKg(m.wasteKg),
      formatPct(yld),
      formatHoursMin(m.manutMin),
      formatHoursMin(m.procMin),
      formatPct(avail),
      oeeM ? formatPct(oeeM.oeePct) : '-',
    ];
  });

  autoTable(doc, {
    startY: yPos,
    head: [['MÁQUINA', 'BRUTO (M²)', 'NÃO CONF.', 'LÍQUIDO (M²)', 'ROLOS', 'JUMBOS', 'LIXO (KG)', 'REND. %', 'MANUT.', 'PROC.', 'DISPONIB.', 'OEE']],
    body: ribMacRows,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 6.5, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.5, cellPadding: 2.2, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'left' },
      3: { fontStyle: 'bold', textColor: [13, 148, 136] },
      10: { fontStyle: 'bold', textColor: [5, 150, 105] },
      11: { fontStyle: 'bold', textColor: [124, 58, 237] },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  addChartImage(chart12RibDonuts, 70, 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);

  if (ribJumboList.length > 0) {
    addSectionTitle('C.3 CONSUMO POR TIPO DE JUMBO & FORMATOS CORTADOS NA SEMANA', 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
    autoTable(doc, {
      startY: yPos,
      head: [['TIPO DE JUMBO', 'M² PROCESSADO', 'QTD APROX. JUMBOS', 'M² PRODUZIDO', 'ROLOS CORTADOS', 'LIXO / RESÍDUO (KG)']],
      body: ribJumboList.map((j) => [
        j.type,
        formatM2(j.jumboM2),
        formatJumboUnits(calcJumboUnits(j.jumboM2)),
        formatM2(j.producedM2),
        j.rolls.toLocaleString('pt-BR'),
        formatKg(j.wasteKg),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7, cellPadding: 2.2, halign: 'center' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left' } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  const ribFmtList = Object.values(ribFormatMap).sort((a, b) => b.producedM2 - a.producedM2);
  if (ribFmtList.length > 0) {
    autoTable(doc, {
      startY: yPos,
      head: [['FORMATO (LARGURA × COMPRIMENTO)', 'ORDENS / LOTES', 'ROLOS CORTADOS', 'ÁREA PRODUZIDA (M²)', 'PARTICIPAÇÃO (%)']],
      body: ribFmtList.slice(0, 12).map((f) => [
        f.format,
        String(f.orderCount),
        f.rolls.toLocaleString('pt-BR'),
        formatM2(f.producedM2),
        ribCurrAgg.prodNet > 0 ? formatPct((f.producedM2 / ribCurrAgg.prodNet) * 100) : '0,0%',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7, cellPadding: 2.1, halign: 'center' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left' } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  // C.4 Operadores Corte de Fita + Gráfico Ranking + Pareto
  if (ribOpList.length > 0) {
    addSectionTitle('C.4 RANKING DETALHADO DE OPERADORES — CORTE DE FITA', 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
    autoTable(doc, {
      startY: yPos,
      head: [['OPERADOR', 'LANÇ.', 'BRUTO (M²)', 'NÃO CONF.', 'LÍQUIDO (M²)', 'PART. %', 'ROLOS', 'JUMBOS', 'LIXO (KG)', 'PARADAS', 'OCOR.']],
      body: ribOpList.map((op, i) => [
        `${i + 1}º ${op.name}`,
        String(op.entries),
        formatM2(op.prodGross),
        formatM2(op.rejected),
        formatM2(op.prodNet),
        ribCurrAgg.prodNet > 0 ? formatPct((op.prodNet / ribCurrAgg.prodNet) * 100) : '0,0%',
        op.rolls.toLocaleString('pt-BR'),
        formatM2(op.jumboM2),
        formatKg(op.wasteKg),
        formatHoursMin(op.stops),
        op.bonusOcc > 0 ? `${op.bonusOcc}x` : '-',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [13, 148, 136], textColor: [255, 255, 255], fontSize: 6.5, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 6.5, cellPadding: 2.0, halign: 'center' },
      columnStyles: {
        0: { fontStyle: 'bold', halign: 'left', cellWidth: 36 },
        4: { fontStyle: 'bold', textColor: [13, 148, 136] },
        3: { textColor: [220, 38, 38] },
      },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
    addChartImage(chart13RibOpRank, 68, 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
  }

  addChartImage(chart14RibPareto, 68, 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
  if (ribParetoList.length > 0) {
    addSectionTitle('C.5 PRINCIPAIS MOTIVOS DE PARADA — CORTE DE FITA', 'SETOR DE CORTE DE FITA (GHEZZI, LINTECH & WULTEC)', [13, 148, 136]);
    const totRibStopMin = ribParetoList.reduce((a, b) => a + b.minutes, 0);
    autoTable(doc, {
      startY: yPos,
      head: [['RANK', 'MOTIVO / CAUSA RAIZ', 'CATEGORIA', 'OCORRÊNCIAS', 'TEMPO TOTAL', 'PARTICIPAÇÃO (%)']],
      body: ribParetoList.slice(0, 12).map((p, idx) => [
        `${idx + 1}º`,
        p.label,
        p.category.toUpperCase(),
        `${p.count}x`,
        formatHoursMin(p.minutes),
        totRibStopMin > 0 ? formatPct((p.minutes / totRibStopMin) * 100) : '0,0%',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [217, 119, 6], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7, cellPadding: 2.1, halign: 'center' },
      columnStyles: { 1: { fontStyle: 'bold', halign: 'left', cellWidth: 62 } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  // --------------------------------------------------------------------------
  // SEÇÃO D: INDICADORES INTEGRADOS DA PLANTA (OEE, MANUTENÇÃO, ESTOQUE & PESSOAL)
  // --------------------------------------------------------------------------
  doc.addPage();
  yPos = 34;
  drawHeader(doc, 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', refPeriod, systemLogo, [79, 70, 229]);
  yPos = drawSectorBanner(
    doc,
    yPos,
    'SEÇÃO D • VISÃO INTEGRADA DA PLANTA',
    'OEE & CONFIABILIDADE (MTBF/MTTR) • MANUTENÇÃO • ESTOQUE • QUADRO DE PESSOAL',
    [79, 70, 229]
  );

  addSectionTitle('D.1 MATRIZ OEE & CONFIABILIDADE TPM DA SEMANA (TODAS AS MÁQUINAS)', 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', [79, 70, 229]);
  autoTable(doc, {
    startY: yPos,
    head: [['MÁQUINA', 'SETOR', 'PLAN.', 'PARADO', 'DISP. (A%)', 'DESEMP. (P%)', 'QUAL. (Q%)', 'OEE (%)', 'MTBF', 'MTTR', 'FALHAS', 'CLASSIFICAÇÃO']],
    body: weeklyOee.machines.map((m) => [
      m.name,
      m.sector,
      `${m.plannedHours}h`,
      `${m.stoppedHours}h`,
      formatPct(m.availabilityPct),
      formatPct(m.performancePct),
      formatPct(m.qualityPct),
      formatPct(m.oeePct),
      `${m.mtbfHours}h`,
      `${m.mttrMinutes}m`,
      String(m.failureEvents),
      m.statusLabel,
    ]),
    foot: [[
      'MÉDIA PLANTA',
      'Todos',
      `${weeklyOee.plantAverage.plannedHours}h`,
      `${weeklyOee.plantAverage.stoppedHours}h`,
      formatPct(weeklyOee.plantAverage.availabilityPct),
      formatPct(weeklyOee.plantAverage.performancePct),
      formatPct(weeklyOee.plantAverage.qualityPct),
      formatPct(weeklyOee.plantAverage.oeePct),
      '-',
      '-',
      '-',
      weeklyOee.plantAverage.statusLabel,
    ]],
    theme: 'grid',
    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontSize: 6.4, fontStyle: 'bold', halign: 'center' },
    footStyles: { fillColor: [238, 242, 255], textColor: [15, 23, 42], fontSize: 6.4, fontStyle: 'bold', halign: 'center' },
    styles: { fontSize: 6.4, cellPadding: 2.0, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', halign: 'left' },
      7: { fontStyle: 'bold', textColor: [79, 70, 229] },
    },
  });
  yPos = (doc as any).lastAutoTable.finalY + 6;

  addChartImage(chart15OeeRadar, 70, 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', [79, 70, 229]);
  addChartImage(chart16PlantStops, 66, 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', [79, 70, 229]);

  // D.2 Solicitações de Manutenção
  addSectionTitle('D.2 SOLICITAÇÕES & ORDENS DE MANUTENÇÃO (SEMANA E PENDÊNCIAS ATIVAS)', 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', [79, 70, 229]);
  const maintListToShow = (weekMaintIssues.length > 0 ? weekMaintIssues : pendingMaintIssues).slice(0, 12);
  if (maintListToShow.length > 0) {
    autoTable(doc, {
      startY: yPos,
      head: [['DATA', 'SETOR / MÁQUINA', 'OCORRÊNCIA / TÍTULO', 'PRIORIDADE', 'STATUS', 'SOLICITANTE']],
      body: maintListToShow.map((iss) => [
        formatDateBR((iss.createdAt || '').slice(0, 10)),
        `${iss.sector || '-'} / ${iss.machine || '-'}`,
        iss.title || '-',
        iss.priority || 'Média',
        iss.status || 'Pendente',
        iss.reporter || '-',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [220, 38, 38], textColor: [255, 255, 255], fontSize: 6.8, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 6.8, cellPadding: 2.1, halign: 'center' },
      columnStyles: { 2: { halign: 'left', fontStyle: 'bold', cellWidth: 62 } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    ensureSpace(10, 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', [79, 70, 229]);
    doc.text('Nenhuma solicitação de manutenção aberta na semana ou pendente no momento.', 14, yPos);
    yPos += 8;
  }

  // D.3 Estoque mais recente
  if (weekStock && weekStock.items && weekStock.items.length > 0) {
    addSectionTitle(
      `D.3 POSIÇÃO DE ESTOQUE DE REFERÊNCIA (INVENTÁRIO DE ${formatDateBR(weekStock.date)})`,
      'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL',
      [79, 70, 229]
    );
    const fabricaKg = weekStock.items
      .filter((i) => (i.location || '').toLowerCase().includes('fábrica') || (i.location || '').toLowerCase().includes('fabrica'))
      .reduce((a, b) => a + Number(b.quantity || 0), 0);
    const galpaoKg = weekStock.items
      .filter((i) => (i.location || '').toLowerCase().includes('galpão') || (i.location || '').toLowerCase().includes('galpao'))
      .reduce((a, b) => a + Number(b.quantity || 0), 0);

    autoTable(doc, {
      startY: yPos,
      head: [['CÓDIGO', 'DESCRIÇÃO DO MATERIAL', 'LOCALIZAÇÃO', 'QUANTIDADE (KG)']],
      body: [...weekStock.items]
        .sort((a, b) => Number(b.quantity || 0) - Number(a.quantity || 0))
        .slice(0, 10)
        .map((it) => [it.code || '-', it.name || '-', it.location || '-', formatKg(it.quantity)]),
      foot: [[
        'RESUMO ESTOQUE',
        `Fábrica: ${formatKg(fabricaKg)}  |  Galpão: ${formatKg(galpaoKg)}`,
        'TOTAL GERAL',
        formatKg(weekStock.totalWeight),
      ]],
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 6.9, cellPadding: 2.1, halign: 'center' },
      columnStyles: { 1: { halign: 'left', fontStyle: 'bold', cellWidth: 78 } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 6;
  }

  // D.4 Quadro de Pessoal, Férias & Ocorrências de Bônus
  addSectionTitle('D.4 QUADRO DE PESSOAL POR SETOR, FÉRIAS & OCORRÊNCIAS DA SEMANA', 'OEE, MANUTENÇÃO, ESTOQUE & GESTÃO DE PESSOAL', [79, 70, 229]);
  const sectorCountMap: Record<string, { sector: string; ativos: number; ferias: number; atestado: number; contratando: number }> = {};
  (employees || []).forEach((emp) => {
    if (emp.status === 'Desligado' || emp.status === 'Vaga Excluída' || emp.isSilenced) return;
    const sec = emp.sector || 'Geral';
    if (!sectorCountMap[sec]) sectorCountMap[sec] = { sector: sec, ativos: 0, ferias: 0, atestado: 0, contratando: 0 };
    if (emp.status === 'Férias') sectorCountMap[sec].ferias += 1;
    else if (emp.status === 'Atestado') sectorCountMap[sec].atestado += 1;
    else if (emp.status === 'Em Contratação') sectorCountMap[sec].contratando += 1;
    else sectorCountMap[sec].ativos += 1;
  });

  const secRows = Object.values(sectorCountMap).map((s) => [
    s.sector.toUpperCase(),
    String(s.ativos),
    String(s.ferias),
    String(s.atestado),
    String(s.contratando),
    String(s.ativos + s.ferias + s.atestado),
  ]);

  if (secRows.length > 0) {
    autoTable(doc, {
      startY: yPos,
      head: [['SETOR', 'ATIVOS', 'EM FÉRIAS', 'ATESTADO', 'EM CONTRATAÇÃO', 'EFETIVO TOTAL']],
      body: secRows,
      theme: 'grid',
      headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontSize: 7, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 7, cellPadding: 2.2, halign: 'center' },
      columnStyles: { 0: { fontStyle: 'bold', halign: 'left' } },
    });
    yPos = (doc as any).lastAutoTable.finalY + 5;
  }

  if (weekVacations.length > 0 || weekPenalties.length > 0) {
    const hrEventsBody: string[][] = [];
    weekVacations.forEach((v) => {
      hrEventsBody.push([
        'FÉRIAS PROGRAMADAS',
        v.employeeName,
        v.sector || '-',
        `${formatDateBR(v.startDate)} a ${formatDateBR(v.endDate)} (${v.durationDays}d)`,
      ]);
    });
    weekPenalties.forEach((p) => {
      hrEventsBody.push([
        'OCORRÊNCIA / BÔNUS',
        p.operator,
        p.infractionType || '-',
        `${formatDateBR(p.date)} — ${p.reason || ''}`,
      ]);
    });
    autoTable(doc, {
      startY: yPos,
      head: [['EVENTO', 'COLABORADOR', 'SETOR / TIPO', 'PERÍODO / DETALHES']],
      body: hrEventsBody,
      theme: 'grid',
      headStyles: { fillColor: [100, 116, 139], textColor: [255, 255, 255], fontSize: 6.9, fontStyle: 'bold', halign: 'center' },
      styles: { fontSize: 6.8, cellPadding: 2.1, halign: 'center' },
      columnStyles: { 1: { fontStyle: 'bold', halign: 'left' }, 3: { halign: 'left' } },
    });
  }

  // ==================== RODAPÉ PADRONIZADO ====================
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Manupackaging • Relatório Semanal Completo (Seg a Dom) • ${refPeriod}`,
      14,
      pageHeight - 8
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }

  return doc;
};
