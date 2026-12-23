import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Factory,
  Gauge,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProductionEntry, RibbonCuttingEntry, Shift } from '../types';
import {
  buildDowntimePareto,
  computeMonthDowntimeDatasets,
  formatAvailabilityHoursDecimal,
  formatAvailabilityMinutesShort,
  PLANT_MACHINE_SPECS,
  PlantMachineId,
} from '../utils/plantAvailabilityUtils';

export interface DowntimeProjectionSlideProps {
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  dashboardMonth: string; // YYYY-MM
  availableShifts?: Shift[];
  isTvMode?: boolean;
}

export interface DowntimeSectorsStepConfig {
  groupBy: 'machine' | 'date';
  mode: 'pct' | 'min';
  label: string;
}

export const DOWNTIME_SECTORS_STEPS: DowntimeSectorsStepConfig[] = [
  { groupBy: 'machine', mode: 'pct', label: 'Por Máquina · %' },
];

export interface DowntimeParetoStepConfig {
  metric: 'count' | 'minutes';
  scope: 'Todas' | 'Manutenção';
  machine: 'Todas' | PlantMachineId;
  label: string;
}

export const DOWNTIME_PARETO_STEPS: DowntimeParetoStepConfig[] = [
  { metric: 'count', scope: 'Todas', machine: 'Todas', label: 'Frequência (Qtd) · Todas' },
  { metric: 'minutes', scope: 'Todas', machine: 'Todas', label: 'Tempo (min) · Todas' },
  { metric: 'count', scope: 'Manutenção', machine: 'Todas', label: 'Frequência (Qtd) · Manutenção' },
  { metric: 'minutes', scope: 'Manutenção', machine: 'Todas', label: 'Tempo (min) · Manutenção' },
  { metric: 'minutes', scope: 'Todas', machine: 'Cast 1', label: 'Cast 1 · Extrusão' },
  { metric: 'minutes', scope: 'Todas', machine: 'Cast 2', label: 'Cast 2 · Extrusão' },
  { metric: 'minutes', scope: 'Todas', machine: 'Erema', label: 'Erema · Reciclagem' },
  { metric: 'minutes', scope: 'Todas', machine: 'Ghezzi', label: 'Ghezzi · Corte de Fita' },
  { metric: 'minutes', scope: 'Todas', machine: 'Lintech', label: 'Lintech · Corte de Fita' },
  { metric: 'minutes', scope: 'Todas', machine: 'Wultec', label: 'Wultec · Corte de Fita' },
];

export interface DowntimeSectorsDailySlideProps extends DowntimeProjectionSlideProps {
  activeStep: number;
  onChangeStep?: (nextStep: number) => void;
}

export interface DowntimeParetoSlideProps extends DowntimeProjectionSlideProps {
  activeStep: number;
  onChangeStep?: (nextStep: number) => void;
}

const formatMonthHeader = (ym: string): string => {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
};

const formatPctComma = (v: number): string => `${v.toFixed(1).replace('.', ',')}%`;

const formatMinNumber = (v: number): string => `${Math.round(v).toLocaleString('pt-BR')}m`;

