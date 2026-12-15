import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Layers,
  RotateCcw,
  Scissors,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProductionEntry, RibbonCuttingEntry } from '../types';
import { GOAL_VALUE } from '../constants';
import { getRibbonTotalGoal } from '../utils/ribbonGoalsUtils';

interface QualityProjectionSlideProps {
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  goals: Record<string, number>;
  ribbonGoals?: Record<string, any>;
  dashboardMonth: string; // YYYY-MM
  systemName: string;
  systemLogo?: string;
  activeSubView: 0 | 1; // 0 = Extrusão, 1 = Conversão
  onChangeSubView: (view: 0 | 1) => void;
  isTvMode?: boolean;
}

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const formatPctBR = (val: number, decimals = 2): string => {
  const safe = Number.isFinite(val) ? val : 0;
  return `${safe.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
};

const formatCompactCell = (val: number): string => {
  if (!val || val <= 0) return '0';
  if (val >= 100000) {
    return `${(val / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}k`;
  }
  if (Math.abs(val - Math.round(val)) < 0.05) {
    return Math.round(val).toLocaleString('pt-BR');
  }
  return val.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
};

const formatAxisNumber = (val: number): string => {
  if (!val || val <= 0) return '0';
  if (val >= 1000) {
    const k = val / 1000;
    return `${k.toLocaleString('pt-BR', { maximumFractionDigits: k >= 10 ? 0 : 1 })}k`;
  }
  return Math.round(val).toLocaleString('pt-BR');
};

const formatFullNumber = (val: number): string => {
  if (!val || val <= 0) return '0';
  if (Math.abs(val - Math.round(val)) < 0.05) {
    return Math.round(val).toLocaleString('pt-BR');
  }
  return val.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
};

const toYMD = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseYMD = (ymd: string): Date => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

// Cálculo do número da semana ISO (Semana 1..53)
const getWeekNumber = (ymd: string): number => {
  const d = parseYMD(ymd);
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
};

const getMondaySundayWeek = (anchorYmd: string) => {
  const base = parseYMD(anchorYmd);
  const dow = base.getDay(); // 0=Dom..6=Sab
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMon);

  const days: Array<{
    date: string;
    shortBR: string;
    dayNum: string;
    weekday: string;
    fullBR: string;
  }> = [];

  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    const iso = toYMD(cur);
    const dd = String(cur.getDate()).padStart(2, '0');
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const yyyy = cur.getFullYear();
    days.push({
      date: iso,
      shortBR: `${dd}/${mm}`,
      dayNum: dd,
      weekday: WEEKDAY_SHORT_PT[cur.getDay()] || '',
      fullBR: `${dd}/${mm}/${yyyy}`,
    });
  }
  return days;
};

const normalizeRibbonMachine = (raw?: string): 'Ghezzi' | 'Lintech' | 'Wultec' | null => {
  const m = (raw || '').toLowerCase().trim();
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

const calcRollsM2 = (rolls: number, widthMm: number, lengthM: number) =>
  rolls > 0 && widthMm > 0 && lengthM > 0
    ? (widthMm > 1 ? widthMm / 1000 : widthMm) * lengthM * rolls
    : 0;

const extractRibbonMetricsFromEntry = (e: RibbonCuttingEntry) => {
  let producedM2 = Number(e.producedM2 || 0);
  let wasteKg = Number(e.wasteWeight || 0);
  let t1M2 = 0;
  let t2M2 = 0;
  let t1Rolls = 0;
  let t2Rolls = 0;

  if (Array.isArray(e.jumboItems) && e.jumboItems.length > 0) {
    let itemsProd = 0;
    let itemsWaste = 0;
    e.jumboItems.forEach((it) => {
      itemsProd += Number(it?.producedM2 || 0);
      itemsWaste += Number(it?.wasteWeight || 0);
      const w = Number(it?.rollWidth ?? e.rollWidth ?? 0);
      const l = Number(it?.rollLength ?? e.rollLength ?? 0);
      const r1 = Number(it?.rollsTipo1 || 0);
      const r2 = Number(it?.rollsTipo2 || 0);
      const m1 = Number(it?.m2Tipo1 || 0) || calcRollsM2(r1, w, l);
      const m2 = Number(it?.m2Tipo2 || 0) || calcRollsM2(r2, w, l);
      t1Rolls += r1;
      t2Rolls += r2;
      if (m1 + m2 > 0) {
        t1M2 += m1;
        t2M2 += m2;
      } else if (Number(it?.rejectedM2 || 0) > 0) {
        t1M2 += Number(it.rejectedM2 || 0);
      }
    });
    if (producedM2 <= 0) producedM2 = itemsProd;
    if (wasteKg <= 0) wasteKg = itemsWaste;
    if (t1M2 + t2M2 === 0) {
      const w = Number(e.rollWidth || 0);
      const l = Number(e.rollLength || 0);
      const rt1 = Number(e.m2Tipo1 || 0) || calcRollsM2(Number(e.rollsTipo1 || 0), w, l);
      const rt2 = Number(e.m2Tipo2 || 0) || calcRollsM2(Number(e.rollsTipo2 || 0), w, l);
      if (rt1 + rt2 > 0) {
        t1M2 = rt1;
        t2M2 = rt2;
      } else if (Number(e.rejectedM2 || 0) > 0) {
        t1M2 = Number(e.rejectedM2 || 0);
      }
    }
    if (t1Rolls === 0) t1Rolls = Number(e.rollsTipo1 || 0);
    if (t2Rolls === 0) t2Rolls = Number(e.rollsTipo2 || 0);
  } else {
    const w = Number(e.rollWidth || 0);
    const l = Number(e.rollLength || 0);
    t1Rolls = Number(e.rollsTipo1 || 0);
    t2Rolls = Number(e.rollsTipo2 || 0);
    t1M2 = Number(e.m2Tipo1 || 0) || calcRollsM2(t1Rolls, w, l);
    t2M2 = Number(e.m2Tipo2 || 0) || calcRollsM2(t2Rolls, w, l);
    if (t1M2 + t2M2 === 0 && Number(e.rejectedM2 || 0) > 0) {
      t1M2 = Number(e.rejectedM2 || 0);
    }
  }

  return {
    producedM2,
    wasteKg,
    tipo1M2: t1M2,
    tipo2M2: t2M2,
    tipo1Rolls: t1Rolls,
    tipo2Rolls: t2Rolls,
  };
};

interface ChartSeriesDef {
  key: string;
  shortLabel: string;
  name: string;
  color: string;
  weekTotal: number;
}

interface DailyChartRow {
  date: string;
  shortBR: string;
  dayNum: string;
  weekday: string;
  fullBR: string;
  [seriesKey: string]: string | number;
}

interface WeeklyMachineBarCardProps {
  title: string;
  unit: string;
  rows: DailyChartRow[];
  series: ChartSeriesDef[];
  showBarLabels?: boolean;
}

const WeeklyMachineBarCard: React.FC<WeeklyMachineBarCardProps> = ({
  title,
  unit,
  rows,
  series,
  showBarLabels = false,
}) => {
  const hasAnyValue = useMemo(
    () => rows.some((r) => series.some((s) => Number(r[s.key] || 0) > 0)),
    [rows, series]
  );

  return (
    <div className="bg-white border border-[#005A7D]/25 rounded-2xl shadow-xs flex flex-col justify-between overflow-hidden h-full min-h-[205px]">
      {/* Cabeçalho nativo Gestão Visual */}
      <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-2.5 xl:px-3 py-1 flex items-center justify-between gap-1.5 flex-wrap shrink-0">
        <h3 className="text-[11px] xl:text-xs font-black text-white uppercase tracking-wider truncate">
          {title}
        </h3>
        <div className="flex items-center gap-2 text-[9.5px] xl:text-[10px] font-extrabold text-white shrink-0">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1 whitespace-nowrap">
              <span
                className="w-2 h-2 xl:w-2.5 xl:h-2.5 rounded-xs border border-white/50 shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span className="text-[#DDF1F9]">{s.name}:</span>
              <span className="font-mono tabular-nums font-black text-white">
                {formatCompactCell(s.weekTotal)} {unit}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Área do Gráfico Recharts */}
      <div className="flex-1 min-h-[88px] xl:min-h-[108px] w-full px-1.5 pt-1.5 pb-0.5 relative">
        {!hasAnyValue ? (
          <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#2B596E]/70">
            Sem lançamentos para esta semana ({rows[0]?.shortBR} a {rows[6]?.shortBR})
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              margin={{ top: showBarLabels ? 18 : 10, right: 8, left: -12, bottom: 0 }}
              barCategoryGap={series.length === 1 ? '28%' : '18%'}
              barGap={2}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#D5E5EE" vertical={false} />
              <XAxis
                dataKey="shortBR"
                stroke="#005A7D"
                tick={{ fill: '#042838', fontSize: 10.5, fontWeight: 800 }}
                tickLine={false}
                axisLine={{ stroke: '#94B3C4' }}
                interval={0}
              />
              <YAxis
                stroke="#005A7D"
                tick={{ fill: '#2B596E', fontSize: 10, fontWeight: 700 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => formatAxisNumber(v)}
                width={46}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#005A7D',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                  fontWeight: 700,
                  padding: '6px 10px',
                }}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload as DailyChartRow | undefined;
                  return row ? `${row.weekday} · ${row.fullBR}` : String(_label);
                }}
                formatter={(value: number, name: string) => [
                  `${formatFullNumber(Number(value || 0))} ${unit}`,
                  name,
                ]}
              />
              {series.map((s) => (
                <Bar
                  key={s.key}
                  dataKey={s.key}
                  name={s.name}
                  fill={s.color}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={series.length === 1 ? 30 : series.length === 2 ? 18 : 12}
                >
                  {showBarLabels && (
                    <LabelList
                      dataKey={s.key}
                      position="top"
                      formatter={(val: number) => (val > 0 ? formatCompactCell(Number(val)) : '')}
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        fill: '#042838',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      }}
                    />
                  )}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Matriz Diária Exata: Todos os 7 dias com suas quantidades sem corte ou sobreposição */}
      <div className="bg-[#F4F9FC] border-t border-[#005A7D]/15 px-2 py-0.5 shrink-0">
        <div className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))] items-center text-[9.5px] xl:text-[10px] font-bold text-[#2B596E] border-b border-[#005A7D]/12 pb-0.5">
          <span className="uppercase tracking-wider truncate">Dia</span>
          {rows.map((r) => (
            <span key={r.date} className="text-center font-mono tabular-nums truncate">
              {r.weekday.slice(0, 3)} {r.dayNum}
            </span>
          ))}
        </div>
        <div className="divide-y divide-[#005A7D]/10">
          {series.map((s) => (
            <div
              key={s.key}
              className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))] items-center py-[1px] text-[9.5px] xl:text-[10.5px] leading-tight"
            >
              <span className="flex items-center gap-1 font-black text-[#042838] whitespace-nowrap pr-1">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.shortLabel}</span>
              </span>
              {rows.map((r) => {
                const v = Number(r[s.key] || 0);
                return (
                  <span
                    key={`${s.key}-${r.date}`}
                    title={`${s.name} (${r.fullBR}): ${formatFullNumber(v)} ${unit}`}
                    className={`text-center font-mono tabular-nums truncate ${
                      v > 0 ? 'font-black text-[#042838]' : 'font-semibold text-slate-400'
                    }`}
                  >
                    {formatCompactCell(v)}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const Iso9001Seal: React.FC<{ className?: string }> = ({ className = 'w-20 h-20 xl:w-24 xl:h-24' }) => {
  const uid = useId().replace(/:/g, '');
  const topArcId = `isoTopArc-${uid}`;
  const bottomArcId = `isoBottomArc-${uid}`;

  return (
    <svg
      viewBox="0 0 220 220"
      className={`${className} shrink-0 select-none`}
      role="img"
      aria-label="Empresa Certificada Manu Packaging ISO 9001: 2015"
    >
      <defs>
        <path id={topArcId} d="M 32,110 A 78,78 0 1,1 188,110" />
        <path id={bottomArcId} d="M 30,118 A 80,80 0 0,0 190,118" />
      </defs>

      <circle cx="110" cy="110" r="102" fill="#007394" />
      <circle cx="110" cy="110" r="72" fill="#FFFFFF" />
      <circle cx="110" cy="110" r="70" fill="none" stroke="#A8D419" strokeWidth="3" />

      <text fill="#FFFFFF" fontSize="14.5" fontWeight="900" letterSpacing="1.2" fontFamily="sans-serif">
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          EMPRESA CERTIFICADA
        </textPath>
      </text>

      <text fill="#FFFFFF" fontSize="15.5" fontWeight="900" letterSpacing="1" fontFamily="sans-serif">
        <textPath href={`#${bottomArcId}`} startOffset="50%" textAnchor="middle">
          ISO 9001: 2015
        </textPath>
      </text>

      <g transform="translate(56, 78)">
        <path d="M2,28 V10 C2,5 6,4 10,4 H11 V28 Z" fill="#007394" />
        <path d="M13,28 V10 C13,5 17,4 21,4 H22 V28 Z" fill="#007394" />
        <path d="M24,28 V10 C24,5 28,4 32,4 H33 V28 Z" fill="#007394" />
        <text x="38" y="13" fill="#007394" fontSize="13.5" fontWeight="800" fontFamily="sans-serif">
          manu
        </text>
        <path d="M77,5 C82,2 87,4 86,9 C83,11 78,10 77,5 Z" fill="#B6DF26" />
        <text x="38" y="27" fill="#007394" fontSize="13.5" fontWeight="700" fontFamily="sans-serif">
          packaging
        </text>
        <text x="54" y="42" fill="#007394" fontSize="8.2" fontWeight="800" textAnchor="middle" fontFamily="sans-serif">
          FITASA &amp; AMAZÔNIA
        </text>
      </g>
    </svg>
  );
};

