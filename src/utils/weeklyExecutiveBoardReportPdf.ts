import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calcJumboUnits,
  formatJumboUnits,
  getRibbonMachineGoal,
  getRibbonTotalGoal,
} from './ribbonGoalsUtils';
import { calculateOeeMetrics } from './exportOeeReportPDF';
import { extractStopKeyword } from '../components/WeeklyProductionSummaryModal';
import {
  renderExecutiveTargetVsOeeChart,
  renderExecutiveStoppagesSummaryChart,
} from './weeklyReportCharts';
import { WeeklyCompleteReportParams } from './weeklyCompleteReportPdf';

const formatDateBR = (ymd: string): string => {
  if (!ymd || !ymd.includes('-')) return ymd || '-';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
};

const formatKg = (val: number | null | undefined): string => {
  const n = Number(val || 0);
  return `${n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} Kg`;
};

const formatTons = (kg: number | null | undefined): string => {
  const t = Number(kg || 0) / 1000;
  return `${t.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} T`;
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

function shiftDateISO(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function parseStopItems(
  rawMotive: string | undefined,
  fallbackMin: number,
  category: 'Manutenção' | 'Processo' | 'Outros' | 'Sem Trabalho'
): Array<{ keyword: string; durationMin: number }> {
  const results: Array<{ keyword: string; durationMin: number }> = [];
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
            (de && ate ? getDiffMin(de, ate) : 0) ||
            (fallbackMin > 0 ? Math.round(fallbackMin / arr.length) : 0);
          results.push({
            keyword: extractStopKeyword(mot, exp, category),
            durationMin: mins,
          });
        });
        return results;
      }
    } catch {}
  }

  results.push({
    keyword: extractStopKeyword(trimmed, '', category),
    durationMin: fallbackMin,
  });
  return results;
}

function matchRibbonMachine(machineName: string | undefined): 'Ghezzi' | 'Lintech' | 'Wultec' {
  const m = (machineName || '').toLowerCase().trim();
  if (m.includes('lintec') || m.includes('lintech')) return 'Lintech';
  if (
    m.includes('wultec') ||
    m.includes('ultech') ||
    m.includes('ultec') ||
    m.includes('wutec') ||
    m.includes('utec') ||
    m.includes('uteck')
  ) {
    return 'Wultec';
  }
  return 'Ghezzi';
}

function getPerformanceStatus(goalPct: number): string {
  if (goalPct >= 95) return 'NO ALVO';
  if (goalPct >= 75) return 'ATENÇÃO';
  return 'ABAIXO';
}

/**
 * Gera o Relatório Semanal Executivo para a Diretoria (1 página A4 enxuta),
 * consolidando apenas os indicadores críticos de todos os setores (Seg a Dom).
 */
