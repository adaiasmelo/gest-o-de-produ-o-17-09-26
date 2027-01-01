import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import {
  Award,
  BarChart3,
  Calendar,
  Clock,
  Flame,
  Gauge,
  Moon,
  Scale,
  Sun,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { Employee, ProductionEntry, RibbonCuttingEntry, OperatorPenalty, Shift } from '../types';
import { computeAnnual2026Dataset } from '../utils/annual2026Metrics';

export interface Annual2026ProjectionSlideProps {
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  goals: Record<string, number>;
  eremaGoals?: Record<string, number>;
  ribbonGoals?: Record<string, any>;
  availableShifts?: Shift[];
  employees?: Employee[];
  operatorPenalties?: OperatorPenalty[];
  activeSubPage: 0 | 1;
  onChangeSubPage?: (page: 0 | 1) => void;
  isTvMode?: boolean;
}

const fmtInt = (v: number): string => Math.round(v || 0).toLocaleString('pt-BR');
const fmtDec = (v: number, digits = 1): string =>
  (Number(v) || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

const fmtTons = (kg: number, digits = 1): string => {
  const abs = Math.abs(kg || 0);
  if (abs >= 1000) {
    return `${fmtDec(kg / 1000, digits)} T`;
  }
  return `${fmtInt(kg)} kg`;
};

const fmtM2Compact = (m2: number): string => {
  const abs = Math.abs(m2 || 0);
  if (abs >= 1000000) {
    return `${fmtDec(m2 / 1000000, 2)}M m²`;
  }
  if (abs >= 10000) {
    return `${fmtDec(m2 / 1000, 1)}k m²`;
  }
  return `${fmtInt(m2)} m²`;
};

const fmtHours = (h: number): string => `${fmtDec(h, 1)}h`;

const goalStatusInfo = (pct: number): { label: string; textClass: string; barClass: string } => {
  if (pct >= 100) {
    return { label: 'Meta atingida', textClass: 'text-emerald-700', barClass: 'bg-emerald-500' };
  }
  if (pct >= 88) {
    return { label: 'Próximo da meta', textClass: 'text-amber-700', barClass: 'bg-amber-500' };
  }
  return { label: 'Abaixo da meta', textClass: 'text-rose-700', barClass: 'bg-rose-500' };
};

export const Annual2026ProjectionSlide: React.FC<Annual2026ProjectionSlideProps> = ({
  productionData,
  ribbonEntries,
  goals,
  eremaGoals = {},
  ribbonGoals = {},
  availableShifts = [],
  employees = [],
  operatorPenalties = [],
  activeSubPage,
  onChangeSubPage,
}) => {
  const data = useMemo(
    () =>
      computeAnnual2026Dataset({
        productionData,
        ribbonEntries,
        goals,
        eremaGoals,
        ribbonGoals,
        availableShifts,
        employees,
        operatorPenalties,
      }),
    [productionData, ribbonEntries, goals, eremaGoals, ribbonGoals, availableShifts, employees, operatorPenalties]
  );

  // Dados preparados para o gráfico de barras mensais de Extrusão & Reciclagem (T)
  const monthlyKgChartData = useMemo(
    () =>
      data.monthly.map((m) => ({
        label: m.label,
        cast1T: m.cast1T,
        cast2T: m.cast2T,
        eremaT: m.eremaT,
        totalT: Number((m.cast1T + m.cast2T + m.eremaT).toFixed(1)),
      })),
    [data.monthly]
  );

  // Dados preparados para o gráfico mensal de Corte de Fita (mil m²)
  const monthlyRibbonChartData = useMemo(
    () =>
      data.monthly.map((m) => ({
        label: m.label,
        ghezziKm2: Number((m.ghezziM2 / 1000).toFixed(1)),
        lintechKm2: Number((m.lintechM2 / 1000).toFixed(1)),
        wultecKm2: Number((m.wultecM2 / 1000).toFixed(1)),
        totalKm2: Number((m.fitaTotalM2 / 1000).toFixed(1)),
      })),
    [data.monthly]
  );

  // Composição visual de perdas (Eco A, Eco B Prod, Eco B Manut, Borra)
  const lossesComposition = useMemo(() => {
    const total = data.ecoAKg + data.ecoBPKg + data.ecoBMKg + data.borraKg;
    const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0);
    return {
      total,
      items: [
        { key: 'ecoA', label: 'Eco A', kg: data.ecoAKg, pct: pct(data.ecoAKg), color: '#10B981' },
        { key: 'ecoBP', label: 'Eco B Prod.', kg: data.ecoBPKg, pct: pct(data.ecoBPKg), color: '#F59E0B' },
        { key: 'ecoBM', label: 'Eco B Manut.', kg: data.ecoBMKg, pct: pct(data.ecoBMKg), color: '#EA580C' },
        { key: 'borra', label: 'Borra', kg: data.borraKg, pct: pct(data.borraKg), color: '#DC2626' },
      ],
    };
  }, [data.ecoAKg, data.ecoBPKg, data.ecoBMKg, data.borraKg]);

  const coverageText = data.hasData
    ? `01/01/2026 a ${data.lastDateBR} · ${data.activeMonthsExtrusion || data.activeMonthsRibbon} meses ativos`
    : '01/01/2026 a 31/12/2026';

  return (
    <div className="w-full flex-1 flex flex-col justify-between gap-2.5 h-full min-h-0 overflow-hidden">
      {/* Cabeçalho Institucional da Tela Anual 2026 */}
      <div className="flex items-center justify-between gap-3 border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#003E58] flex items-center justify-center shrink-0">
            <Calendar className="w-4.5 h-4.5 text-[#C5F028]" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg md:text-2xl xl:text-[26px] font-black text-[#003E58] tracking-tight leading-none truncate">
              Análise Anual 2026 ·{' '}
              <span className="text-[#005A7D]">
                {activeSubPage === 0
                  ? 'Produção, Evolução Mensal e Desempenho por Máquina'
                  : 'Paradas, Perdas, Eficiência e Ranking de Operadores'}
              </span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <span className="hidden lg:inline text-xs xl:text-sm font-mono tabular-nums font-bold text-[#005A7D] whitespace-nowrap">
            {coverageText}
          </span>

          {/* Controle segmentado funcional (alternância manual + indicador de visão 1/2 ou 2/2) */}
          <div className="flex items-center gap-1 p-1 bg-[#E7F3F8] rounded-lg border border-[#005A7D]/20 shrink-0">
            <button
              type="button"
              onClick={() => onChangeSubPage?.(0)}
              className={`px-3 py-1 rounded-md text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                activeSubPage === 0
                  ? 'bg-[#003E58] text-[#C5F028] shadow-xs'
                  : 'text-[#003E58]/75 hover:text-[#003E58]'
              }`}
            >
              1/2 · Produção
            </button>
            <button
              type="button"
              onClick={() => onChangeSubPage?.(1)}
              className={`px-3 py-1 rounded-md text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                activeSubPage === 1
                  ? 'bg-[#003E58] text-[#C5F028] shadow-xs'
                  : 'text-[#003E58]/75 hover:text-[#003E58]'
              }`}
            >
              2/2 · Paradas &amp; Ranking
            </button>
          </div>
        </div>

        <div className="absolute bottom-[-2px] left-0 w-52 h-[3px] bg-[#A8D419]" />
      </div>

      {!data.hasData ? (
        <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-2xl border border-[#005A7D]/20 p-8 text-center gap-3">
          <BarChart3 className="w-12 h-12 text-[#005A7D]/40" />
          <p className="text-xl font-black text-[#003E58]">
            Sem lançamentos encontrados no período de 2026
          </p>
          <p className="text-sm font-medium text-slate-600 max-w-lg">
            Assim que existirem apontamentos de extrusão, reciclagem ou corte de fita entre 01/01/2026 e 31/12/2026, o consolidado anual aparecerá automaticamente aqui.
          </p>
        </div>
      ) : activeSubPage === 0 ? (
        /* =====================================================================
         * VISÃO 1/2: PRODUÇÃO TOTAL, MÉDIAS, RECORDES, EVOLUÇÃO JAN–DEZ E MÁQUINAS
         * ===================================================================== */
        <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0 overflow-hidden">
          {/* Faixa Superior: 4 KPIs Executivos */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 shrink-0">
            {/* KPI 1: Extrusão Total */}
            <div className="bg-gradient-to-br from-[#003E58] to-[#005A7D] text-white rounded-xl border-b-[3px] border-[#A8D419] px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#CBE7F2]">
                <span className="text-[#C5F028] font-extrabold tracking-wide">Extrusão 2026 · Cast 01 + 02</span>
                <span className="font-mono tabular-nums text-white font-extrabold">
                  {fmtDec(data.extrusionGoalPct, 1)}% meta
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-3xl xl:text-4xl font-mono font-black leading-none text-white">
                  {fmtTons(data.extrusionTotalKg, 1)}
                </span>
                <span className="text-xs font-mono font-semibold text-[#CBE7F2] whitespace-nowrap">
                  {fmtInt(data.extrusionTotalKg)} kg
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#D6EFF8] pt-1 border-t border-white/15 font-mono tabular-nums">
                <span>Méd/mês: <strong className="text-white">{fmtTons(data.extrusionMonthlyAvgKg, 1)}</strong></span>
                <span>Méd/dia: <strong className="text-[#C5F028]">{fmtTons(data.extrusionDailyAvgKg, 1)}</strong></span>
              </div>
            </div>

            {/* KPI 2: Corte de Fita Total */}
            <div className="bg-gradient-to-br from-[#004A68] to-[#006B8F] text-white rounded-xl border-b-[3px] border-[#A8D419] px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#CBE7F2]">
                <span className="text-[#C5F028] font-extrabold tracking-wide">Corte de Fita 2026 · 3 Máquinas</span>
                <span className="font-mono tabular-nums text-white font-extrabold">
                  {fmtDec(data.ribbonGoalPct, 1)}% meta
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-3xl xl:text-4xl font-mono font-black leading-none text-white">
                  {fmtM2Compact(data.ribbonTotalM2)}
                </span>
                <span className="text-xs font-mono font-semibold text-[#CBE7F2] whitespace-nowrap">
                  {fmtInt(data.ribbonTotalJumbos)} jumbos
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#D6EFF8] pt-1 border-t border-white/15 font-mono tabular-nums">
                <span>Méd/mês: <strong className="text-white">{fmtM2Compact(data.ribbonMonthlyAvgM2)}</strong></span>
                <span>Méd/dia: <strong className="text-[#C5F028]">{fmtM2Compact(data.ribbonDailyAvgM2)}</strong></span>
              </div>
            </div>

            {/* KPI 3: Reciclagem Erema */}
            <div className="bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#005A7D]">
                <span className="font-extrabold">Reciclagem 2026 · Erema</span>
                <span className="font-mono tabular-nums font-black text-emerald-700">
                  {fmtDec(data.eremaGoalPct, 1)}% meta
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-3xl xl:text-4xl font-mono font-black leading-none text-[#003E58]">
                  {fmtTons(data.eremaTotalKg, 1)}
                </span>
                <span className="text-xs font-mono font-semibold text-slate-500 whitespace-nowrap">
                  {data.activeDaysErema} dias ativos
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600 pt-1 border-t border-slate-200 font-mono tabular-nums">
                <span>Méd/mês: <strong className="text-[#003E58]">{fmtTons(data.eremaMonthlyAvgKg, 1)}</strong></span>
                <span>Méd/dia: <strong className="text-[#005A7D]">{fmtTons(data.eremaDailyAvgKg, 1)}</strong></span>
              </div>
            </div>

            {/* KPI 4: Melhor Mês, Pior Mês e Recorde em 1 Dia */}
            <div className="bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#003E58]">
                <span className="flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  Recordes &amp; Extremos 2026
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-slate-500">Extrusão</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs tabular-nums">
                <div className="flex flex-col">
                  <span className="text-[11px] font-semibold text-emerald-700">Melhor Mês</span>
                  <span className="font-mono font-black text-sm text-[#003E58] leading-tight">
                    {data.bestMonthExtrusion
                      ? `${data.bestMonthExtrusion.label} · ${fmtTons(data.bestMonthExtrusion.totalKg, 1)}`
                      : '—'}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[11px] font-semibold text-rose-700">Pior Mês</span>
                  <span className="font-mono font-black text-sm text-[#003E58] leading-tight">
                    {data.worstMonthExtrusion
                      ? `${data.worstMonthExtrusion.label} · ${fmtTons(data.worstMonthExtrusion.totalKg, 1)}`
                      : '—'}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-slate-200 font-mono tabular-nums">
                <span className="text-slate-600 font-semibold truncate">
                  Recorde 1 dia:{' '}
                  <strong className="text-[#003E58]">
                    {data.recordDayExtrusion
                      ? `${fmtTons(data.recordDayExtrusion.totalKg, 1)} (${data.recordDayExtrusion.dateBR.slice(0, 5)})`
                      : '—'}
                  </strong>
                </span>
                {data.recordDayRibbon && (
                  <span className="text-[#005A7D] font-bold whitespace-nowrap">
                    Fita: {fmtM2Compact(data.recordDayRibbon.totalM2)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Faixa Central: 2 Gráficos Grandes Mês a Mês (Jan–Dez) */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2.5 min-h-0">
            {/* Gráfico 1: Extrusão + Erema Jan–Dez */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col min-h-0">
              <div className="flex items-center justify-between gap-3 mb-1.5 shrink-0">
                <div>
                  <h3 className="text-sm xl:text-base font-black text-[#003E58] leading-tight flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#005A7D]" />
                    Produção Mês a Mês 2026 · Extrusão &amp; Reciclagem (T)
                  </h3>
                </div>
                <div className="flex items-center gap-3 text-xs font-bold text-slate-600 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#005A7D]" /> Cast 01
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0EA5E9]" /> Cast 02
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#10B981]" /> Erema
                  </span>
                </div>
              </div>
              <div className="flex-1 min-h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyKgChartData} margin={{ top: 22, right: 8, left: -8, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#003E58', fontSize: 13, fontWeight: 800 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#475569', fontSize: 12, fontWeight: 700 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}T`}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => [`${fmtDec(Number(val), 1)} T`, name]}
                      contentStyle={{
                        backgroundColor: '#003E58',
                        borderColor: '#A8D419',
                        borderRadius: '10px',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 700,
                      }}
                    />
                    <Bar dataKey="cast1T" name="Cast 01" stackId="kg" fill="#005A7D" radius={[0, 0, 0, 0]} maxBarSize={44} />
                    <Bar dataKey="cast2T" name="Cast 02" stackId="kg" fill="#0EA5E9" radius={[0, 0, 0, 0]} maxBarSize={44} />
                    <Bar dataKey="eremaT" name="Erema" stackId="kg" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={44}>
                      <LabelList
                        dataKey="totalT"
                        position="top"
                        formatter={(v: any) => (Number(v) > 0 ? `${Math.round(Number(v))}T` : '')}
                        style={{ fill: '#003E58', fontSize: 12, fontWeight: 900 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Gráfico 2: Corte de Fita Jan–Dez */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col min-h-0">
              <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
                <h3 className="text-sm xl:text-base font-black text-[#003E58] leading-tight flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-[#005A7D]" />
                  Corte de Fita Jan–Dez (mil m²)
                </h3>
                <div className="flex items-center gap-2.5 text-xs font-bold text-slate-600 shrink-0">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#003E58]" /> Ghezzi
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#84CC16]" /> Lintech
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B]" /> Wultec
                  </span>
                </div>
              </div>
              <div className="flex-1 min-h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyRibbonChartData} margin={{ top: 22, right: 8, left: -12, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#003E58', fontSize: 12, fontWeight: 800 }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}k`}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => [`${fmtDec(Number(val), 1)} mil m²`, name]}
                      contentStyle={{
                        backgroundColor: '#003E58',
                        borderColor: '#A8D419',
                        borderRadius: '10px',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: 700,
                      }}
                    />
                    <Bar dataKey="ghezziKm2" name="Ghezzi" stackId="m2" fill="#003E58" maxBarSize={36} />
                    <Bar dataKey="lintechKm2" name="Lintech" stackId="m2" fill="#84CC16" maxBarSize={36} />
                    <Bar dataKey="wultecKm2" name="Wultec" stackId="m2" fill="#F59E0B" radius={[5, 5, 0, 0]} maxBarSize={36}>
                      <LabelList
                        dataKey="totalKm2"
                        position="top"
                        formatter={(v: any) => (Number(v) > 0 ? `${Math.round(Number(v))}k` : '')}
                        style={{ fill: '#003E58', fontSize: 11, fontWeight: 900 }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Faixa Inferior: Produção por Turno 2026 (Diurno vs Noturno) + Comparativo por Setor/Máquina & Meta */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 shrink-0">
            {/* Bloco de Destaque (5 cols): Produção por Turno 2026 — Diurno vs Noturno */}
            {(() => {
              const extShift = data.shiftComparison.extrusion;
              const ribShift = data.shiftComparison.ribbon;
              const extDiffPct = Math.abs(extShift.diurnoPct - extShift.noturnoPct);
              return (
                <div className="lg:col-span-5 bg-white rounded-xl border-2 border-[#005A7D]/25 px-4 py-2.5 flex flex-col justify-between gap-2">
                  {/* Cabeçalho + Turno Líder */}
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm xl:text-base font-black text-[#003E58] flex items-center gap-1.5 min-w-0">
                      <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="truncate">Produção por Turno 2026 · Diurno vs Noturno</span>
                    </h3>
                    {extShift.winner !== 'Empate' && (
                      <span
                        className={`text-[11px] xl:text-xs font-black px-2 py-0.5 rounded whitespace-nowrap shrink-0 flex items-center gap-1 ${
                          extShift.winner === 'Diurno'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-[#003E58] text-[#C5F028]'
                        }`}
                      >
                        <Trophy className="w-3 h-3 shrink-0" />
                        Líder: {extShift.winner} (+{fmtTons(extShift.diffKg, 1)})
                      </span>
                    )}
                  </div>

                  {/* Comparativo 1: EXTRUSÃO (kg / T) */}
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2 text-xs xl:text-sm font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-sans font-extrabold text-amber-700">
                        <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        Diurno:
                        <strong className="font-mono text-[#003E58] text-sm xl:text-base font-black">
                          {fmtTons(extShift.diurnoKg, 1)}
                        </strong>
                        <span className="text-[11px] font-bold text-slate-500">
                          ({fmtInt(extShift.diurnoKg)} kg)
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-sans font-extrabold text-[#003E58]">
                        <Moon className="w-3.5 h-3.5 text-[#005A7D] shrink-0" />
                        Noturno:
                        <strong className="font-mono text-[#003E58] text-sm xl:text-base font-black">
                          {fmtTons(extShift.noturnoKg, 1)}
                        </strong>
                      </span>
                    </div>

                    {/* Barra Comparativa Grande — Extrusão */}
                    <div className="w-full h-7 rounded-lg overflow-hidden bg-slate-200 flex font-mono tabular-nums text-xs xl:text-sm font-black shadow-inner">
                      {extShift.totalKg > 0 ? (
                        <>
                          <div
                            className="h-full bg-gradient-to-r from-amber-500 to-amber-400 text-[#003E58] flex items-center justify-start px-2.5 transition-all duration-700 overflow-hidden whitespace-nowrap"
                            style={{ width: `${Math.max(0, extShift.diurnoPct)}%` }}
                          >
                            {extShift.diurnoPct >= 14 && `Diurno ${fmtDec(extShift.diurnoPct, 1)}%`}
                          </div>
                          <div
                            className="h-full bg-gradient-to-r from-[#005A7D] to-[#003E58] text-[#C5F028] flex items-center justify-end px-2.5 transition-all duration-700 overflow-hidden whitespace-nowrap"
                            style={{ width: `${Math.max(0, extShift.noturnoPct)}%` }}
                          >
                            {extShift.noturnoPct >= 14 && `${fmtDec(extShift.noturnoPct, 1)}% Noturno`}
                          </div>
                        </>
                      ) : (
                        <div className="w-full flex items-center justify-center text-slate-500 font-sans text-xs">
                          Sem lançamentos de extrusão em 2026
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Comparativo 2: CORTE DE FITA (m²) */}
                  <div className="space-y-1 pt-1 border-t border-slate-200/80">
                    <div className="flex items-baseline justify-between gap-2 text-[11px] xl:text-xs font-mono tabular-nums">
                      <span className="font-sans font-extrabold text-slate-700 flex items-center gap-1.5">
                        Corte de Fita:
                        <strong className="font-mono text-amber-700 font-black">
                          D {fmtM2Compact(ribShift.diurnoM2)} ({fmtDec(ribShift.diurnoPct, 1)}%)
                        </strong>
                        <span className="text-slate-400">vs</span>
                        <strong className="font-mono text-[#003E58] font-black">
                          N {fmtM2Compact(ribShift.noturnoM2)} ({fmtDec(ribShift.noturnoPct, 1)}%)
                        </strong>
                      </span>
                      <span className="font-bold text-[#005A7D] whitespace-nowrap">
                        {ribShift.winner !== 'Empate'
                          ? `Líder Fita: ${ribShift.winner}`
                          : extShift.totalKg > 0
                          ? `Dif. Extr.: ${fmtDec(extDiffPct, 1)} p.p.`
                          : '—'}
                      </span>
                    </div>

                    {/* Barra Comparativa — Corte de Fita */}
                    <div className="w-full h-3.5 rounded-full overflow-hidden bg-slate-200 flex">
                      {ribShift.totalM2 > 0 && (
                        <>
                          <div
                            className="h-full bg-amber-400 transition-all duration-700"
                            style={{ width: `${Math.max(0, ribShift.diurnoPct)}%` }}
                          />
                          <div
                            className="h-full bg-[#004A68] transition-all duration-700"
                            style={{ width: `${Math.max(0, ribShift.noturnoPct)}%` }}
                          />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Comparativo Consolidado (7 cols): Extrusão Unificada + Demais Máquinas & % Meta Atingida no Ano */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-sm xl:text-base font-black text-[#003E58] flex items-center gap-1.5 truncate">
                  <Target className="w-4 h-4 text-[#005A7D] shrink-0" />
                  <span className="truncate">Comparativo &amp; Atingimento de Meta 2026</span>
                </h3>
                <span className="text-xs font-mono tabular-nums font-bold text-[#005A7D] whitespace-nowrap shrink-0">
                  Média planta: <strong className="text-[#003E58]">{fmtDec(data.overallPlantGoalPct, 1)}%</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
                {data.machineSummaries.map((m) => {
                  const status = goalStatusInfo(m.goalAttainmentPct);
                  const isUnifiedExtrusion = m.id === 'Extrusão';
                  return (
                    <div
                      key={m.id}
                      className={`${
                        isUnifiedExtrusion
                          ? 'bg-[#EEF6FA] border-[#005A7D]/30'
                          : 'bg-[#F6FAFC] border-[#005A7D]/15'
                      } rounded-lg border px-2.5 py-2 flex flex-col justify-between gap-1`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs xl:text-sm font-black text-[#003E58] truncate">
                          {isUnifiedExtrusion ? 'Extrusão' : m.label}
                        </span>
                        <span className="text-[10px] font-bold text-[#005A7D] whitespace-nowrap">
                          {isUnifiedExtrusion ? 'Meta Única' : m.sector === 'Corte de Fita' ? 'Fita' : m.sector}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-1 tabular-nums">
                        <span className="text-base xl:text-lg font-mono font-black text-[#003E58] leading-tight">
                          {m.unit === 'kg' ? fmtTons(m.totalValue, 1) : fmtM2Compact(m.totalValue)}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-[#005A7D] whitespace-nowrap">
                          {isUnifiedExtrusion
                            ? fmtTons(m.annualGoal, 0)
                            : `${fmtDec(m.sectorSharePct, 0)}%`}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${status.barClass}`}
                          style={{ width: `${Math.min(100, Math.max(0, m.goalAttainmentPct))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10.5px] font-mono tabular-nums">
                        <span className={`font-extrabold whitespace-nowrap ${status.textClass}`}>
                          {fmtDec(m.goalAttainmentPct, 1)}% · {status.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* =====================================================================
         * VISÃO 2/2: PARADAS POR MÁQUINA, PERDAS (ECO A/B), EFICIÊNCIA & RANKING
         * ===================================================================== */
        <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0 overflow-hidden">
          {/* Faixa Superior: 4 KPIs Executivos */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 shrink-0">
            {/* KPI 1: Total de Horas Paradas */}
            <div className="bg-gradient-to-br from-[#003E58] to-[#005A7D] text-white rounded-xl border-b-[3px] border-[#A8D419] px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="text-[#C5F028] font-extrabold flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Paradas Totais 2026
                </span>
                <span className="font-mono tabular-nums text-[#CBE7F2]">
                  {fmtInt(data.totalStopEvents)} eventos
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-3xl xl:text-4xl font-mono font-black leading-none text-white">
                  {fmtHours(data.totalStoppedHours)}
                </span>
                <span className="text-xs font-mono font-bold text-amber-300">
                  Manut. {fmtDec(data.manutSharePct, 0)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#D6EFF8] pt-1 border-t border-white/15 font-mono tabular-nums">
                <span>Manut: <strong className="text-white">{fmtHours(data.manutHours)}</strong></span>
                <span>Proc: <strong className="text-white">{fmtHours(data.processoHours)}</strong></span>
                <span>Outros: <strong className="text-white">{fmtHours(data.outrosHours)}</strong></span>
              </div>
            </div>

            {/* KPI 2: Eficiência Média de Meta no Ano */}
            <div className="bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#003E58]">
                <span className="flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5 text-[#005A7D]" /> Eficiência de Meta 2026
                </span>
                <span className={`text-[11px] font-bold ${goalStatusInfo(data.overallPlantGoalPct).textClass}`}>
                  {goalStatusInfo(data.overallPlantGoalPct).label}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-3xl xl:text-4xl font-mono font-black leading-none text-[#003E58]">
                  {fmtDec(data.overallPlantGoalPct, 1)}%
                </span>
                <span className="text-xs font-semibold text-slate-500">média setores</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-200 font-mono tabular-nums">
                <span>Extr: <strong className="text-[#003E58]">{fmtDec(data.extrusionGoalPct, 1)}%</strong></span>
                <span>Erema: <strong className="text-emerald-700">{fmtDec(data.eremaGoalPct, 1)}%</strong></span>
                <span>Fita: <strong className="text-[#005A7D]">{fmtDec(data.ribbonGoalPct, 1)}%</strong></span>
              </div>
            </div>

            {/* KPI 3: Perdas Eco A / Eco B / Refugo % */}
            <div className="bg-white rounded-xl border border-[#005A7D]/20 px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#003E58]">
                <span className="flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-amber-600" /> Refugo &amp; Perdas 2026
                </span>
                <span className="font-mono tabular-nums text-[11px] font-bold text-slate-500">
                  Rend. {fmtDec(data.extrusionYieldPct, 1)}%
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className={`text-3xl xl:text-4xl font-mono font-black leading-none ${data.extrusionLossPct <= 8 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {fmtDec(data.extrusionLossPct, 2)}%
                </span>
                <span className="text-xs font-mono font-bold text-slate-600">
                  NC Fita: {fmtDec(data.ribbonRejectPct, 2)}%
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1 border-t border-slate-200 font-mono tabular-nums">
                <span>Eco A: <strong className="text-emerald-700">{fmtTons(data.ecoAKg, 1)}</strong></span>
                <span>Eco B: <strong className="text-amber-700">{fmtTons(data.ecoBTotalKg, 1)}</strong></span>
                <span>Borra: <strong className="text-rose-700">{fmtTons(data.borraKg, 1)}</strong></span>
              </div>
            </div>

            {/* KPI 4: Líderes do Ano */}
            <div className="bg-gradient-to-br from-[#004A68] to-[#006B8F] text-white rounded-xl border-b-[3px] border-[#A8D419] px-4 py-2.5 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#C5F028]">
                <span className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5" /> Destaques Operadores 2026
                </span>
              </div>
              <div className="space-y-1 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#CBE7F2] font-semibold truncate">
                    Extrusão: <strong className="text-white">{data.topExtrusionOperators[0]?.name || '—'}</strong>
                  </span>
                  <span className="font-mono font-black text-[#C5F028] whitespace-nowrap">
                    {data.topExtrusionOperators[0] ? fmtTons(data.topExtrusionOperators[0].totalValue, 1) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#CBE7F2] font-semibold truncate">
                    Erema: <strong className="text-white">{data.topEremaOperators[0]?.name || '—'}</strong>
                  </span>
                  <span className="font-mono font-black text-emerald-300 whitespace-nowrap">
                    {data.topEremaOperators[0] ? fmtTons(data.topEremaOperators[0].totalValue, 1) : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#CBE7F2] font-semibold truncate">
                    Fita: <strong className="text-white">{data.topRibbonOperators[0]?.name || '—'}</strong>
                  </span>
                  <span className="font-mono font-black text-amber-300 whitespace-nowrap">
                    {data.topRibbonOperators[0] ? fmtM2Compact(data.topRibbonOperators[0].totalValue) : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Faixa Principal: 2 Colunas Amplas (Horas Paradas por Máquina + Perdas | Ranking Operadores) */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 overflow-hidden">
            {/* Coluna 1 (7 cols): Paradas por Máquina + Detalhamento de Perdas (Eco A/B/Borra) */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#005A7D]/20 px-4 py-3 flex flex-col justify-between gap-2.5 min-h-0">
              {/* Parte Superior: Gráfico de Paradas por Máquina */}
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex items-center justify-between gap-3 mb-1 shrink-0">
                  <h3 className="text-sm xl:text-base font-black text-[#003E58] flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#005A7D]" />
                    Horas Paradas por Máquina 2026
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] font-bold text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" /> Manutenção
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706]" /> Processo
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#005A7D]" /> Outros
                    </span>
                    <span className="text-xs font-mono tabular-nums font-black text-[#003E58] ml-1">
                      Total {fmtHours(data.totalStoppedHours)}
                    </span>
                  </div>
                </div>
                <div className="flex-1 min-h-[140px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.downtimeByMachine} margin={{ top: 20, right: 6, left: -14, bottom: 2 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: '#003E58', fontSize: 12, fontWeight: 800 }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => `${v}h`}
                      />
                      <Tooltip
                        formatter={(val: any, name: any) => [fmtHours(Number(val)), name]}
                        contentStyle={{
                          backgroundColor: '#003E58',
                          borderColor: '#A8D419',
                          borderRadius: '10px',
                          color: '#ffffff',
                          fontSize: '12px',
                          fontWeight: 700,
                        }}
                      />
                      <Bar dataKey="manutHours" name="Manutenção" stackId="h" fill="#DC2626" maxBarSize={38} />
                      <Bar dataKey="processoHours" name="Processo" stackId="h" fill="#D97706" maxBarSize={38} />
                      <Bar dataKey="outrosHours" name="Outros" stackId="h" fill="#005A7D" radius={[5, 5, 0, 0]} maxBarSize={38}>
                        <LabelList
                          dataKey="totalHours"
                          position="top"
                          formatter={(v: any) => (Number(v) > 0 ? `${Math.round(Number(v))}h` : '')}
                          style={{ fill: '#003E58', fontSize: 12, fontWeight: 900 }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Parte Inferior: Composição de Perdas Eco A / Eco B / Borra */}
              <div className="pt-2 border-t border-slate-200 shrink-0 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs xl:text-sm font-black text-[#003E58]">
                    Perdas Anuais Extrusão · Eco A, Eco B &amp; Borra
                  </h4>
                  <span className="text-xs font-mono tabular-nums font-black text-amber-700">
                    Perda média: {fmtDec(data.extrusionLossPct, 2)}%
                  </span>
                </div>

                {/* Barra proporcional única */}
                <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden flex">
                  {lossesComposition.items.map((item) =>
                    item.pct > 0 ? (
                      <div
                        key={item.key}
                        style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                        title={`${item.label}: ${fmtTons(item.kg, 1)} (${fmtDec(item.pct, 1)}%)`}
                      />
                    ) : null
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 text-center font-mono tabular-nums">
                  {lossesComposition.items.map((item) => (
                    <div key={item.key} className="bg-[#F6FAFC] rounded-lg px-2 py-1.5 border border-slate-200/80">
                      <div className="flex items-center justify-center gap-1 text-[11px] font-sans font-bold text-slate-600">
                        <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <p className="text-sm font-black text-[#003E58] leading-tight mt-0.5">
                        {fmtTons(item.kg, 1)}
                      </p>
                      <p className="text-[10px] font-bold text-slate-500">{fmtDec(item.pct, 1)}%</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Coluna 2 (5 cols): Ranking Anual de Operadores 2026 */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-[#005A7D]/20 px-4 py-3 flex flex-col justify-between gap-2 min-h-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <h3 className="text-sm xl:text-base font-black text-[#003E58] flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-600" />
                  Ranking de Operadores 2026
                </h3>
                <span className="text-xs font-semibold text-slate-500">Produção acumulada</span>
              </div>

              <div className="flex-1 flex flex-col justify-between gap-2 min-h-0 overflow-hidden">
                {/* Bloco 1: Top Extrusão */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-black text-[#005A7D] tracking-wide border-b border-slate-200 pb-0.5">
                    <span>EXTRUSÃO · CAST 01 / CAST 02</span>
                    <span>TOTAL NO ANO</span>
                  </div>
                  {data.topExtrusionOperators.length === 0 ? (
                    <p className="text-xs text-slate-500 py-1">Sem registros de extrusão.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.topExtrusionOperators.slice(0, 6).map((op) => (
                        <div
                          key={`ext-${op.name}`}
                          className="flex items-center justify-between gap-2 py-1 text-xs xl:text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md font-mono text-xs font-black flex items-center justify-center shrink-0 ${
                                op.rank === 1
                                  ? 'bg-[#003E58] text-[#C5F028]'
                                  : op.rank === 2
                                  ? 'bg-[#005A7D]/15 text-[#003E58]'
                                  : op.rank === 3
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {op.rank}
                            </span>
                            <span className="font-bold text-[#003E58] truncate">{op.name}</span>
                          </div>
                          <span className="font-mono tabular-nums font-black text-[#003E58] whitespace-nowrap">
                            {fmtTons(op.totalValue, 1)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Bloco 2: Top Erema + Top Corte de Fita */}
                <div className="grid grid-cols-1 gap-2 pt-1.5 border-t border-slate-200">
                  {data.topEremaOperators.length > 0 && (
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px] font-black text-emerald-700 tracking-wide">
                        <span>RECICLAGEM · EREMA</span>
                        <span>TOTAL NO ANO</span>
                      </div>
                      {data.topEremaOperators.slice(0, 2).map((op) => (
                        <div
                          key={`er-${op.name}`}
                          className="flex items-center justify-between gap-2 text-xs xl:text-sm py-0.5"
                        >
                          <span className="font-bold text-[#003E58] truncate">
                            <span className="font-mono font-black text-emerald-700 mr-1.5">{op.rank}º</span>
                            {op.name}
                          </span>
                          <span className="font-mono tabular-nums font-black text-emerald-800 whitespace-nowrap">
                            {fmtTons(op.totalValue, 1)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {data.topRibbonOperators.length > 0 && (
                    <div className="space-y-0.5 pt-1 border-t border-slate-100">
                      <div className="flex items-center justify-between text-[11px] font-black text-[#4B7000] tracking-wide">
                        <span>CORTE DE FITA · GHEZZI / LINTECH / WULTEC</span>
                        <span>TOTAL NO ANO</span>
                      </div>
                      {data.topRibbonOperators.slice(0, 3).map((op) => (
                        <div
                          key={`rib-${op.name}`}
                          className="flex items-center justify-between gap-2 text-xs xl:text-sm py-0.5"
                        >
                          <span className="font-bold text-[#003E58] truncate">
                            <span className="font-mono font-black text-[#005A7D] mr-1.5">{op.rank}º</span>
                            {op.name}
                          </span>
                          <span className="font-mono tabular-nums font-black text-[#003E58] whitespace-nowrap">
                            {fmtM2Compact(op.totalValue)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
