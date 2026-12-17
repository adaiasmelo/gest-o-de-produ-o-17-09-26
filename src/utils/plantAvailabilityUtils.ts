import { ProductionEntry, RibbonCuttingEntry, Shift } from '../types';
import {
  getRibbonEffectiveCategoryStops,
  isRibbonStopExcludedFromAbatement,
  isStopNoGoalAbatement,
} from './bonusRuleHelpers';
import { getRibbonShiftConfigForDate } from './ribbonStandardGoals';

export type PlantMachineId = 'Cast 1' | 'Cast 2' | 'Erema' | 'Ghezzi' | 'Lintech' | 'Wultec';
export type PlantSectorId = 'Extrusão' | 'Reciclagem' | 'Corte de Fita';

interface MachineSpec {
  id: PlantMachineId;
  sector: PlantSectorId;
  defaultShiftMinutes: number;
  hoursPerDay: number;
  nominalCapPerHour: number;
  unit: 'kg' | 'm²';
}

export const PLANT_MACHINE_SPECS: MachineSpec[] = [
  {
    id: 'Cast 1',
    sector: 'Extrusão',
    defaultShiftMinutes: 720,
    hoursPerDay: 24,
    nominalCapPerHour: 1200,
    unit: 'kg',
  },
  {
    id: 'Cast 2',
    sector: 'Extrusão',
    defaultShiftMinutes: 720,
    hoursPerDay: 24,
    nominalCapPerHour: 1400,
    unit: 'kg',
  },
  {
    id: 'Erema',
    sector: 'Reciclagem',
    defaultShiftMinutes: 720,
    hoursPerDay: 24,
    nominalCapPerHour: 350,
    unit: 'kg',
  },
  {
    id: 'Ghezzi',
    sector: 'Corte de Fita',
    defaultShiftMinutes: 504,
    hoursPerDay: 8.4,
    nominalCapPerHour: 6818,
    unit: 'm²',
  },
  {
    id: 'Lintech',
    sector: 'Corte de Fita',
    defaultShiftMinutes: 504,
    hoursPerDay: 8.4,
    nominalCapPerHour: 6818,
    unit: 'm²',
  },
  {
    id: 'Wultec',
    sector: 'Corte de Fita',
    defaultShiftMinutes: 504,
    hoursPerDay: 8.4,
    nominalCapPerHour: 6818,
    unit: 'm²',
  },
];

export interface PlantMachineAvailabilityMetric {
  machine: PlantMachineId;
  sector: PlantSectorId;
  unit: 'kg' | 'm²';
  hasData: boolean;
  entriesCount: number;
  plannedMinutes: number;
  plannedHours: number;
  operatingMinutes: number;
  operatingHours: number;
  manutMin: number;
  procMin: number;
  outrosMin: number;
  totalStoppedMin: number;
  totalStoppedHours: number;
  availabilityPct: number;
  maintAvailabilityPct: number;
  performancePct: number;
  qualityPct: number;
  oeePct: number;
  mtbfHours: number;
  mttrMinutes: number;
  maintEventsCount: number;
}

export interface PlantAvailabilitySummary {
  hasData: boolean;
  activeMachinesCount: number;
  totalPlannedMin: number;
  totalOperatingMin: number;
  totalManutMin: number;
  totalProcMin: number;
  totalOutrosMin: number;
  totalStoppedMin: number;
  totalMaintEvents: number;
  availabilityPct: number;
  maintAvailabilityPct: number;
  weightedPerf: number;
  weightedQual: number;
  weightedOee: number;
  mttrMinutes: number;
  mtbfHours: number;
  maintSharePct: number;
}

const normalizeProductionMachine = (raw: string | undefined): PlantMachineId | null => {
  const m = (raw || '').trim().toLowerCase();
  if (!m) return null;
  if (m.includes('cast 1') || m.includes('cast1') || m.includes('extrusora 1') || m.includes('extrusora1')) return 'Cast 1';
  if (m.includes('cast 2') || m.includes('cast2') || m.includes('extrusora 2') || m.includes('extrusora2')) return 'Cast 2';
  if (m.includes('erema')) return 'Erema';
  return null;
};

const normalizeRibbonMachine = (raw: string | undefined): PlantMachineId | null => {
  const m = (raw || '').trim().toLowerCase();
  if (!m) return null;
  if (m.includes('ghezzi') || m.includes('gehl') || m.includes('ghezze') || m.includes('giese') || m.includes('geze')) return 'Ghezzi';
  if (m.includes('lintech') || m.includes('lintec')) return 'Lintech';
  if (m.includes('wultec') || m.includes('ultech') || m.includes('ultec') || m.includes('wutec') || m.includes('utec') || m.includes('uteck') || m.includes('otec') || m.includes('oltech')) return 'Wultec';
  return null;
};

const cleanJustification = (text: string | undefined): string => {
  if (!text) return '';
  return text.replace(/^\[[^\]]+\]\s*:?\s*/, '').trim();
};

const parseStopsJSON = (
  raw: string | undefined
): Array<{ de: string; ate: string; motivo: string; durationMinutes?: number; noGoalAbatement?: boolean }> => {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item: any) => {
          const de = String(item?.de || '').trim();
          const ate = String(item?.ate || '').trim();
          const explicacao = cleanJustification(
            item?.explicacao ||
              item?.justification ||
              item?.justificativa ||
              item?.observacao ||
              item?.observacoes ||
              item?.descricao
          );
          const motivo = cleanJustification(item?.motivo || item?.keyword || item?.quickReason);
          const desc =
            explicacao && motivo && explicacao.toLowerCase() !== motivo.toLowerCase()
              ? `${motivo} — ${explicacao}`
              : motivo || explicacao || '';
          return {
            de,
            ate,
            motivo: desc,
            durationMinutes: Number(item?.durationMinutes || item?.minutos || item?.minutes || 0),
            noGoalAbatement: isStopNoGoalAbatement(item),
          };
        })
        .filter((item) => item.de || item.ate || item.motivo || (item.durationMinutes && item.durationMinutes > 0));
    }
  } catch {
    const clean = cleanJustification(trimmed);
    return [{ de: '', ate: '', motivo: clean || trimmed }];
  }
  return [];
};