export const generateWeeklyExecutiveBoardReportPDF = async (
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
  const nowFull = new Date().toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const refPeriod = `${formatDateBR(weekStart)} a ${formatDateBR(weekEnd)}`;

  const prevWeekStart = shiftDateISO(weekStart, -7);
  const prevWeekEnd = shiftDateISO(weekEnd, -7);

  // Thursday of the week defines the reference month for proportional goals
  const thursdayISO = shiftDateISO(weekStart, 3);
  const weekMidMonth = thursdayISO.slice(0, 7);
  const [mYear, mNum] = weekMidMonth.split('-').map(Number);
  const daysInWeekMonth = new Date(mYear, mNum, 0).getDate();

  const monthlyExtGoal = goals[weekMidMonth] || 1200000;
  const weeklyExtGoal = (monthlyExtGoal / daysInWeekMonth) * 7;
  const weeklyCastEachGoal = weeklyExtGoal / 2;

  const monthlyEremaGoal = eremaGoals[weekMidMonth] || 100000;
  const weeklyEremaGoal = (monthlyEremaGoal / daysInWeekMonth) * 7;

  const monthlyRibGoal = getRibbonTotalGoal(ribbonGoals, weekMidMonth);
  const weeklyRibGoal = (monthlyRibGoal / daysInWeekMonth) * 7;
  const weeklyGhezziGoal = (getRibbonMachineGoal(ribbonGoals, weekMidMonth, 'ghezzi') / daysInWeekMonth) * 7;
  const weeklyLintechGoal = (getRibbonMachineGoal(ribbonGoals, weekMidMonth, 'lintech') / daysInWeekMonth) * 7;
  const weeklyWultecGoal = (getRibbonMachineGoal(ribbonGoals, weekMidMonth, 'wultec') / daysInWeekMonth) * 7;

  const activeWasteLimit =
    extrusionWasteLimits[weekMidMonth] !== undefined
      ? extrusionWasteLimits[weekMidMonth]
      : extrusionWasteLimit || 8.0;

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
  const normalizeExtMachine = (m: string): 'Cast 1' | 'Cast 2' | 'Erema' => {
    const low = (m || '').toLowerCase();
    if (low.includes('erema')) return 'Erema';
    if (low.includes('2')) return 'Cast 2';
    return 'Cast 1';
  };

  interface ExtMachineBucket {
    net: number;
    gross: number;
    refuse: number; // ecoBP + ecoBM + borra
    ecoA: number;
    ecoBTotal: number;
    bags: number;
    manutMin: number;
    procMin: number;
    outrosMin: number;
    noWorkMin: number;
    totalStopMin: number;
  }

  const initExtBucket = (): ExtMachineBucket => ({
    net: 0,
    gross: 0,
    refuse: 0,
    ecoA: 0,
    ecoBTotal: 0,
    bags: 0,
    manutMin: 0,
    procMin: 0,
    outrosMin: 0,
    noWorkMin: 0,
    totalStopMin: 0,
  });

  const extCurr: Record<'Cast 1' | 'Cast 2' | 'Erema', ExtMachineBucket> = {
    'Cast 1': initExtBucket(),
    'Cast 2': initExtBucket(),
    Erema: initExtBucket(),
  };
  const extPrevTotals: Record<'Cast 1' | 'Cast 2' | 'Erema', number> = {
    'Cast 1': 0,
    'Cast 2': 0,
    Erema: 0,
  };

  const stopMotivesMap: Record<string, { label: string; sector: string; minutes: number }> = {};
  let plantManutMin = 0;
  let plantProcMin = 0;
  let plantOutrosMin = 0;
  let plantNoWorkMin = 0;

  extPrev.forEach((e) => {
    const mk = normalizeExtMachine(e.machine);
    extPrevTotals[mk] += Number(e.netWeight || 0);
  });

  extWeek.forEach((e) => {
    const mk = normalizeExtMachine(e.machine);
    const b = extCurr[mk];
    const net = Number(e.netWeight || 0);
    const gross = Number(e.grossWeight || 0);
    const ecoA = Number(e.ecoA || 0);
    const ecoBP = Number(e.ecoBP || 0);
    const ecoBM = Number(e.ecoBM || 0);
    const borra = Number(e.borraTotal || 0);
    const manut = Number(e.manutencaoMin || 0);
    const proc = Number(e.processoMin || 0);
    let outros = Number(e.outrosMin || 0);
    let nw = 0;
    if (e.isNoWorkDay) {
      nw = outros > 0 ? outros : 720;
      outros = 0;
    }

    b.net += net;
    b.gross += gross;
    b.refuse += ecoBP + ecoBM + borra;
    b.ecoA += ecoA;
    b.ecoBTotal += ecoBP + ecoBM;
    if (mk === 'Erema') {
      b.bags += Number(e.recycledBags || (net > 0 ? net / 1100 : 0));
    }
    b.manutMin += manut;
    b.procMin += proc;
    b.outrosMin += outros;
    b.noWorkMin += nw;
    b.totalStopMin += manut + proc + outros + nw;

    plantManutMin += manut;
    plantProcMin += proc;
    plantOutrosMin += outros;
    plantNoWorkMin += nw;

    const sectorLabel = mk === 'Erema' ? 'Reciclagem' : 'Extrusão';
    if (e.isNoWorkDay) {
      const kw = extractStopKeyword(e.noWorkReason || '', '', 'Sem Trabalho');
      const key = `${sectorLabel}|${kw}`;
      if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: kw, sector: sectorLabel, minutes: 0 };
      stopMotivesMap[key].minutes += nw;
    } else {
      parseStopItems(e.manutencaoMotivo, manut, 'Manutenção').forEach((s) => {
        const key = `${sectorLabel}|${s.keyword}`;
        if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: s.keyword, sector: sectorLabel, minutes: 0 };
        stopMotivesMap[key].minutes += s.durationMin;
      });
      parseStopItems(e.processoMotivo, proc, 'Processo').forEach((s) => {
        const key = `${sectorLabel}|${s.keyword}`;
        if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: s.keyword, sector: sectorLabel, minutes: 0 };
        stopMotivesMap[key].minutes += s.durationMin;
      });
      parseStopItems(e.outrosMotivo, outros, 'Outros').forEach((s) => {
        const key = `${sectorLabel}|${s.keyword}`;
        if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: s.keyword, sector: sectorLabel, minutes: 0 };
        stopMotivesMap[key].minutes += s.durationMin;
      });
    }
  });

  const castNetTotal = extCurr['Cast 1'].net + extCurr['Cast 2'].net;
  const castRefuseTotal = extCurr['Cast 1'].refuse + extCurr['Cast 2'].refuse;
  const castEcoBTotal = extCurr['Cast 1'].ecoBTotal + extCurr['Cast 2'].ecoBTotal;
  const castStopTotalMin = extCurr['Cast 1'].totalStopMin + extCurr['Cast 2'].totalStopMin;
  const castPrevNetTotal = extPrevTotals['Cast 1'] + extPrevTotals['Cast 2'];
  const castLossPct =
    castNetTotal + castRefuseTotal > 0
      ? (castRefuseTotal / (castNetTotal + castRefuseTotal)) * 100
      : 0;
  const eremaCircPct =
    castEcoBTotal > 0 ? (extCurr.Erema.net / castEcoBTotal) * 100 : 0;

  // ==================== AGGREGATE RIBBON CUTTING ====================
  interface RibBucket {
    net: number;
    rejected: number;
    gross: number;
    jumboM2: number;
    rolls: number;
    wasteKg: number;
    stopMin: number;
  }
  const initRib = (): RibBucket => ({
    net: 0,
    rejected: 0,
    gross: 0,
    jumboM2: 0,
    rolls: 0,
    wasteKg: 0,
    stopMin: 0,
  });

  const ribCurr: Record<'Ghezzi' | 'Lintech' | 'Wultec', RibBucket> = {
    Ghezzi: initRib(),
    Lintech: initRib(),
    Wultec: initRib(),
  };
  const ribPrevTotals: Record<'Ghezzi' | 'Lintech' | 'Wultec', number> = {
    Ghezzi: 0,
    Lintech: 0,
    Wultec: 0,
  };

  ribPrev.forEach((e) => {
    const mk = matchRibbonMachine(e.machine);
    ribPrevTotals[mk] += Number(e.producedM2 || 0);
  });

  ribWeek.forEach((e) => {
    const mk = matchRibbonMachine(e.machine);
    const b = ribCurr[mk];
    const net = Number(e.producedM2 || 0);
    const rej = Number(e.rejectedM2 || 0);
    const manut = Number(e.manutencaoMin || 0);
    const proc = Number(e.processoMin || 0);
    let outros = Number(e.outrosMin || 0);
    let nw = 0;
    let totStop = Number(e.stoppedMinutes || 0) || manut + proc + outros;
    if (e.isNoWorkDay) {
      nw = totStop > 0 ? totStop : 528;
      outros = 0;
      totStop = nw;
    }

    b.net += net;
    b.rejected += rej;
    b.gross += net + rej;
    b.jumboM2 += Number(e.jumboM2 || 0);
    b.rolls += Number(e.rollsCount || 0);
    b.wasteKg += Number(e.wasteWeight || 0);
    b.stopMin += totStop;

    plantManutMin += manut;
    plantProcMin += proc;
    plantOutrosMin += outros;
    plantNoWorkMin += nw;

    if (e.isNoWorkDay) {
      const kw = extractStopKeyword(e.noWorkReason || '', '', 'Sem Trabalho');
      const key = `Corte Fita|${kw}`;
      if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: kw, sector: 'Corte Fita', minutes: 0 };
      stopMotivesMap[key].minutes += nw;
    } else {
      parseStopItems(e.manutencaoMotivo, manut, 'Manutenção').forEach((s) => {
        const key = `Corte Fita|${s.keyword}`;
        if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: s.keyword, sector: 'Corte Fita', minutes: 0 };
        stopMotivesMap[key].minutes += s.durationMin;
      });
      parseStopItems(e.processoMotivo, proc, 'Processo').forEach((s) => {
        const key = `Corte Fita|${s.keyword}`;
        if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: s.keyword, sector: 'Corte Fita', minutes: 0 };
        stopMotivesMap[key].minutes += s.durationMin;
      });
      parseStopItems(e.outrosMotivo || e.stoppedReason, outros, 'Outros').forEach((s) => {
        const key = `Corte Fita|${s.keyword}`;
        if (!stopMotivesMap[key]) stopMotivesMap[key] = { label: s.keyword, sector: 'Corte Fita', minutes: 0 };
        stopMotivesMap[key].minutes += s.durationMin;
      });
    }
  });

  const ribNetTotal = ribCurr.Ghezzi.net + ribCurr.Lintech.net + ribCurr.Wultec.net;
  const ribGrossTotal = ribCurr.Ghezzi.gross + ribCurr.Lintech.gross + ribCurr.Wultec.gross;
  const ribJumboTotal = ribCurr.Ghezzi.jumboM2 + ribCurr.Lintech.jumboM2 + ribCurr.Wultec.jumboM2;
  const ribRollsTotal = ribCurr.Ghezzi.rolls + ribCurr.Lintech.rolls + ribCurr.Wultec.rolls;
  const ribStopTotalMin = ribCurr.Ghezzi.stopMin + ribCurr.Lintech.stopMin + ribCurr.Wultec.stopMin;
  const ribPrevNetTotal = ribPrevTotals.Ghezzi + ribPrevTotals.Lintech + ribPrevTotals.Wultec;
  const ribYieldPct = ribGrossTotal > 0 ? (ribNetTotal / ribGrossTotal) * 100 : 100;

  // ==================== OEE, MAINTENANCE, STOCK & HR ====================
  const weeklyOee = calculateOeeMetrics({
    productionData: extWeek,
    ribbonEntries: ribWeek,
    period: refPeriod,
  });

  const findOee = (name: string) =>
    weeklyOee.machines.find((m) => m.name.toLowerCase().includes(name.toLowerCase()));

  const weekMaintOpened = (maintenanceIssues || []).filter((iss) => {
    const dt = (iss.createdAt || '').slice(0, 10);
    return dt >= weekStart && dt <= weekEnd;
  });
  const pendingMaint = (maintenanceIssues || []).filter((i) => i.status !== 'Resolvido');
  const criticalMaint = pendingMaint.filter(
    (i) => i.priority === 'Alta' || i.priority === 'Crítica'
  );

  const sortedStock = [...(stockEntries || [])].sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  const weekStock = sortedStock.find((s) => s.date <= weekEnd) || sortedStock[0] || null;
  const stockFabricaKg = weekStock
    ? weekStock.items
        .filter(
          (i) =>
            (i.location || '').toLowerCase().includes('fábrica') ||
            (i.location || '').toLowerCase().includes('fabrica')
        )
        .reduce((a, b) => a + Number(b.quantity || 0), 0)
    : 0;
  const stockGalpaoKg = weekStock
    ? weekStock.items
        .filter(
          (i) =>
            (i.location || '').toLowerCase().includes('galpão') ||
            (i.location || '').toLowerCase().includes('galpao')
        )
        .reduce((a, b) => a + Number(b.quantity || 0), 0)
    : 0;

  let hrActive = 0;
  let hrExt = 0;
  let hrRib = 0;
  let hrRec = 0;
  let hrOthers = 0;
  let hrFerias = 0;
  let hrAtestado = 0;
  (employees || []).forEach((emp) => {
    if (emp.status === 'Desligado' || emp.status === 'Vaga Excluída' || emp.isSilenced) return;
    if (emp.status === 'Férias') hrFerias += 1;
    else if (emp.status === 'Atestado') hrAtestado += 1;
    else if (emp.status !== 'Em Contratação') {
      hrActive += 1;
      const sec = (emp.sector || '').toLowerCase();
      if (sec.includes('fita') || sec.includes('corte')) hrRib += 1;
      else if (sec.includes('recicl') || sec.includes('erema')) hrRec += 1;
      else if (sec.includes('extrus')) hrExt += 1;
      else hrOthers += 1;
    }
  });
  const weekVacationsCount = (vacations || []).filter(
    (v) => v.startDate <= weekEnd && v.endDate >= weekStart
  ).length;
  const weekPenaltiesCount = (operatorPenalties || []).filter(
    (p) => p.date >= weekStart && p.date <= weekEnd
  ).length;

  const topStopMotives = Object.values(stopMotivesMap)
    .filter((m) => m.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  const extPctGoal = weeklyExtGoal > 0 ? (castNetTotal / weeklyExtGoal) * 100 : 0;
  const eremaPctGoal = weeklyEremaGoal > 0 ? (extCurr.Erema.net / weeklyEremaGoal) * 100 : 0;
  const ribPctGoal = weeklyRibGoal > 0 ? (ribNetTotal / weeklyRibGoal) * 100 : 0;

  // ==================== RENDER COMPACT CHARTS ====================
  const chartLeft = renderExecutiveTargetVsOeeChart({
    title: 'Atingimento de Meta (%) vs OEE (%)',
    subtitle: 'Eficiência semanal por máquina (Alvo 100%)',
    items: [
      {
        label: 'Cast 1',
        goalPct: weeklyCastEachGoal > 0 ? (extCurr['Cast 1'].net / weeklyCastEachGoal) * 100 : 0,
        oeePct: findOee('Cast 1')?.oeePct || 0,
      },
      {
        label: 'Cast 2',
        goalPct: weeklyCastEachGoal > 0 ? (extCurr['Cast 2'].net / weeklyCastEachGoal) * 100 : 0,
        oeePct: findOee('Cast 2')?.oeePct || 0,
      },
      {
        label: 'Erema',
        goalPct: eremaPctGoal,
        oeePct: findOee('Erema')?.oeePct || 0,
      },
      {
        label: 'Ghezzi',
        goalPct: weeklyGhezziGoal > 0 ? (ribCurr.Ghezzi.net / weeklyGhezziGoal) * 100 : 0,
        oeePct: findOee('Ghezzi')?.oeePct || 0,
      },
      {
        label: 'Lintech',
        goalPct: weeklyLintechGoal > 0 ? (ribCurr.Lintech.net / weeklyLintechGoal) * 100 : 0,
        oeePct: findOee('Lintech')?.oeePct || 0,
      },
      {
        label: 'Wultec',
        goalPct: weeklyWultecGoal > 0 ? (ribCurr.Wultec.net / weeklyWultecGoal) * 100 : 0,
        oeePct: findOee('Wultec')?.oeePct || 0,
      },
    ],
  });

  const chartRight = renderExecutiveStoppagesSummaryChart({
    title: 'Paradas da Planta (Horas) & Gargalos',
    subtitle: 'Tempo parado consolidado e principais ofensores',
    categories: [
      { label: 'Manutenção', minutes: plantManutMin, color: '#dc2626' },
      { label: 'Processo', minutes: plantProcMin, color: '#f59e0b' },
      { label: 'Outros', minutes: plantOutrosMin, color: '#64748b' },
      { label: 'Sem Trabalho', minutes: plantNoWorkMin, color: '#94a3b8' },
    ],
    topMotives: topStopMotives,
  });

  // ==================== BUILD 1-PAGE EXECUTIVE A4 LAYOUT ====================
  // Top Navy Header Bar
  doc.setFillColor(15, 23, 42);
  doc.rect(14, 8, contentW, 3.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text('MANUPACKAGING', 14, 17.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(37, 99, 235);
  doc.text('RESUMO EXECUTIVO SEMANAL — DIRETORIA (TODOS OS SETORES)', 14, 22.5);

  const logoSize = 11.5;
  const logoX = pageWidth - 14 - logoSize;
  const logoY = 13;
  const rightTextX = logoX - 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(15, 23, 42);
  doc.text(`SEMANA (SEG–DOM): ${refPeriod}`, rightTextX, 17.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Emissão: ${nowFull}`, rightTextX, 22.2, { align: 'right' });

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

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.line(14, 25.5, pageWidth - 14, 25.5);

  // ==================== BLOCO 1: 4 EXECUTIVE KPI CARDS ====================
  let yPos = 28;
  const kpiGap = 3.2;
  const kpiW = (contentW - kpiGap * 3) / 4;
  const kpiH = 22.5;

  const kpiCards = [
    {
      label: 'EXTRUSÃO (CAST 1+2)',
      value: formatTons(castNetTotal),
      line1: `Meta: ${formatPct(extPctGoal)} · Var: ${formatDeltaPct(castNetTotal, castPrevNetTotal)}`,
      line2: `Perda: ${formatPct(castLossPct)} (Lim: ${formatPct(activeWasteLimit)})`,
      fill: [239, 246, 255] as [number, number, number],
      border: [191, 219, 254] as [number, number, number],
      accent: [37, 99, 235] as [number, number, number],
    },
    {
      label: 'RECICLAGEM (EREMA)',
      value: formatKg(extCurr.Erema.net),
      line1: `Meta: ${formatPct(eremaPctGoal)} · Var: ${formatDeltaPct(extCurr.Erema.net, extPrevTotals.Erema)}`,
      line2: `${Math.round(extCurr.Erema.bags)} bags · Circul.: ${formatPct(eremaCircPct)}`,
      fill: [236, 253, 245] as [number, number, number],
      border: [167, 243, 208] as [number, number, number],
      accent: [5, 150, 105] as [number, number, number],
    },
    {
      label: 'CORTE DE FITA',
      value: formatM2(ribNetTotal),
      line1: `Meta: ${formatPct(ribPctGoal)} · Var: ${formatDeltaPct(ribNetTotal, ribPrevNetTotal)}`,
      line2: `Rend: ${formatPct(ribYieldPct)} · ${ribRollsTotal.toLocaleString('pt-BR')} rolos`,
      fill: [240, 253, 250] as [number, number, number],
      border: [153, 246, 228] as [number, number, number],
      accent: [13, 148, 136] as [number, number, number],
    },
    {
      label: 'OEE & PLANTA GLOBAL',
      value: `OEE ${formatPct(weeklyOee.plantAverage.oeePct)}`,
      line1: `Disp: ${formatPct(weeklyOee.plantAverage.availabilityPct)} · Paradas: ${formatHoursMin(castStopTotalMin + extCurr.Erema.totalStopMin + ribStopTotalMin)}`,
      line2: `Manut. Aberta: ${pendingMaint.length} (${criticalMaint.length} crít.)`,
      fill: [248, 250, 252] as [number, number, number],
      border: [203, 213, 225] as [number, number, number],
      accent: [79, 70, 229] as [number, number, number],
    },
  ];

  kpiCards.forEach((c, idx) => {
    const x = 14 + idx * (kpiW + kpiGap);
    doc.setFillColor(c.fill[0], c.fill[1], c.fill[2]);
    doc.setDrawColor(c.border[0], c.border[1], c.border[2]);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, yPos, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(c.accent[0], c.accent[1], c.accent[2]);
    doc.text(c.label, x + 2.8, yPos + 4.8);

    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(c.value, x + 2.8, yPos + 11.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(51, 65, 85);
    doc.text(c.line1, x + 2.8, yPos + 16.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(c.line2, x + 2.8, yPos + 20.2);
  });

  yPos += kpiH + 4.5;

  // ==================== BLOCO 2: TABELA CONSOLIDADA DE TODOS OS SETORES ====================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text('1. RESULTADO CONSOLIDADO POR SETOR E LINHA PRODUTIVA', 14, yPos);
  yPos += 2;

  const cast1GoalPct = weeklyCastEachGoal > 0 ? (extCurr['Cast 1'].net / weeklyCastEachGoal) * 100 : 0;
  const cast2GoalPct = weeklyCastEachGoal > 0 ? (extCurr['Cast 2'].net / weeklyCastEachGoal) * 100 : 0;
  const cast1Loss =
    extCurr['Cast 1'].net + extCurr['Cast 1'].refuse > 0
      ? (extCurr['Cast 1'].refuse / (extCurr['Cast 1'].net + extCurr['Cast 1'].refuse)) * 100
      : 0;
  const cast2Loss =
    extCurr['Cast 2'].net + extCurr['Cast 2'].refuse > 0
      ? (extCurr['Cast 2'].refuse / (extCurr['Cast 2'].net + extCurr['Cast 2'].refuse)) * 100
      : 0;

  const ghezziGoalPct = weeklyGhezziGoal > 0 ? (ribCurr.Ghezzi.net / weeklyGhezziGoal) * 100 : 0;
  const lintechGoalPct = weeklyLintechGoal > 0 ? (ribCurr.Lintech.net / weeklyLintechGoal) * 100 : 0;
  const wultecGoalPct = weeklyWultecGoal > 0 ? (ribCurr.Wultec.net / weeklyWultecGoal) * 100 : 0;

  const ghezziYield = ribCurr.Ghezzi.gross > 0 ? (ribCurr.Ghezzi.net / ribCurr.Ghezzi.gross) * 100 : 100;
  const lintechYield = ribCurr.Lintech.gross > 0 ? (ribCurr.Lintech.net / ribCurr.Lintech.gross) * 100 : 100;
  const wultecYield = ribCurr.Wultec.gross > 0 ? (ribCurr.Wultec.net / ribCurr.Wultec.gross) * 100 : 100;

  const avgExtOee =
    ((findOee('Cast 1')?.oeePct || 0) + (findOee('Cast 2')?.oeePct || 0)) / 2;
  const avgRibOee =
    ((findOee('Ghezzi')?.oeePct || 0) +
      (findOee('Lintech')?.oeePct || 0) +
      (findOee('Wultec')?.oeePct || 0)) /
    3;

  const sectorTableRows = [
    [
      'Extrusão · Cast 1',
      formatKg(extCurr['Cast 1'].net),
      formatKg(weeklyCastEachGoal),
      formatPct(cast1GoalPct),
      formatDeltaPct(extCurr['Cast 1'].net, extPrevTotals['Cast 1']),
      `Perda ${formatPct(cast1Loss)}`,
      formatHoursMin(extCurr['Cast 1'].totalStopMin),
      formatPct(findOee('Cast 1')?.oeePct || 0),
      getPerformanceStatus(cast1GoalPct),
    ],
    [
      'Extrusão · Cast 2',
      formatKg(extCurr['Cast 2'].net),
      formatKg(weeklyCastEachGoal),
      formatPct(cast2GoalPct),
      formatDeltaPct(extCurr['Cast 2'].net, extPrevTotals['Cast 2']),
      `Perda ${formatPct(cast2Loss)}`,
      formatHoursMin(extCurr['Cast 2'].totalStopMin),
      formatPct(findOee('Cast 2')?.oeePct || 0),
      getPerformanceStatus(cast2GoalPct),
    ],
    [
      'SUBTOTAL EXTRUSÃO (CAST 1+2)',
      formatKg(castNetTotal),
      formatKg(weeklyExtGoal),
      formatPct(extPctGoal),
      formatDeltaPct(castNetTotal, castPrevNetTotal),
      `Perda ${formatPct(castLossPct)}`,
      formatHoursMin(castStopTotalMin),
      formatPct(avgExtOee),
      getPerformanceStatus(extPctGoal),
    ],
    [
      'Reciclagem · Erema 1',
      `${formatKg(extCurr.Erema.net)} (${Math.round(extCurr.Erema.bags)}b)`,
      formatKg(weeklyEremaGoal),
      formatPct(eremaPctGoal),
      formatDeltaPct(extCurr.Erema.net, extPrevTotals.Erema),
      `Circ. ${formatPct(eremaCircPct)}`,
      formatHoursMin(extCurr.Erema.totalStopMin),
      formatPct(findOee('Erema')?.oeePct || 0),
      getPerformanceStatus(eremaPctGoal),
    ],
    [
      'Corte de Fita · Ghezzi',
      formatM2(ribCurr.Ghezzi.net),
      formatM2(weeklyGhezziGoal),
      formatPct(ghezziGoalPct),
      formatDeltaPct(ribCurr.Ghezzi.net, ribPrevTotals.Ghezzi),
      `Rend. ${formatPct(ghezziYield)}`,
      formatHoursMin(ribCurr.Ghezzi.stopMin),
      formatPct(findOee('Ghezzi')?.oeePct || 0),
      getPerformanceStatus(ghezziGoalPct),
    ],
    [
      'Corte de Fita · Lintech',
      formatM2(ribCurr.Lintech.net),
      formatM2(weeklyLintechGoal),
      formatPct(lintechGoalPct),
      formatDeltaPct(ribCurr.Lintech.net, ribPrevTotals.Lintech),
      `Rend. ${formatPct(lintechYield)}`,
      formatHoursMin(ribCurr.Lintech.stopMin),
      formatPct(findOee('Lintech')?.oeePct || 0),
      getPerformanceStatus(lintechGoalPct),
    ],
    [
      'Corte de Fita · Wultec',
      formatM2(ribCurr.Wultec.net),
      formatM2(weeklyWultecGoal),
      formatPct(wultecGoalPct),
      formatDeltaPct(ribCurr.Wultec.net, ribPrevTotals.Wultec),
      `Rend. ${formatPct(wultecYield)}`,
      formatHoursMin(ribCurr.Wultec.stopMin),
      formatPct(findOee('Wultec')?.oeePct || 0),
      getPerformanceStatus(wultecGoalPct),
    ],
    [
      'SUBTOTAL CORTE DE FITA',
      formatM2(ribNetTotal),
      formatM2(weeklyRibGoal),
      formatPct(ribPctGoal),
      formatDeltaPct(ribNetTotal, ribPrevNetTotal),
      `Rend. ${formatPct(ribYieldPct)}`,
      formatHoursMin(ribStopTotalMin),
      formatPct(avgRibOee),
      getPerformanceStatus(ribPctGoal),
    ],
  ];

  autoTable(doc, {
    startY: yPos,
    margin: { left: 14, right: 14 },
    head: [[
      'SETOR / LINHA',
      'REALIZADO',
      'META SEM.',
      'ATING. %',
      'VAR. SEM.',
      'PERDA / REND.',
      'PARADAS',
      'OEE %',
      'STATUS',
    ]],
    body: sectorTableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 6.4,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.7,
    },
    styles: {
      fontSize: 6.4,
      cellPadding: 1.65,
      halign: 'center',
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 40 },
      1: { fontStyle: 'bold' },
      3: { fontStyle: 'bold' },
      8: { fontStyle: 'bold', cellWidth: 16 },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const rowIdx = data.row.index;
      if (rowIdx === 2) {
        data.cell.styles.fillColor = [239, 246, 255];
        data.cell.styles.fontStyle = 'bold';
      } else if (rowIdx === 7) {
        data.cell.styles.fillColor = [240, 253, 250];
        data.cell.styles.fontStyle = 'bold';
      } else if (rowIdx === 3) {
        data.cell.styles.fillColor = [236, 253, 245];
      }

      if (data.column.index === 8) {
        const val = String(data.cell.raw || '');
        if (val === 'NO ALVO') data.cell.styles.textColor = [5, 150, 105];
        else if (val === 'ATENÇÃO') data.cell.styles.textColor = [217, 119, 6];
        else data.cell.styles.textColor = [220, 38, 38];
      }
      if (data.column.index === 4) {
        const val = String(data.cell.raw || '');
        if (val.startsWith('+')) data.cell.styles.textColor = [5, 150, 105];
        else if (val.startsWith('-')) data.cell.styles.textColor = [220, 38, 38];
      }
    },
  });

  yPos = (doc as any).lastAutoTable.finalY + 4.5;

  // ==================== BLOCO 3: 2 GRÁFICOS EXECUTIVOS LADO A LADO ====================
  const chartGap = 4;
  const chartW = (contentW - chartGap) / 2;
  const chartH = 52;
  doc.addImage(chartLeft, 'JPEG', 14, yPos, chartW, chartH);
  doc.addImage(chartRight, 'JPEG', 14 + chartW + chartGap, yPos, chartW, chartH);
  yPos += chartH + 4.5;

  // ==================== BLOCO 4: SETORES DE APOIO (MANUTENÇÃO, ESTOQUE & RH) ====================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text('2. SÍNTESE EXECUTIVA DOS SETORES DE APOIO (MANUTENÇÃO, ESTOQUE & PESSOAL)', 14, yPos);
  yPos += 2;

  const topMotTxt =
    topStopMotives.length > 0
      ? `${topStopMotives[0].label} (${topStopMotives[0].sector}: ${formatHoursMin(topStopMotives[0].minutes)})`
      : 'Sem paradas críticas detalhadas';

  const stockSummaryText = weekStock
    ? `Inventário ${formatDateBR(weekStock.date)}: ${formatKg(weekStock.totalWeight)} (${formatTons(weekStock.totalWeight)})`
    : 'Sem inventário de estoque registrado';
  const stockDetailText = weekStock
    ? `Fábrica: ${formatKg(stockFabricaKg)}  |  Galpão: ${formatKg(stockGalpaoKg)}  |  Consumo Jumbos: ${formatJumboUnits(calcJumboUnits(ribJumboTotal))}`
    : `Consumo Jumbos Corte de Fita: ${formatJumboUnits(calcJumboUnits(ribJumboTotal))}`;

  const supportRows = [
    [
      'MANUTENÇÃO & PARADAS',
      `Abertos na semana: ${weekMaintOpened.length}  |  Pendentes ativos: ${pendingMaint.length} (${criticalMaint.length} Alta/Crítica)`,
      `Maior gargalo: ${topMotTxt}`,
    ],
    [
      'ESTOQUE & INSUMOS',
      stockSummaryText,
      stockDetailText,
    ],
    [
      'GESTÃO DE PESSOAL (RH)',
      `Efetivo Ativo: ${hrActive} (Ext: ${hrExt} · Fita: ${hrRib} · Rec: ${hrRec} · Outros: ${hrOthers})`,
      `Férias: ${hrFerias} (${weekVacationsCount} prog. sem.)  |  Atestados: ${hrAtestado}  |  Ocorr. Bônus: ${weekPenaltiesCount}`,
    ],
  ];

  autoTable(doc, {
    startY: yPos,
    margin: { left: 14, right: 14 },
    head: [['ÁREA DE APOIO', 'INDICADOR CHAVE DA SEMANA', 'DETALHAMENTO EXECUTIVO']],
    body: supportRows,
    theme: 'grid',
    headStyles: {
      fillColor: [51, 65, 85],
      textColor: [255, 255, 255],
      fontSize: 6.4,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 1.6,
    },
    styles: {
      fontSize: 6.5,
      cellPadding: 1.7,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 38, textColor: [15, 23, 42] },
      1: { cellWidth: 69 },
      2: { cellWidth: 75 },
    },
  });

  yPos = (doc as any).lastAutoTable.finalY + 4.5;

  // ==================== BLOCO 5: PONTOS DE ATENÇÃO PARA A DIRETORIA ====================
  const bullets: string[] = [];

  bullets.push(
    `Entregas da Semana: Extrusão atingiu ${formatPct(extPctGoal)} da meta (${formatTons(castNetTotal)}, ${formatDeltaPct(castNetTotal, castPrevNetTotal)} vs semana anterior), Reciclagem Erema ${formatPct(eremaPctGoal)} (${formatKg(extCurr.Erema.net)}) e Corte de Fita ${formatPct(ribPctGoal)} (${formatM2(ribNetTotal)}, ${formatDeltaPct(ribNetTotal, ribPrevNetTotal)} vs semana anterior).`
  );

  if (castLossPct > activeWasteLimit) {
    bullets.push(
      `Alerta de Qualidade / Perda (Extrusão): Refugo da semana em ${formatPct(castLossPct)}, acima do limite operacional de ${formatPct(activeWasteLimit)} (${formatKg(castRefuseTotal)} em Eco B + Borra). Corte de Fita manteve rendimento líquido de ${formatPct(ribYieldPct)}.`
    );
  } else {
    bullets.push(
      `Qualidade & Rendimento: Perda da Extrusão controlada em ${formatPct(castLossPct)} (dentro do teto de ${formatPct(activeWasteLimit)}). Corte de Fita operou com rendimento líquido de ${formatPct(ribYieldPct)} e reaproveitamento Erema de ${formatPct(eremaCircPct)} sobre o Eco B.`
    );
  }

  const totalPlantStopMin = castStopTotalMin + extCurr.Erema.totalStopMin + ribStopTotalMin;
  bullets.push(
    `Eficiência & Gargalos: OEE médio da planta em ${formatPct(weeklyOee.plantAverage.oeePct)} (Disponibilidade ${formatPct(weeklyOee.plantAverage.availabilityPct)}). Somatório de paradas foi de ${formatHoursMin(totalPlantStopMin)}, com maior impacto em ${topMotTxt}.`
  );

  bullets.push(
    `Manutenção & Recursos: ${criticalMaint.length > 0 ? `${criticalMaint.length} solicitação(ões) de manutenção de prioridade Alta/Crítica aguardando resolução.` : 'Sem pendências críticas de manutenção.'} Quadro com ${hrActive} colaboradores ativos${hrFerias + hrAtestado > 0 ? ` (${hrFerias} férias / ${hrAtestado} atestado)` : ''}${weekStock ? ` e estoque total de ${formatTons(weekStock.totalWeight)}.` : '.'}`
  );

  const boxHeight = Math.max(32, Math.min(44, pageHeight - 13 - yPos));
  if (yPos + 28 > pageHeight - 12) {
    doc.addPage();
    yPos = 18;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.45);
  doc.roundedRect(14, yPos, contentW, boxHeight, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text('3. SÍNTESE EXECUTIVA & PONTOS DE ATENÇÃO PARA A DIRETORIA', 17.5, yPos + 5.2);

  let bY = yPos + 9.5;
  bullets.forEach((b) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(`• ${b}`, contentW - 7);
    doc.text(wrapped, 17.5, bY);
    bY += wrapped.length * 3.1 + 1.2;
  });

  // ==================== RODAPÉ ====================
  const totalPages = (doc as any).internal.getNumberOfPages();
  const emitter = loggedUser?.name || loggedUser?.registration || 'Gestão Industrial';
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(14, pageHeight - 11.5, pageWidth - 14, pageHeight - 11.5);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Manupackaging • Relatório Semanal Executivo (Diretoria) • Seg–Dom: ${refPeriod} • Emitido por: ${emitter}`,
      14,
      pageHeight - 7
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }

  return doc;
};
