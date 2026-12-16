import React, { useMemo, useState } from 'react';
import { BarChart3, Clock, Layers, X } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RibbonCuttingEntry } from '../types';
import { isRibbonStopExcludedFromAbatement, isStopNoGoalAbatement } from '../utils/bonusRuleHelpers';

interface StoppageParetoCardProps {
  mode: 'extrusion' | 'ribbon';
  productionEntries?: any[];
  ribbonEntries?: RibbonCuttingEntry[];
  periodA?: string;
  periodB?: string;
  title?: string;
}

type ExtrusionMachineId = 'Cast 1' | 'Cast 2' | 'Erema';
type RibbonMachineId = 'Ghezzi' | 'Lintech' | 'Wultec';
type SectorMachineId = ExtrusionMachineId | RibbonMachineId;

interface ParsedStopOccurrence {
  id: string;
  date: string;
  month: string;
  machine: SectorMachineId;
  shift: string;
  operator: string;
  category: 'Manutenção' | 'Processo' | 'Outros';
  reason: string;
  minutes: number;
  de?: string;
  ate?: string;
}

interface ParetoReasonItem {
  rank: number;
  shortName: string;
  fullName: string;
  category: 'Manutenção' | 'Processo' | 'Outros';
  value: number;
  count: number;
  totalMinutes: number;
  avgMinutes: number;
  sharePct: number;
  countSharePct: number;
  timeSharePct: number;
  cumPct: number;
  topMachine: string;
  isVitalFew: boolean;
  occurrences: ParsedStopOccurrence[];
}

const EXTRUSION_MACHINES: ExtrusionMachineId[] = ['Cast 1', 'Cast 2', 'Erema'];
const RIBBON_MACHINES: RibbonMachineId[] = ['Ghezzi', 'Lintech', 'Wultec'];

const CATEGORY_BADGE: Record<'Manutenção' | 'Processo' | 'Outros', string> = {
  Manutenção: 'bg-orange-100 text-orange-700 border-orange-200',
  Processo: 'bg-blue-100 text-blue-700 border-blue-200',
  Outros: 'bg-slate-100 text-slate-600 border-slate-200',
};

const normalizeExtrusionMachine = (raw: string | undefined): ExtrusionMachineId | null => {
  const m = (raw || '').trim().toLowerCase();
  if (!m) return null;
  if (m.includes('cast 1') || m.includes('cast1') || m.includes('extrusora 1') || m.includes('extrusora1')) return 'Cast 1';
  if (m.includes('cast 2') || m.includes('cast2') || m.includes('extrusora 2') || m.includes('extrusora2')) return 'Cast 2';
  if (m.includes('erema')) return 'Erema';
  return null;
};

const normalizeRibbonMachine = (raw: string | undefined): RibbonMachineId | null => {
  const m = (raw || '').trim().toLowerCase();
  if (!m) return null;
  if (m.includes('ghezzi') || m.includes('gehl') || m.includes('ghezze') || m.includes('giese') || m.includes('geze')) return 'Ghezzi';
  if (m.includes('lintech') || m.includes('lintec')) return 'Lintech';
  if (
    m.includes('wultec') ||
    m.includes('ultech') ||
    m.includes('ultec') ||
    m.includes('wutec') ||
    m.includes('utec') ||
    m.includes('uteck') ||
    m.includes('otec') ||
    m.includes('oltech')
  ) {
    return 'Wultec';
  }
  return null;
};

const cleanJustification = (text: string | undefined): string => {
  if (!text) return '';
  return text.replace(/^\[[^\]]+\]\s*:?\s*/, '').trim();
};