const EmptyDowntimeState: React.FC<{ message: string; positive?: boolean }> = ({ message, positive = false }) => (
  <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-2xl border border-[#005A7D]/20 p-6 text-center gap-2">
    {positive ? (
      <CheckCircle2 className="w-10 h-10 text-emerald-600" />
    ) : (
      <Clock className="w-10 h-10 text-[#005A7D]/40" />
    )}
    <p className="text-sm font-black uppercase tracking-wide text-[#003E58]">{message}</p>
    <p className="text-xs font-medium text-slate-500">
      {positive
        ? 'Equipamento sem ocorrências de parada registradas neste mês.'
        : 'Assim que houver apontamentos de turno ou paradas no mês selecionado, os indicadores serão exibidos automaticamente.'}
    </p>
  </div>
);

/**
 * Renderiza rótulo centralizado DENTRO de um segmento de barra empilhada
 * somente quando há altura suficiente para evitar sobreposição visual na TV.
 */
const makeInsideBarLabel = (
  mode: 'pct' | 'min',
  textColor: string,
  minHeight = 16,
  minWidth = 22
) => {
  return (props: any) => {
    const { x, y, width, height, value } = props;
    const num = Number(value || 0);
    if (!num || num <= 0 || height < minHeight || width < minWidth) return null;
    const formatted =
      mode === 'pct'
        ? `${num >= 10 ? num.toFixed(0) : num.toFixed(1).replace('.', ',')}%`
        : formatMinNumber(num);
    return (
      <text
        x={x + width / 2}
        y={y + height / 2 + 1}
        fill={textColor}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={width >= 44 ? 11 : 9}
        fontWeight={900}
      >
        {formatted}
      </text>
    );
  };
};

/* ============================================================================
 * TELA 1 (Slide 5): VISÃO GERAL DA PLANTA + DISPONIBILIDADE POR MÁQUINA & OEE
 * ============================================================================ */
export const DowntimeOverviewSlide: React.FC<DowntimeProjectionSlideProps> = ({
  productionData,
  ribbonEntries,
  dashboardMonth,
  availableShifts = [],
}) => {
  const datasets = useMemo(
    () => computeMonthDowntimeDatasets(productionData, ribbonEntries, dashboardMonth, availableShifts),
    [productionData, ribbonEntries, dashboardMonth, availableShifts]
  );

  const { plantSummary, machineMetrics, availabilityComparisonChartData } = datasets;

  const statusLabel = !plantSummary.hasData
    ? 'Sem dados'
    : plantSummary.availabilityPct >= 90
    ? 'Alta'
    : plantSummary.availabilityPct >= 80
    ? 'Atenção'
    : 'Crítica';

  const statusTone = !plantSummary.hasData
    ? 'bg-white/20 text-white'
    : plantSummary.availabilityPct >= 90
    ? 'bg-[#A8D419] text-[#003E58]'
    : plantSummary.availabilityPct >= 80
    ? 'bg-amber-400 text-[#003E58]'
    : 'bg-rose-500 text-white';

  return (
    <div className="w-full flex-1 flex flex-col justify-between gap-2 h-full min-h-0 overflow-hidden">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
          <h2 className="text-base sm:text-xl md:text-2xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2 truncate">
            <Gauge className="w-5 h-5 md:w-6 md:h-6 text-[#005A7D] shrink-0" />
            <span className="truncate">Paradas &amp; Disponibilidade (%) — Visão Geral da Planta</span>
          </h2>
        </div>
        <span className="text-xs md:text-sm font-mono tabular-nums font-black text-[#005A7D] uppercase tracking-widest whitespace-nowrap shrink-0 ml-2">
          Mês {formatMonthHeader(dashboardMonth)} · Tela 1/3
        </span>
        <div className="absolute bottom-[-2px] left-0 w-44 h-[3px] bg-[#A8D419]" />
      </div>

      {!plantSummary.hasData ? (
        <EmptyDowntimeState message="Nenhum apontamento encontrado para o mês selecionado" />
      ) : (
        <>
          {/* Faixa 1: 4 KPIs Executivos da Planta */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
            {/* 1. Disponibilidade Geral */}
            <div className="bg-gradient-to-r from-[#003E58] to-[#005A7D] text-white rounded-xl border-b-[3px] border-[#A8D419] px-3 py-1.5 shadow-2xs flex flex-col justify-between gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#C5F028] flex items-center gap-1 truncate">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Disponibilidade Geral
                </span>
                <span className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${statusTone}`}>
                  {statusLabel}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-xl xl:text-2xl font-mono font-black text-white leading-none">
                  {formatPctComma(plantSummary.availabilityPct)}
                </span>
                <span className="text-[10px] xl:text-[11px] font-mono font-bold text-[#CBE7F2] whitespace-nowrap">
                  {formatAvailabilityHoursDecimal(plantSummary.totalOperatingMin)} / {formatAvailabilityHoursDecimal(plantSummary.totalPlannedMin)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] xl:text-[11px] font-bold text-[#D6EFF8] pt-0.5 border-t border-white/15 tabular-nums">
                <span>Disp. s/ Manut.:</span>
                <strong className="font-mono text-[#C5F028]">{formatPctComma(plantSummary.maintAvailabilityPct)}</strong>
              </div>
            </div>

            {/* 2. Tempo Parado Manutenção */}
            <div className="bg-gradient-to-r from-[#004A68] to-[#00668A] text-white rounded-xl border-b-[3px] border-amber-400 px-3 py-1.5 shadow-2xs flex flex-col justify-between gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1 truncate">
                  <Wrench className="w-3.5 h-3.5 shrink-0" /> Tempo Parado (Manut.)
                </span>
                <span className="text-[10px] font-mono tabular-nums font-black bg-amber-400/20 text-amber-200 px-1.5 py-0.5 rounded shrink-0">
                  {formatPctComma(plantSummary.maintSharePct)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-xl xl:text-2xl font-mono font-black text-white leading-none">
                  {formatAvailabilityMinutesShort(plantSummary.totalManutMin)}
                </span>
                <span className="text-[10px] xl:text-[11px] font-mono font-bold text-[#CBE7F2] whitespace-nowrap">
                  {plantSummary.totalMaintEvents} eventos
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] xl:text-[11px] font-bold text-[#D6EFF8] pt-0.5 border-t border-white/15 tabular-nums">
                <span>Total Geral Parado:</span>
                <strong className="font-mono text-white">{formatAvailabilityMinutesShort(plantSummary.totalStoppedMin)}</strong>
              </div>
            </div>

            {/* 3. Confiabilidade (MTTR / MTBF) */}
            <div className="bg-gradient-to-r from-[#004F6B] to-[#007399] text-white rounded-xl border-b-[3px] border-[#A8D419] px-3 py-1.5 shadow-2xs flex flex-col justify-between gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#C5F028] flex items-center gap-1 truncate">
                  <Clock className="w-3.5 h-3.5 shrink-0" /> Confiabilidade
                </span>
                <span className="text-[10px] font-mono font-bold text-[#CBE7F2] uppercase whitespace-nowrap shrink-0">
                  MTTR · MTBF
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <div className="flex items-baseline gap-1">
                  <span className="text-xl xl:text-2xl font-mono font-black text-white leading-none">
                    {plantSummary.mttrMinutes} min
                  </span>
                  <span className="text-[9px] font-black text-[#CBE7F2] uppercase">MTTR</span>
                </div>
                <span className="text-white/25 font-light">|</span>
                <div className="flex items-baseline gap-1">
                  <span className="text-xl xl:text-2xl font-mono font-black text-[#C5F028] leading-none">
                    {plantSummary.mtbfHours.toFixed(1).replace('.', ',')}h
                  </span>
                  <span className="text-[9px] font-black text-[#CBE7F2] uppercase">MTBF</span>
                </div>
              </div>
              <div className="flex items-center justify-between text-[10px] xl:text-[11px] font-bold text-[#D6EFF8] pt-0.5 border-t border-white/15 tabular-nums">
                <span>
                  Processo: <strong className="font-mono text-white">{formatAvailabilityMinutesShort(plantSummary.totalProcMin)}</strong>
                </span>
                <span>
                  Outros: <strong className="font-mono text-white">{formatAvailabilityMinutesShort(plantSummary.totalOutrosMin)}</strong>
                </span>
              </div>
            </div>

            {/* 4. OEE Consolidado */}
            <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#006C94] text-white rounded-xl border-b-[3px] border-[#C5F028] px-3 py-1.5 shadow-2xs flex flex-col justify-between gap-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] xl:text-[11px] font-black uppercase tracking-wider text-[#C5F028] flex items-center gap-1 truncate">
                  <Activity className="w-3.5 h-3.5 shrink-0" /> OEE Consolidado
                </span>
                <span className="text-[10px] font-mono font-black text-[#CBE7F2] whitespace-nowrap shrink-0">
                  {plantSummary.activeMachinesCount}/6 máq. ativas
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="text-xl xl:text-2xl font-mono font-black text-white leading-none">
                  {formatPctComma(plantSummary.weightedOee)}
                </span>
                <span className="text-[10px] xl:text-[11px] font-mono font-bold text-[#C5F028] whitespace-nowrap">
                  Perf: {formatPctComma(plantSummary.weightedPerf)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] xl:text-[11px] font-bold text-[#D6EFF8] pt-0.5 border-t border-white/15 tabular-nums">
                <span>
                  Disp: <strong className="font-mono text-white">{formatPctComma(plantSummary.availabilityPct)}</strong>
                </span>
                <span>
                  Qual: <strong className="font-mono text-white">{formatPctComma(plantSummary.weightedQual)}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Faixa 2 (Superior): Card Disponibilidade por Máquina (%) — Visão Geral da Planta */}
          <div className="bg-white rounded-2xl border border-[#005A7D]/25 px-3.5 py-2.5 shadow-2xs shrink-0">
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-2 border-b border-slate-100">
              <h3 className="text-xs xl:text-sm font-black uppercase tracking-wider text-[#003E58]">
                Disponibilidade por Máquina (%) — Visão Geral da Planta
              </h3>
              <span className="text-[10px] xl:text-[11px] font-bold text-[#005A7D] uppercase tracking-wider">
                Extrusão · Reciclagem · Corte de Fita
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {machineMetrics.map((m) => {
                const barColor = !m.hasData
                  ? 'bg-slate-200'
                  : m.availabilityPct >= 90
                  ? 'bg-emerald-500'
                  : m.availabilityPct >= 80
                  ? 'bg-amber-500'
                  : 'bg-red-500';

                const valueTextColor = !m.hasData
                  ? 'text-slate-400'
                  : m.availabilityPct >= 90
                  ? 'text-[#042838]'
                  : m.availabilityPct >= 80
                  ? 'text-amber-700'
                  : 'text-rose-700';

                return (
                  <div
                    key={m.machine}
                    className="rounded-xl border border-slate-200 bg-[#F8FBFD] px-2.5 py-2 flex flex-col justify-between gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-[#003E58] uppercase flex items-center gap-1 truncate">
                        {m.sector === 'Reciclagem' ? (
                          <RefreshCw className="w-3 h-3 text-[#007399] shrink-0" />
                        ) : (
                          <Factory className="w-3 h-3 text-[#005A7D] shrink-0" />
                        )}
                        {m.machine}
                      </span>
                      <span className="text-[9px] font-bold text-[#005A7D] px-1.5 py-0.5 rounded bg-[#E7F3F8] shrink-0">
                        {m.sector === 'Corte de Fita' ? 'Fita' : m.sector}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-1 tabular-nums">
                      <span className={`text-xl xl:text-2xl font-mono font-black leading-none ${valueTextColor}`}>
                        {m.hasData ? formatPctComma(m.availabilityPct) : '—'}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-indigo-700 whitespace-nowrap">
                        OEE {m.hasData ? `${m.oeePct.toFixed(1).replace('.', ',')}%` : '—'}
                      </span>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${m.hasData ? Math.min(100, m.availabilityPct) : 0}%` }}
                      />
                    </div>

                    <div className="pt-1 border-t border-slate-200/80 space-y-0.5 text-[10px] text-slate-600 tabular-nums">
                      <div className="flex items-center justify-between">
                        <span>Disp. c/ Manut.:</span>
                        <strong className="font-mono text-sky-800">
                          {m.hasData ? formatPctComma(m.maintAvailabilityPct) : '—'}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Parada Manut.:</span>
                        <strong className="font-mono text-orange-700">{formatAvailabilityMinutesShort(m.manutMin)}</strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Parada Total:</span>
                        <strong className="font-mono text-slate-900">{formatAvailabilityMinutesShort(m.totalStoppedMin)}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Faixa 3 (Principal): Gráfico Disponibilidade de Máquina (%) & OEE por Equipamento */}
          <div className="flex-1 min-h-0 bg-white rounded-2xl border border-[#005A7D]/25 shadow-2xs flex flex-col justify-between overflow-hidden">
            <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between gap-2 shrink-0 flex-wrap">
              <div>
                <h3 className="text-xs md:text-sm font-black text-white uppercase tracking-wider">
                  Disponibilidade de Máquina (%) &amp; OEE por Equipamento
                </h3>
                <p className="text-[10px] font-semibold text-[#CBE7F2] hidden sm:block">
                  Comparativo direto entre disponibilidade operacional total, impacto exclusivo de manutenção e OEE (%)
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-extrabold text-white shrink-0">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0284c7]" /> Disp. Manutenção (%)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#10b981]" /> Disp. Operacional Geral (%)
                </span>
                <span className="flex items-center gap-1.5 text-[#C5F028]">
                  <span className="w-3 h-0.5 bg-[#818cf8]" /> OEE (%)
                </span>
              </div>
            </div>

            <div className="w-full flex-1 min-h-0 px-3 pt-3 pb-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={availabilityComparisonChartData}
                  margin={{ top: 22, right: 20, left: -10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2eef4" />
                  <XAxis dataKey="name" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 12, fontWeight: 800 }} />
                  <YAxis
                    domain={[0, 114]}
                    ticks={[0, 20, 40, 60, 80, 100]}
                    tickFormatter={(v) => `${v}%`}
                    stroke="#005A7D"
                    tick={{ fill: '#003E58', fontSize: 11, fontWeight: 700 }}
                  />
                  <ReferenceLine
                    y={90}
                    stroke="#A8D419"
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    label={{
                      value: 'Meta 90%',
                      position: 'insideTopRight',
                      fill: '#4B7000',
                      fontSize: 10,
                      fontWeight: 800,
                    }}
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => [`${Number(val).toFixed(1).replace('.', ',')}%`, name]}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #005A7D', fontSize: '12px', fontWeight: 700 }}
                  />
                  <Bar
                    dataKey="maintAvailabilityPct"
                    name="Disp. Manutenção (%)"
                    fill="#0284c7"
                    radius={[5, 5, 0, 0]}
                    barSize={38}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="maintAvailabilityPct"
                      position="top"
                      formatter={(v: number) => (v > 0 ? formatPctComma(v) : '')}
                      style={{ fontSize: 11, fontWeight: 900, fill: '#0369a1' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="availabilityPct"
                    name="Disp. Operacional Geral (%)"
                    fill="#10b981"
                    radius={[5, 5, 0, 0]}
                    barSize={38}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="availabilityPct"
                      position="top"
                      formatter={(v: number) => (v > 0 ? formatPctComma(v) : '')}
                      style={{ fontSize: 11, fontWeight: 900, fill: '#047857' }}
                    />
                  </Bar>
                  <Line
                    type="monotone"
                    dataKey="oeePct"
                    name="OEE (%)"
                    stroke="#4f46e5"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#4f46e5', stroke: '#ffffff', strokeWidth: 2 }}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="oeePct"
                      position="bottom"
                      offset={10}
                      formatter={(v: number) => (v > 0 ? `OEE ${formatPctComma(v)}` : '')}
                      style={{
                        fontSize: 11,
                        fontWeight: 900,
                        fill: '#312e81',
                        stroke: '#ffffff',
                        strokeWidth: 3.5,
                        paintOrder: 'stroke',
                      }}
                    />
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

/* ============================================================================
 * TELA 2 (Slide 11): EVOLUÇÃO DIÁRIA MANUTENÇÃO + EXTRUSÃO/RECICLAGEM + CORTE DE FITA
 * Exibe exclusivamente a visão consolidada Por Máquina · % antes de avançar para o próximo slide.
 * ============================================================================ */
export const DowntimeSectorsDailySlide: React.FC<DowntimeSectorsDailySlideProps> = ({
  productionData,
  ribbonEntries,
  dashboardMonth,
  availableShifts = [],
  isTvMode = false,
  activeStep,
  onChangeStep,
}) => {
  const safeStep = ((activeStep % DOWNTIME_SECTORS_STEPS.length) + DOWNTIME_SECTORS_STEPS.length) % DOWNTIME_SECTORS_STEPS.length;
  const stepCfg = DOWNTIME_SECTORS_STEPS[safeStep];
  const [manualView, setManualView] = useState<{ groupBy: 'machine' | 'date'; mode: 'pct' | 'min' } | null>(null);

  const groupBy = !isTvMode && manualView ? manualView.groupBy : stepCfg.groupBy;
  const chartMode = !isTvMode && manualView ? manualView.mode : stepCfg.mode;

  const activeViewLabel =
    groupBy === 'machine' && chartMode === 'pct'
      ? 'Por Máquina · %'
      : groupBy === 'machine'
      ? 'Por Máquina · Min'
      : chartMode === 'pct'
      ? 'Diário · %'
      : 'Diário · Min';

  const setSyncedView = (nextGroupBy: 'machine' | 'date', nextMode: 'pct' | 'min') => {
    if (isTvMode) return;
    if (nextGroupBy === stepCfg.groupBy && nextMode === stepCfg.mode) {
      setManualView(null);
      onChangeStep?.(0);
      return;
    }
    setManualView({ groupBy: nextGroupBy, mode: nextMode });
  };

  const datasets = useMemo(
    () => computeMonthDowntimeDatasets(productionData, ribbonEntries, dashboardMonth, availableShifts),
    [productionData, ribbonEntries, dashboardMonth, availableShifts]
  );

  const {
    plantSummary,
    maintenanceDailyTrend,
    extrusionStopsByMachine,
    extrusionStopsByDate,
    ribbonStopsByMachine,
    ribbonStopsByDate,
  } = datasets;

  const extrusionData = groupBy === 'machine'
    ? extrusionStopsByMachine.filter((d) => d.totalMin > 0)
    : extrusionStopsByDate;

  const ribbonData = groupBy === 'machine'
    ? ribbonStopsByMachine.filter((d) => d.totalMin > 0)
    : ribbonStopsByDate;

  const extMaintTotal = maintenanceDailyTrend.reduce((acc, d) => acc + d.extrusaoMaintMin, 0);
  const fitaMaintTotal = maintenanceDailyTrend.reduce((acc, d) => acc + d.fitaMaintMin, 0);

  const extSectorTotals = useMemo(() => {
    const manut = extrusionStopsByMachine.reduce((a, m) => a + m.manutMin, 0);
    const proc = extrusionStopsByMachine.reduce((a, m) => a + m.procMin, 0);
    const outros = extrusionStopsByMachine.reduce((a, m) => a + m.outrosMin, 0);
    const total = manut + proc + outros;
    return {
      manut,
      proc,
      outros,
      total,
      manutPct: total > 0 ? (manut / total) * 100 : 0,
      procPct: total > 0 ? (proc / total) * 100 : 0,
      outrosPct: total > 0 ? (outros / total) * 100 : 0,
    };
  }, [extrusionStopsByMachine]);

  const ribSectorTotals = useMemo(() => {
    const manut = ribbonStopsByMachine.reduce((a, m) => a + m.manutMin, 0);
    const proc = ribbonStopsByMachine.reduce((a, m) => a + m.procMin, 0);
    const outros = ribbonStopsByMachine.reduce((a, m) => a + m.outrosMin, 0);
    const total = manut + proc + outros;
    return {
      manut,
      proc,
      outros,
      total,
      manutPct: total > 0 ? (manut / total) * 100 : 0,
      procPct: total > 0 ? (proc / total) * 100 : 0,
      outrosPct: total > 0 ? (outros / total) * 100 : 0,
    };
  }, [ribbonStopsByMachine]);

  const renderControlBadges = (darkBg: string) => {
    if (isTvMode) {
      return (
        <span className="px-2 py-0.5 rounded bg-[#A8D419] text-[#003E58] text-[10px] font-black uppercase tracking-wider shrink-0">
          Por Máquina · %
        </span>
      );
    }

    return (
      <div className="flex items-center gap-1.5 shrink-0">
        <div className={`flex ${darkBg} p-0.5 rounded-lg border border-white/15`}>
          <button
            type="button"
            onClick={() => setSyncedView('machine', chartMode)}
            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase transition-colors cursor-pointer ${
              groupBy === 'machine' ? 'bg-[#A8D419] text-[#003E58]' : 'text-[#CBE7F2]'
            }`}
          >
            Máquinas
          </button>
          <button
            type="button"
            onClick={() => setSyncedView('date', chartMode)}
            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase transition-colors cursor-pointer ${
              groupBy === 'date' ? 'bg-[#A8D419] text-[#003E58]' : 'text-[#CBE7F2]'
            }`}
          >
            Diário
          </button>
        </div>
        <div className={`flex ${darkBg} p-0.5 rounded-lg border border-white/15`}>
          <button
            type="button"
            onClick={() => setSyncedView(groupBy, 'pct')}
            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase transition-colors cursor-pointer ${
              chartMode === 'pct' ? 'bg-white text-[#003E58]' : 'text-[#CBE7F2]'
            }`}
          >
            %
          </button>
          <button
            type="button"
            onClick={() => setSyncedView(groupBy, 'min')}
            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase transition-colors cursor-pointer ${
              chartMode === 'min' ? 'bg-white text-[#003E58]' : 'text-[#CBE7F2]'
            }`}
          >
            Min
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full flex-1 flex flex-col justify-between gap-2 h-full min-h-0 overflow-hidden">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
          <h2 className="text-base sm:text-xl md:text-2xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2 truncate">
            <Wrench className="w-5 h-5 md:w-6 md:h-6 text-orange-600 shrink-0" />
            <span className="truncate">Evolução Diária de Manutenção &amp; Paradas por Setor</span>
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-0.5 rounded-md bg-[#003E58] text-[#C5F028] text-[11px] font-mono tabular-nums font-black uppercase tracking-wider">
            {DOWNTIME_SECTORS_STEPS.length > 1
              ? `Visão ${safeStep + 1}/${DOWNTIME_SECTORS_STEPS.length} · ${activeViewLabel}`
              : activeViewLabel}
          </span>
          <span className="hidden sm:inline text-xs md:text-sm font-mono tabular-nums font-black text-[#005A7D] uppercase tracking-widest whitespace-nowrap">
            Mês {formatMonthHeader(dashboardMonth)} · Tela 2/3
          </span>
        </div>
        <div className="absolute bottom-[-2px] left-0 w-44 h-[3px] bg-[#A8D419]" />
      </div>

      {!plantSummary.hasData ? (
        <EmptyDowntimeState message="Sem registros de paradas para o mês selecionado" />
      ) : (
        <>
          {/* Superior: Evolução Diária de Paradas por Manutenção (min) */}
          <div className="flex-[0.88] min-h-0 bg-white rounded-2xl border border-[#005A7D]/25 shadow-2xs flex flex-col justify-between overflow-hidden">
            <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between gap-2 shrink-0 flex-wrap">
              <div>
                <h3 className="text-xs md:text-sm font-black text-white uppercase tracking-wider">
                  Evolução Diária de Paradas por Manutenção (min)
                </h3>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-extrabold text-white tabular-nums shrink-0 flex-wrap">
                <span className="flex items-center gap-1.5 text-orange-200">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#ea580c]" />
                  Manut. Extrusão &amp; Erema: <strong className="font-mono text-white">{formatAvailabilityMinutesShort(extMaintTotal)}</strong>
                </span>
                <span className="flex items-center gap-1.5 text-amber-200">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#f59e0b]" />
                  Manut. Corte de Fita: <strong className="font-mono text-white">{formatAvailabilityMinutesShort(fitaMaintTotal)}</strong>
                </span>
                <span className="flex items-center gap-1.5 text-[#D6EFF8]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#94a3b8]" />
                  Total Geral Parado: <strong className="font-mono text-[#C5F028]">{formatAvailabilityMinutesShort(plantSummary.totalStoppedMin)}</strong>
                </span>
              </div>
            </div>

            <div className="w-full flex-1 min-h-0 px-3 pt-2 pb-1">
              {maintenanceDailyTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={maintenanceDailyTrend} margin={{ top: 20, right: 16, left: -10, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2eef4" />
                    <XAxis dataKey="label" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 11, fontWeight: 800 }} />
                    <YAxis stroke="#005A7D" tick={{ fill: '#003E58', fontSize: 10, fontWeight: 700 }} unit="m" />
                    <Tooltip
                      formatter={(val: any, name: any) => [`${val} min (${formatAvailabilityMinutesShort(Number(val))})`, name]}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #005A7D', fontSize: '12px', fontWeight: 700 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalStopsMin"
                      name="Parada Total Geral (min)"
                      stroke="#64748b"
                      fill="#cbd5e1"
                      fillOpacity={0.35}
                      strokeWidth={1.5}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="totalStopsMin"
                        content={(props: any) => {
                          const { x, y, value, index } = props;
                          const row = maintenanceDailyTrend[index];
                          const num = Number(value || 0);
                          if (!row || num <= 0) return null;
                          // Exibe o total geral somente quando difere da manutenção (para não sobrepor)
                          if (num <= row.totalMaintMin + 20) return null;
                          return (
                            <text
                              x={x}
                              y={Math.max(10, y - 6)}
                              fill="#475569"
                              textAnchor="middle"
                              fontSize={9}
                              fontWeight={800}
                            >
                              {formatMinNumber(num)}
                            </text>
                          );
                        }}
                      />
                    </Area>
                    <Bar
                      dataKey="extrusaoMaintMin"
                      name="Manut. Extrusão & Erema (min)"
                      stackId="maint"
                      fill="#ea580c"
                      barSize={22}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="extrusaoMaintMin"
                        content={makeInsideBarLabel('min', '#ffffff', 15, 18)}
                      />
                    </Bar>
                    <Bar
                      dataKey="fitaMaintMin"
                      name="Manut. Corte de Fita (min)"
                      stackId="maint"
                      fill="#f59e0b"
                      radius={[4, 4, 0, 0]}
                      barSize={22}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="fitaMaintMin"
                        content={makeInsideBarLabel('min', '#003E58', 15, 18)}
                      />
                      <LabelList
                        dataKey="totalMaintMin"
                        position="top"
                        formatter={(v: number) => (v > 0 ? formatMinNumber(v) : '')}
                        style={{
                          fontSize: 10,
                          fontWeight: 900,
                          fill: '#9a3412',
                          stroke: '#ffffff',
                          strokeWidth: 2.5,
                          paintOrder: 'stroke',
                        }}
                      />
                    </Bar>
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400">
                  Sem paradas registradas no período selecionado
                </div>
              )}
            </div>
          </div>

          {/* Inferior: Extrusão & Reciclagem (Esq.) + Corte de Fita (Dir.) */}
          <div className="flex-[1.12] min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {/* Extrusão & Reciclagem (Cast 1, Cast 2, Erema) */}
            <div className="bg-white rounded-2xl border border-[#005A7D]/25 shadow-2xs flex flex-col justify-between overflow-hidden min-h-0">
              <div className="bg-[#003E58] border-b-2 border-[#A8D419] px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <h3 className="text-xs font-black text-white uppercase tracking-wider truncate">
                  Paradas — Extrusão &amp; Reciclagem (Cast 1, Cast 2, Erema)
                </h3>
                {renderControlBadges('bg-[#002B3D]')}
              </div>

              <div className="w-full flex-1 min-h-0 px-3 pt-2 pb-0.5">
                {extrusionData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={extrusionData} margin={{ top: chartMode === 'min' ? 20 : 12, right: 12, left: -14, bottom: 2 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2eef4" />
                      <XAxis dataKey="name" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 11, fontWeight: 800 }} />
                      <YAxis
                        domain={chartMode === 'pct' ? [0, 100] : [0, 'auto']}
                        ticks={chartMode === 'pct' ? [0, 25, 50, 75, 100] : undefined}
                        tickFormatter={(tick) => (chartMode === 'pct' ? `${tick}%` : `${tick}m`)}
                        stroke="#005A7D"
                        tick={{ fill: '#003E58', fontSize: 10, fontWeight: 700 }}
                      />
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          chartMode === 'pct' ? `${val}%` : `${val} min (${formatAvailabilityMinutesShort(Number(val))})`,
                          name,
                        ]}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #005A7D', fontSize: '12px', fontWeight: 700 }}
                      />
                      <Legend iconType="rect" wrapperStyle={{ fontSize: 10, fontWeight: 800, paddingTop: 2 }} />
                      <Bar
                        dataKey={chartMode === 'pct' ? 'manutPct' : 'manutMin'}
                        name="Manutenção"
                        stackId="ext"
                        fill="#ef4444"
                        barSize={groupBy === 'machine' ? 68 : 20}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={chartMode === 'pct' ? 'manutPct' : 'manutMin'}
                          content={makeInsideBarLabel(chartMode, '#ffffff', 16, groupBy === 'machine' ? 32 : 16)}
                        />
                      </Bar>
                      <Bar
                        dataKey={chartMode === 'pct' ? 'procPct' : 'procMin'}
                        name="Processo"
                        stackId="ext"
                        fill="#f59e0b"
                        barSize={groupBy === 'machine' ? 68 : 20}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={chartMode === 'pct' ? 'procPct' : 'procMin'}
                          content={makeInsideBarLabel(chartMode, '#003E58', 16, groupBy === 'machine' ? 32 : 16)}
                        />
                      </Bar>
                      <Bar
                        dataKey={chartMode === 'pct' ? 'outrosPct' : 'outrosMin'}
                        name="Outros"
                        stackId="ext"
                        fill="#64748b"
                        radius={[4, 4, 0, 0]}
                        barSize={groupBy === 'machine' ? 68 : 20}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={chartMode === 'pct' ? 'outrosPct' : 'outrosMin'}
                          content={makeInsideBarLabel(chartMode, '#ffffff', 16, groupBy === 'machine' ? 32 : 16)}
                        />
                        {chartMode === 'min' && (
                          <LabelList
                            dataKey="totalMin"
                            position="top"
                            formatter={(v: number) => (v > 0 ? formatMinNumber(v) : '')}
                            style={{ fontSize: 10, fontWeight: 900, fill: '#003E58' }}
                          />
                        )}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    Sem inatividades registradas em Extrusão / Erema
                  </div>
                )}
              </div>

              {/* Faixa de Leitura Direta na TV (Sem Mouse) — % exclusivo na tela %, Min exclusivo na tela Min */}
              <div className="bg-[#F6FAFC] border-t border-[#005A7D]/15 px-3 py-1.5 shrink-0">
                {groupBy === 'machine' ? (
                  <div className="grid grid-cols-3 gap-2 tabular-nums">
                    {extrusionStopsByMachine.map((m) => (
                      <div key={m.name} className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[10px]">
                        <div className="flex items-center justify-between font-black text-[#003E58] border-b border-slate-100 pb-0.5 mb-0.5">
                          <span>{m.name}</span>
                          <span className="font-mono text-[#005A7D]">
                            {chartMode === 'pct' ? (m.totalMin > 0 ? '100%' : '0%') : formatMinNumber(m.totalMin)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 font-mono font-bold">
                          <span className="text-red-700">
                            M: {chartMode === 'pct' ? `${m.manutPct.toFixed(1).replace('.', ',')}%` : formatMinNumber(m.manutMin)}
                          </span>
                          <span className="text-amber-700">
                            P: {chartMode === 'pct' ? `${m.procPct.toFixed(1).replace('.', ',')}%` : formatMinNumber(m.procMin)}
                          </span>
                          <span className="text-slate-600">
                            O: {chartMode === 'pct' ? `${m.outrosPct.toFixed(1).replace('.', ',')}%` : formatMinNumber(m.outrosMin)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums font-bold">
                    <span className="text-red-700">
                      Manutenção: {chartMode === 'pct' ? formatPctComma(extSectorTotals.manutPct) : formatMinNumber(extSectorTotals.manut)}
                    </span>
                    <span className="text-amber-700">
                      Processo: {chartMode === 'pct' ? formatPctComma(extSectorTotals.procPct) : formatMinNumber(extSectorTotals.proc)}
                    </span>
                    <span className="text-slate-600">
                      Outros: {chartMode === 'pct' ? formatPctComma(extSectorTotals.outrosPct) : formatMinNumber(extSectorTotals.outros)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Corte de Fita (Ghezzi, Lintech, Wultec) */}
            <div className="bg-white rounded-2xl border border-[#005A7D]/25 shadow-2xs flex flex-col justify-between overflow-hidden min-h-0">
              <div className="bg-[#005A7D] border-b-2 border-[#A8D419] px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <h3 className="text-xs font-black text-white uppercase tracking-wider truncate">
                  Paradas — Corte de Fita (Ghezzi, Lintech, Wultec)
                </h3>
                {renderControlBadges('bg-[#003E58]')}
              </div>

              <div className="w-full flex-1 min-h-0 px-3 pt-2 pb-0.5">
                {ribbonData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ribbonData} margin={{ top: chartMode === 'min' ? 20 : 12, right: 12, left: -14, bottom: 2 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2eef4" />
                      <XAxis dataKey="name" stroke="#005A7D" tick={{ fill: '#042838', fontSize: 11, fontWeight: 800 }} />
                      <YAxis
                        domain={chartMode === 'pct' ? [0, 100] : [0, 'auto']}
                        ticks={chartMode === 'pct' ? [0, 25, 50, 75, 100] : undefined}
                        tickFormatter={(tick) => (chartMode === 'pct' ? `${tick}%` : `${tick}m`)}
                        stroke="#005A7D"
                        tick={{ fill: '#003E58', fontSize: 10, fontWeight: 700 }}
                      />
                      <Tooltip
                        formatter={(val: any, name: any) => [
                          chartMode === 'pct' ? `${val}%` : `${val} min (${formatAvailabilityMinutesShort(Number(val))})`,
                          name,
                        ]}
                        contentStyle={{ borderRadius: '12px', border: '1px solid #005A7D', fontSize: '12px', fontWeight: 700 }}
                      />
                      <Legend iconType="rect" wrapperStyle={{ fontSize: 10, fontWeight: 800, paddingTop: 2 }} />
                      <Bar
                        dataKey={chartMode === 'pct' ? 'manutPct' : 'manutMin'}
                        name="Manutenção"
                        stackId="rib"
                        fill="#ef4444"
                        barSize={groupBy === 'machine' ? 68 : 20}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={chartMode === 'pct' ? 'manutPct' : 'manutMin'}
                          content={makeInsideBarLabel(chartMode, '#ffffff', 16, groupBy === 'machine' ? 32 : 16)}
                        />
                      </Bar>
                      <Bar
                        dataKey={chartMode === 'pct' ? 'procPct' : 'procMin'}
                        name="Processo"
                        stackId="rib"
                        fill="#f59e0b"
                        barSize={groupBy === 'machine' ? 68 : 20}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={chartMode === 'pct' ? 'procPct' : 'procMin'}
                          content={makeInsideBarLabel(chartMode, '#003E58', 16, groupBy === 'machine' ? 32 : 16)}
                        />
                      </Bar>
                      <Bar
                        dataKey={chartMode === 'pct' ? 'outrosPct' : 'outrosMin'}
                        name="Outros"
                        stackId="rib"
                        fill="#64748b"
                        radius={[4, 4, 0, 0]}
                        barSize={groupBy === 'machine' ? 68 : 20}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={chartMode === 'pct' ? 'outrosPct' : 'outrosMin'}
                          content={makeInsideBarLabel(chartMode, '#ffffff', 16, groupBy === 'machine' ? 32 : 16)}
                        />
                        {chartMode === 'min' && (
                          <LabelList
                            dataKey="totalMin"
                            position="top"
                            formatter={(v: number) => (v > 0 ? formatMinNumber(v) : '')}
                            style={{ fontSize: 10, fontWeight: 900, fill: '#003E58' }}
                          />
                        )}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs font-semibold text-slate-400">
                    Sem inatividades registradas no Corte de Fita
                  </div>
                )}
              </div>

              {/* Faixa de Leitura Direta na TV (Sem Mouse) — % exclusivo na tela %, Min exclusivo na tela Min */}
              <div className="bg-[#F6FAFC] border-t border-[#005A7D]/15 px-3 py-1.5 shrink-0">
                {groupBy === 'machine' ? (
                  <div className="grid grid-cols-3 gap-2 tabular-nums">
                    {ribbonStopsByMachine.map((m) => (
                      <div key={m.name} className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[10px]">
                        <div className="flex items-center justify-between font-black text-[#003E58] border-b border-slate-100 pb-0.5 mb-0.5">
                          <span>{m.name}</span>
                          <span className="font-mono text-[#005A7D]">
                            {chartMode === 'pct' ? (m.totalMin > 0 ? '100%' : '0%') : formatMinNumber(m.totalMin)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 font-mono font-bold">
                          <span className="text-red-700">
                            M: {chartMode === 'pct' ? `${m.manutPct.toFixed(1).replace('.', ',')}%` : formatMinNumber(m.manutMin)}
                          </span>
                          <span className="text-amber-700">
                            P: {chartMode === 'pct' ? `${m.procPct.toFixed(1).replace('.', ',')}%` : formatMinNumber(m.procMin)}
                          </span>
                          <span className="text-slate-600">
                            O: {chartMode === 'pct' ? `${m.outrosPct.toFixed(1).replace('.', ',')}%` : formatMinNumber(m.outrosMin)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums font-bold">
                    <span className="text-red-700">
                      Manutenção: {chartMode === 'pct' ? formatPctComma(ribSectorTotals.manutPct) : formatMinNumber(ribSectorTotals.manut)}
                    </span>
                    <span className="text-amber-700">
                      Processo: {chartMode === 'pct' ? formatPctComma(ribSectorTotals.procPct) : formatMinNumber(ribSectorTotals.proc)}
                    </span>
                    <span className="text-slate-600">
                      Outros: {chartMode === 'pct' ? formatPctComma(ribSectorTotals.outrosPct) : formatMinNumber(ribSectorTotals.outros)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

/* ============================================================================
 * TELA 3 (Slide 12): PARETO DE MOTIVOS DE PARADA (80/20) + RANKING TOP CAUSAS
 * Rotação automática por etapa:
 *   1) Freq·Todas  2) Tempo·Todas  3) Freq·Manut  4) Tempo·Manut
 *   5) Cast 1  6) Cast 2  7) Erema  8) Ghezzi  9) Lintech  10) Wultec
 * ============================================================================ */
export const DowntimeParetoSlide: React.FC<DowntimeParetoSlideProps> = ({
  productionData,
  ribbonEntries,
  dashboardMonth,
  availableShifts = [],
  isTvMode = false,
  activeStep,
  onChangeStep,
}) => {
  const safeStep = ((activeStep % DOWNTIME_PARETO_STEPS.length) + DOWNTIME_PARETO_STEPS.length) % DOWNTIME_PARETO_STEPS.length;
  const stepCfg = DOWNTIME_PARETO_STEPS[safeStep];
  const paretoMetric = stepCfg.metric;
  const paretoScope = stepCfg.scope;
  const paretoMachine = stepCfg.machine;

  const jumpToPareto = (
    nextMetric: 'count' | 'minutes',
    nextScope: 'Todas' | 'Manutenção',
    nextMachine: 'Todas' | PlantMachineId
  ) => {
    if (isTvMode || !onChangeStep) return;
    if (nextMachine !== 'Todas') {
      const mIdx = DOWNTIME_PARETO_STEPS.findIndex((s) => s.machine === nextMachine);
      if (mIdx !== -1) {
        onChangeStep(mIdx);
        return;
      }
    }
    const exactIdx = DOWNTIME_PARETO_STEPS.findIndex(
      (s) => s.metric === nextMetric && s.scope === nextScope && s.machine === 'Todas'
    );
    if (exactIdx !== -1) onChangeStep(exactIdx);
  };

  const datasets = useMemo(
    () => computeMonthDowntimeDatasets(productionData, ribbonEntries, dashboardMonth, availableShifts),
    [productionData, ribbonEntries, dashboardMonth, availableShifts]
  );

  const { paretoChartRows, paretoSummary } = useMemo(
    () => buildDowntimePareto(datasets.occurrences, paretoMetric, paretoScope, paretoMachine),
    [datasets.occurrences, paretoMetric, paretoScope, paretoMachine]
  );

  return (
    <div className="w-full flex-1 flex flex-col justify-between gap-2 h-full min-h-0 overflow-hidden">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between border-b-2 border-[#005A7D]/20 pb-1.5 shrink-0 relative gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-1.5 h-6 bg-gradient-to-b from-[#005A7D] to-[#A8D419] rounded-xs shrink-0" />
          <h2 className="text-base sm:text-xl md:text-2xl font-black text-[#003E58] uppercase tracking-tight leading-none flex items-center gap-2 truncate">
            <BarChart3 className="w-5 h-5 md:w-6 md:h-6 text-[#005A7D] shrink-0" />
            <span className="truncate">
              Pareto de Motivos de Parada · {stepCfg.label}
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-0.5 rounded-md bg-[#003E58] text-[#C5F028] text-[11px] font-mono tabular-nums font-black uppercase tracking-wider">
            Etapa {safeStep + 1}/{DOWNTIME_PARETO_STEPS.length}
          </span>
          <span className="hidden sm:inline text-xs md:text-sm font-mono tabular-nums font-black text-[#005A7D] uppercase tracking-widest whitespace-nowrap">
            Mês {formatMonthHeader(dashboardMonth)} · Tela 3/3
          </span>
        </div>
        <div className="absolute bottom-[-2px] left-0 w-44 h-[3px] bg-[#A8D419]" />
      </div>

      {/* Faixa de Resumo 80/20 + Indicadores Visuais de Filtro Ativo (Sempre Visíveis na TV) */}
      <div className="bg-white rounded-xl border border-[#005A7D]/25 px-3.5 py-2 shadow-2xs flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 min-w-0 tabular-nums">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#2B596E] block">
              Regra 80/20 (Vitais)
            </span>
            <strong className="text-sm xl:text-base font-black text-[#003E58]">
              {paretoSummary.vitalFewCount} de {paretoSummary.totalReasons} motivos ({paretoSummary.vitalFewSharePct}%)
            </strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#2B596E] block">
              Tempo dos Vitais
            </span>
            <strong className="text-sm xl:text-base font-mono font-black text-orange-700">
              {formatAvailabilityMinutesShort(paretoSummary.vitalFewMinutes)} ({paretoSummary.vitalFewTimePct}%)
            </strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#2B596E] block">
              Ocorrências no Escopo
            </span>
            <strong className="text-sm xl:text-base font-mono font-black text-[#005A7D]">
              {paretoSummary.totalScopeCount} paradas
            </strong>
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#2B596E] block">
              Tempo Total Analisado
            </span>
            <strong className="text-sm xl:text-base font-mono font-black text-slate-900">
              {formatAvailabilityMinutesShort(paretoSummary.totalScopeMinutes)}
            </strong>
          </div>
        </div>

        {/* Controles / Indicadores Ativos (clicáveis no PC, leitura visual automática na TV) */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              disabled={isTvMode}
              onClick={() => jumpToPareto('count', paretoScope, 'Todas')}
              className={`px-2.5 py-1 rounded-md text-[10px] font-black transition-colors ${
                paretoMetric === 'count' ? 'bg-[#005A7D] text-white' : 'text-slate-600'
              } ${isTvMode ? 'cursor-default' : 'cursor-pointer'}`}
            >
              Frequência (Qtd)
            </button>
            <button
              type="button"
              disabled={isTvMode}
              onClick={() => jumpToPareto('minutes', paretoScope, 'Todas')}
              className={`px-2.5 py-1 rounded-md text-[10px] font-black transition-colors ${
                paretoMetric === 'minutes' ? 'bg-orange-600 text-white' : 'text-slate-600'
              } ${isTvMode ? 'cursor-default' : 'cursor-pointer'}`}
            >
              Tempo (min)
            </button>
          </div>

          <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              type="button"
              disabled={isTvMode}
              onClick={() => jumpToPareto(paretoMetric, 'Todas', 'Todas')}
              className={`px-2 py-1 rounded-md text-[10px] font-black transition-colors ${
                paretoScope === 'Todas' ? 'bg-slate-800 text-white' : 'text-slate-600'
              } ${isTvMode ? 'cursor-default' : 'cursor-pointer'}`}
            >
              Todas
            </button>
            <button
              type="button"
              disabled={isTvMode}
              onClick={() => jumpToPareto(paretoMetric, 'Manutenção', 'Todas')}
              className={`px-2 py-1 rounded-md text-[10px] font-black transition-colors ${
                paretoScope === 'Manutenção' ? 'bg-slate-800 text-white' : 'text-slate-600'
              } ${isTvMode ? 'cursor-default' : 'cursor-pointer'}`}
            >
              Manutenção
            </button>
          </div>

          {isTvMode ? (
            <span className="px-2.5 py-1 rounded-lg bg-[#A8D419] text-[#003E58] text-[10px] font-black uppercase tracking-wider border border-[#003E58]/20">
              Máquina: {paretoMachine === 'Todas' ? 'Todas (Planta)' : paretoMachine}
            </span>
          ) : (
            <select
              aria-label="Selecionar máquina no Pareto"
              value={paretoMachine}
              onChange={(e) => jumpToPareto(paretoMetric, paretoScope, e.target.value as 'Todas' | PlantMachineId)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-[10px] font-black text-[#003E58] cursor-pointer"
            >
              <option value="Todas">Todas Máquinas</option>
              {PLANT_MACHINE_SPECS.map((spec) => (
                <option key={spec.id} value={spec.id}>
                  {spec.id} ({spec.sector})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {paretoChartRows.length === 0 ? (
        <EmptyDowntimeState
          positive={paretoMachine !== 'Todas'}
          message={
            paretoMachine !== 'Todas'
              ? `Nenhuma parada registrada na máquina ${paretoMachine} neste mês`
              : 'Nenhuma parada registrada no período para o Pareto'
          }
        />
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          {/* Esquerda: Gráfico de Pareto (7 cols) */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#005A7D]/25 shadow-2xs flex flex-col justify-between overflow-hidden min-h-0">
            <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-xs md:text-sm font-black text-white uppercase tracking-wider truncate">
                Top {paretoChartRows.length} Motivos · {paretoScope === 'Manutenção' ? 'Apenas Manutenção' : 'Todas as Paradas'}
                {paretoMachine !== 'Todas' ? ` · ${paretoMachine}` : ' · Planta Completa'}
              </h3>
              <div className="flex items-center gap-3 text-[10px] xl:text-[11px] font-bold text-white shrink-0">
                <span className="flex items-center gap-1">
                  <span
                    className={`w-2.5 h-2.5 rounded-xs ${
                      paretoMetric === 'count' ? 'bg-[#2563eb]' : 'bg-[#ea580c]'
                    }`}
                  />
                  Vitais (80%)
                </span>
                <span className="flex items-center gap-1 text-[#C5F028]">
                  <span
                    className={`w-3 h-0.5 ${paretoMetric === 'count' ? 'bg-[#ea580c]' : 'bg-[#2563eb]'}`}
                  />
                  % Acumulado
                </span>
              </div>
            </div>

            <div className="w-full flex-1 min-h-0 px-3 pt-3 pb-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={paretoChartRows} margin={{ top: 22, right: 18, left: -10, bottom: 52 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2eef4" />
                  <XAxis
                    dataKey="shortName"
                    stroke="#005A7D"
                    tick={{ fill: '#042838', fontSize: 10, fontWeight: 800 }}
                    interval={0}
                    angle={-22}
                    textAnchor="end"
                    height={58}
                  />
                  <YAxis
                    yAxisId="left"
                    stroke="#005A7D"
                    tick={{ fill: '#003E58', fontSize: 10, fontWeight: 700 }}
                    allowDecimals={false}
                    unit={paretoMetric === 'count' ? 'x' : 'm'}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 108]}
                    ticks={[0, 20, 40, 60, 80, 100]}
                    stroke={paretoMetric === 'count' ? '#ea580c' : '#2563eb'}
                    tick={{
                      fill: paretoMetric === 'count' ? '#c2410c' : '#1d4ed8',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                    unit="%"
                  />
                  <ReferenceLine
                    yAxisId="right"
                    y={80}
                    stroke="#e11d48"
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                    label={{
                      value: 'Corte 80%',
                      position: 'insideTopRight',
                      fill: '#be123c',
                      fontSize: 10,
                      fontWeight: 800,
                    }}
                  />
                  <Tooltip
                    formatter={(val: any, name: any) => {
                      if (name === '% Acumulado') return [`${val}%`, name];
                      return [
                        paretoMetric === 'count'
                          ? `${val} ocorrências`
                          : `${val} min (${formatAvailabilityMinutesShort(Number(val))})`,
                        name,
                      ];
                    }}
                    contentStyle={{ borderRadius: '12px', border: '1px solid #005A7D', fontSize: '12px', fontWeight: 700 }}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="value"
                    name={paretoMetric === 'count' ? 'Ocorrências' : 'Tempo Parado (min)'}
                    radius={[5, 5, 0, 0]}
                    barSize={28}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="value"
                      position="top"
                      formatter={(v: number) => (paretoMetric === 'count' ? `${v}x` : formatMinNumber(v))}
                      style={{
                        fontSize: 11,
                        fontWeight: 900,
                        fill: '#003E58',
                        stroke: '#ffffff',
                        strokeWidth: 2.5,
                        paintOrder: 'stroke',
                      }}
                    />
                    {paretoChartRows.map((entry, i) => (
                      <Cell
                        key={i}
                        fill={
                          entry.isVitalFew
                            ? paretoMetric === 'count'
                              ? i === 0
                                ? '#1d4ed8'
                                : '#2563eb'
                              : i === 0
                              ? '#dc2626'
                              : '#ea580c'
                            : '#94a3b8'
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
                    dot={{ r: 4, fill: paretoMetric === 'count' ? '#ea580c' : '#2563eb', stroke: '#ffffff', strokeWidth: 1.5 }}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="cumPct"
                      position="top"
                      offset={8}
                      formatter={(v: number) => `${Math.round(v)}%`}
                      style={{
                        fontSize: 10,
                        fontWeight: 900,
                        fill: paretoMetric === 'count' ? '#9a3412' : '#1e3a8a',
                        stroke: '#ffffff',
                        strokeWidth: 3,
                        paintOrder: 'stroke',
                      }}
                    />
                  </Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Direita: Ranking Detalhado dos Top 10 Motivos (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#005A7D]/25 shadow-2xs flex flex-col overflow-hidden min-h-0">
            <div className="bg-[#003E58] border-b-2 border-[#A8D419] px-4 py-1.5 flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-xs md:text-sm font-black text-white uppercase tracking-wider">
                Detalhamento Completo · Top {paretoChartRows.length}
              </h3>
              <span className="text-[10px] font-mono font-bold text-[#C5F028] uppercase">
                {paretoMetric === 'count' ? 'Ordem: Frequência' : 'Ordem: Tempo'}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
              <div className="grid grid-cols-12 bg-[#E7F3F8] border-b border-[#005A7D]/15 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#003E58] shrink-0">
                <span className="col-span-4">Motivo / Causa</span>
                <span className="col-span-2 text-center">Máq.</span>
                <span className="col-span-1 text-right">Qtd</span>
                <span className="col-span-2 text-right">Tempo</span>
                <span className="col-span-1 text-right">%</span>
                <span className="col-span-2 text-right">Acum.</span>
              </div>

              <div className="flex-1 min-h-0 divide-y divide-slate-100 flex flex-col justify-start overflow-y-auto">
                {paretoChartRows.map((row) => (
                  <div
                    key={row.rank}
                    className={`grid grid-cols-12 items-center px-3 py-1.5 text-[11px] tabular-nums ${
                      row.isVitalFew ? 'bg-white' : 'bg-slate-50/70'
                    }`}
                  >
                    <div className="col-span-4 flex items-center gap-1.5 min-w-0 pr-1">
                      <span
                        className={`w-4 h-4 rounded text-[9px] font-mono font-black flex items-center justify-center shrink-0 ${
                          row.isVitalFew ? 'bg-[#003E58] text-[#C5F028]' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {row.rank}
                      </span>
                      <span className="font-bold text-slate-800 truncate" title={row.fullName}>
                        {row.fullName}
                      </span>
                    </div>
                    <div className="col-span-2 text-center">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-[#E7F3F8] text-[#003E58] text-[9px] font-extrabold">
                        {row.topMachine}
                      </span>
                    </div>
                    <div className="col-span-1 text-right font-mono font-bold text-slate-700">{row.count}x</div>
                    <div className="col-span-2 text-right font-mono font-black text-orange-700">
                      {formatAvailabilityMinutesShort(row.totalMinutes)}
                    </div>
                    <div className="col-span-1 text-right font-mono font-bold text-slate-600">
                      {row.sharePct.toFixed(0)}%
                    </div>
                    <div className="col-span-2 text-right font-mono font-extrabold text-[#005A7D]">
                      {row.cumPct.toFixed(0)}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