const getDiffMin = (de: string, ate: string): number => {
  if (!de || !ate) return 0;
  const [h1, m1] = de.split(':').map(Number);
  const [h2, m2] = ate.split(':').map(Number);
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
  let diff = h2 * 60 + m2 - (h1 * 60 + m1);
  if (diff < 0) diff += 1440;
  return diff;
};

const inferStopCategoryFromReason = (reason: string): 'Manutenção' | 'Processo' | 'Outros' => {
  const r = reason.toLowerCase();
  if (
    r.includes('manut') ||
    r.includes('mecan') ||
    r.includes('mecân') ||
    r.includes('eletr') ||
    r.includes('elétr') ||
    r.includes('quebra') ||
    r.includes('sensor') ||
    r.includes('correia') ||
    r.includes('motor') ||
    r.includes('faca') ||
    r.includes('rolamento') ||
    r.includes('biela') ||
    r.includes('eixo') ||
    r.includes('pneumat') ||
    r.includes('hidraul') ||
    r.includes('resist') ||
    r.includes('bomba') ||
    r.includes('inversor') ||
    r.includes('fusivel') ||
    r.includes('fusível') ||
    r.includes('cilindro')
  ) {
    return 'Manutenção';
  }
  if (
    r.includes('setup') ||
    r.includes('troca') ||
    r.includes('jumbo') ||
    r.includes('processo') ||
    r.includes('regulagem') ||
    r.includes('limpeza') ||
    r.includes('ajuste') ||
    r.includes('tubete') ||
    r.includes('material') ||
    r.includes('tela')
  ) {
    return 'Processo';
  }
  return 'Outros';
};