const parseStopsJSON = (
  raw: string | undefined
): { de: string; ate: string; motivo: string; durationMinutes?: number; noGoalAbatement?: boolean }[] => {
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
        .filter((i) => i.de || i.ate || i.motivo || (i.durationMinutes && i.durationMinutes > 0));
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

const formatMinutes = (val: number) => {
  const rounded = Math.max(0, Math.round(val));
  if (rounded >= 60) {
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    return m > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${h}h`;
  }
  return `${rounded} min`;
};

const formatMonthLabel = (mStr?: string) => {
  if (!mStr || !mStr.includes('-')) return mStr || '—';
  const [y, m] = mStr.split('-');
  return `${m}/${y}`;
};

export const StoppageParetoCard: React.FC<StoppageParetoCardProps> = ({
  mode,
  productionEntries = [],
  ribbonEntries = [],
  periodA,
  periodB,
  title,
}) => {
  const [paretoMetric, setParetoMetric] = useState<'count' | 'minutes'>('count');
  const [paretoScope, setParetoScope] = useState<'Todas' | 'Manutenção'>('Todas');
  const [selectedMachine, setSelectedMachine] = useState<'Todas' | SectorMachineId>('Todas');
  const [drilldownItem, setDrilldownItem] = useState<ParetoReasonItem | null>(null);

  const sectorMachines: SectorMachineId[] = mode === 'extrusion' ? EXTRUSION_MACHINES : RIBBON_MACHINES;

  // Synced directly with Painel de Parâmetros de Comparação (periodA .. periodB)
  const { minMonth, maxMonth, periodLabel } = useMemo(() => {
    if (periodA && periodB) {
      const min = periodA <= periodB ? periodA : periodB;
      const max = periodA >= periodB ? periodA : periodB;
      return {
        minMonth: min,
        maxMonth: max,
        periodLabel: min === max ? formatMonthLabel(min) : `${formatMonthLabel(min)} a ${formatMonthLabel(max)}`,
      };
    }
    const single = periodB || periodA || '';
    return {
      minMonth: single,
      maxMonth: single,
      periodLabel: single ? formatMonthLabel(single) : 'Todos os registros',
    };
  }, [periodA, periodB]);

  // Extract individual stoppage occurrences strictly for the canonical machines of this sector
  const rawOccurrences = useMemo<ParsedStopOccurrence[]>(() => {
    const list: ParsedStopOccurrence[] = [];

    if (mode === 'extrusion') {
      (productionEntries || []).forEach((e) => {
        if (!e || !e.date) return;
        const machine = normalizeExtrusionMachine(e.machine);
        if (!machine) return;

        const month = String(e.date).substring(0, 7);
        const shift = e.shift || 'Sem Turno';
        const operator = e.operator || 'Sem Operador';

        // Manutenção
        const mList = parseStopsJSON(e.manutencaoMotivo);
        if (mList.length > 0) {
          const fallback = Number(e.manutencaoMin || 0) / mList.length;
          mList.forEach((item, idx) => {
            const calc =
              item.durationMinutes && item.durationMinutes > 0
                ? item.durationMinutes
                : getDiffMin(item.de, item.ate);
            const mins = Math.round(calc > 0 ? calc : fallback);
            if (mins > 0 || item.motivo) {
              list.push({
                id: `ext-${e.id}-m-${idx}`,
                date: e.date,
                month,
                machine,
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
            id: `ext-${e.id}-m-single`,
            date: e.date,
            month,
            machine,
            shift,
            operator,
            category: 'Manutenção',
            reason: cleanJustification(e.manutencaoMotivo) || 'Manutenção Corretiva / Ajustes',
            minutes: Math.round(Number(e.manutencaoMin)),
          });
        }

        // Processo
        const pList = parseStopsJSON(e.processoMotivo);
        if (pList.length > 0) {
          const fallback = Number(e.processoMin || 0) / pList.length;
          pList.forEach((item, idx) => {
            const calc =
              item.durationMinutes && item.durationMinutes > 0
                ? item.durationMinutes
                : getDiffMin(item.de, item.ate);
            const mins = Math.round(calc > 0 ? calc : fallback);
            if (mins > 0 || item.motivo) {
              list.push({
                id: `ext-${e.id}-p-${idx}`,
                date: e.date,
                month,
                machine,
                shift,
                operator,
                category: 'Processo',
                reason: item.motivo || 'Regulagem de Processo',
                minutes: mins,
                de: item.de,
                ate: item.ate,
              });
            }
          });
        } else if (Number(e.processoMin || 0) > 0) {
          list.push({
            id: `ext-${e.id}-p-single`,
            date: e.date,
            month,
            machine,
            shift,
            operator,
            category: 'Processo',
            reason: cleanJustification(e.processoMotivo) || 'Regulagem de Processo',
            minutes: Math.round(Number(e.processoMin)),
          });
        }

        // Outros
        const oList = parseStopsJSON(e.outrosMotivo);
        if (oList.length > 0) {
          const fallback = Number(e.outrosMin || 0) / oList.length;
          oList.forEach((item, idx) => {
            const calc =
              item.durationMinutes && item.durationMinutes > 0
                ? item.durationMinutes
                : getDiffMin(item.de, item.ate);
            const mins = Math.round(calc > 0 ? calc : fallback);
            if (mins > 0 || item.motivo) {
              list.push({
                id: `ext-${e.id}-o-${idx}`,
                date: e.date,
                month,
                machine,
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
            id: `ext-${e.id}-o-single`,
            date: e.date,
            month,
            machine,
            shift,
            operator,
            category: 'Outros',
            reason: cleanJustification(e.outrosMotivo) || 'Outras Ocorrências Operacionais',
            minutes: Math.round(Number(e.outrosMin)),
          });
        }
      });
    } else {
      (ribbonEntries || []).forEach((e) => {
        if (!e || !e.date) return;
        const machine = normalizeRibbonMachine(e.machine);
        if (!machine) return;

        const month = String(e.date).substring(0, 7);
        const shift = e.shift || 'Comercial';
        const operator = e.operator || 'Sem Operador';

        const mMin = Number(e.manutencaoMin || 0);
        const pMin = Number(e.processoMin || 0);
        const oMin = Number(e.outrosMin || 0);
        const categorizedSum = mMin + pMin + oMin;

        // Manutenção Fita
        const mList = parseStopsJSON(e.manutencaoMotivo);
        if (mList.length > 0) {
          const fallback = mMin / mList.length;
          mList.forEach((item, idx) => {
            if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
            const calc =
              item.durationMinutes && item.durationMinutes > 0
                ? item.durationMinutes
                : getDiffMin(item.de, item.ate);
            const mins = Math.round(calc > 0 ? calc : fallback);
            if (mins > 0 || item.motivo) {
              list.push({
                id: `rib-${e.id}-m-${idx}`,
                date: e.date,
                month,
                machine,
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
            id: `rib-${e.id}-m-single`,
            date: e.date,
            month,
            machine,
            shift,
            operator,
            category: 'Manutenção',
            reason: cleanJustification(e.manutencaoMotivo) || 'Manutenção Corretiva (Fita)',
            minutes: Math.round(mMin),
          });
        }

        // Processo Fita
        const pList = parseStopsJSON(e.processoMotivo);
        if (pList.length > 0) {
          const fallback = pMin / pList.length;
          pList.forEach((item, idx) => {
            if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
            const calc =
              item.durationMinutes && item.durationMinutes > 0
                ? item.durationMinutes
                : getDiffMin(item.de, item.ate);
            const mins = Math.round(calc > 0 ? calc : fallback);
            if (mins > 0 || item.motivo) {
              list.push({
                id: `rib-${e.id}-p-${idx}`,
                date: e.date,
                month,
                machine,
                shift,
                operator,
                category: 'Processo',
                reason: item.motivo || 'Setup / Regulagem (Fita)',
                minutes: mins,
                de: item.de,
                ate: item.ate,
              });
            }
          });
        } else if (pMin > 0 && !isRibbonStopExcludedFromAbatement(e.processoMotivo, e.date)) {
          list.push({
            id: `rib-${e.id}-p-single`,
            date: e.date,
            month,
            machine,
            shift,
            operator,
            category: 'Processo',
            reason: cleanJustification(e.processoMotivo) || 'Setup / Regulagem (Fita)',
            minutes: Math.round(pMin),
          });
        }

        // Outros Fita
        const oList = parseStopsJSON(e.outrosMotivo);
        if (oList.length > 0) {
          const fallback = oMin / oList.length;
          oList.forEach((item, idx) => {
            if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
            const calc =
              item.durationMinutes && item.durationMinutes > 0
                ? item.durationMinutes
                : getDiffMin(item.de, item.ate);
            const mins = Math.round(calc > 0 ? calc : fallback);
            if (mins > 0 || item.motivo) {
              list.push({
                id: `rib-${e.id}-o-${idx}`,
                date: e.date,
                month,
                machine,
                shift,
                operator,
                category: 'Outros',
                reason: item.motivo || 'Outras Ocorrências (Fita)',
                minutes: mins,
                de: item.de,
                ate: item.ate,
              });
            }
          });
        } else if (oMin > 0 && !isRibbonStopExcludedFromAbatement(e.outrosMotivo, e.date)) {
          list.push({
            id: `rib-${e.id}-o-single`,
            date: e.date,
            month,
            machine,
            shift,
            operator,
            category: 'Outros',
            reason: cleanJustification(e.outrosMotivo) || 'Outras Ocorrências (Fita)',
            minutes: Math.round(oMin),
          });
        }

        // Legacy fallback when only stoppedMinutes / stoppedReason is populated
        if (
          categorizedSum === 0 &&
          (Number(e.stoppedMinutes || 0) > 0 || (e.stoppedReason && e.stoppedReason.trim()))
        ) {
          const legacyList = parseStopsJSON(e.stoppedReason);
          if (legacyList.length > 0) {
            const fallback = Number(e.stoppedMinutes || 0) / legacyList.length;
            legacyList.forEach((item, idx) => {
              if (item.noGoalAbatement || isRibbonStopExcludedFromAbatement(item.motivo, e.date)) return;
              const calc =
                item.durationMinutes && item.durationMinutes > 0
                  ? item.durationMinutes
                  : getDiffMin(item.de, item.ate);
              const mins = Math.round(calc > 0 ? calc : fallback);
              list.push({
                id: `rib-${e.id}-leg-${idx}`,
                date: e.date,
                month,
                machine,
                shift,
                operator,
                category: 'Outros',
                reason: item.motivo || 'Parada Operacional (Fita)',
                minutes: mins,
                de: item.de,
                ate: item.ate,
              });
            });
          } else if (!isRibbonStopExcludedFromAbatement(e.stoppedReason, e.date)) {
            list.push({
              id: `rib-${e.id}-leg-single`,
              date: e.date,
              month,
              machine,
              shift,
              operator,
              category: 'Outros',
              reason: cleanJustification(e.stoppedReason) || 'Parada Operacional (Fita)',
              minutes: Math.round(Number(e.stoppedMinutes || 0)),
            });
          }
        }
      });
    }

    return list;
  }, [mode, productionEntries, ribbonEntries]);

  // Filter occurrences strictly using the top Comparison Panel periods + category scope + selected machine
  const filteredOccurrences = useMemo(() => {
    return rawOccurrences.filter((o) => {
      if (minMonth && maxMonth && (o.month < minMonth || o.month > maxMonth)) return false;
      if (paretoScope === 'Manutenção' && o.category !== 'Manutenção') return false;
      if (selectedMachine !== 'Todas' && o.machine !== selectedMachine) return false;
      return true;
    });
  }, [rawOccurrences, minMonth, maxMonth, paretoScope, selectedMachine]);

  // Build Pareto series + 80/20 summary
  const { paretoRows, paretoSummary } = useMemo(() => {
    const totalCount = filteredOccurrences.length;
    const totalMinutes = filteredOccurrences.reduce((acc, o) => acc + o.minutes, 0);

    const groups: Record<
      string,
      {
        reason: string;
        category: 'Manutenção' | 'Processo' | 'Outros';
        count: number;
        totalMinutes: number;
        machinesMap: Record<string, number>;
        occurrences: ParsedStopOccurrence[];
      }
    > = {};

    filteredOccurrences.forEach((occ) => {
      const normalizedKey = occ.reason.trim().toUpperCase();
      if (!groups[normalizedKey]) {
        groups[normalizedKey] = {
          reason: occ.reason.trim(),
          category: occ.category,
          count: 0,
          totalMinutes: 0,
          machinesMap: {},
          occurrences: [],
        };
      }
      groups[normalizedKey].count += 1;
      groups[normalizedKey].totalMinutes += occ.minutes;
      groups[normalizedKey].machinesMap[occ.machine] =
        (groups[normalizedKey].machinesMap[occ.machine] || 0) + (paretoMetric === 'count' ? 1 : occ.minutes);
      groups[normalizedKey].occurrences.push(occ);
    });

    const sorted = Object.values(groups).sort((a, b) =>
      paretoMetric === 'count'
        ? b.count - a.count || b.totalMinutes - a.totalMinutes
        : b.totalMinutes - a.totalMinutes || b.count - a.count
    );

    const grandTotalMetric = paretoMetric === 'count' ? totalCount : totalMinutes;
    let runningMetric = 0;
    let vitalFewCount = 0;
    let vitalFewMetricSum = 0;
    let vitalFewMinutes = 0;
    let reached80 = false;

    const rows: ParetoReasonItem[] = sorted.map((g, idx) => {
      const value = paretoMetric === 'count' ? g.count : g.totalMinutes;
      const prevCumPct = grandTotalMetric > 0 ? (runningMetric / grandTotalMetric) * 100 : 0;
      runningMetric += value;
      const cumPct = grandTotalMetric > 0 ? Math.min(100, (runningMetric / grandTotalMetric) * 100) : 0;
      const sharePct = grandTotalMetric > 0 ? (value / grandTotalMetric) * 100 : 0;
      const countSharePct = totalCount > 0 ? (g.count / totalCount) * 100 : 0;
      const timeSharePct = totalMinutes > 0 ? (g.totalMinutes / totalMinutes) * 100 : 0;

      const isVitalFew = !reached80 || idx === 0;
      if (isVitalFew) {
        vitalFewCount += 1;
        vitalFewMetricSum += value;
        vitalFewMinutes += g.totalMinutes;
      }
      if (cumPct >= 80 || prevCumPct >= 80) {
        reached80 = true;
      }

      let topMachine = '—';
      let maxM = -1;
      Object.entries(g.machinesMap).forEach(([m, v]) => {
        if (v > maxM) {
          maxM = v;
          topMachine = m;
        }
      });

      return {
        rank: idx + 1,
        shortName: g.reason.length > 22 ? `${g.reason.slice(0, 20)}…` : g.reason,
        fullName: g.reason,
        category: g.category,
        value,
        count: g.count,
        totalMinutes: g.totalMinutes,
        avgMinutes: g.count > 0 ? Math.round(g.totalMinutes / g.count) : 0,
        sharePct: Number(sharePct.toFixed(1)),
        countSharePct: Number(countSharePct.toFixed(1)),
        timeSharePct: Number(timeSharePct.toFixed(1)),
        cumPct: Number(cumPct.toFixed(1)),
        topMachine,
        isVitalFew,
        occurrences: [...g.occurrences].sort((a, b) => b.date.localeCompare(a.date)),
      };
    });

    return {
      paretoRows: rows.slice(0, 12),
      paretoSummary: {
        totalReasons: sorted.length,
        totalCount,
        totalMinutes,
        vitalFewCount,
        vitalFewSharePct:
          grandTotalMetric > 0 ? Number(((vitalFewMetricSum / grandTotalMetric) * 100).toFixed(1)) : 0,
        vitalFewMinutes,
        vitalFewTimePct: totalMinutes > 0 ? Number(((vitalFewMinutes / totalMinutes) * 100).toFixed(1)) : 0,
      },
    };
  }, [filteredOccurrences, paretoMetric]);

  const cardTitle =
    title ||
    (mode === 'extrusion'
      ? 'Pareto de Motivos de Parada — Extrusão'
      : 'Pareto de Motivos de Parada — Corte de Fita');

  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-150 shadow-sm space-y-4">
      {/* Header + Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <BarChart3 size={17} className="text-blue-600 shrink-0" />
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">
              {cardTitle} ({paretoMetric === 'count' ? 'Frequência' : 'Tempo'})
            </h3>
            <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-black uppercase px-2 py-0.5 rounded-md tracking-wider">
              Regra 80/20
            </span>
          </div>
          <p className="text-[11px] text-slate-400 font-bold uppercase mt-1">
            Período do Comparativo BI: <span className="text-slate-600">{periodLabel}</span> · Clique em uma barra para auditar os lançamentos
          </p>
        </div>

        {/* Clean Controls matching Maintenance Pareto: Metric | Todas/Manutenção | Sector Machines Select */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Metric toggle */}
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setParetoMetric('count')}
              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                paretoMetric === 'count'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Frequência (Qtd)
            </button>
            <button
              type="button"
              onClick={() => setParetoMetric('minutes')}
              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                paretoMetric === 'minutes'
                  ? 'bg-orange-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tempo (min)
            </button>
          </div>

          {/* Scope toggle + Machine selector right beside it */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setParetoScope('Todas')}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  paretoScope === 'Todas'
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setParetoScope('Manutenção')}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all ${
                  paretoScope === 'Manutenção'
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Manutenção
              </button>
            </div>

            <select
              aria-label="Selecionar máquina no Pareto"
              value={selectedMachine}
              onChange={(e) => setSelectedMachine(e.target.value as 'Todas' | SectorMachineId)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-[11px] font-extrabold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              <option value="Todas">Todas Máquinas</option>
              {sectorMachines.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 80/20 Executive Takeaway Bar */}
      {paretoRows.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-blue-50/60 border border-blue-100 rounded-2xl px-4 py-2.5">
            <span className="text-[9px] font-black uppercase tracking-widest text-blue-600 block">
              Causas Críticas (Zona 80%)
            </span>
            <p className="text-xs font-bold text-slate-700 mt-0.5">
              <span className="text-slate-900 font-black text-sm">{paretoSummary.vitalFewCount}</span> de{' '}
              {paretoSummary.totalReasons} motivos concentram{' '}
              <span className={paretoMetric === 'count' ? 'text-blue-700 font-black' : 'text-orange-700 font-black'}>
                {paretoSummary.vitalFewSharePct}%
              </span>{' '}
              {paretoMetric === 'count' ? 'das ocorrências' : 'do tempo parado'}
            </p>
          </div>

          <div className="bg-orange-50/60 border border-orange-100 rounded-2xl px-4 py-2.5">
            <span className="text-[9px] font-black uppercase tracking-widest text-orange-600 block">
              Indisponibilidade no Filtro
            </span>
            <p className="text-xs font-bold text-slate-700 mt-0.5">
              <span className="text-orange-700 font-black text-sm">{formatMinutes(paretoSummary.totalMinutes)}</span>{' '}
              <span className="text-slate-500">
                ({paretoSummary.totalCount} ocorrências · {selectedMachine === 'Todas' ? 'Todas as máquinas' : selectedMachine})
              </span>
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-2.5 flex items-center gap-4 text-[10px] font-extrabold uppercase text-slate-600">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-3 h-3 rounded-sm inline-block ${
                  paretoMetric === 'count' ? 'bg-blue-600' : 'bg-orange-600'
                }`}
              />
              <span>Críticos (≤80%)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm inline-block bg-slate-300" />
              <span>Demais</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`w-4 h-0.5 inline-block ${
                  paretoMetric === 'count' ? 'bg-orange-500' : 'bg-blue-600'
                }`}
              />
              <span>% Acumulado</span>
            </div>
          </div>
        </div>
      )}

      {/* Composed Pareto Chart */}
      <div className="w-full h-[340px]">
        {paretoRows.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={paretoRows} margin={{ top: 14, right: 16, left: -4, bottom: 52 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="shortName"
                stroke="#64748b"
                style={{ fontSize: 10, fontWeight: 700 }}
                interval={0}
                angle={-25}
                textAnchor="end"
                height={66}
              />
              <YAxis
                yAxisId="left"
                stroke="#64748b"
                style={{ fontSize: 10, fontWeight: 700 }}
                allowDecimals={false}
                unit={paretoMetric === 'count' ? 'x' : 'm'}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                ticks={[0, 20, 40, 60, 80, 100]}
                stroke={paretoMetric === 'count' ? '#ea580c' : '#2563eb'}
                style={{ fontSize: 10, fontWeight: 700 }}
                unit="%"
              />
              <ReferenceLine
                yAxisId="right"
                y={80}
                stroke="#e11d48"
                strokeDasharray="6 4"
                strokeWidth={1.6}
                label={{
                  value: 'Corte 80% Pareto',
                  position: 'insideTopRight',
                  fill: '#be123c',
                  fontSize: 10,
                  fontWeight: 800,
                }}
              />
              <RechartsTooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const item = payload[0]?.payload as ParetoReasonItem | undefined;
                  if (!item) return null;
                  return (
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xl max-w-[280px] text-xs space-y-2">
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-1.5">
                        <p className="font-black text-slate-900 leading-snug">
                          #{item.rank} {item.fullName}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase shrink-0 ${CATEGORY_BADGE[item.category]}`}
                        >
                          {item.category}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                        <span className="text-slate-500 font-semibold">Frequência:</span>
                        <span className="text-blue-700 font-black text-right tabular-nums">
                          {item.count}x ({item.countSharePct}%)
                        </span>
                        <span className="text-slate-500 font-semibold">Tempo Parado:</span>
                        <span className="text-orange-700 font-black text-right tabular-nums">
                          {formatMinutes(item.totalMinutes)} ({item.timeSharePct}%)
                        </span>
                        <span className="text-slate-500 font-semibold">% Acumulado:</span>
                        <span className="text-slate-900 font-black text-right tabular-nums">{item.cumPct}%</span>
                        <span className="text-slate-500 font-semibold">Média / Parada:</span>
                        <span className="text-slate-700 font-bold text-right tabular-nums">{item.avgMinutes} min</span>
                        <span className="text-slate-500 font-semibold">Máq. Principal:</span>
                        <span className="text-slate-700 font-bold text-right">{item.topMachine}</span>
                      </div>
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-blue-600 pt-1 border-t border-slate-100">
                        Clique na barra para ver lançamentos individuais
                      </p>
                    </div>
                  );
                }}
              />
              <Bar
                yAxisId="left"
                dataKey="value"
                name={paretoMetric === 'count' ? 'Ocorrências' : 'Tempo Parado (min)'}
                radius={[6, 6, 0, 0]}
                maxBarSize={38}
                className="cursor-pointer"
                onClick={(barData: any) => {
                  if (barData && barData.occurrences) {
                    setDrilldownItem(barData as ParetoReasonItem);
                  }
                }}
              >
                {paretoRows.map((entry, idx) => (
                  <Cell
                    key={`bi-pareto-${idx}`}
                    fill={
                      entry.isVitalFew
                        ? paretoMetric === 'count'
                          ? idx === 0
                            ? '#1d4ed8'
                            : '#2563eb'
                          : idx === 0
                            ? '#dc2626'
                            : '#ea580c'
                        : '#cbd5e1'
                    }
                  />
                ))}
              </Bar>
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumPct"
                name="% Acumulado"
                stroke={paretoMetric === 'count' ? '#ea580c' : '#2563eb'}
                strokeWidth={2.5}
                dot={{ r: 3.5 }}
                activeDot={{ r: 5.5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400">
            <Clock size={24} className="text-slate-300" />
            <p className="text-xs font-bold uppercase">
              Nenhuma parada registrada para {selectedMachine === 'Todas' ? 'estas máquinas' : selectedMachine} no período {periodLabel}.
            </p>
          </div>
        )}
      </div>

      {/* Drilldown Modal for Individual Launches */}
      {drilldownItem && (
        <div
          className="fixed inset-0 z-[1200] flex items-center justify-center p-3 md:p-6 bg-black/70 backdrop-blur-sm"
          onClick={() => setDrilldownItem(null)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-slate-900 text-white flex justify-between items-center gap-3">
              <div>
                <span className="text-[9px] font-black uppercase text-blue-400 tracking-widest flex items-center gap-1">
                  <Layers size={11} /> Ocorrências Individuais da Causa
                </span>
                <h4 className="text-base font-black mt-0.5 leading-tight">{drilldownItem.fullName}</h4>
              </div>
              <button
                type="button"
                onClick={() => setDrilldownItem(null)}
                className="p-2 text-slate-400 hover:text-white rounded-xl transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-3 gap-2 text-center">
              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                <span className="text-[9px] font-black uppercase text-slate-400 block">Frequência</span>
                <span className="text-base font-black text-blue-700">{drilldownItem.count}x</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                <span className="text-[9px] font-black uppercase text-slate-400 block">Tempo Total</span>
                <span className="text-base font-black text-orange-600">{formatMinutes(drilldownItem.totalMinutes)}</span>
              </div>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                <span className="text-[9px] font-black uppercase text-slate-400 block">Média / Parada</span>
                <span className="text-base font-black text-slate-800">{drilldownItem.avgMinutes} min</span>
              </div>
            </div>

            <div className="p-5 flex-1 overflow-y-auto space-y-2.5">
              {drilldownItem.occurrences.map((occ) => (
                <div
                  key={occ.id}
                  className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-slate-900">
                        {occ.date.split('-').reverse().join('/')}
                      </span>
                      <span className="text-[10px] font-extrabold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                        {occ.machine}
                      </span>
                      <span className="text-[10px] font-extrabold bg-blue-100 text-blue-700 px-2 py-0.5 rounded-md">
                        {occ.shift}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-500 mt-1">
                      Operador: <span className="text-slate-800 font-bold">{occ.operator}</span>
                      {occ.de && occ.ate && (
                        <span className="ml-2 text-slate-500">
                          ({occ.de} às {occ.ate})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-black text-orange-600 block">{formatMinutes(occ.minutes)}</span>
                    <span className="text-[9px] font-black uppercase text-slate-400">{occ.category}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 text-right">
              <button
                type="button"
                onClick={() => setDrilldownItem(null)}
                className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
