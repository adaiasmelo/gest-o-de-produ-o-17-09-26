import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Employee, ProductionEntry, RibbonCuttingEntry, Shift, SystemUser } from '../types';
import { GOAL_VALUE } from '../constants';
import { calculateOeeMetrics } from './exportOeeReportPDF';
import { extractStopKeyword } from '../components/WeeklyProductionSummaryModal';
import {
  getRibbonEffectiveCategoryStops,
  isRibbonStopExcludedFromAbatement,
  isStopNoGoalAbatement,
} from './bonusRuleHelpers';
import { getRibbonTotalGoal } from './ribbonGoalsUtils';
import { getEremaStandardGoal, getRibbonShiftConfigForDate } from './ribbonStandardGoals';
import {
  BinaryShiftGroup,
  buildAnnualOperatorShiftHints,
  classifyAnnualShiftBinary,
} from './shiftUtils';
import {
  MANU_COLORS,
  renderAnnualEremaAndRibbonChart,
  renderAnnualMaterialAndWasteDonutChart,
  renderAnnualMonthlyProdAndLossChart,
  renderAnnualOeeCorporateChart,
  renderAnnualProcessMassBalanceChart,
  renderAnnualProcessParetoChart,
  renderAnnualProcessStopsTrendChart,
} from './annualProcessCharts';

export interface AnnualProcessReportParams {
  year: string;
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  goals: Record<string, number>;
  eremaGoals: Record<string, number>;
  ribbonGoals: Record<string, any>;
  extrusionWasteLimit: number;
  extrusionWasteLimits: Record<string, number>;
  loggedUser: SystemUser | null;
  systemLogo?: string;
  availableShifts?: Shift[];
  employees?: Employee[];
}

const DEFAULT_COMPANY_LOGO =
  'https://static.wixstatic.com/media/765089_472b535780514937a09c07be49495392~mv2.png';

const MONTH_NAMES_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

// Paleta Oficial Manupackaging (Fitasa & Amazônia)
const COL_PETROL: [number, number, number] = [6, 82, 102]; // #065266
const COL_LIME: [number, number, number] = [157, 187, 40]; // #9DBB28
const COL_OLIVE: [number, number, number] = [199, 216, 109]; // #C7D86D
const COL_CYAN: [number, number, number] = [82, 153, 176]; // #5299B0
const COL_INK: [number, number, number] = [15, 23, 42];
const COL_SLATE: [number, number, number] = [51, 65, 85];
const COL_MUTED: [number, number, number] = [100, 116, 139];
const COL_SURFACE: [number, number, number] = [247, 250, 251];
const COL_BORDER: [number, number, number] = [206, 224, 230];
const COL_RED: [number, number, number] = [220, 38, 38];

const sanitizePdf = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/→/g, '->')
    .replace(/•/g, '-')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'");
};

const fmtKg = (v: number): string =>
  `${Math.round(v || 0).toLocaleString('pt-BR')} kg`;

const fmtTon = (v: number): string =>
  `${((v || 0) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`;

const fmtM2 = (v: number): string =>
  `${Math.round(v || 0).toLocaleString('pt-BR')} m2`;

const fmtPct = (v: number, digits = 1): string =>
  `${(isFinite(v) ? v : 0).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;

const fmtHrs = (min: number): string =>
  `${(min / 60).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;

const preloadImageAsDataUrl = (
  url: string
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> => {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    if (url.startsWith('data:image/')) {
      const format = url.includes('jpeg') || url.includes('jpg') ? 'JPEG' : 'PNG';
      resolve({ dataUrl: url, format });
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 256;
        canvas.height = img.naturalHeight || 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
};

export function getAvailableReportYears(
  productionData: ProductionEntry[],
  ribbonEntries: RibbonCuttingEntry[]
): string[] {
  const years = new Set<string>();
  const currentYear = String(new Date().getFullYear());
  years.add(currentYear);
  productionData.forEach((e) => {
    if (e?.date && /^\d{4}-/.test(e.date)) years.add(e.date.slice(0, 4));
  });
  ribbonEntries.forEach((e) => {
    if (e?.date && /^\d{4}-/.test(e.date)) years.add(e.date.slice(0, 4));
  });
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

function normalizeCastMachine(machine: string | undefined): 'Cast 1' | 'Cast 2' | 'Erema' {
  const m = (machine || '').toLowerCase();
  if (m.includes('erema')) return 'Erema';
  if (m.includes('cast 2') || m.includes('c2')) return 'Cast 2';
  return 'Cast 1';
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

function getRibbonEntryProducedM2(e: any): number {
  const direct = Number(e?.producedM2 || 0);
  if (direct > 0) return direct;
  if (Array.isArray(e?.jumboItems) && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc: number, it: any) => acc + Number(it?.producedM2 || 0), 0);
  }
  return 0;
}

function getRibbonEntryRejectedM2(e: any): number {
  const direct = Number(e?.rejectedM2 || 0);
  if (direct > 0) return direct;
  if (Array.isArray(e?.jumboItems) && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc: number, it: any) => acc + Number(it?.rejectedM2 || 0), 0);
  }
  return 0;
}

function getRibbonEntryRollsCount(e: any): number {
  const direct = Number(e?.rollsCount || 0);
  if (direct > 0) return direct;
  if (Array.isArray(e?.jumboItems) && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc: number, it: any) => acc + Number(it?.rollsCount || 0), 0);
  }
  return 0;
}

function parseStopItems(
  rawMotive: string | undefined,
  fallbackMin: number,
  category: 'Manutenção' | 'Processo' | 'Outros' | 'Sem Trabalho'
): Array<{ keyword: string; durationMin: number; rawText: string; noGoalAbatement: boolean }> {
  const results: Array<{ keyword: string; durationMin: number; rawText: string; noGoalAbatement: boolean }> = [];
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
    rawText: trimmed,
    noGoalAbatement: false,
  });
  return results;
}