export const formatAvailabilityMinutesShort = (mins: number): string => {
  const rounded = Math.max(0, Math.round(mins));
  if (rounded >= 60) {
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    return m > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}h`;
  }
  return `${rounded} min`;
};

export const formatAvailabilityHoursDecimal = (mins: number): string => {
  return (Math.max(0, mins) / 60).toFixed(1).replace('.', ',') + 'h';
};

export function computePlantAvailability(
  productionData: ProductionEntry[],
  ribbonEntries: RibbonCuttingEntry[],
  dashboardMonth: string,
  availableShifts: Shift[] = []
): {
  machineMetrics: PlantMachineAvailabilityMetric[];
  plantSummary: PlantAvailabilitySummary;
} {
  const getShiftPlannedMinutes = (
    shiftName: string | undefined,
    sector: PlantSectorId,
    entryDate?: string
  ): number => {
    if (sector === 'Corte de Fita') {
      return getRibbonShiftConfigForDate(entryDate).usefulMinutes;
    }
    if (shiftName && availableShifts.length > 0) {
      const found = availableShifts.find((s) => s.name === shiftName);
      if (found) {
        const [h1, m1] = found.startTime.split(':').map(Number);
        const [h2, m2] = found.endTime.split(':').map(Number);
        if (!isNaN(h1) && !isNaN(m1) && !isNaN(h2) && !isNaN(m2)) {
          let mins = h2 * 60 + m2 - (h1 * 60 + m1);
          if (mins < 0) mins += 1440;
          if (mins === 0) mins = 1440;
          return mins;
        }
      }
    }
    return 720;
  };

  const filteredProd = (productionData || []).filter((e) => {
    if (!e || !e.date) return false;
    const year = parseInt(e.date.split('-')[0], 10);
    if (isNaN(year) || year < 2026) return false;
    const isExcludedMonth = e.date.substring(5, 7) === '05' || e.date.substring(5, 7) === '06';
    const isExistingPastEntry = !e.updatedAt || e.updatedAt < '2026-06-12T17:44:00Z';
    if (isExcludedMonth && (e.machine || '').toLowerCase().includes('cast 2') && isExistingPastEntry) {
      return false;
    }
    if (!e.date.startsWith(dashboardMonth)) return false;
    return normalizeProductionMachine(e.machine) !== null;
  });

  const filteredRibbon = (ribbonEntries || []).filter((e) => {
    if (!e || !e.date) return false;
    const year = parseInt(e.date.split('-')[0], 10);
    if (isNaN(year) || year < 2026) return false;
    if (!e.date.startsWith(dashboardMonth)) return false;
    return normalizeRibbonMachine(e.machine) !== null;
  });

  // Count maintenance events per machine (same logic as MaintenanceDowntimeAnalyticsView)
  const maintEventCountByMachine: Record<PlantMachineId, number> = {
    'Cast 1': 0,
    'Cast 2': 0,
    Erema: 0,
    Ghezzi: 0,
    Lintech: 0,
    Wultec: 0,
  };

  filteredProd.forEach((e) => {
    if (e.isNoWorkDay) return;
    const mId = normalizeProductionMachine(e.machine);
    if (!mId) return;
    const mList = parseStopsJSON(e.manutencaoMotivo);
    if (mList.length > 0) {
      const fallbackPerItem = Number(e.manutencaoMin || 0) / mList.length;
      mList.forEach((item) => {
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallbackPerItem);
        if (mins > 0) maintEventCountByMachine[mId] += 1;
      });
    } else if (Number(e.manutencaoMin || 0) > 0) {
      maintEventCountByMachine[mId] += 1;
    }
  });

  filteredRibbon.forEach((e) => {
    if (e.isNoWorkDay) return;
    const mId = normalizeRibbonMachine(e.machine);
    if (!mId) return;
    const eff = getRibbonEffectiveCategoryStops(e);
    const rawCatSum =
      Number(e.manutencaoMin || 0) + Number(e.processoMin || 0) + Number(e.outrosMin || 0);

    const mList = parseStopsJSON(e.manutencaoMotivo).filter(
      (item) => !item.noGoalAbatement && !isRibbonStopExcludedFromAbatement(item.motivo, e.date)
    );
    if (mList.length > 0) {
      const fallback = eff.manutMin / mList.length;
      mList.forEach((item) => {
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallback);
        if (mins > 0) maintEventCountByMachine[mId] += 1;
      });
    } else if (eff.manutMin > 0) {
      maintEventCountByMachine[mId] += 1;
    }

    const totalRibbonStopped = Number(e.stoppedMinutes || 0);
    const uncategorized = Math.max(0, totalRibbonStopped - rawCatSum);
    if (uncategorized > 0 && !isRibbonStopExcludedFromAbatement(e.stoppedReason, e.date)) {
      const reasonText = cleanJustification(e.stoppedReason) || 'Parada Registrada (Fita)';
      if (inferStopCategoryFromReason(reasonText) === 'Manutenção') {
        maintEventCountByMachine[mId] += 1;
      }
    }
  });

  const machineMetrics: PlantMachineAvailabilityMetric[] = PLANT_MACHINE_SPECS.map((spec) => {
    const isRibbon = spec.sector === 'Corte de Fita';
    const shiftSlotMinutes = new Map<string, number>();

    let manutMin = 0;
    let procMin = 0;
    let outrosMin = 0;
    let noWorkMin = 0;
    let actualProduction = 0;
    let losses = 0;
    let entriesCount = 0;

    if (!isRibbon) {
      const entries = filteredProd.filter((e) => normalizeProductionMachine(e.machine) === spec.id);
      entriesCount = entries.length;
      entries.forEach((e) => {
        const slotKey = `${e.date}__${(e.shift || 'Turno').trim().toLowerCase()}`;
        const slotDur = getShiftPlannedMinutes(e.shift, spec.sector, e.date);
        if (!shiftSlotMinutes.has(slotKey)) {
          shiftSlotMinutes.set(slotKey, slotDur);
        }
        if (e.isNoWorkDay) {
          noWorkMin += slotDur;
        } else {
          manutMin += Number(e.manutencaoMin || 0);
          procMin += Number(e.processoMin || 0);
          outrosMin += Number(e.outrosMin || 0);
        }
        actualProduction += Number(e.netWeight || 0);
        losses += Number(e.ecoBP || 0) + Number(e.ecoBM || 0) + Number(e.borraTotal || 0);
      });
    } else {
      const entries = filteredRibbon.filter((e) => normalizeRibbonMachine(e.machine) === spec.id);
      entriesCount = entries.length;
      entries.forEach((e) => {
        const slotKey = `${e.date}__${(e.shift || 'Comercial').trim().toLowerCase()}`;
        const slotDur = getShiftPlannedMinutes(e.shift, 'Corte de Fita', e.date);
        if (!shiftSlotMinutes.has(slotKey)) {
          shiftSlotMinutes.set(slotKey, slotDur);
        }
        if (e.isNoWorkDay) {
          const customNoWork = Number(e.stoppedMinutes || 0);
          noWorkMin += customNoWork > 0 ? Math.min(slotDur, customNoWork) : slotDur;
        } else {
          const eff = getRibbonEffectiveCategoryStops(e);
          manutMin += eff.manutMin;
          procMin += eff.procMin;
          outrosMin += eff.outrosMin;
        }
        actualProduction += Number(e.producedM2 || 0);
        losses += Number(e.rejectedM2 || 0);
      });
    }

    const maintEventsCount = maintEventCountByMachine[spec.id];

    let plannedMinutes = 0;
    shiftSlotMinutes.forEach((v) => {
      plannedMinutes += v;
    });
    const totalStoppedMin = Math.round(manutMin + procMin + outrosMin + noWorkMin);
    const operatingMinutes = Math.max(0, plannedMinutes - totalStoppedMin);
    const plannedHours = Number((plannedMinutes / 60).toFixed(1));
    const operatingHours = Number((operatingMinutes / 60).toFixed(1));
    const totalStoppedHours = Number((totalStoppedMin / 60).toFixed(1));

    const hasData = entriesCount > 0 && plannedMinutes > 0;
    const availabilityPct = hasData
      ? Number(Math.max(0, Math.min(100, (operatingMinutes / plannedMinutes) * 100)).toFixed(1))
      : 0;
    const maintAvailabilityPct = hasData
      ? Number(Math.max(0, Math.min(100, ((plannedMinutes - manutMin) / plannedMinutes) * 100)).toFixed(1))
      : 0;

    const theoreticalCap = operatingHours * spec.nominalCapPerHour;
    const performancePct =
      hasData && theoreticalCap > 0
        ? Number(Math.max(0, Math.min(100, (actualProduction / theoreticalCap) * 100)).toFixed(1))
        : 0;

    const totalOutput = actualProduction + losses;
    const qualityPct =
      hasData && totalOutput > 0
        ? Number(Math.max(0, Math.min(100, (actualProduction / totalOutput) * 100)).toFixed(1))
        : hasData
        ? 100
        : 0;

    const oeePct = hasData
      ? Number(((availabilityPct / 100) * (performancePct / 100) * (qualityPct / 100) * 100).toFixed(1))
      : 0;

    const mttrMinutes = maintEventsCount > 0 ? Math.round(manutMin / maintEventsCount) : 0;
    const mtbfHours =
      maintEventsCount > 0 ? Number((operatingHours / maintEventsCount).toFixed(1)) : operatingHours;

    return {
      machine: spec.id,
      sector: spec.sector,
      unit: spec.unit,
      hasData,
      entriesCount,
      plannedMinutes,
      plannedHours,
      operatingMinutes,
      operatingHours,
      manutMin: Math.round(manutMin),
      procMin: Math.round(procMin),
      outrosMin: Math.round(outrosMin + noWorkMin),
      totalStoppedMin,
      totalStoppedHours,
      availabilityPct,
      maintAvailabilityPct,
      performancePct,
      qualityPct,
      oeePct,
      mtbfHours,
      mttrMinutes,
      maintEventsCount,
    };
  });

  const active = machineMetrics.filter((m) => m.hasData);
  const totalPlannedMin = active.reduce((acc, m) => acc + m.plannedMinutes, 0);
  const totalOperatingMin = active.reduce((acc, m) => acc + m.operatingMinutes, 0);
  const totalManutMin = active.reduce((acc, m) => acc + m.manutMin, 0);
  const totalProcMin = active.reduce((acc, m) => acc + m.procMin, 0);
  const totalOutrosMin = active.reduce((acc, m) => acc + m.outrosMin, 0);
  const totalStoppedMin = active.reduce((acc, m) => acc + m.totalStoppedMin, 0);
  const totalMaintEvents = active.reduce((acc, m) => acc + m.maintEventsCount, 0);

  const availabilityPct =
    totalPlannedMin > 0
      ? Number(Math.max(0, Math.min(100, (totalOperatingMin / totalPlannedMin) * 100)).toFixed(1))
      : 0;
  const maintAvailabilityPct =
    totalPlannedMin > 0
      ? Number(Math.max(0, Math.min(100, ((totalPlannedMin - totalManutMin) / totalPlannedMin) * 100)).toFixed(1))
      : 0;

  let sumWeightedPerf = 0;
  let sumWeightedQual = 0;
  active.forEach((m) => {
    sumWeightedPerf += m.performancePct * m.plannedMinutes;
    sumWeightedQual += m.qualityPct * m.plannedMinutes;
  });
  const weightedPerf = totalPlannedMin > 0 ? sumWeightedPerf / totalPlannedMin : 0;
  const weightedQual = totalPlannedMin > 0 ? sumWeightedQual / totalPlannedMin : 0;
  const weightedOee =
    totalPlannedMin > 0
      ? Number(((availabilityPct / 100) * (weightedPerf / 100) * (weightedQual / 100) * 100).toFixed(1))
      : 0;

  const totalOperatingHours = totalOperatingMin / 60;
  const mttrMinutes = totalMaintEvents > 0 ? Math.round(totalManutMin / totalMaintEvents) : 0;
  const mtbfHours =
    totalMaintEvents > 0
      ? Number((totalOperatingHours / totalMaintEvents).toFixed(1))
      : Number(totalOperatingHours.toFixed(1));

  const maintSharePct =
    totalStoppedMin > 0 ? Number(((totalManutMin / totalStoppedMin) * 100).toFixed(1)) : 0;

  return {
    machineMetrics,
    plantSummary: {
      hasData: active.length > 0,
      activeMachinesCount: active.length,
      totalPlannedMin,
      totalOperatingMin,
      totalManutMin,
      totalProcMin,
      totalOutrosMin,
      totalStoppedMin,
      totalMaintEvents,
      availabilityPct,
      maintAvailabilityPct,
      weightedPerf: Number(weightedPerf.toFixed(1)),
      weightedQual: Number(weightedQual.toFixed(1)),
      weightedOee,
      mttrMinutes,
      mtbfHours,
      maintSharePct,
    },
  };
}

export type DowntimeCategory = 'Manutenção' | 'Processo' | 'Outros';

export interface PlantStopOccurrence {
  id: string;
  date: string;
  machine: PlantMachineId;
  sector: PlantSectorId;
  shift: string;
  operator: string;
  category: DowntimeCategory;
  reason: string;
  minutes: number;
  de?: string;
  ate?: string;
}

export interface DailyMaintenanceTrendPoint {
  date: string;
  label: string;
  extrusaoMaintMin: number;
  fitaMaintMin: number;
  totalMaintMin: number;
  totalStopsMin: number;
}

export interface SectorStopsChartPoint {
  name: string;
  date?: string;
  manutPct: number;
  procPct: number;
  outrosPct: number;
  manutMin: number;
  procMin: number;
  outrosMin: number;
  totalMin: number;
}

export interface DowntimeParetoRow {
  rank: number;
  shortName: string;
  fullName: string;
  category: DowntimeCategory;
  value: number;
  totalMinutes: number;
  count: number;
  avgMinutes: number;
  sharePct: number;
  countSharePct: number;
  timeSharePct: number;
  cumPct: number;
  topMachine: string;
  isVitalFew: boolean;
}

export interface DowntimeParetoSummary {
  totalReasons: number;
  totalScopeCount: number;
  totalScopeMinutes: number;
  vitalFewCount: number;
  vitalFewSharePct: number;
  vitalFewMinutes: number;
  vitalFewTimePct: number;
}

const resolveShiftMinutes = (
  shiftName: string | undefined,
  sector: PlantSectorId,
  availableShifts: Shift[],
  entryDate?: string
): number => {
  if (sector === 'Corte de Fita') {
    return getRibbonShiftConfigForDate(entryDate).usefulMinutes;
  }
  if (shiftName && availableShifts.length > 0) {
    const found = availableShifts.find((s) => s.name === shiftName);
    if (found) {
      const [h1, m1] = found.startTime.split(':').map(Number);
      const [h2, m2] = found.endTime.split(':').map(Number);
      if (!isNaN(h1) && !isNaN(m1) && !isNaN(h2) && !isNaN(m2)) {
        let mins = h2 * 60 + m2 - (h1 * 60 + m1);
        if (mins < 0) mins += 1440;
        if (mins === 0) mins = 1440;
        return mins;
      }
    }
  }
  return 720;
};

export function extractMonthStopOccurrences(
  productionData: ProductionEntry[],
  ribbonEntries: RibbonCuttingEntry[],
  dashboardMonth: string,
  availableShifts: Shift[] = []
): {
  occurrences: PlantStopOccurrence[];
  filteredProd: ProductionEntry[];
  filteredRibbon: RibbonCuttingEntry[];
} {
  const filteredProd = (productionData || []).filter((e) => {
    if (!e || !e.date) return false;
    const year = parseInt(e.date.split('-')[0], 10);
    if (isNaN(year) || year < 2026) return false;
    const isExcludedMonth = e.date.substring(5, 7) === '05' || e.date.substring(5, 7) === '06';
    const isExistingPastEntry = !e.updatedAt || e.updatedAt < '2026-06-12T17:44:00Z';
    if (isExcludedMonth && (e.machine || '').toLowerCase().includes('cast 2') && isExistingPastEntry) {
      return false;
    }
    if (!e.date.startsWith(dashboardMonth)) return false;
    return normalizeProductionMachine(e.machine) !== null;
  });

  const filteredRibbon = (ribbonEntries || []).filter((e) => {
    if (!e || !e.date) return false;
    const year = parseInt(e.date.split('-')[0], 10);
    if (isNaN(year) || year < 2026) return false;
    if (!e.date.startsWith(dashboardMonth)) return false;
    return normalizeRibbonMachine(e.machine) !== null;
  });

  const list: PlantStopOccurrence[] = [];

  filteredProd.forEach((e) => {
    const mId = normalizeProductionMachine(e.machine);
    if (!mId) return;
    const spec = PLANT_MACHINE_SPECS.find((s) => s.id === mId)!;
    const shift = e.shift || 'Sem Turno';
    const operator = e.operator || 'Sem Operador';

    if (e.isNoWorkDay) {
      const dur = resolveShiftMinutes(shift, spec.sector, availableShifts, e.date);
      list.push({
        id: `prod-${e.id}-nowork`,
        date: e.date,
        machine: mId,
        sector: spec.sector,
        shift,
        operator,
        category: 'Outros',
        reason: e.noWorkReason || 'Dia sem operação programada / Parada total',
        minutes: dur,
      });
      return;
    }

    const mList = parseStopsJSON(e.manutencaoMotivo);
    if (mList.length > 0) {
      const fallbackPerItem = Number(e.manutencaoMin || 0) / mList.length;
      mList.forEach((item, idx) => {
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallbackPerItem);
        if (mins > 0 || item.motivo) {
          list.push({
            id: `prod-${e.id}-manut-${idx}`,
            date: e.date,
            machine: mId,
            sector: spec.sector,
            shift,
            operator,
            category: 'Manutenção',
            reason: item.motivo || 'Manutenção Corretiva / Ajustes',
            minutes: mins,
            de: item.de,
            ate: item.ate,
          });
        }
      });
    } else if (Number(e.manutencaoMin || 0) > 0) {
      list.push({
        id: `prod-${e.id}-manut-single`,
        date: e.date,
        machine: mId,
        sector: spec.sector,
        shift,
        operator,
        category: 'Manutenção',
        reason: cleanJustification(e.manutencaoMotivo) || 'Manutenção Corretiva / Ajustes',
        minutes: Math.round(Number(e.manutencaoMin)),
      });
    }

    const pList = parseStopsJSON(e.processoMotivo);
    if (pList.length > 0) {
      const fallbackPerItem = Number(e.processoMin || 0) / pList.length;
      pList.forEach((item, idx) => {
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallbackPerItem);
        if (mins > 0 || item.motivo) {
          list.push({
            id: `prod-${e.id}-proc-${idx}`,
            date: e.date,
            machine: mId,
            sector: spec.sector,
            shift,
            operator,
            category: 'Processo',
            reason: item.motivo || 'Setup / Regulagem de Processo',
            minutes: mins,
            de: item.de,
            ate: item.ate,
          });
        }
      });
    } else if (Number(e.processoMin || 0) > 0) {
      list.push({
        id: `prod-${e.id}-proc-single`,
        date: e.date,
        machine: mId,
        sector: spec.sector,
        shift,
        operator,
        category: 'Processo',
        reason: cleanJustification(e.processoMotivo) || 'Setup / Regulagem de Processo',
        minutes: Math.round(Number(e.processoMin)),
      });
    }

    const oList = parseStopsJSON(e.outrosMotivo);
    if (oList.length > 0) {
      const fallbackPerItem = Number(e.outrosMin || 0) / oList.length;
      oList.forEach((item, idx) => {
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallbackPerItem);
        if (mins > 0 || item.motivo) {
          list.push({
            id: `prod-${e.id}-outros-${idx}`,
            date: e.date,
            machine: mId,
            sector: spec.sector,
            shift,
            operator,
            category: 'Outros',
            reason: item.motivo || 'Outras Ocorrências Operacionais',
            minutes: mins,
            de: item.de,
            ate: item.ate,
          });
        }
      });
    } else if (Number(e.outrosMin || 0) > 0) {
      list.push({
        id: `prod-${e.id}-outros-single`,
        date: e.date,
        machine: mId,
        sector: spec.sector,
        shift,
        operator,
        category: 'Outros',
        reason: cleanJustification(e.outrosMotivo) || 'Outras Ocorrências Operacionais',
        minutes: Math.round(Number(e.outrosMin)),
      });
    }
  });

  filteredRibbon.forEach((e) => {
    const mId = normalizeRibbonMachine(e.machine);
    if (!mId) return;
    const shift = e.shift || 'Comercial';
    const operator = e.operator || 'Sem Operador';

    if (e.isNoWorkDay) {
      const dur =
        Number(e.stoppedMinutes || 0) > 0
          ? Number(e.stoppedMinutes)
          : resolveShiftMinutes(shift, 'Corte de Fita', availableShifts, e.date);
      list.push({
        id: `rib-${e.id}-nowork`,
        date: e.date,
        machine: mId,
        sector: 'Corte de Fita',
        shift,
        operator,
        category: 'Outros',
        reason: e.noWorkReason || e.stoppedReason || 'Máquina Parada (Período Completo)',
        minutes: Math.round(dur),
      });
      return;
    }

    const mMin = Number(e.manutencaoMin || 0);
    const pMin = Number(e.processoMin || 0);
    const oMin = Number(e.outrosMin || 0);
    const categorizedSum = mMin + pMin + oMin;

    const mList = parseStopsJSON(e.manutencaoMotivo);
    if (mList.length > 0) {
      const fallback = mMin / mList.length;
      mList.forEach((item, idx) => {
        if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallback);
        if (mins > 0 || item.motivo) {
          list.push({
            id: `rib-${e.id}-manut-${idx}`,
            date: e.date,
            machine: mId,
            sector: 'Corte de Fita',
            shift,
            operator,
            category: 'Manutenção',
            reason: item.motivo || 'Manutenção Corretiva (Fita)',
            minutes: mins,
            de: item.de,
            ate: item.ate,
          });
        }
      });
    } else if (mMin > 0 && !isRibbonStopExcludedFromAbatement(e.manutencaoMotivo, e.date)) {
      list.push({
        id: `rib-${e.id}-manut-single`,
        date: e.date,
        machine: mId,
        sector: 'Corte de Fita',
        shift,
        operator,
        category: 'Manutenção',
        reason: cleanJustification(e.manutencaoMotivo) || 'Manutenção Corretiva (Fita)',
        minutes: Math.round(mMin),
      });
    }

    const pList = parseStopsJSON(e.processoMotivo);
    if (pList.length > 0) {
      const fallback = pMin / pList.length;
      pList.forEach((item, idx) => {
        if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallback);
        if (mins > 0 || item.motivo) {
          list.push({
            id: `rib-${e.id}-proc-${idx}`,
            date: e.date,
            machine: mId,
            sector: 'Corte de Fita',
            shift,
            operator,
            category: 'Processo',
            reason: item.motivo || 'Setup / Troca de Formato (Fita)',
            minutes: mins,
            de: item.de,
            ate: item.ate,
          });
        }
      });
    } else if (pMin > 0 && !isRibbonStopExcludedFromAbatement(e.processoMotivo, e.date)) {
      list.push({
        id: `rib-${e.id}-proc-single`,
        date: e.date,
        machine: mId,
        sector: 'Corte de Fita',
        shift,
        operator,
        category: 'Processo',
        reason: cleanJustification(e.processoMotivo) || 'Setup / Troca de Formato (Fita)',
        minutes: Math.round(pMin),
      });
    }

    const oList = parseStopsJSON(e.outrosMotivo);
    if (oList.length > 0) {
      const fallback = oMin / oList.length;
      oList.forEach((item, idx) => {
        if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
        const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
        const mins = Math.round(calc > 0 ? calc : fallback);
        if (mins > 0 || item.motivo) {
          list.push({
            id: `rib-${e.id}-outros-${idx}`,
            date: e.date,
            machine: mId,
            sector: 'Corte de Fita',
            shift,
            operator,
            category: 'Outros',
            reason: item.motivo || 'Outras Paradas (Fita)',
            minutes: mins,
            de: item.de,
            ate: item.ate,
          });
        }
      });
    } else if (oMin > 0 && !isRibbonStopExcludedFromAbatement(e.outrosMotivo, e.date)) {
      list.push({
        id: `rib-${e.id}-outros-single`,
        date: e.date,
        machine: mId,
        sector: 'Corte de Fita',
        shift,
        operator,
        category: 'Outros',
        reason: cleanJustification(e.outrosMotivo) || 'Outras Paradas (Fita)',
        minutes: Math.round(oMin),
      });
    }

    const totalRibbonStopped = Number(e.stoppedMinutes || 0);
    const uncategorized = Math.max(0, totalRibbonStopped - categorizedSum);
    if (uncategorized > 0 || (categorizedSum === 0 && e.stoppedReason && e.stoppedReason.trim())) {
      const legList = parseStopsJSON(e.stoppedReason);
      if (legList.length > 0 && e.stoppedReason?.trim().startsWith('[')) {
        const fallback = (uncategorized > 0 ? uncategorized : totalRibbonStopped) / legList.length;
        legList.forEach((item, idx) => {
          if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
          const calc = item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : getDiffMin(item.de, item.ate);
          const mins = Math.round(calc > 0 ? calc : fallback);
          if (mins > 0 || item.motivo) {
            const rText = item.motivo || 'Parada Registrada (Fita)';
            list.push({
              id: `rib-${e.id}-legacy-${idx}`,
              date: e.date,
              machine: mId,
              sector: 'Corte de Fita',
              shift,
              operator,
              category: inferStopCategoryFromReason(rText),
              reason: rText,
              minutes: mins,
              de: item.de,
              ate: item.ate,
            });
          }
        });
      } else if (!isRibbonStopExcludedFromAbatement(e.stoppedReason, e.date)) {
        const reasonText = cleanJustification(e.stoppedReason) || 'Parada Registrada (Fita)';
        list.push({
          id: `rib-${e.id}-legacy`,
          date: e.date,
          machine: mId,
          sector: 'Corte de Fita',
          shift,
          operator,
          category: inferStopCategoryFromReason(reasonText),
          reason: reasonText,
          minutes: Math.round(uncategorized > 0 ? uncategorized : totalRibbonStopped),
        });
      }
    }
  });

  return { occurrences: list, filteredProd, filteredRibbon };
}

export function computeMonthDowntimeDatasets(
  productionData: ProductionEntry[],
  ribbonEntries: RibbonCuttingEntry[],
  dashboardMonth: string,
  availableShifts: Shift[] = []
) {
  const { machineMetrics, plantSummary } = computePlantAvailability(
    productionData,
    ribbonEntries,
    dashboardMonth,
    availableShifts
  );

  const { occurrences, filteredProd, filteredRibbon } = extractMonthStopOccurrences(
    productionData,
    ribbonEntries,
    dashboardMonth,
    availableShifts
  );

  const availabilityComparisonChartData = machineMetrics.map((m) => ({
    name: m.machine,
    sector: m.sector,
    availabilityPct: m.hasData ? m.availabilityPct : 0,
    maintAvailabilityPct: m.hasData ? m.maintAvailabilityPct : 0,
    oeePct: m.hasData ? m.oeePct : 0,
    manutMin: m.manutMin,
    procMin: m.procMin,
    outrosMin: m.outrosMin,
    hasData: m.hasData,
  }));

  // Daily trend (Maintenance Extrusão/Erema vs Corte de Fita vs Total General Stops)
  const dailyMap: Record<string, DailyMaintenanceTrendPoint> = {};
  occurrences.forEach((occ) => {
    if (!dailyMap[occ.date]) {
      const parts = occ.date.split('-');
      dailyMap[occ.date] = {
        date: occ.date,
        label: parts.length === 3 ? `${parts[2]}/${parts[1]}` : occ.date,
        extrusaoMaintMin: 0,
        fitaMaintMin: 0,
        totalMaintMin: 0,
        totalStopsMin: 0,
      };
    }
    dailyMap[occ.date].totalStopsMin += occ.minutes;
    if (occ.category === 'Manutenção') {
      dailyMap[occ.date].totalMaintMin += occ.minutes;
      if (occ.sector === 'Corte de Fita') {
        dailyMap[occ.date].fitaMaintMin += occ.minutes;
      } else {
        dailyMap[occ.date].extrusaoMaintMin += occ.minutes;
      }
    }
  });
  const maintenanceDailyTrend = Object.values(dailyMap).sort((a, b) => a.date.localeCompare(b.date));

  // Extrusão & Reciclagem (Cast 1, Cast 2, Erema) by machine & by date
  const extMachines: PlantMachineId[] = ['Cast 1', 'Cast 2', 'Erema'];
  const extrusionStopsByMachine: SectorStopsChartPoint[] = extMachines.map((mName) => {
    const stat = machineMetrics.find((m) => m.machine === mName);
    const manut = stat?.manutMin || 0;
    const proc = stat?.procMin || 0;
    const outros = stat?.outrosMin || 0;
    const total = manut + proc + outros;
    return {
      name: mName,
      manutPct: total > 0 ? Number(((manut / total) * 100).toFixed(1)) : 0,
      procPct: total > 0 ? Number(((proc / total) * 100).toFixed(1)) : 0,
      outrosPct: total > 0 ? Number(((outros / total) * 100).toFixed(1)) : 0,
      manutMin: manut,
      procMin: proc,
      outrosMin: outros,
      totalMin: total,
    };
  });

  const extByDate: Record<string, { date: string; name: string; manutMin: number; procMin: number; outrosMin: number }> = {};
  filteredProd.forEach((e) => {
    if (!e.date) return;
    if (!extByDate[e.date]) {
      const parts = e.date.split('-');
      extByDate[e.date] = {
        date: e.date,
        name: parts.length === 3 ? `${parts[2]}/${parts[1]}` : e.date,
        manutMin: 0,
        procMin: 0,
        outrosMin: 0,
      };
    }
    extByDate[e.date].manutMin += Math.round(Number(e.manutencaoMin || 0));
    extByDate[e.date].procMin += Math.round(Number(e.processoMin || 0));
    extByDate[e.date].outrosMin += Math.round(Number(e.outrosMin || 0));
  });
  const extrusionStopsByDate: SectorStopsChartPoint[] = Object.values(extByDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const total = d.manutMin + d.procMin + d.outrosMin;
      return {
        ...d,
        manutPct: total > 0 ? Number(((d.manutMin / total) * 100).toFixed(1)) : 0,
        procPct: total > 0 ? Number(((d.procMin / total) * 100).toFixed(1)) : 0,
        outrosPct: total > 0 ? Number(((d.outrosMin / total) * 100).toFixed(1)) : 0,
        totalMin: total,
      };
    })
    .filter((d) => d.totalMin > 0);

  // Corte de Fita (Ghezzi, Lintech, Wultec) by machine & by date
  const ribMachines: PlantMachineId[] = ['Ghezzi', 'Lintech', 'Wultec'];
  const ribbonStopsByMachine: SectorStopsChartPoint[] = ribMachines.map((mName) => {
    const stat = machineMetrics.find((m) => m.machine === mName);
    const manut = stat?.manutMin || 0;
    const proc = stat?.procMin || 0;
    const outros = stat?.outrosMin || 0;
    const total = manut + proc + outros;
    return {
      name: mName,
      manutPct: total > 0 ? Number(((manut / total) * 100).toFixed(1)) : 0,
      procPct: total > 0 ? Number(((proc / total) * 100).toFixed(1)) : 0,
      outrosPct: total > 0 ? Number(((outros / total) * 100).toFixed(1)) : 0,
      manutMin: manut,
      procMin: proc,
      outrosMin: outros,
      totalMin: total,
    };
  });

  const ribByDate: Record<string, { date: string; name: string; manutMin: number; procMin: number; outrosMin: number }> = {};
  filteredRibbon.forEach((e) => {
    if (!e.date) return;
    if (!ribByDate[e.date]) {
      const parts = e.date.split('-');
      ribByDate[e.date] = {
        date: e.date,
        name: parts.length === 3 ? `${parts[2]}/${parts[1]}` : e.date,
        manutMin: 0,
        procMin: 0,
        outrosMin: 0,
      };
    }
    const eff = getRibbonEffectiveCategoryStops(e);
    ribByDate[e.date].manutMin += Math.round(eff.manutMin);
    ribByDate[e.date].procMin += Math.round(eff.procMin);
    ribByDate[e.date].outrosMin += Math.round(eff.outrosMin);
  });
  const ribbonStopsByDate: SectorStopsChartPoint[] = Object.values(ribByDate)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const total = d.manutMin + d.procMin + d.outrosMin;
      return {
        ...d,
        manutPct: total > 0 ? Number(((d.manutMin / total) * 100).toFixed(1)) : 0,
        procPct: total > 0 ? Number(((d.procMin / total) * 100).toFixed(1)) : 0,
        outrosPct: total > 0 ? Number(((d.outrosMin / total) * 100).toFixed(1)) : 0,
        totalMin: total,
      };
    })
    .filter((d) => d.totalMin > 0);

  return {
    machineMetrics,
    plantSummary,
    availabilityComparisonChartData,
    maintenanceDailyTrend,
    extrusionStopsByMachine,
    extrusionStopsByDate,
    ribbonStopsByMachine,
    ribbonStopsByDate,
    occurrences,
  };
}

export function buildDowntimePareto(
  occurrences: PlantStopOccurrence[],
  metric: 'count' | 'minutes' = 'count',
  scope: 'Todas' | 'Manutenção' = 'Todas',
  machineFilter: 'Todas' | PlantMachineId = 'Todas'
): {
  paretoChartRows: DowntimeParetoRow[];
  allParetoRows: DowntimeParetoRow[];
  paretoSummary: DowntimeParetoSummary;
} {
  const baseOccs =
    machineFilter === 'Todas'
      ? occurrences
      : occurrences.filter((o) => o.machine === machineFilter);

  const scopedOccs = baseOccs.filter((o) => {
    if (scope === 'Manutenção' && o.category !== 'Manutenção') return false;
    return o.minutes > 0 || Boolean(o.reason);
  });

  const totalScopeMinutes = scopedOccs.reduce((acc, o) => acc + o.minutes, 0);
  const totalScopeCount = scopedOccs.length;

  const groups: Record<
    string,
    {
      reason: string;
      category: DowntimeCategory;
      count: number;
      totalMinutes: number;
      machinesMap: Record<string, number>;
    }
  > = {};

  scopedOccs.forEach((occ) => {
    const cleanReason = (
      occ.reason || (occ.category === 'Manutenção' ? 'Manutenção Corretiva' : 'Parada Operacional')
    ).trim();
    const normalizedKey = cleanReason.toUpperCase();
    if (!groups[normalizedKey]) {
      groups[normalizedKey] = {
        reason: cleanReason,
        category: occ.category,
        count: 0,
        totalMinutes: 0,
        machinesMap: {},
      };
    }
    groups[normalizedKey].count += 1;
    groups[normalizedKey].totalMinutes += occ.minutes;
    groups[normalizedKey].machinesMap[occ.machine] =
      (groups[normalizedKey].machinesMap[occ.machine] || 0) + (metric === 'count' ? 1 : occ.minutes);
  });

  const sorted = Object.values(groups).sort((a, b) =>
    metric === 'count'
      ? b.count - a.count || b.totalMinutes - a.totalMinutes
      : b.totalMinutes - a.totalMinutes || b.count - a.count
  );

  const grandTotalMetric = metric === 'count' ? totalScopeCount : totalScopeMinutes;
  let runningMetric = 0;
  let vitalFewCount = 0;
  let vitalFewMetricSum = 0;
  let vitalFewMinutes = 0;
  let reached80 = false;

  const allParetoRows: DowntimeParetoRow[] = sorted.map((g, index) => {
    const value = metric === 'count' ? g.count : g.totalMinutes;
    const prevCumPct = grandTotalMetric > 0 ? (runningMetric / grandTotalMetric) * 100 : 0;
    runningMetric += value;
    const cumPct = grandTotalMetric > 0 ? Math.min(100, (runningMetric / grandTotalMetric) * 100) : 0;
    const sharePct = grandTotalMetric > 0 ? (value / grandTotalMetric) * 100 : 0;
    const timeSharePct = totalScopeMinutes > 0 ? (g.totalMinutes / totalScopeMinutes) * 100 : 0;
    const countSharePct = totalScopeCount > 0 ? (g.count / totalScopeCount) * 100 : 0;

    const isVitalFew = !reached80 || index === 0;
    if (isVitalFew) {
      vitalFewCount += 1;
      vitalFewMetricSum += value;
      vitalFewMinutes += g.totalMinutes;
    }
    if (cumPct >= 80 || prevCumPct >= 80) {
      reached80 = true;
    }

    let topMachine = '—';
    let maxVal = -1;
    Object.entries(g.machinesMap).forEach(([m, v]) => {
      if (v > maxVal) {
        maxVal = v;
        topMachine = m;
      }
    });

    return {
      rank: index + 1,
      shortName: g.reason.length > 22 ? `${g.reason.slice(0, 20)}…` : g.reason,
      fullName: g.reason,
      category: g.category,
      value,
      totalMinutes: g.totalMinutes,
      count: g.count,
      avgMinutes: g.count > 0 ? Math.round(g.totalMinutes / g.count) : 0,
      sharePct: Number(sharePct.toFixed(1)),
      countSharePct: Number(countSharePct.toFixed(1)),
      timeSharePct: Number(timeSharePct.toFixed(1)),
      cumPct: Number(cumPct.toFixed(1)),
      topMachine,
      isVitalFew,
    };
  });

  return {
    paretoChartRows: allParetoRows.slice(0, 10),
    allParetoRows,
    paretoSummary: {
      totalReasons: sorted.length,
      totalScopeCount,
      totalScopeMinutes,
      vitalFewCount,
      vitalFewSharePct:
        grandTotalMetric > 0 ? Number(((vitalFewMetricSum / grandTotalMetric) * 100).toFixed(1)) : 0,
      vitalFewMinutes,
      vitalFewTimePct:
        totalScopeMinutes > 0 ? Number(((vitalFewMinutes / totalScopeMinutes) * 100).toFixed(1)) : 0,
    },
  };
}