export const QualityProjectionSlide: React.FC<QualityProjectionSlideProps> = ({
  productionData,
  ribbonEntries,
  goals,
  ribbonGoals = {},
  dashboardMonth,
  activeSubView,
  onChangeSubView,
  isTvMode = false,
}) => {
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [liveTodayYmd, setLiveTodayYmd] = useState<string>(() => toYMD(new Date()));

  // Atualiza a data corrente automaticamente para viradas de meia-noite em TVs 24/7
  useEffect(() => {
    const timer = setInterval(() => {
      const next = toYMD(new Date());
      setLiveTodayYmd((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  const isTodayMonday = useMemo(() => parseYMD(liveTodayYmd).getDay() === 1, [liveTodayYmd]);

  // Regra semanal (Segunda a Domingo): na segunda-feira mantém a semana anterior completa;
  // somente a partir da terça-feira passa a exibir os dados da nova semana (incluindo segunda).
  const anchorYmd = useMemo(() => {
    const todayDate = parseYMD(liveTodayYmd);
    const currentMonthPrefix = liveTodayYmd.slice(0, 7);

    let defaultYmd: string;
    if (dashboardMonth === currentMonthPrefix) {
      // Subtrair 1 dia garante que:
      // - Segunda -> âncora no Domingo anterior (exibe semana passada)
      // - Terça..Domingo -> âncora dentro da semana atual (a partir de terça exibe os dados de segunda da nova semana)
      const operationalDate = new Date(todayDate);
      operationalDate.setDate(todayDate.getDate() - 1);
      defaultYmd = toYMD(operationalDate);
    } else {
      const [y, m] = dashboardMonth.split('-').map(Number);
      const lastDay = new Date(y, m, 0);
      defaultYmd = toYMD(lastDay);
    }

    const baseWeek = getMondaySundayWeek(defaultYmd);
    const baseStart = baseWeek[0].date;
    const baseEnd = baseWeek[6].date;

    const hasRealExt = (e: ProductionEntry) =>
      !e?.isNoWorkDay &&
      (Number(e?.netWeight || 0) > 0 ||
        Number(e?.ecoA || 0) > 0 ||
        Number(e?.ecoBP || 0) > 0 ||
        Number(e?.ecoBM || 0) > 0);

    const hasRealRib = (r: RibbonCuttingEntry) =>
      !r?.isNoWorkDay &&
      (Number(r?.producedM2 || 0) > 0 ||
        Number(r?.wasteWeight || 0) > 0 ||
        Number(r?.rollsTipo1 || 0) > 0 ||
        Number(r?.rollsTipo2 || 0) > 0 ||
        (Array.isArray(r?.jumboItems) && r.jumboItems.length > 0));

    const hasCurrentWeekData =
      (productionData || []).some((e) => e?.date >= baseStart && e?.date <= baseEnd && hasRealExt(e)) ||
      (ribbonEntries || []).some((r) => r?.date >= baseStart && r?.date <= baseEnd && hasRealRib(r));

    if (!hasCurrentWeekData) {
      const targetSearchMonth = defaultYmd.slice(0, 7);
      const monthDates: string[] = [];
      (productionData || []).forEach((e) => {
        if (e?.date && e.date.startsWith(targetSearchMonth) && e.date <= baseEnd && hasRealExt(e)) {
          monthDates.push(e.date);
        }
      });
      (ribbonEntries || []).forEach((r) => {
        if (r?.date && r.date.startsWith(targetSearchMonth) && r.date <= baseEnd && hasRealRib(r)) {
          monthDates.push(r.date);
        }
      });
      if (monthDates.length > 0) {
        monthDates.sort();
        defaultYmd = monthDates[monthDates.length - 1];
      }
    }

    const shifted = parseYMD(defaultYmd);
    shifted.setDate(shifted.getDate() + weekOffset * 7);
    return toYMD(shifted);
  }, [liveTodayYmd, dashboardMonth, productionData, ribbonEntries, weekOffset]);

  const weekDays = useMemo(() => getMondaySundayWeek(anchorYmd), [anchorYmd]);
  const weekStart = weekDays[0].date;
  const weekEnd = weekDays[6].date;
  const weekNumber = useMemo(() => getWeekNumber(weekStart), [weekStart]);
  const weekYear = weekEnd.slice(0, 4);

  // Mês de referência para porcentagens mensais (acompanha o mês da semana exibida se cruzar fronteira de mês)
  const effectiveMonth = useMemo(() => {
    if (weekEnd < `${dashboardMonth}-01` || weekStart > `${dashboardMonth}-31`) {
      return weekEnd.slice(0, 7);
    }
    return dashboardMonth;
  }, [dashboardMonth, weekStart, weekEnd]);

  // ==================== CÁLCULOS DE EXTRUSÃO (BANCO DO SISTEMA) ====================
  const extrusionQuality = useMemo(() => {
    const weekEntries = (productionData || []).filter(
      (e) => e && typeof e.date === 'string' && e.date >= weekStart && e.date <= weekEnd
    );
    const monthEntries = (productionData || []).filter(
      (e) => e && typeof e.date === 'string' && e.date.startsWith(effectiveMonth)
    );

    const netRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, cast1: 0, cast2: 0 }));
    const ecoARows: DailyChartRow[] = weekDays.map((d) => ({ ...d, cast1: 0, cast2: 0 }));
    const ecoBRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, cast1: 0, cast2: 0 }));
    const eremaRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, erema: 0 }));

    const idxByDate: Record<string, number> = {};
    weekDays.forEach((d, idx) => {
      idxByDate[d.date] = idx;
    });

    let c1WeekNet = 0;
    let c1WeekEcoA = 0;
    let c1WeekEcoB = 0;
    let c2WeekNet = 0;
    let c2WeekEcoA = 0;
    let c2WeekEcoB = 0;
    let eremaWeekNet = 0;

    weekEntries.forEach((e) => {
      const dIdx = idxByDate[e.date];
      const m = (e.machine || '').toLowerCase().trim();
      const net = Number(e.netWeight || 0);
      const ecoA = Number(e.ecoA || 0);
      const ecoB = Number(e.ecoBP || 0) + Number(e.ecoBM || 0);

      if (m.includes('erema')) {
        eremaWeekNet += net;
        if (dIdx !== undefined) {
          eremaRows[dIdx].erema = Number(eremaRows[dIdx].erema || 0) + net;
        }
      } else if (m.includes('cast 1') || m.includes('cast1')) {
        c1WeekNet += net;
        c1WeekEcoA += ecoA;
        c1WeekEcoB += ecoB;
        if (dIdx !== undefined) {
          netRows[dIdx].cast1 = Number(netRows[dIdx].cast1 || 0) + net;
          ecoARows[dIdx].cast1 = Number(ecoARows[dIdx].cast1 || 0) + ecoA;
          ecoBRows[dIdx].cast1 = Number(ecoBRows[dIdx].cast1 || 0) + ecoB;
        }
      } else if (m.includes('cast 2') || m.includes('cast2')) {
        c2WeekNet += net;
        c2WeekEcoA += ecoA;
        c2WeekEcoB += ecoB;
        if (dIdx !== undefined) {
          netRows[dIdx].cast2 = Number(netRows[dIdx].cast2 || 0) + net;
          ecoARows[dIdx].cast2 = Number(ecoARows[dIdx].cast2 || 0) + ecoA;
          ecoBRows[dIdx].cast2 = Number(ecoBRows[dIdx].cast2 || 0) + ecoB;
        }
      }
    });

    // Fórmulas oficiais do sistema para Porcentagens Semanais
    const c1WeekEcoAPct = c1WeekNet > 0 ? (c1WeekEcoA / c1WeekNet) * 100 : 0;
    const c2WeekEcoAPct = c2WeekNet > 0 ? (c2WeekEcoA / c2WeekNet) * 100 : 0;
    const c1WeekEcoBPct = c1WeekNet + c1WeekEcoB > 0 ? (c1WeekEcoB / (c1WeekNet + c1WeekEcoB)) * 100 : 0;
    const c2WeekEcoBPct = c2WeekNet + c2WeekEcoB > 0 ? (c2WeekEcoB / (c2WeekNet + c2WeekEcoB)) * 100 : 0;

    // Porcentagens Mensais do banco
    let monthCastNet = 0;
    let monthEcoA = 0;
    let monthEcoB = 0;
    monthEntries.forEach((e) => {
      const m = (e.machine || '').toLowerCase();
      if (!m.includes('erema')) {
        monthCastNet += Number(e.netWeight || 0);
      }
      monthEcoA += Number(e.ecoA || 0);
      monthEcoB += Number(e.ecoBP || 0) + Number(e.ecoBM || 0);
    });

    const monthGoal = goals[effectiveMonth] || GOAL_VALUE;
    const monthEcoAPct = monthCastNet > 0 ? (monthEcoA / monthCastNet) * 100 : 0;
    const monthEcoBPct = monthCastNet + monthEcoB > 0 ? (monthEcoB / (monthCastNet + monthEcoB)) * 100 : 0;
    const monthGoalPct = monthGoal > 0 ? (monthCastNet / monthGoal) * 100 : 0;

    return {
      netRows,
      ecoARows,
      ecoBRows,
      eremaRows,
      c1WeekNet,
      c2WeekNet,
      c1WeekEcoA,
      c2WeekEcoA,
      c1WeekEcoB,
      c2WeekEcoB,
      eremaWeekNet,
      c1WeekEcoAPct,
      c2WeekEcoAPct,
      c1WeekEcoBPct,
      c2WeekEcoBPct,
      monthCastNet,
      monthGoal,
      monthEcoAPct,
      monthEcoBPct,
      monthGoalPct,
    };
  }, [productionData, goals, effectiveMonth, weekDays, weekStart, weekEnd]);

  // ==================== CÁLCULOS DE CONVERSÃO / FITAS (BANCO DO SISTEMA) ====================
  const conversionQuality = useMemo(() => {
    const weekEntries = (ribbonEntries || []).filter(
      (r) => r && typeof r.date === 'string' && r.date >= weekStart && r.date <= weekEnd
    );
    const monthEntries = (ribbonEntries || []).filter(
      (r) => r && typeof r.date === 'string' && r.date.startsWith(effectiveMonth)
    );

    const prodRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, ghezzi: 0, lintech: 0, wultec: 0 }));
    const tipo1M2Rows: DailyChartRow[] = weekDays.map((d) => ({ ...d, ghezzi: 0, lintech: 0, wultec: 0 }));
    const tipo1RollsRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, ghezzi: 0, lintech: 0, wultec: 0 }));
    const tipo2M2Rows: DailyChartRow[] = weekDays.map((d) => ({ ...d, ghezzi: 0, lintech: 0, wultec: 0 }));
    const tipo2RollsRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, ghezzi: 0, lintech: 0, wultec: 0 }));
    const lixoRows: DailyChartRow[] = weekDays.map((d) => ({ ...d, ghezzi: 0, lintech: 0, wultec: 0 }));

    const weekTotals: Record<
      'Ghezzi' | 'Lintech' | 'Wultec',
      { prodM2: number; t1M2: number; t2M2: number; t1Rolls: number; t2Rolls: number; wasteKg: number }
    > = {
      Ghezzi: { prodM2: 0, t1M2: 0, t2M2: 0, t1Rolls: 0, t2Rolls: 0, wasteKg: 0 },
      Lintech: { prodM2: 0, t1M2: 0, t2M2: 0, t1Rolls: 0, t2Rolls: 0, wasteKg: 0 },
      Wultec: { prodM2: 0, t1M2: 0, t2M2: 0, t1Rolls: 0, t2Rolls: 0, wasteKg: 0 },
    };

    const idxByDate: Record<string, number> = {};
    weekDays.forEach((d, idx) => {
      idxByDate[d.date] = idx;
    });

    weekEntries.forEach((r) => {
      const mKey = normalizeRibbonMachine(r.machine);
      if (!mKey) return;
      const key = mKey === 'Ghezzi' ? 'ghezzi' : mKey === 'Lintech' ? 'lintech' : 'wultec';
      const ext = extractRibbonMetricsFromEntry(r);

      weekTotals[mKey].prodM2 += ext.producedM2;
      weekTotals[mKey].t1M2 += ext.tipo1M2;
      weekTotals[mKey].t2M2 += ext.tipo2M2;
      weekTotals[mKey].t1Rolls += ext.tipo1Rolls;
      weekTotals[mKey].t2Rolls += ext.tipo2Rolls;
      weekTotals[mKey].wasteKg += ext.wasteKg;

      const dIdx = idxByDate[r.date];
      if (dIdx !== undefined) {
        prodRows[dIdx][key] = Number(prodRows[dIdx][key] || 0) + ext.producedM2;
        tipo1M2Rows[dIdx][key] = Number(tipo1M2Rows[dIdx][key] || 0) + ext.tipo1M2;
        tipo1RollsRows[dIdx][key] = Number(tipo1RollsRows[dIdx][key] || 0) + ext.tipo1Rolls;
        tipo2M2Rows[dIdx][key] = Number(tipo2M2Rows[dIdx][key] || 0) + ext.tipo2M2;
        tipo2RollsRows[dIdx][key] = Number(tipo2RollsRows[dIdx][key] || 0) + ext.tipo2Rolls;
        lixoRows[dIdx][key] = Number(lixoRows[dIdx][key] || 0) + ext.wasteKg;
      }
    });

    const totalT1Rolls = weekTotals.Ghezzi.t1Rolls + weekTotals.Lintech.t1Rolls + weekTotals.Wultec.t1Rolls;
    const totalT1M2 = weekTotals.Ghezzi.t1M2 + weekTotals.Lintech.t1M2 + weekTotals.Wultec.t1M2;
    const totalT2Rolls = weekTotals.Ghezzi.t2Rolls + weekTotals.Lintech.t2Rolls + weekTotals.Wultec.t2Rolls;
    const totalT2M2 = weekTotals.Ghezzi.t2M2 + weekTotals.Lintech.t2M2 + weekTotals.Wultec.t2M2;

    // Prioriza m² se registrado no sistema; senão exibe em rolos
    const useT1Rolls = totalT1M2 <= 0 && totalT1Rolls > 0;
    const useT2Rolls = totalT2M2 <= 0 && totalT2Rolls > 0;

    const calcMachineWeeklyPcts = (mKey: 'Ghezzi' | 'Lintech' | 'Wultec') => {
      const t = weekTotals[mKey];
      const base = t.prodM2;
      return {
        tipo1Pct: base > 0 ? (t.t1M2 / base) * 100 : 0,
        tipo2Pct: base > 0 ? (t.t2M2 / base) * 100 : 0,
        lixoPct: base > 0 ? (t.wasteKg / base) * 100 : 0,
      };
    };

    const weeklyPctsByMachine = {
      Ghezzi: calcMachineWeeklyPcts('Ghezzi'),
      Lintech: calcMachineWeeklyPcts('Lintech'),
      Wultec: calcMachineWeeklyPcts('Wultec'),
    };

    // Totais Mensais do banco
    let monthProdM2 = 0;
    let monthT1M2 = 0;
    let monthT2M2 = 0;
    let monthWasteKg = 0;
    monthEntries.forEach((r) => {
      const ext = extractRibbonMetricsFromEntry(r);
      monthProdM2 += ext.producedM2;
      monthT1M2 += ext.tipo1M2;
      monthT2M2 += ext.tipo2M2;
      monthWasteKg += ext.wasteKg;
    });

    const monthRibbonGoal = getRibbonTotalGoal(ribbonGoals, effectiveMonth);
    const monthEco1Pct = monthProdM2 > 0 ? (monthT1M2 / monthProdM2) * 100 : 0;
    const monthEco2Pct = monthProdM2 > 0 ? (monthT2M2 / monthProdM2) * 100 : 0;
    const monthLixoPct = monthProdM2 > 0 ? (monthWasteKg / monthProdM2) * 100 : 0;
    const monthGoalPct = monthRibbonGoal > 0 ? (monthProdM2 / monthRibbonGoal) * 100 : 0;

    return {
      prodRows,
      tipo1Rows: useT1Rolls ? tipo1RollsRows : tipo1M2Rows,
      tipo1Unit: useT1Rolls ? 'un' : 'm²',
      tipo1Totals: useT1Rolls
        ? {
            Ghezzi: weekTotals.Ghezzi.t1Rolls,
            Lintech: weekTotals.Lintech.t1Rolls,
            Wultec: weekTotals.Wultec.t1Rolls,
          }
        : {
            Ghezzi: weekTotals.Ghezzi.t1M2,
            Lintech: weekTotals.Lintech.t1M2,
            Wultec: weekTotals.Wultec.t1M2,
          },
      tipo2Rows: useT2Rolls ? tipo2RollsRows : tipo2M2Rows,
      tipo2Unit: useT2Rolls ? 'un' : 'm²',
      tipo2Totals: useT2Rolls
        ? {
            Ghezzi: weekTotals.Ghezzi.t2Rolls,
            Lintech: weekTotals.Lintech.t2Rolls,
            Wultec: weekTotals.Wultec.t2Rolls,
          }
        : {
            Ghezzi: weekTotals.Ghezzi.t2M2,
            Lintech: weekTotals.Lintech.t2M2,
            Wultec: weekTotals.Wultec.t2M2,
          },
      lixoRows,
      weekTotals,
      weeklyPctsByMachine,
      monthProdM2,
      monthRibbonGoal,
      monthEco1Pct,
      monthEco2Pct,
      monthLixoPct,
      monthGoalPct,
    };
  }, [ribbonEntries, ribbonGoals, effectiveMonth, weekDays, weekStart, weekEnd]);

  const monthLabelBR = useMemo(() => {
    const [y, m] = effectiveMonth.split('-').map(Number);
    if (!y || !m) return effectiveMonth;
    return new Date(y, m - 1, 1)
      .toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' })
      .replace('.', '')
      .toUpperCase();
  }, [effectiveMonth]);

  return (
    <div className="w-full flex-1 flex flex-col justify-between gap-2 h-full min-h-0 overflow-hidden">
      {/* Cabeçalho Padrão Gestão Visual do Sistema */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
          <h2 className="text-base sm:text-xl md:text-2xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2 truncate">
            <ClipboardCheck className="w-5 h-5 md:w-6 md:h-6 text-[#005A7D] shrink-0" />
            <span className="truncate">Gestão da Qualidade</span>
            <span className="text-[#007399] hidden sm:inline">
              · {activeSubView === 0 ? 'Extrusão' : 'Conversão (Fitas)'}
            </span>
          </h2>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
          {!isTvMode && (
            <div className="inline-flex items-center gap-0.5 bg-white border border-[#005A7D]/25 rounded-lg p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => onChangeSubView(0)}
                className={`px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                  activeSubView === 0
                    ? 'bg-[#005A7D] text-[#C5F028]'
                    : 'text-[#003E58] hover:bg-[#E7F3F8]'
                }`}
              >
                <Layers size={12} />
                <span>Extrusão</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeSubView(1)}
                className={`px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                  activeSubView === 1
                    ? 'bg-[#005A7D] text-[#C5F028]'
                    : 'text-[#003E58] hover:bg-[#E7F3F8]'
                }`}
              >
                <Scissors size={12} />
                <span>Conversão</span>
              </button>
            </div>
          )}

          {/* Seletor de Semana */}
          <div className="flex items-center gap-1">
            {!isTvMode && weekOffset !== 0 && (
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="p-1.5 rounded-lg bg-white hover:bg-[#E7F3F8] text-[#005A7D] border border-[#005A7D]/25 cursor-pointer transition-colors"
                title="Voltar para a semana atual"
              >
                <RotateCcw size={13} />
              </button>
            )}
            {!isTvMode && (
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                className="p-1.5 rounded-lg bg-white hover:bg-[#E7F3F8] text-[#003E58] border border-[#005A7D]/25 cursor-pointer transition-colors"
                title="Semana anterior"
              >
                <ChevronLeft size={14} />
              </button>
            )}
            <div className="text-right leading-tight px-1">
              <div className="text-xs sm:text-sm font-mono tabular-nums font-black text-[#003E58] uppercase tracking-wider">
                Semana {weekNumber} · {weekYear}
              </div>
              <div className="text-[10px] sm:text-[11px] font-mono tabular-nums font-bold text-[#007399]">
                {weekDays[0].fullBR} a {weekDays[6].fullBR}
                {isTodayMonday && weekOffset === 0 ? ' · Fecha na 3ª' : ''}
              </div>
            </div>
            {!isTvMode && (
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="p-1.5 rounded-lg bg-white hover:bg-[#E7F3F8] text-[#003E58] border border-[#005A7D]/25 cursor-pointer transition-colors"
                title="Próxima semana"
              >
                <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="absolute bottom-[-2px] left-0 w-44 h-[3px] bg-[#A8D419]" />
      </div>

      {/* CONTEÚDO DO PAINEL ATIVO (scroll automático seguro caso a altura da janela seja muito reduzida; nunca sobrepõe cards) */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-0.5 flex flex-col">
      {activeSubView === 0 ? (
        /* ==================== SUB-TELA 1: EXTRUSÃO ==================== */
        <div className="flex-1 min-h-full grid grid-cols-1 lg:grid-cols-12 gap-2">
          {/* Esquerda (8 colunas): Grade 2x2 dos 4 Gráficos Semanais com todos os dias */}
          <div className="lg:col-span-8 min-h-0 grid grid-cols-1 md:grid-cols-2 lg:grid-rows-2 gap-2">
            <WeeklyMachineBarCard
              title="Produção CAST Semanal - Líquida"
              unit="kg"
              rows={extrusionQuality.netRows}
              series={[
                {
                  key: 'cast1',
                  shortLabel: 'Cast 1',
                  name: 'Cast 1',
                  color: '#005A7D',
                  weekTotal: extrusionQuality.c1WeekNet,
                },
                {
                  key: 'cast2',
                  shortLabel: 'Cast 2',
                  name: 'Cast 2',
                  color: '#0096C7',
                  weekTotal: extrusionQuality.c2WeekNet,
                },
              ]}
            />

            <WeeklyMachineBarCard
              title="Produção CAST Semanal - ECO A"
              unit="kg"
              rows={extrusionQuality.ecoARows}
              series={[
                {
                  key: 'cast1',
                  shortLabel: 'Cast 1',
                  name: 'Cast 1',
                  color: '#005A7D',
                  weekTotal: extrusionQuality.c1WeekEcoA,
                },
                {
                  key: 'cast2',
                  shortLabel: 'Cast 2',
                  name: 'Cast 2',
                  color: '#0096C7',
                  weekTotal: extrusionQuality.c2WeekEcoA,
                },
              ]}
            />

            <WeeklyMachineBarCard
              title="Produção CAST Semanal - ECO B"
              unit="kg"
              rows={extrusionQuality.ecoBRows}
              series={[
                {
                  key: 'cast1',
                  shortLabel: 'Cast 1',
                  name: 'Cast 1',
                  color: '#005A7D',
                  weekTotal: extrusionQuality.c1WeekEcoB,
                },
                {
                  key: 'cast2',
                  shortLabel: 'Cast 2',
                  name: 'Cast 2',
                  color: '#0096C7',
                  weekTotal: extrusionQuality.c2WeekEcoB,
                },
              ]}
            />

            <WeeklyMachineBarCard
              title="Produção Semanal - Erema"
              unit="kg"
              rows={extrusionQuality.eremaRows}
              showBarLabels
              series={[
                {
                  key: 'erema',
                  shortLabel: 'Erema',
                  name: 'Erema',
                  color: '#16A34A',
                  weekTotal: extrusionQuality.eremaWeekNet,
                },
              ]}
            />
          </div>

          {/* Direita (4 colunas): Porcentagens Semanais, Porcentagens Mensais & Selo ISO */}
          <div className="lg:col-span-4 min-h-0 flex flex-col justify-between gap-2">
            {/* 1. Porcentagens Semanais */}
            <div className="bg-white rounded-2xl border border-[#005A7D]/25 shadow-xs overflow-hidden shrink-0">
              <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-3 py-1 flex items-center justify-between">
                <h3 className="text-[11px] xl:text-xs font-black text-white uppercase tracking-wider">
                  Porcentagens Semanais
                </h3>
                <span className="text-[10px] font-mono tabular-nums font-bold text-[#CBE7F2]">
                  Sem. {weekNumber}
                </span>
              </div>
              <table className="w-full text-center border-collapse">
                <thead>
                  <tr className="bg-[#E7F3F8] text-[#003E58] text-[10px] font-black uppercase border-b border-[#005A7D]/15">
                    <th className="py-1 px-2.5 text-left border-r border-[#005A7D]/12">Indicador</th>
                    <th className="py-1 px-2 border-r border-[#005A7D]/12">Cast 1</th>
                    <th className="py-1 px-2">Cast 2</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#005A7D]/12 font-mono tabular-nums">
                  <tr>
                    <td className="py-1.5 px-2.5 text-left font-sans text-xs font-extrabold text-[#042838] bg-[#F4F9FC] border-r border-[#005A7D]/12">
                      Líquida (kg)
                    </td>
                    <td className="py-1.5 px-2 text-xs sm:text-sm font-black text-[#005A7D] border-r border-[#005A7D]/12">
                      {Math.round(extrusionQuality.c1WeekNet).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-1.5 px-2 text-xs sm:text-sm font-black text-[#005A7D]">
                      {Math.round(extrusionQuality.c2WeekNet).toLocaleString('pt-BR')}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-2.5 text-left font-sans text-xs font-extrabold text-[#042838] bg-[#F4F9FC] border-r border-[#005A7D]/12">
                      ECO A (%)
                    </td>
                    <td className="py-1.5 px-2 border-r border-[#005A7D]/12">
                      <span className="text-sm font-black text-[#042838] block leading-tight">
                        {formatPctBR(extrusionQuality.c1WeekEcoAPct)}
                      </span>
                      <span className="text-[10px] font-bold text-[#2B596E]">
                        {Math.round(extrusionQuality.c1WeekEcoA).toLocaleString('pt-BR')} kg
                      </span>
                    </td>
                    <td className="py-1.5 px-2">
                      <span className="text-sm font-black text-[#042838] block leading-tight">
                        {formatPctBR(extrusionQuality.c2WeekEcoAPct)}
                      </span>
                      <span className="text-[10px] font-bold text-[#2B596E]">
                        {Math.round(extrusionQuality.c2WeekEcoA).toLocaleString('pt-BR')} kg
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-2.5 text-left font-sans text-xs font-extrabold text-[#042838] bg-[#F4F9FC] border-r border-[#005A7D]/12">
                      ECO B (%)
                    </td>
                    <td className="py-1.5 px-2 border-r border-[#005A7D]/12">
                      <span className="text-sm font-black text-[#042838] block leading-tight">
                        {formatPctBR(extrusionQuality.c1WeekEcoBPct)}
                      </span>
                      <span className="text-[10px] font-bold text-[#2B596E]">
                        {Math.round(extrusionQuality.c1WeekEcoB).toLocaleString('pt-BR')} kg
                      </span>
                    </td>
                    <td className="py-1.5 px-2">
                      <span className="text-sm font-black text-[#042838] block leading-tight">
                        {formatPctBR(extrusionQuality.c2WeekEcoBPct)}
                      </span>
                      <span className="text-[10px] font-bold text-[#2B596E]">
                        {Math.round(extrusionQuality.c2WeekEcoB).toLocaleString('pt-BR')} kg
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 2. Porcentagens Mensais */}
            <div className="bg-white rounded-2xl border border-[#005A7D]/25 shadow-xs overflow-hidden shrink-0">
              <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-3 py-1 flex items-center justify-between">
                <h3 className="text-[11px] xl:text-xs font-black text-white uppercase tracking-wider">
                  Porcentagens Mensais
                </h3>
                <span className="text-[10px] font-mono tabular-nums font-black text-[#C5F028]">
                  {monthLabelBR}
                </span>
              </div>
              <div className="divide-y divide-[#005A7D]/12">
                <div className="px-3 py-1.5 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#042838]">Total ECO A</span>
                  <span className="text-sm sm:text-base font-mono tabular-nums font-black text-[#042838]">
                    {formatPctBR(extrusionQuality.monthEcoAPct)}
                  </span>
                </div>
                <div className="px-3 py-1.5 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#042838]">Total ECO B</span>
                  <span className="text-sm sm:text-base font-mono tabular-nums font-black text-[#042838]">
                    {formatPctBR(extrusionQuality.monthEcoBPct)}
                  </span>
                </div>
                <div className="px-3 py-1.5 bg-[#F3FBE3]">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-black text-[#003E58] block">Meta de produção</span>
                      <span className="text-[10px] font-mono tabular-nums font-bold text-[#2B596E]">
                        {Math.round(extrusionQuality.monthCastNet).toLocaleString('pt-BR')} /{' '}
                        {Math.round(extrusionQuality.monthGoal).toLocaleString('pt-BR')} kg
                      </span>
                    </div>
                    <span className="text-base sm:text-lg font-mono tabular-nums font-black text-[#005A7D]">
                      {formatPctBR(extrusionQuality.monthGoalPct, 2)}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-[#DCEBF2] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#005A7D] to-[#A8D419] transition-all duration-700"
                      style={{ width: `${Math.min(100, Math.max(0, extrusionQuality.monthGoalPct))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Selo Empresa Certificada ISO 9001:2015 + Lema */}
            <div className="flex-1 min-h-[88px] bg-white rounded-2xl border border-[#005A7D]/25 shadow-xs px-3 py-2 flex items-center justify-center gap-3">
              <Iso9001Seal className="w-16 h-16 xl:w-20 xl:h-20" />
              <div className="min-w-0">
                <div className="text-[9.5px] font-black uppercase tracking-widest text-[#007399]">
                  Sistema da Qualidade
                </div>
                <p className="text-[11px] xl:text-xs font-black text-[#003E58] uppercase tracking-wide leading-snug mt-0.5">
                  Qualidade, Produtividade e Melhoria Contínua
                </p>
                <div className="text-[9.5px] font-bold text-[#2B596E] mt-0.5">
                  Certificação ISO 9001:2015
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== SUB-TELA 2: CONVERSÃO (FITAS) ==================== */
        <div className="flex-1 min-h-full grid grid-cols-1 lg:grid-rows-[auto_minmax(205px,1fr)] gap-2">
          {/* LINHA SUPERIOR (altura automática garantida, nunca colide com a linha inferior) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-stretch">
            {/* Esquerda (7 cols): Produção semanal - Fitas (m²) todos os 7 dias */}
            <div className="lg:col-span-7 flex flex-col">
              <WeeklyMachineBarCard
                title="Produção Semanal - Fitas"
                unit="m²"
                rows={conversionQuality.prodRows}
                series={[
                  {
                    key: 'ghezzi',
                    shortLabel: 'Ghezzi',
                    name: 'Ghezzi',
                    color: '#005A7D',
                    weekTotal: conversionQuality.weekTotals.Ghezzi.prodM2,
                  },
                  {
                    key: 'lintech',
                    shortLabel: 'Lintech',
                    name: 'Lintech',
                    color: '#0096C7',
                    weekTotal: conversionQuality.weekTotals.Lintech.prodM2,
                  },
                  {
                    key: 'wultec',
                    shortLabel: 'Wultec',
                    name: 'Wultec',
                    color: '#A8D419',
                    weekTotal: conversionQuality.weekTotals.Wultec.prodM2,
                  },
                ]}
              />
            </div>

            {/* Direita (5 cols): Porcentagens Semanais + Porcentagens Mensais + Selo ISO */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-2">
              {/* Tabela: Porcentagens Semanais (Conversão) */}
              <div className="bg-white rounded-2xl border border-[#005A7D]/25 shadow-xs overflow-hidden shrink-0">
                <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-3 py-1 flex items-center justify-between">
                  <h3 className="text-[11px] xl:text-xs font-black text-white uppercase tracking-wider">
                    Porcentagens Semanais
                  </h3>
                  <span className="text-[10px] font-mono tabular-nums font-bold text-[#CBE7F2]">
                    Sem. {weekNumber}
                  </span>
                </div>
                <table className="w-full text-center border-collapse">
                  <thead>
                    <tr className="bg-[#E7F3F8] text-[#003E58] text-[10px] font-black uppercase border-b border-[#005A7D]/15">
                      <th className="py-1 px-2.5 text-left border-r border-[#005A7D]/12">ECO</th>
                      <th className="py-1 px-2 border-r border-[#005A7D]/12">Ghezzi</th>
                      <th className="py-1 px-2 border-r border-[#005A7D]/12">Lintech</th>
                      <th className="py-1 px-2">Wultec</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#005A7D]/12 text-xs font-mono tabular-nums">
                    <tr>
                      <td className="py-1 px-2.5 text-left font-sans font-extrabold text-[#042838] bg-[#F4F9FC] border-r border-[#005A7D]/12 text-[11px] xl:text-xs">
                        Tipo 1
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838] border-r border-[#005A7D]/12">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Ghezzi.tipo1Pct)}
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838] border-r border-[#005A7D]/12">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Lintech.tipo1Pct)}
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838]">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Wultec.tipo1Pct)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 px-2.5 text-left font-sans font-extrabold text-[#042838] bg-[#F4F9FC] border-r border-[#005A7D]/12 text-[11px] xl:text-xs">
                        Tipo 2
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838] border-r border-[#005A7D]/12">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Ghezzi.tipo2Pct)}
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838] border-r border-[#005A7D]/12">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Lintech.tipo2Pct)}
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838]">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Wultec.tipo2Pct)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 px-2.5 text-left font-sans font-extrabold text-[#042838] bg-[#F4F9FC] border-r border-[#005A7D]/12 text-[11px] xl:text-xs">
                        Lixo
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838] border-r border-[#005A7D]/12">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Ghezzi.lixoPct)}
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838] border-r border-[#005A7D]/12">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Lintech.lixoPct)}
                      </td>
                      <td className="py-1 px-2 font-black text-[#042838]">
                        {formatPctBR(conversionQuality.weeklyPctsByMachine.Wultec.lixoPct)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Porcentagens Mensais + Selo ISO 9001:2015 */}
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-stretch">
                <div className="sm:col-span-7 bg-white rounded-2xl border border-[#005A7D]/25 shadow-xs overflow-hidden flex flex-col justify-between">
                  <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-3 py-1 flex items-center justify-between shrink-0">
                    <h3 className="text-[11px] font-black text-white uppercase tracking-wider">
                      Porcentagens Mensais
                    </h3>
                    <span className="text-[10px] font-mono tabular-nums font-black text-[#C5F028]">
                      {monthLabelBR}
                    </span>
                  </div>
                  <div className="divide-y divide-[#005A7D]/12 flex-1 flex flex-col justify-evenly text-[11px] xl:text-xs">
                    <div className="px-3 py-1 flex items-center justify-between">
                      <span className="font-bold text-[#042838]">Eco tipo 1</span>
                      <span className="font-mono tabular-nums font-black text-[#042838]">
                        {formatPctBR(conversionQuality.monthEco1Pct)}
                      </span>
                    </div>
                    <div className="px-3 py-1 flex items-center justify-between">
                      <span className="font-bold text-[#042838]">Eco tipo 2</span>
                      <span className="font-mono tabular-nums font-black text-[#042838]">
                        {formatPctBR(conversionQuality.monthEco2Pct)}
                      </span>
                    </div>
                    <div className="px-3 py-1 flex items-center justify-between">
                      <span className="font-bold text-[#042838]">Lixo</span>
                      <span className="font-mono tabular-nums font-black text-[#042838]">
                        {formatPctBR(conversionQuality.monthLixoPct)}
                      </span>
                    </div>
                    <div className="px-3 py-1 bg-[#F3FBE3] flex items-center justify-between">
                      <span className="font-black text-[#003E58]">Meta de Produção</span>
                      <span className="font-mono tabular-nums font-black text-[#005A7D] text-xs xl:text-sm">
                        {formatPctBR(conversionQuality.monthGoalPct, 1)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="sm:col-span-5 bg-white rounded-2xl border border-[#005A7D]/25 shadow-xs px-2 py-1.5 flex flex-col items-center justify-center gap-1 text-center">
                  <Iso9001Seal className="w-16 h-16 xl:w-20 xl:h-20" />
                  <p className="text-[8.5px] xl:text-[9.5px] font-black text-[#003E58] uppercase tracking-wide leading-tight">
                    Qualidade, Produtividade e Melhoria Contínua
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* LINHA INFERIOR: 3 Gráficos (FITAS ECO TIPO 1, FITAS ECO TIPO 2, FITAS - LIXO) */}
          <div className="min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-2">
            <WeeklyMachineBarCard
              title={`Fitas Eco Tipo 1 (${conversionQuality.tipo1Unit})`}
              unit={conversionQuality.tipo1Unit}
              rows={conversionQuality.tipo1Rows}
              series={[
                {
                  key: 'ghezzi',
                  shortLabel: 'Ghezzi',
                  name: 'Ghezzi',
                  color: '#005A7D',
                  weekTotal: conversionQuality.tipo1Totals.Ghezzi,
                },
                {
                  key: 'lintech',
                  shortLabel: 'Lintech',
                  name: 'Lintech',
                  color: '#0096C7',
                  weekTotal: conversionQuality.tipo1Totals.Lintech,
                },
                {
                  key: 'wultec',
                  shortLabel: 'Wultec',
                  name: 'Wultec',
                  color: '#A8D419',
                  weekTotal: conversionQuality.tipo1Totals.Wultec,
                },
              ]}
            />

            <WeeklyMachineBarCard
              title={`Fitas Eco Tipo 2 (${conversionQuality.tipo2Unit})`}
              unit={conversionQuality.tipo2Unit}
              rows={conversionQuality.tipo2Rows}
              series={[
                {
                  key: 'ghezzi',
                  shortLabel: 'Ghezzi',
                  name: 'Ghezzi',
                  color: '#005A7D',
                  weekTotal: conversionQuality.tipo2Totals.Ghezzi,
                },
                {
                  key: 'lintech',
                  shortLabel: 'Lintech',
                  name: 'Lintech',
                  color: '#0096C7',
                  weekTotal: conversionQuality.tipo2Totals.Lintech,
                },
                {
                  key: 'wultec',
                  shortLabel: 'Wultec',
                  name: 'Wultec',
                  color: '#A8D419',
                  weekTotal: conversionQuality.tipo2Totals.Wultec,
                },
              ]}
            />

            <WeeklyMachineBarCard
              title="Fitas - Lixo (kg)"
              unit="kg"
              rows={conversionQuality.lixoRows}
              series={[
                {
                  key: 'ghezzi',
                  shortLabel: 'Ghezzi',
                  name: 'Ghezzi',
                  color: '#005A7D',
                  weekTotal: conversionQuality.weekTotals.Ghezzi.wasteKg,
                },
                {
                  key: 'lintech',
                  shortLabel: 'Lintech',
                  name: 'Lintech',
                  color: '#0096C7',
                  weekTotal: conversionQuality.weekTotals.Lintech.wasteKg,
                },
                {
                  key: 'wultec',
                  shortLabel: 'Wultec',
                  name: 'Wultec',
                  color: '#A8D419',
                  weekTotal: conversionQuality.weekTotals.Wultec.wasteKg,
                },
              ]}
            />
          </div>
        </div>
      )}
      </div>

      {/* Indicador de sub-telas */}
      <div className="flex items-center justify-center gap-3 shrink-0 text-[11px] font-bold text-[#005A7D]">
        <button
          type="button"
          onClick={() => onChangeSubView(0)}
          className={`flex items-center gap-1.5 cursor-pointer transition-opacity ${
            activeSubView === 0 ? 'opacity-100 font-black text-[#003E58]' : 'opacity-60 hover:opacity-100'
          }`}
        >
          <Layers size={12} />
          <span>1/2 · Extrusão</span>
        </button>
        <span aria-hidden="true" className="text-[#005A7D]/40">
          ·
        </span>
        <button
          type="button"
          onClick={() => onChangeSubView(1)}
          className={`flex items-center gap-1.5 cursor-pointer transition-opacity ${
            activeSubView === 1 ? 'opacity-100 font-black text-[#003E58]' : 'opacity-60 hover:opacity-100'
          }`}
        >
          <Scissors size={12} />
          <span>2/2 · Conversão (Fitas)</span>
        </button>
      </div>
    </div>
  );
};