export async function generateAnnualProcessReportPDF(
  params: AnnualProcessReportParams
): Promise<jsPDF> {
  const {
    year,
    productionData,
    ribbonEntries,
    goals,
    eremaGoals,
    ribbonGoals,
    extrusionWasteLimit,
    extrusionWasteLimits,
    loggedUser,
    systemLogo,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const marginX = 16;
  const contentW = pageW - marginX * 2; // 178

  const logoSrc =
    systemLogo ||
    (typeof window !== 'undefined' ? localStorage.getItem('manupackaging_system_logo') : null) ||
    DEFAULT_COMPANY_LOGO;
  const loadedLogo = await preloadImageAsDataUrl(logoSrc);
  const emissionDate = new Date().toLocaleDateString('pt-BR');
  const emissionTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  // ==================== 1. AGREGAÇÃO DE DADOS DO ANO ====================
  const yearPrefix = `${year}-`;
  const extYearEntries = productionData.filter((e) => e && typeof e.date === 'string' && e.date.startsWith(yearPrefix));
  const ribYearEntries = ribbonEntries.filter((e) => e && typeof e.date === 'string' && e.date.startsWith(yearPrefix));

  interface MonthBucket {
    monthNum: number;
    monthKey: string;
    label: string;
    cast1Kg: number;
    cast2Kg: number;
    extGrossKg: number;
    extTaraKg: number;
    extNetKg: number;
    extGoalKg: number;
    extEcoA: number;
    extEcoBP: number;
    extEcoBM: number;
    extBorra: number;
    extRecycledUsedKg: number;
    extKgPerHourSum: number;
    extKgPerHourCount: number;
    extVolumes: number;
    eremaNetKg: number;
    eremaBags: number;
    eremaGoalKg: number;
    ribNetM2: number;
    ribRejectedM2: number;
    ribRolls: number;
    ribGoalM2: number;
    procMin: number;
    manutMin: number;
    outrosMin: number;
    noWorkMin: number;
    ribProcMin: number;
    ribTotalStopMin: number;
  }

  const months: MonthBucket[] = MONTH_NAMES_SHORT.map((lbl, idx) => {
    const mNum = idx + 1;
    const mKey = `${year}-${String(mNum).padStart(2, '0')}`;
    const extGoal = Number(goals?.[mKey] || GOAL_VALUE || 0);
    const ribGoal = getRibbonTotalGoal(ribbonGoals, mKey);
    const eremaDaily = getEremaStandardGoal();
    const eremaGoal = Number(eremaGoals?.[mKey] || eremaDaily * 26 * 2);
    return {
      monthNum: mNum,
      monthKey: mKey,
      label: lbl,
      cast1Kg: 0,
      cast2Kg: 0,
      extGrossKg: 0,
      extTaraKg: 0,
      extNetKg: 0,
      extGoalKg: extGoal,
      extEcoA: 0,
      extEcoBP: 0,
      extEcoBM: 0,
      extBorra: 0,
      extRecycledUsedKg: 0,
      extKgPerHourSum: 0,
      extKgPerHourCount: 0,
      extVolumes: 0,
      eremaNetKg: 0,
      eremaBags: 0,
      eremaGoalKg: eremaGoal,
      ribNetM2: 0,
      ribRejectedM2: 0,
      ribRolls: 0,
      ribGoalM2: ribGoal,
      procMin: 0,
      manutMin: 0,
      outrosMin: 0,
      noWorkMin: 0,
      ribProcMin: 0,
      ribTotalStopMin: 0,
    };
  });

  const shiftLookupCtx = buildAnnualOperatorShiftHints(
    extYearEntries,
    params.employees,
    params.availableShifts
  );

  const shiftStats: Record<
    BinaryShiftGroup,
    { shift: BinaryShiftGroup; netKg: number; lossKg: number; ecoA: number; procMin: number; kgHrSum: number; kgHrCnt: number; entries: number }
  > = {
    DIURNO: { shift: 'DIURNO', netKg: 0, lossKg: 0, ecoA: 0, procMin: 0, kgHrSum: 0, kgHrCnt: 0, entries: 0 },
    NOTURNO: { shift: 'NOTURNO', netKg: 0, lossKg: 0, ecoA: 0, procMin: 0, kgHrSum: 0, kgHrCnt: 0, entries: 0 },
  };
  const materialMap: Record<string, { label: string; volumes: number }> = {};
  const recipeInsumoStats: Record<string, { label: string; uses: number; pctSum: number }> = {};
  let totalRecipeEntries = 0;

  // Pareto global de paradas de PROCESSO (foco principal do relatório) + mapa geral de causas
  const processParetoMap: Record<string, { label: string; sector: string; minutes: number; count: number }> = {};
  const addProcessCause = (label: string, sector: string, min: number) => {
    if (min <= 0) return;
    const cleanLbl = (label || 'Processo Não Especificado').trim();
    const key = `${cleanLbl.toUpperCase()}|${sector}`;
    if (!processParetoMap[key]) {
      processParetoMap[key] = { label: cleanLbl, sector, minutes: 0, count: 0 };
    }
    processParetoMap[key].minutes += min;
    processParetoMap[key].count += 1;
  };

  let totalCast1Kg = 0;
  let totalCast2Kg = 0;
  let totalExtGrossKg = 0;
  let totalExtTaraKg = 0;
  let totalExtNetKg = 0;
  let totalExtEcoA = 0;
  let totalExtEcoBP = 0;
  let totalExtEcoBM = 0;
  let totalExtBorra = 0;
  let totalExtRecycledUsed = 0;
  let totalExtVolumes = 0;
  let totalExtKgHrSum = 0;
  let totalExtKgHrCnt = 0;

  let totalEremaKg = 0;
  let totalEremaBags = 0;

  let totalPlantProcMin = 0;
  let totalPlantManutMin = 0;
  let totalPlantOutrosMin = 0;
  let totalPlantNoWorkMin = 0;

  extYearEntries.forEach((e) => {
    const mIdx = Math.max(0, Math.min(11, parseInt(e.date.slice(5, 7), 10) - 1));
    const mb = months[mIdx];
    const mach = normalizeCastMachine(e.machine);

    const net = Number(e.netWeight || 0);
    const gross = Number(e.grossWeight || 0);
    const tara = Number(e.tara || 0);
    const ecoA = Number(e.ecoA || 0);
    const ecoBP = Number(e.ecoBP || 0);
    const ecoBM = Number(e.ecoBM || 0);
    const borra = Number(e.borraTotal || 0);
    const vols = Number(e.volumes || 0);
    const mMin = Number(e.manutencaoMin || 0);
    const pMin = Number(e.processoMin || 0);
    let oMin = Number(e.outrosMin || 0);
    let nwMin = 0;
    if (e.isNoWorkDay) {
      nwMin = oMin > 0 ? oMin : 720;
      oMin = 0;
    }

    mb.procMin += pMin;
    mb.manutMin += mMin;
    mb.outrosMin += oMin;
    mb.noWorkMin += nwMin;
    totalPlantProcMin += pMin;
    totalPlantManutMin += mMin;
    totalPlantOutrosMin += oMin;
    totalPlantNoWorkMin += nwMin;

    if (!e.isNoWorkDay && pMin > 0) {
      const items = parseStopItems(e.processoMotivo, pMin, 'Processo');
      items.forEach((sp) => addProcessCause(sp.keyword, mach === 'Erema' ? 'Reciclagem' : 'Extrusão', sp.durationMin));
    }

    if (mach === 'Erema') {
      const bags = Number(e.recycledBags || (net > 0 ? net / 1100 : 0));
      mb.eremaNetKg += net;
      mb.eremaBags += bags;
      totalEremaKg += net;
      totalEremaBags += bags;
    } else {
      if (mach === 'Cast 1') {
        mb.cast1Kg += net;
        totalCast1Kg += net;
      } else {
        mb.cast2Kg += net;
        totalCast2Kg += net;
      }
      mb.extGrossKg += gross;
      mb.extTaraKg += tara;
      mb.extNetKg += net;
      mb.extEcoA += ecoA;
      mb.extEcoBP += ecoBP;
      mb.extEcoBM += ecoBM;
      mb.extBorra += borra;
      mb.extVolumes += vols;
      const recUsed = Number(e.recycledUsed || 0);
      mb.extRecycledUsedKg += recUsed;
      totalExtGrossKg += gross;
      totalExtTaraKg += tara;
      totalExtNetKg += net;
      totalExtEcoA += ecoA;
      totalExtEcoBP += ecoBP;
      totalExtEcoBM += ecoBM;
      totalExtBorra += borra;
      totalExtVolumes += vols;
      totalExtRecycledUsed += recUsed;

      if (e.kgPerHour && e.kgPerHour > 0) {
        mb.extKgPerHourSum += Number(e.kgPerHour);
        mb.extKgPerHourCount += 1;
        totalExtKgHrSum += Number(e.kgPerHour);
        totalExtKgHrCnt += 1;
      }

      // Turno (centralizado estritamente em DIURNO e NOTURNO)
      if (!e.isNoWorkDay) {
        const sh: BinaryShiftGroup = classifyAnnualShiftBinary(e, shiftLookupCtx);
        shiftStats[sh].netKg += net;
        shiftStats[sh].lossKg += ecoBP + ecoBM + borra;
        shiftStats[sh].ecoA += ecoA;
        shiftStats[sh].procMin += pMin;
        shiftStats[sh].entries += 1;
        if (e.kgPerHour && e.kgPerHour > 0) {
          shiftStats[sh].kgHrSum += Number(e.kgPerHour);
          shiftStats[sh].kgHrCnt += 1;
        }
      }

      // Materiais
      if (Array.isArray(e.materials) && e.materials.length > 0) {
        e.materials.forEach((mat) => {
          const mt = (mat.materialType || 'Outros').trim();
          const mv = Number(mat.volumes || 0);
          if (mv > 0) {
            if (!materialMap[mt]) materialMap[mt] = { label: mt, volumes: 0 };
            materialMap[mt].volumes += mv;
          }
        });
      } else if (e.materialType && vols > 0) {
        const mt = e.materialType.trim();
        if (!materialMap[mt]) materialMap[mt] = { label: mt, volumes: 0 };
        materialMap[mt].volumes += vols;
      }

      // Receitas / Insumos
      if (Array.isArray(e.extruderRecipes) && e.extruderRecipes.length > 0) {
        e.extruderRecipes.forEach((rec) => {
          if (!Array.isArray(rec.rows)) return;
          let recHasVal = false;
          rec.rows.forEach((row) => {
            const vals = [row.extA, row.extB, row.extC, row.extD]
              .map((v) => parseFloat(String(v || '').replace(',', '.')))
              .filter((n) => !isNaN(n) && n > 0);
            if (vals.length > 0) {
              recHasVal = true;
              const avgRowPct = vals.reduce((a, b) => a + b, 0) / vals.length;
              const key = row.tipo || row.label;
              const lbl = row.tipo === 'octeno' ? 'DOSADORES' : (row.label || key).toUpperCase();
              if (!recipeInsumoStats[lbl]) recipeInsumoStats[lbl] = { label: lbl, uses: 0, pctSum: 0 };
              recipeInsumoStats[lbl].uses += 1;
              recipeInsumoStats[lbl].pctSum += avgRowPct;
            }
          });
          if (recHasVal) totalRecipeEntries += 1;
        });
      }
    }
  });

  let totalRibNetM2 = 0;
  let totalRibRejectedM2 = 0;
  let totalRibRolls = 0;
  let totalRibProcMin = 0;

  ribYearEntries.forEach((e) => {
    const mIdx = Math.max(0, Math.min(11, parseInt(e.date.slice(5, 7), 10) - 1));
    const mb = months[mIdx];
    const netM2 = getRibbonEntryProducedM2(e);
    const rejM2 = getRibbonEntryRejectedM2(e);
    const rolls = getRibbonEntryRollsCount(e);

    const eff = getRibbonEffectiveCategoryStops(e);
    const manut = eff.manutMin;
    const proc = eff.procMin;
    let outros = eff.outrosMin;
    let nwMin = 0;
    if (e.isNoWorkDay) {
      nwMin = eff.totalDeductibleMin > 0 ? eff.totalDeductibleMin : getRibbonShiftConfigForDate(e.date).usefulMinutes;
      outros = 0;
    }

    mb.ribNetM2 += netM2;
    mb.ribRejectedM2 += rejM2;
    mb.ribRolls += rolls;
    mb.ribProcMin += proc;
    mb.ribTotalStopMin += manut + proc + outros + nwMin;

    mb.procMin += proc;
    mb.manutMin += manut;
    mb.outrosMin += outros;
    mb.noWorkMin += nwMin;

    totalRibNetM2 += netM2;
    totalRibRejectedM2 += rejM2;
    totalRibRolls += rolls;
    totalRibProcMin += proc;

    totalPlantProcMin += proc;
    totalPlantManutMin += manut;
    totalPlantOutrosMin += outros;
    totalPlantNoWorkMin += nwMin;

    if (!e.isNoWorkDay && proc > 0) {
      parseStopItems(e.processoMotivo, proc, 'Processo').forEach((sp) => {
        if (sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date)) return;
        addProcessCause(sp.keyword, `Corte de Fita (${matchRibbonMachine(e.machine)})`, sp.durationMin);
      });
    }
  });

  // Tolerância anual média configurada
  const yearTolValues = months
    .map((m) => extrusionWasteLimits?.[m.monthKey])
    .filter((v): v is number => typeof v === 'number' && v > 0);
  const annualTolerancePct =
    yearTolValues.length > 0
      ? yearTolValues.reduce((a, b) => a + b, 0) / yearTolValues.length
      : extrusionWasteLimit || 8.0;

  // Totais e indicadores anuais consolidados
  const activeExtMonths = months.filter((m) => m.extNetKg > 0);
  const totalExtGoalYear =
    activeExtMonths.length > 0
      ? activeExtMonths.reduce((acc, m) => acc + m.extGoalKg, 0)
      : months.reduce((acc, m) => acc + m.extGoalKg, 0);
  const extGoalAchPct = totalExtGoalYear > 0 ? (totalExtNetKg / totalExtGoalYear) * 100 : 0;

  const totalRefuseKg = totalExtEcoBP + totalExtEcoBM + totalExtBorra;
  const annualExtLossPct =
    totalExtNetKg + totalRefuseKg > 0
      ? (totalRefuseKg / (totalExtNetKg + totalRefuseKg)) * 100
      : 0;
  const avgExtKgHr = totalExtKgHrCnt > 0 ? totalExtKgHrSum / totalExtKgHrCnt : 0;

  const activeRibMonths = months.filter((m) => m.ribNetM2 > 0);
  const totalRibGoalYear =
    activeRibMonths.length > 0
      ? activeRibMonths.reduce((acc, m) => acc + m.ribGoalM2, 0)
      : months.reduce((acc, m) => acc + m.ribGoalM2, 0);
  const ribYieldPct =
    totalRibNetM2 + totalRibRejectedM2 > 0
      ? (totalRibNetM2 / (totalRibNetM2 + totalRibRejectedM2)) * 100
      : 100;

  const eremaCircularityPct =
    totalRefuseKg > 0 ? Math.min(200, (totalEremaKg / totalRefuseKg) * 100) : 0;

  const totalPlantStopMin =
    totalPlantProcMin + totalPlantManutMin + totalPlantOutrosMin + totalPlantNoWorkMin;
  const procShareOfStopsPct =
    totalPlantStopMin > 0 ? (totalPlantProcMin / totalPlantStopMin) * 100 : 0;

  // OEE Anual (utilizando o motor oficial calculateOeeMetrics com os registros do ano)
  const oeeSummary = calculateOeeMetrics({
    productionData: extYearEntries,
    ribbonEntries: ribYearEntries,
    period: `ANO ${year}`,
  });

  // Ordenar Pareto de Causas de Processo
  const sortedProcessPareto = Object.values(processParetoMap)
    .sort((a, b) => b.minutes - a.minutes)
    .map((it) => ({
      label: it.label,
      sector: it.sector,
      hours: it.minutes / 60,
      minutes: it.minutes,
      count: it.count,
    }));

  // ==================== 2. RENDERIZAÇÃO DOS GRÁFICOS ====================
  const chartProdAndLoss = renderAnnualMonthlyProdAndLossChart(
    year,
    months.map((m) => {
      const mRefuse = m.extEcoBP + m.extEcoBM + m.extBorra;
      const mLossPct = m.extNetKg + mRefuse > 0 ? (mRefuse / (m.extNetKg + mRefuse)) * 100 : 0;
      return {
        monthLabel: m.label,
        cast1Kg: m.cast1Kg,
        cast2Kg: m.cast2Kg,
        goalKg: m.extGoalKg,
        lossPct: mLossPct,
      };
    }),
    annualTolerancePct
  );

  const grossBase = Math.max(
    totalExtGrossKg,
    totalExtNetKg + totalExtTaraKg + totalExtEcoA + totalRefuseKg,
    1
  );
  const chartMassBalance = renderAnnualProcessMassBalanceChart(year, [
    { label: 'Peso Bruto Processado', kg: totalExtGrossKg, pctOfGross: (totalExtGrossKg / grossBase) * 100, color: MANU_COLORS.petrol },
    { label: 'Produção Líquida Entregue', kg: totalExtNetKg, pctOfGross: (totalExtNetKg / grossBase) * 100, color: MANU_COLORS.lime },
    { label: 'Tara / Tubetes Utilizados', kg: totalExtTaraKg, pctOfGross: (totalExtTaraKg / grossBase) * 100, color: MANU_COLORS.cyan },
    { label: 'Eco A (Reaproveitável)', kg: totalExtEcoA, pctOfGross: (totalExtEcoA / grossBase) * 100, color: MANU_COLORS.olive },
    { label: 'Eco B Produção', kg: totalExtEcoBP, pctOfGross: (totalExtEcoBP / grossBase) * 100, color: MANU_COLORS.amber },
    { label: 'Eco B Manutenção', kg: totalExtEcoBM, pctOfGross: (totalExtEcoBM / grossBase) * 100, color: MANU_COLORS.violet },
    { label: 'Borra Termoplástica', kg: totalExtBorra, pctOfGross: (totalExtBorra / grossBase) * 100, color: MANU_COLORS.red },
    { label: 'Reciclado Consumido Cast', kg: totalExtRecycledUsed, pctOfGross: (totalExtRecycledUsed / grossBase) * 100, color: MANU_COLORS.teal },
  ]);

  const sortedMaterials = Object.values(materialMap)
    .sort((a, b) => b.volumes - a.volumes)
    .map((m) => ({ label: m.label, value: m.volumes }));

  const chartMatAndWaste = renderAnnualMaterialAndWasteDonutChart(year, sortedMaterials, [
    { label: 'Eco A (Sede)', kg: totalExtEcoA, color: MANU_COLORS.olive },
    { label: 'Eco B Produção', kg: totalExtEcoBP, color: MANU_COLORS.amber },
    { label: 'Eco B Manutenção', kg: totalExtEcoBM, color: MANU_COLORS.violet },
    { label: 'Borra Total', kg: totalExtBorra, color: MANU_COLORS.red },
  ]);

  const chartStopsTrend = renderAnnualProcessStopsTrendChart(
    year,
    months.map((m) => ({
      monthLabel: m.label,
      procHours: m.procMin / 60,
      manutHours: m.manutMin / 60,
      outrosHours: m.outrosMin / 60,
      noWorkHours: m.noWorkMin / 60,
    }))
  );

  const chartPareto = renderAnnualProcessParetoChart(
    year,
    sortedProcessPareto.map((p) => ({
      label: p.label,
      sector: p.sector,
      hours: p.hours,
      count: p.count,
    }))
  );

  const chartEremaAndRibbon = renderAnnualEremaAndRibbonChart(
    year,
    months.map((m) => ({
      monthLabel: m.label,
      eremaProducedKg: m.eremaNetKg,
      eremaConsumedInCastKg: m.extRecycledUsedKg,
      ribbonProducedM2: m.ribNetM2,
      ribbonRejectedM2: m.ribRejectedM2,
    }))
  );

  const chartOee = renderAnnualOeeCorporateChart(
    year,
    oeeSummary.machines.map((m) => ({
      name: m.name,
      availabilityPct: m.availabilityPct,
      performancePct: m.performancePct,
      qualityPct: m.qualityPct,
      oeePct: m.oeePct,
    }))
  );

  // ==================== 3. TEMPLATE CORPORATIVO MANUPACKAGING ====================
  const decoratedPages = new Set<number>();

  const ensureCorporatePageLayout = (pageNum?: number) => {
    const targetPage = pageNum ?? doc.getCurrentPageInfo().pageNumber;
    if (pageNum) doc.setPage(targetPage);
    if (decoratedPages.has(targetPage)) return;
    decoratedPages.add(targetPage);

    let hasGState = false;
    try {
      doc.saveGraphicsState();
      hasGState = typeof (doc as any).GState === 'function';
    } catch {
      hasGState = false;
    }

    // 1) Marca d'água central — Monograma Oficial "M" Manupackaging
    const cx = pageW / 2;
    const cy = pageH / 2;
    const monoW = 85;
    const scale = monoW / 240;
    const monoH = 180 * scale;
    const ox = cx - monoW / 2;
    const oy = cy - monoH / 2;
    const px = (x: number) => ox + x * scale;
    const py = (yCoord: number) => oy + yCoord * scale;

    try {
      if (hasGState) {
        doc.setGState(new (doc as any).GState({ opacity: 0.065 }));
        doc.setFillColor(0, 99, 124);
      } else {
        doc.setFillColor(237, 244, 246);
      }
      // Haste 1
      doc.moveTo(px(10), py(15));
      doc.lineTo(px(62), py(15));
      doc.curveTo(px(76), py(15), px(84), py(23), px(84), py(37));
      doc.lineTo(px(84), py(165));
      doc.lineTo(px(44), py(165));
      doc.lineTo(px(44), py(58));
      doc.curveTo(px(44), py(51), px(40), py(48), px(33), py(48));
      doc.lineTo(px(10), py(48));
      doc.close();
      doc.fill();
      // Haste 2
      doc.moveTo(px(94), py(15));
      doc.lineTo(px(136), py(15));
      doc.curveTo(px(150), py(15), px(158), py(23), px(158), py(37));
      doc.lineTo(px(158), py(165));
      doc.lineTo(px(118), py(165));
      doc.lineTo(px(118), py(38));
      doc.curveTo(px(118), py(27), px(110), py(20), px(94), py(15));
      doc.close();
      doc.fill();
      // Haste 3
      doc.moveTo(px(168), py(15));
      doc.lineTo(px(204), py(15));
      doc.curveTo(px(218), py(15), px(226), py(23), px(226), py(37));
      doc.lineTo(px(226), py(128));
      doc.curveTo(px(226), py(135), px(230), py(138), px(236), py(138));
      doc.lineTo(px(238), py(138));
      doc.lineTo(px(238), py(165));
      doc.lineTo(px(204), py(165));
      doc.curveTo(px(192), py(165), px(186), py(158), px(186), py(146));
      doc.lineTo(px(186), py(38));
      doc.curveTo(px(186), py(27), px(178), py(20), px(168), py(15));
      doc.close();
      doc.fill();
    } catch {}

    // 2) Grafismos diagonais 45° nos cantos (Superior Direito & Inferior Esquerdo)
    const diagStripes: {
      offsetMm: number;
      widthMm: number;
      color: [number, number, number];
      softFallback: [number, number, number];
      opacity: number;
    }[] = [
      { offsetMm: 14, widthMm: 1.0, color: COL_CYAN, softFallback: [216, 232, 237], opacity: 0.22 },
      { offsetMm: 22, widthMm: 4.4, color: COL_PETROL, softFallback: [204, 219, 224], opacity: 0.2 },
      { offsetMm: 29, widthMm: 1.3, color: COL_LIME, softFallback: [232, 239, 203], opacity: 0.24 },
      { offsetMm: 33.5, widthMm: 0.85, color: COL_OLIVE, softFallback: [241, 245, 219], opacity: 0.25 },
      { offsetMm: 37.5, widthMm: 0.65, color: COL_LIME, softFallback: [236, 241, 212], opacity: 0.21 },
    ];
    diagStripes.forEach((s) => {
      if (hasGState) {
        try {
          doc.setGState(new (doc as any).GState({ opacity: s.opacity }));
          doc.setDrawColor(s.color[0], s.color[1], s.color[2]);
        } catch {
          doc.setDrawColor(s.softFallback[0], s.softFallback[1], s.softFallback[2]);
        }
      } else {
        doc.setDrawColor(s.softFallback[0], s.softFallback[1], s.softFallback[2]);
      }
      doc.setLineWidth(s.widthMm);
      doc.line(pageW - s.offsetMm, 0, pageW, s.offsetMm);
      doc.line(0, pageH - s.offsetMm, s.offsetMm, pageH);
    });

    // 3) Moldura técnica perimetral dupla (8mm e 9.4mm)
    try {
      if (hasGState) doc.setGState(new (doc as any).GState({ opacity: 0.85 }));
    } catch {}
    doc.setDrawColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.setLineWidth(0.32);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    try {
      if (hasGState) doc.setGState(new (doc as any).GState({ opacity: 0.55 }));
    } catch {}
    doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.setLineWidth(0.18);
    doc.rect(9.4, 9.4, pageW - 18.8, pageH - 18.8);

    doc.setLineDashPattern([], 0);
    try {
      doc.restoreGraphicsState();
    } catch {}

    // 4) Cabeçalho Institucional Manupackaging
    doc.setFillColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.rect(marginX, 12.5, contentW * 0.72, 3.2, 'F');
    doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.rect(marginX + contentW * 0.72, 12.5, contentW * 0.28, 3.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text('MANUPACKAGING', marginX, 23);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.text(sanitizePdf('FITASA & AMAZÔNIA · RELATÓRIO ANUAL DE PROCESSO'), marginX, 27.8);

    const logoSize = 12.5;
    const logoX = pageW - marginX - logoSize;
    const logoY = 17;
    const rightTextX = logoX - 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text(sanitizePdf(`INDICADORES DE PROCESSO — ANO BASE ${year}`), rightTextX, 22.8, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.text(
      sanitizePdf(`EXTRUSÃO, RECICLAGEM E CORTE DE FITA · EMISSÃO: ${emissionDate}`),
      rightTextX,
      27.6,
      { align: 'right' }
    );

    if (loadedLogo) {
      try {
        doc.addImage(loadedLogo.dataUrl, loadedLogo.format, logoX, logoY, logoSize, logoSize);
      } catch {}
    }

    // Linha divisória inferior do cabeçalho (Lime + Cyan)
    doc.setDrawColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.setLineWidth(0.7);
    doc.line(marginX, 32, marginX + 44, 32);
    doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.setLineWidth(0.35);
    doc.line(marginX + 44, 32, pageW - marginX, 32);
  };

  ensureCorporatePageLayout(1);
  let y = 37;

  const addNewPage = () => {
    doc.addPage();
    ensureCorporatePageLayout();
    y = 37;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 274) {
      addNewPage();
    }
  };

  const drawSectionHeading = (num: string, title: string, subtitle?: string) => {
    ensureSpace(14);
    doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.rect(marginX, y, 2.2, subtitle ? 9.2 : 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text(sanitizePdf(`${num}. ${title.toUpperCase()}`), marginX + 4.5, y + 4.4);
    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(COL_MUTED[0], COL_MUTED[1], COL_MUTED[2]);
      doc.text(sanitizePdf(subtitle), marginX + 4.5, y + 8.6);
      y += 12;
    } else {
      y += 8;
    }
  };

  const commonTableOpts = {
    margin: { left: marginX, right: marginX, top: 37, bottom: 18 },
    theme: 'grid' as const,
    styles: {
      fontSize: 7.4,
      cellPadding: 1.8,
      textColor: COL_INK,
      lineColor: COL_BORDER,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: COL_PETROL,
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: 'bold' as const,
      fontSize: 7.3,
    },
    alternateRowStyles: {
      fillColor: COL_SURFACE,
    },
    willDrawPage: () => {
      ensureCorporatePageLayout();
    },
  };

  // ==================== PÁGINA 1: VISÃO EXECUTIVA DE PROCESSO ====================
  drawSectionHeading(
    '1',
    `Resumo Executivo Anual de Processo — ${year}`,
    `Base analisada: ${extYearEntries.length} apontamentos de Extrusão/Erema e ${ribYearEntries.length} de Corte de Fita`
  );

  // 6 KPI Cards em 2 linhas x 3 colunas
  const kpiCards: Array<{
    label: string;
    value: string;
    sub: string;
    accent: [number, number, number];
  }> = [
    {
      label: 'EXTRUSÃO LÍQUIDA ANUAL',
      value: fmtTon(totalExtNetKg),
      sub: `${fmtKg(totalExtNetKg)} · ${fmtPct(extGoalAchPct)} da meta`,
      accent: COL_PETROL,
    },
    {
      label: 'ÍNDICE DE PERDAS DE PROCESSO',
      value: fmtPct(annualExtLossPct, 2),
      sub: `${fmtKg(totalRefuseKg)} refugo · Teto ${fmtPct(annualTolerancePct)}`,
      accent: annualExtLossPct > annualTolerancePct ? COL_RED : COL_LIME,
    },
    {
      label: 'PARADAS DE PROCESSO (PLANTA)',
      value: fmtHrs(totalPlantProcMin),
      sub: `${fmtPct(procShareOfStopsPct)} do total parado (${fmtHrs(totalPlantStopMin)})`,
      accent: COL_CYAN,
    },
    {
      label: 'OEE GLOBAL DA PLANTA',
      value: fmtPct(oeeSummary.plantAverage.oeePct),
      sub: `Disp ${fmtPct(oeeSummary.plantAverage.availabilityPct, 0)} · Perf ${fmtPct(oeeSummary.plantAverage.performancePct, 0)} · Qual ${fmtPct(oeeSummary.plantAverage.qualityPct, 0)}`,
      accent: COL_PETROL,
    },
    {
      label: 'CIRCULARIDADE & EREMA',
      value: fmtTon(totalEremaKg),
      sub: `${Math.round(totalEremaBags).toLocaleString('pt-BR')} bags · Cons. Cast ${fmtTon(totalExtRecycledUsed)}`,
      accent: [13, 148, 136],
    },
    {
      label: 'CORTE DE FITA & RENDIMENTO',
      value: fmtM2(totalRibNetM2),
      sub: `${totalRibRolls.toLocaleString('pt-BR')} rolos · Rend. ${fmtPct(ribYieldPct)}`,
      accent: COL_LIME,
    },
  ];

  const cardGap = 3.5;
  const cardW = (contentW - cardGap * 2) / 3;
  const cardH = 19.5;
  kpiCards.forEach((c, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const cx = marginX + col * (cardW + cardGap);
    const cy = y + row * (cardH + 3);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(COL_BORDER[0], COL_BORDER[1], COL_BORDER[2]);
    doc.setLineWidth(0.25);
    doc.roundedRect(cx, cy, cardW, cardH, 1.5, 1.5, 'FD');

    doc.setFillColor(c.accent[0], c.accent[1], c.accent[2]);
    doc.rect(cx, cy, cardW, 1.6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(COL_MUTED[0], COL_MUTED[1], COL_MUTED[2]);
    doc.text(sanitizePdf(c.label), cx + 2.8, cy + 5.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(COL_INK[0], COL_INK[1], COL_INK[2]);
    doc.text(sanitizePdf(c.value), cx + 2.8, cy + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(COL_SLATE[0], COL_SLATE[1], COL_SLATE[2]);
    doc.text(sanitizePdf(c.sub), cx + 2.8, cy + 17.0);
  });
  y += cardH * 2 + 7;

  // Gráfico 1: Evolução Mensal de Processo
  const chart1H = 68;
  ensureSpace(chart1H + 4);
  doc.addImage(chartProdAndLoss, 'JPEG', marginX, y, contentW, chart1H);
  y += chart1H + 5;

  // Tabela Consolidada por Equipamento / Linha
  drawSectionHeading(
    '2',
    `Desempenho Anual por Equipamento & Eficiência de Processo`,
    'Indicadores consolidados de entrega, paradas de processo, disponibilidade e OEE por máquina'
  );

  autoTable(doc, {
    ...commonTableOpts,
    startY: y,
    head: [[
      'Equipamento',
      'Setor',
      'Produção Anual',
      'Disp. (%)',
      'Perf. (%)',
      'Qual. (%)',
      'OEE (%)',
      'Par. Processo',
      'MTBF / MTTR',
    ]],
    body: [
      ...oeeSummary.machines.map((m) => [
        m.name,
        m.sector,
        m.actualProductionUnit === 'm²' ? fmtM2(m.actualProduction) : fmtKg(m.actualProduction),
        fmtPct(m.availabilityPct),
        fmtPct(m.performancePct),
        fmtPct(m.qualityPct),
        fmtPct(m.oeePct),
        fmtHrs(m.procMin),
        `${m.mtbfHours.toFixed(1)}h / ${Math.round(m.mttrMinutes)}m`,
      ]),
      [
        'MÉDIA / TOTAL PLANTA',
        'Todos',
        `${fmtTon(totalExtNetKg + totalEremaKg)} · ${fmtM2(totalRibNetM2)}`,
        fmtPct(oeeSummary.plantAverage.availabilityPct),
        fmtPct(oeeSummary.plantAverage.performancePct),
        fmtPct(oeeSummary.plantAverage.qualityPct),
        fmtPct(oeeSummary.plantAverage.oeePct),
        fmtHrs(totalPlantProcMin),
        '-',
      ],
    ],
    didParseCell: (data) => {
      if (data.row.index === oeeSummary.machines.length && data.section === 'body') {
        data.cell.styles.fillColor = [235, 244, 246];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = COL_PETROL;
      }
    },
  });

  // ==================== PÁGINA 2: EXTRUSÃO, BALANÇO DE MASSA & RECEITAS ====================
  addNewPage();
  drawSectionHeading(
    '3',
    `Processo de Extrusão Primária — Balanço de Massa & Mix (${year})`,
    'Fluxo mássico completo (Bruto -> Líquido + Tara + Eco A + Eco B + Borra), resinas e evolução mensal'
  );

  const chart2H = 60;
  doc.addImage(chartMassBalance, 'JPEG', marginX, y, contentW, chart2H);
  y += chart2H + 4;

  const chart3H = 62;
  ensureSpace(chart3H + 4);
  doc.addImage(chartMatAndWaste, 'JPEG', marginX, y, contentW, chart3H);
  y += chart3H + 5;

  drawSectionHeading('4', `Acompanhamento Mensal de Processo — Extrusão (Jan a Dez/${year})`);

  autoTable(doc, {
    ...commonTableOpts,
    startY: y,
    styles: { ...commonTableOpts.styles, fontSize: 6.9, cellPadding: 1.5 },
    headStyles: { ...commonTableOpts.headStyles, fontSize: 6.8 },
    head: [[
      'Mês',
      'Cast 1 (kg)',
      'Cast 2 (kg)',
      'Total Líq.',
      'Meta (kg)',
      '% Meta',
      'Eco A (kg)',
      'Perda Proc.',
      '% Perda',
      'kg/h Méd.',
      'Recicl. Usado',
    ]],
    body: [
      ...months.map((m) => {
        const refKg = m.extEcoBP + m.extEcoBM + m.extBorra;
        const lossPct = m.extNetKg + refKg > 0 ? (refKg / (m.extNetKg + refKg)) * 100 : 0;
        const achPct = m.extGoalKg > 0 ? (m.extNetKg / m.extGoalKg) * 100 : 0;
        const kgh = m.extKgPerHourCount > 0 ? m.extKgPerHourSum / m.extKgPerHourCount : 0;
        return [
          m.label,
          Math.round(m.cast1Kg).toLocaleString('pt-BR'),
          Math.round(m.cast2Kg).toLocaleString('pt-BR'),
          Math.round(m.extNetKg).toLocaleString('pt-BR'),
          Math.round(m.extGoalKg).toLocaleString('pt-BR'),
          m.extNetKg > 0 ? fmtPct(achPct) : '-',
          Math.round(m.extEcoA).toLocaleString('pt-BR'),
          Math.round(refKg).toLocaleString('pt-BR'),
          m.extNetKg > 0 ? fmtPct(lossPct, 2) : '-',
          kgh > 0 ? Math.round(kgh).toLocaleString('pt-BR') : '-',
          Math.round(m.extRecycledUsedKg).toLocaleString('pt-BR'),
        ];
      }),
      [
        'TOTAL',
        Math.round(totalCast1Kg).toLocaleString('pt-BR'),
        Math.round(totalCast2Kg).toLocaleString('pt-BR'),
        Math.round(totalExtNetKg).toLocaleString('pt-BR'),
        Math.round(totalExtGoalYear).toLocaleString('pt-BR'),
        fmtPct(extGoalAchPct),
        Math.round(totalExtEcoA).toLocaleString('pt-BR'),
        Math.round(totalRefuseKg).toLocaleString('pt-BR'),
        fmtPct(annualExtLossPct, 2),
        avgExtKgHr > 0 ? Math.round(avgExtKgHr).toLocaleString('pt-BR') : '-',
        Math.round(totalExtRecycledUsed).toLocaleString('pt-BR'),
      ],
    ],
    didParseCell: (data) => {
      if (data.row.index === 12 && data.section === 'body') {
        data.cell.styles.fillColor = [235, 244, 246];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = COL_PETROL;
      }
    },
  });

  y = ((doc as any).lastAutoTable?.finalY || y) + 5;

  // Comparativo de Turnos (DIURNO vs NOTURNO exclusivamente) & Receitas/Insumos
  const shiftRows = (['DIURNO', 'NOTURNO'] as BinaryShiftGroup[])
    .map((k) => shiftStats[k])
    .filter((s) => s.entries > 0);
  if (shiftRows.length > 0) {
    ensureSpace(32);
    drawSectionHeading('5', `Performance de Processo por Turno & Consumo de Insumos (${year})`);
    autoTable(doc, {
      ...commonTableOpts,
      startY: y,
      head: [['Turno', 'Lançamentos', 'Produção Líquida', 'Perda Proc. (kg)', '% Perda', 'Eco A (kg)', 'Vel. Média (kg/h)', 'Paradas Processo']],
      body: shiftRows.map((s) => {
        const lp = s.netKg + s.lossKg > 0 ? (s.lossKg / (s.netKg + s.lossKg)) * 100 : 0;
        const kh = s.kgHrCnt > 0 ? s.kgHrSum / s.kgHrCnt : 0;
        return [
          s.shift,
          String(s.entries),
          fmtKg(s.netKg),
          fmtKg(s.lossKg),
          fmtPct(lp, 2),
          fmtKg(s.ecoA),
          kh > 0 ? `${Math.round(kh)} kg/h` : '-',
          fmtHrs(s.procMin),
        ];
      }),
    });
    y = ((doc as any).lastAutoTable?.finalY || y) + 5;
  }

  const insumoList = Object.values(recipeInsumoStats).sort((a, b) => b.uses - a.uses);
  if (insumoList.length > 0) {
    const insumoNoteText = sanitizePdf(
      'Observação: o registro de consumo de insumos/componentes de receita iniciou-se no mês de dezembro; não levar em consideração para o ano todo.'
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    const noteLines = doc.splitTextToSize(insumoNoteText, contentW - 8);
    const noteBoxH = Math.max(9.5, noteLines.length * 3.8 + 4.2);

    ensureSpace(noteBoxH + 30);
    doc.setFillColor(255, 247, 237); // fundo âmbar suave de alta legibilidade
    doc.setDrawColor(217, 119, 6); // borda âmbar destaque
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, y, contentW, noteBoxH, 1.5, 1.5, 'FD');
    doc.setFillColor(217, 119, 6);
    doc.rect(marginX, y, 2.0, noteBoxH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(146, 64, 14);
    doc.text(noteLines, marginX + 4.5, y + 4.6);
    y += noteBoxH + 2.5;

    autoTable(doc, {
      ...commonTableOpts,
      startY: y,
      head: [['Insumo / Componente de Receita (A/B/C/D)', 'Registros com Uso', 'Dosagem Média (%)', 'Participação nos Apontamentos']],
      body: insumoList.map((ins) => [
        ins.label,
        String(ins.uses),
        fmtPct(ins.pctSum / Math.max(1, ins.uses), 2),
        totalRecipeEntries > 0 ? fmtPct((ins.uses / totalRecipeEntries) * 100) : '-',
      ]),
    });
  }

  // ==================== PÁGINA 3: PARADAS DE PROCESSO & PARETO ====================
  addNewPage();
  drawSectionHeading(
    '6',
    `Análise Anual de Paradas de Processo & Gargalos Operacionais (${year})`,
    'Evolução mensal das paradas por categoria e Diagrama de Pareto das causas de processo'
  );

  const chart4H = 64;
  doc.addImage(chartStopsTrend, 'JPEG', marginX, y, contentW, chart4H);
  y += chart4H + 4;

  const chart5H = 65;
  ensureSpace(chart5H + 4);
  doc.addImage(chartPareto, 'JPEG', marginX, y, contentW, chart5H);
  y += chart5H + 5;

  drawSectionHeading(
    '7',
    `Ranking Pareto — Principais Causas de Paradas de Processo (${year})`,
    'Detalhamento das causas com maior impacto em horas produtivas da planta'
  );

  const paretoTotalHours = Math.max(0.01, sortedProcessPareto.reduce((a, b) => a + b.hours, 0));
  let paretoCum = 0;
  const paretoTableRows =
    sortedProcessPareto.length > 0
      ? sortedProcessPareto.slice(0, 15).map((p, idx) => {
          paretoCum += p.hours;
          const share = (p.hours / paretoTotalHours) * 100;
          const cumPct = Math.min(100, (paretoCum / paretoTotalHours) * 100);
          const avgMin = p.count > 0 ? p.minutes / p.count : 0;
          return [
            `#${idx + 1}`,
            p.label,
            p.sector,
            String(p.count),
            `${p.hours.toFixed(1).replace('.', ',')} h`,
            `${Math.round(avgMin)} min`,
            fmtPct(share),
            fmtPct(cumPct),
          ];
        })
      : [['-', `Sem paradas de processo registradas em ${year}`, '-', '0', '0,0 h', '0 min', '0,0%', '0,0%']];

  autoTable(doc, {
    ...commonTableOpts,
    startY: y,
    head: [['Rank', 'Causa / Motivo de Processo', 'Setor', 'Ocorr.', 'Total (h)', 'Média/Parada', '% Impacto', '% Acum.']],
    body: paretoTableRows,
  });

  // ==================== PÁGINA 4: RECICLAGEM, CORTE DE FITA & OEE ANUAL ====================
  addNewPage();
  drawSectionHeading(
    '8',
    `Reciclagem (Erema), Corte de Fita & OEE Anual (${year})`,
    'Circularidade de resíduos, conversão de fitas (Ghezzi, Lintech, Wultec) e pilares TPM anuais'
  );

  const chart6H = 62;
  doc.addImage(chartEremaAndRibbon, 'JPEG', marginX, y, contentW, chart6H);
  y += chart6H + 4;

  const chart7H = 63;
  ensureSpace(chart7H + 4);
  doc.addImage(chartOee, 'JPEG', marginX, y, contentW, chart7H);
  y += chart7H + 5;

  drawSectionHeading('9', `Consolidado Mensal — Reciclagem Erema & Corte de Fita (${year})`);

  autoTable(doc, {
    ...commonTableOpts,
    startY: y,
    styles: { ...commonTableOpts.styles, fontSize: 6.9, cellPadding: 1.5 },
    headStyles: { ...commonTableOpts.headStyles, fontSize: 6.8 },
    head: [[
      'Mês',
      'Erema (kg)',
      'Bags',
      'Cons. Cast (kg)',
      'Fita Líq. (m2)',
      'Meta Fita (m2)',
      '% Meta',
      'Não Conf. (m2)',
      '% Refugo',
      'Par. Proc. Fita',
    ]],
    body: [
      ...months.map((m) => {
        const ribAch = m.ribGoalM2 > 0 ? (m.ribNetM2 / m.ribGoalM2) * 100 : 0;
        const ribRejPct =
          m.ribNetM2 + m.ribRejectedM2 > 0
            ? (m.ribRejectedM2 / (m.ribNetM2 + m.ribRejectedM2)) * 100
            : 0;
        return [
          m.label,
          Math.round(m.eremaNetKg).toLocaleString('pt-BR'),
          Math.round(m.eremaBags).toLocaleString('pt-BR'),
          Math.round(m.extRecycledUsedKg).toLocaleString('pt-BR'),
          Math.round(m.ribNetM2).toLocaleString('pt-BR'),
          Math.round(m.ribGoalM2).toLocaleString('pt-BR'),
          m.ribNetM2 > 0 ? fmtPct(ribAch) : '-',
          Math.round(m.ribRejectedM2).toLocaleString('pt-BR'),
          m.ribNetM2 > 0 ? fmtPct(ribRejPct, 2) : '-',
          fmtHrs(m.ribProcMin),
        ];
      }),
      [
        'TOTAL',
        Math.round(totalEremaKg).toLocaleString('pt-BR'),
        Math.round(totalEremaBags).toLocaleString('pt-BR'),
        Math.round(totalExtRecycledUsed).toLocaleString('pt-BR'),
        Math.round(totalRibNetM2).toLocaleString('pt-BR'),
        Math.round(totalRibGoalYear).toLocaleString('pt-BR'),
        totalRibGoalYear > 0 ? fmtPct((totalRibNetM2 / totalRibGoalYear) * 100) : '-',
        Math.round(totalRibRejectedM2).toLocaleString('pt-BR'),
        totalRibNetM2 + totalRibRejectedM2 > 0
          ? fmtPct((totalRibRejectedM2 / (totalRibNetM2 + totalRibRejectedM2)) * 100, 2)
          : '-',
        fmtHrs(totalRibProcMin),
      ],
    ],
    didParseCell: (data) => {
      if (data.row.index === 12 && data.section === 'body') {
        data.cell.styles.fillColor = [235, 244, 246];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = COL_PETROL;
      }
    },
  });

  y = ((doc as any).lastAutoTable?.finalY || y) + 6;
  ensureSpace(22);

  // Quadro de Parecer Técnico Final no Layout Corporativo
  doc.setFillColor(COL_SURFACE[0], COL_SURFACE[1], COL_SURFACE[2]);
  doc.setDrawColor(COL_BORDER[0], COL_BORDER[1], COL_BORDER[2]);
  doc.roundedRect(marginX, y, contentW, 18, 1.5, 1.5, 'FD');
  doc.setFillColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
  doc.rect(marginX, y, 2.2, 18, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
  doc.text(sanitizePdf(`SÍNTESE TÉCNICA DE PROCESSO — ${year}`), marginX + 5, y + 5.2);

  const topCauseTxt =
    sortedProcessPareto.length > 0
      ? `Principal gargalo de processo: "${sortedProcessPareto[0].label}" (${sortedProcessPareto[0].hours.toFixed(1).replace('.', ',')} h em ${sortedProcessPareto[0].count} ocorrências).`
      : 'Sem paradas críticas de processo registradas no período.';
  const synthesisText = sanitizePdf(
    `No exercício de ${year}, a planta entregou ${fmtTon(totalExtNetKg)} em extrusão primária (${fmtPct(annualExtLossPct, 2)} de perda de processo frente à tolerância média de ${fmtPct(annualTolerancePct)}), reprocessou ${fmtTon(totalEremaKg)} na Erema (${fmtPct(eremaCircularityPct)} do refugo gerado) e converteu ${fmtM2(totalRibNetM2)} no Corte de Fita com rendimento de ${fmtPct(ribYieldPct)}. ${topCauseTxt}`
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(COL_SLATE[0], COL_SLATE[1], COL_SLATE[2]);
  const splitSynth = doc.splitTextToSize(synthesisText, contentW - 9);
  doc.text(splitSynth, marginX + 5, y + 9.6);

  // ==================== 4. RODAPÉ OFICIAL EM TODAS AS PÁGINAS ====================
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    ensureCorporatePageLayout(i);

    doc.setDrawColor(COL_BORDER[0], COL_BORDER[1], COL_BORDER[2]);
    doc.setLineWidth(0.25);
    doc.line(marginX, 279, pageW - marginX, 279);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(COL_MUTED[0], COL_MUTED[1], COL_MUTED[2]);
    const userLabel = loggedUser?.name ? ` · Resp.: ${loggedUser.name}` : '';
    doc.text(
      sanitizePdf(`Manupackaging - Fitasa & Amazônia · Relatório Anual de Processo ${year} · ${emissionDate} ${emissionTime}${userLabel}`),
      marginX,
      283.5
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text(sanitizePdf(`Página ${i} de ${totalPages}`), pageW - marginX, 283.5, { align: 'right' });
  }

  return doc;
}
