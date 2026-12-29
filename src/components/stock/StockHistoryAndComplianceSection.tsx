import React, { useMemo, useState } from 'react';
import {
  History,
  ShieldCheck,
  Search,
  Download,
  Printer,
  Eye,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sliders,
  Save,
  BookOpen,
  ClipboardList,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  StockAuditEntry,
  StockComplianceConfig,
  StockDailyClosing,
  StockManagementDataset,
} from '../../types/stockManagement';
import {
  formatDateBR,
  formatKg,
  formatPct,
  formatStockQty,
  getLocalIsoDate,
  isKgUnit,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockHistoryAndComplianceSectionProps {
  mode: 'historico' | 'conformidade';
  dataset: StockManagementDataset;
  canManageConfig: boolean;
  onSaveConfig: (config: StockComplianceConfig) => void;
  onOpenClosingDate?: (date: string) => void;
}

export const StockHistoryAndComplianceSection: React.FC<StockHistoryAndComplianceSectionProps> = ({
  mode,
  dataset,
  canManageConfig,
  onSaveConfig,
  onOpenClosingDate,
}) => {
  // Filtros do Histórico Diário (a partir da data inicial oficial 28/12/2026)
  const initialToday = getLocalIsoDate(0) < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : getLocalIsoDate(0);
  const [dateFrom, setDateFrom] = useState(STOCK_GLOBAL_CUTOFF_DATE);
  const [dateTo, setDateTo] = useState(initialToday);
  const [materialQuery, setMaterialQuery] = useState('');
  const [verdictFilter, setVerdictFilter] = useState<'ALL' | 'BATEU' | 'ATENCAO' | 'NAO_BATEU'>('ALL');
  const [selectedClosing, setSelectedClosing] = useState<StockDailyClosing | null>(null);

  // Formulário de Configuração de Alertas / Limites
  const [warningPct, setWarningPct] = useState(String(dataset.config.warningThresholdPct ?? 0.5));
  const [criticalPct, setCriticalPct] = useState(String(dataset.config.criticalThresholdPct ?? 1.0));
  const [alertNeg, setAlertNeg] = useState(dataset.config.alertNegativeStock);
  const [alertUncounted, setAlertUncounted] = useState(dataset.config.alertUncountedDay);
  const [alertUnclosed, setAlertUnclosed] = useState(dataset.config.alertUnclosedDay);
  const [configSavedNotice, setConfigSavedNotice] = useState(false);

  // Filtro da Auditoria
  const [auditSearch, setAuditSearch] = useState('');

  const filteredClosings = useMemo(() => {
    const mq = materialQuery.trim().toLowerCase();
    return [...(dataset.closings || [])]
      .filter((c) => {
        if (c.date < STOCK_GLOBAL_CUTOFF_DATE) return false;
        if (dateFrom && c.date < dateFrom) return false;
        if (dateTo && c.date > dateTo) return false;
        if (verdictFilter !== 'ALL' && c.massBalance.verdict !== verdictFilter) return false;
        if (mq) {
          const hasMat = c.lines.some((l) =>
            `${l.materialCode} ${l.materialName} ${l.materialCategory}`.toLowerCase().includes(mq)
          );
          if (!hasMat) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [dataset.closings, dateFrom, dateTo, verdictFilter, materialQuery]);

  const chartData = useMemo(() => {
    const mq = materialQuery.trim().toLowerCase();
    return [...filteredClosings]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((c) => {
        const matchedLines = mq
          ? c.lines.filter((l) =>
              `${l.materialCode} ${l.materialName} ${l.materialCategory}`.toLowerCase().includes(mq)
            )
          : c.lines.filter((l) => isKgUnit(l.unit));

        const theoretical = Number(
          matchedLines.reduce((s, l) => s + (Number(l.theoreticalFinalKg) || 0), 0).toFixed(2)
        );
        const physical = Number(
          matchedLines.reduce((s, l) => s + (Number(l.physicalCountKg ?? 0) || 0), 0).toFixed(2)
        );
        const diffKg = mq
          ? Number((physical - theoretical).toFixed(2))
          : c.massBalance.unexplainedDiffKg;

        return {
          date: formatDateBR(c.date).slice(0, 5),
          fullDate: c.date,
          teorico: theoretical,
          fisico: physical,
          divergencia: diffKg,
          acabado: c.massBalance.acabadoKg,
          erema: c.massBalance.eremaProducedKg,
        };
      });
  }, [filteredClosings, materialQuery]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return (dataset.auditLogs || []).filter((log: StockAuditEntry) => {
      if (!q) return true;
      return `${log.user} ${log.action} ${log.targetLabel} ${log.details}`.toLowerCase().includes(q);
    });
  }, [dataset.auditLogs, auditSearch]);

  const handleExportHistoryCsv = () => {
    const headers = [
      'Data',
      'Status Fechamento',
      'Conformidade',
      'Acabado (kg)',
      'EcoA (kg)',
      'EcoB Gerado (kg)',
      'Produzido EREMA (kg)',
      'Perda EREMA (kg)',
      'Teórico Final Total (kg)',
      'Físico Final Total (kg)',
      'Diferença Massa (kg)',
      'Diferença (%)',
      'Fechado Por',
      'Fechado Em',
    ];
    const rows = filteredClosings.map((c) => {
      const theoTotal = c.lines
        .filter((l) => isKgUnit(l.unit))
        .reduce((s, l) => s + l.theoreticalFinalKg, 0);
      return [
        c.date,
        c.status.toUpperCase(),
        c.massBalance.verdict,
        c.massBalance.acabadoKg,
        c.massBalance.ecoAKg,
        c.massBalance.ecoBGeneratedKg,
        c.massBalance.eremaProducedKg,
        c.massBalance.eremaLossKg,
        theoTotal.toFixed(2),
        c.massBalance.physicalFinalTotalStockKg,
        c.massBalance.unexplainedDiffKg,
        c.massBalance.unexplainedDiffPct ?? '',
        c.closedBy,
        new Date(c.closedAt).toLocaleString('pt-BR'),
      ];
    });
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historico_fechamento_estoque_${dateFrom}_${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveConfigSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const w = Math.max(0.05, Number(String(warningPct).replace(',', '.')) || 0.5);
    const cr = Math.max(w, Number(String(criticalPct).replace(',', '.')) || 1.0);
    onSaveConfig({
      warningThresholdPct: Number(w.toFixed(2)),
      criticalThresholdPct: Number(cr.toFixed(2)),
      alertNegativeStock: alertNeg,
      alertUncountedDay: alertUncounted,
      alertUnclosedDay: alertUnclosed,
    });
    setConfigSavedNotice(true);
    setTimeout(() => setConfigSavedNotice(false), 3000);
  };

  const renderVerdictBadge = (verdict: StockDailyClosing['massBalance']['verdict']) => {
    if (verdict === 'BATEU') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase">
          <CheckCircle2 size={11} /> Bateu
        </span>
      );
    }
    if (verdict === 'ATENCAO') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-black uppercase">
          <AlertTriangle size={11} /> Atenção
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-black uppercase">
        <XCircle size={11} /> Não Bateu
      </span>
    );
  };

  if (mode === 'conformidade') {
    return (
      <div className="space-y-4">
        {/* Área de Fórmulas Oficiais (Sem Dupla Contagem) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <BookOpen size={19} className="text-[#005A7D]" />
                <span>Fórmulas Oficiais de Conformidade — Ciclo Contínuo Fechado</span>
              </h2>
              <StockInfoTooltip
                title="Fórmulas de Conformidade"
                description="Princípios matemáticos auditáveis do ciclo fechado de materiais para assegurar rastreabilidade sem dupla contagem."
                calculation="Equações fechadas para: Estoque Teórico, EcoB Pendente, Rendimento EREMA e Balanço de Massa Único."
                source="Modelo matemático de conservação de massa da fábrica."
                interpretation="Garante que as aparas EcoB e o retorno reciclado fechem a conta com a perda real de processo."
                align="left"
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Regras matemáticas auditáveis aplicadas em todos os cálculos desta aba para impedir dupla contagem entre estoque de resinas, saídas das máquinas e reciclagem EREMA.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-black uppercase tracking-wider text-[#003E58]">
                  1. Estoque Teórico Final do Material
                </div>
                <StockInfoTooltip
                  title="Fórmula 1: Estoque Teórico Final"
                  description="Cálculo matemático de quanto deveria sobrar de cada resina ou insumo ao fim do dia."
                  calculation="Estoque Inicial + Entradas Externas + Retorno EREMA + Ajustes Autorizados − Consumo das Máquinas."
                  source="Snapshot anterior + Lançamentos de entrada + Apontamentos operacionais."
                  interpretation="Acabado, EcoA e EcoB não são subtraídos novamente pois já integram o consumo das máquinas."
                  align="right"
                />
              </div>
              <div className="font-mono text-xs font-bold text-slate-900 bg-white border border-slate-200 rounded-lg p-2.5 leading-relaxed">
                Estoque teórico final = estoque inicial + entradas − saídas (galpão/retiradas) + retorno EREMA + ajustes autorizados − consumo das máquinas
              </div>
              <p className="text-[11px] text-slate-600">
                <strong>Atenção (sem dupla contagem):</strong> Acabado, EcoA e EcoB são os destinos do material já consumido nas máquinas — por isso <strong>não</strong> são subtraídos novamente do estoque de resina.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-black uppercase tracking-wider text-amber-900">
                  2. Saldo de EcoB Pendente (Aguardando EREMA)
                </div>
                <StockInfoTooltip
                  title="Fórmula 2: EcoB Pendente"
                  description="Controla o saldo transitório de aparas geradas que aguardam alimentação na recicladora."
                  calculation="EcoB Pendente Teórico = Saldo Inicial + EcoB Gerado nas Máquinas − EcoB Alimentado na EREMA."
                  source="Apontamentos de perdas das extrusoras e fichas de alimentação da EREMA."
                  interpretation="Vinculado ao código 30.20.10.26.0113 (ECOSTRETCH TIPO B). Não sai da fábrica."
                  align="right"
                />
              </div>
              <div className="font-mono text-xs font-bold text-amber-950 bg-white border border-amber-200 rounded-lg p-2.5 leading-relaxed">
                EcoB pendente teórico = EcoB pendente inicial + EcoB gerado nas máquinas − EcoB alimentado na EREMA
              </div>
              <p className="text-[11px] text-amber-900/80">
                Vinculado ao item oficial <span className="font-mono font-bold">30.20.10.26.0113</span> (ECOSTRETCH TIPO B).
              </p>
            </div>

            <div className="p-4 rounded-xl bg-cyan-50/60 border border-cyan-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-black uppercase tracking-wider text-cyan-900">
                  3. EREMA — Perda e Rendimento (%)
                </div>
                <StockInfoTooltip
                  title="Fórmula 3: Perda e Rendimento EREMA"
                  description="Mede a eficiência física de transformação das aparas em granulado reaproveitável."
                  calculation="Perda = EcoB Alimentado − Produzido. Rendimento % = (Produzido ÷ EcoB Alimentado) × 100."
                  source="Apontamentos de alimentação e pesagem de pellets reciclados."
                  interpretation="Rendimento normal: 88% a 96%. O produto reciclado retorna como entrada utilizável no item 20.40.10.41.0003."
                  align="right"
                />
              </div>
              <div className="font-mono text-xs font-bold text-cyan-950 bg-white border border-cyan-200 rounded-lg p-2.5 leading-relaxed">
                Perda EREMA = EcoB alimentado − produzido EREMA
                <br />
                Rendimento % = (produzido EREMA ÷ EcoB alimentado) × 100
              </div>
              <p className="text-[11px] text-cyan-900/80">
                O produzido EREMA retorna automaticamente como entrada utilizável no item <span className="font-mono font-bold">20.40.10.41.0003</span> (POLIETILENO RECICLADO MANAUS).
              </p>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-black uppercase tracking-wider text-emerald-900">
                  4. Conferência de Massa do Dia (Bateu ou Não Bateu)
                </div>
                <StockInfoTooltip
                  title="Fórmula 4: Balanço de Massa Único"
                  description="Equação global que fecha o balanço auditável de toda a fábrica no dia."
                  calculation="Lado A (Entradas + Estoque Inicial) = Lado B (Acabado + EcoA + Perda EREMA + Estoque Físico Final)."
                  source="Confronto entre registros de insumos e produtos/inventário físico."
                  interpretation="Diferença Não Explicada = Lado B − Lado A. Se dentro dos limites de tolerância, veredito é BATEU."
                  align="right"
                />
              </div>
              <div className="font-mono text-xs font-bold text-emerald-950 bg-white border border-emerald-200 rounded-lg p-2.5 leading-relaxed">
                Estoque total inicial + Entradas − Saídas (galpão/retiradas) = Acabado + EcoA + Perda EREMA + Estoque total físico final
              </div>
              <p className="text-[11px] text-emerald-900/80">
                A diferença entre os dois lados é a <strong>divergência não explicada do dia</strong>, avaliada pelos limites de atenção e crítico abaixo.
              </p>
            </div>
          </div>
        </div>

        {/* Configuração de Regras e Limites de Alerta */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                  <Sliders size={17} className="text-[#005A7D]" />
                  <span>Regras &amp; Limites Configuráveis de Alerta</span>
                </h3>
                <StockInfoTooltip
                  title="Limites de Alerta & Tolerâncias"
                  description="Parâmetros de controle de divergência aceitável na conferência de massa diária."
                  calculation="Divergência % = (|Diferença kg| ÷ Lado A) × 100. Comparado com limite de Atenção e Crítico."
                  source="Configuração do módulo de compliance da fábrica."
                  interpretation="Atenção (amarelo) avisa sobre pequenas divergências operacionais. Crítico (vermelho) exige recontagem ou auditoria."
                  align="left"
                />
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Padrão industrial: Atenção acima de 0,5% e Crítico acima de 1,0% de divergência no fechamento diário.
              </p>
            </div>
            {configSavedNotice && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <CheckCircle2 size={14} /> Regras salvas
              </span>
            )}
          </div>

          <form onSubmit={handleSaveConfigSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Limite de Atenção (%)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  disabled={!canManageConfig}
                  value={warningPct}
                  onChange={(e) => setWarningPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#005A7D] disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Limite Crítico (%)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  disabled={!canManageConfig}
                  value={criticalPct}
                  onChange={(e) => setCriticalPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#005A7D] disabled:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-2 sm:pt-5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageConfig}
                    checked={alertNeg}
                    onChange={(e) => setAlertNeg(e.target.checked)}
                    className="rounded border-slate-300 text-[#005A7D]"
                  />
                  <span>Alertar estoque negativo</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageConfig}
                    checked={alertUncounted}
                    onChange={(e) => setAlertUncounted(e.target.checked)}
                    className="rounded border-slate-300 text-[#005A7D]"
                  />
                  <span>Dia sem contagem física</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageConfig}
                    checked={alertUnclosed}
                    onChange={(e) => setAlertUnclosed(e.target.checked)}
                    className="rounded border-slate-300 text-[#005A7D]"
                  />
                  <span>Dia anterior não fechado</span>
                </label>
              </div>
            </div>

            {canManageConfig && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Save size={14} /> Salvar Regras de Conformidade
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Trilha de Auditoria */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ClipboardList size={16} className="text-[#005A7D]" />
                  <span>Trilha de Auditoria da Gestão de Estoque ({dataset.auditLogs.length})</span>
                </h3>
                <StockInfoTooltip
                  title="Trilha de Auditoria"
                  description="Registro imutável de todas as ações executadas no sistema de estoque."
                  calculation="Captura carimbo de data/hora, usuário autenticado, ação, material ou documento e justificativa informada."
                  source="Logs de auditoria gravados automaticamente."
                  interpretation="Garante conformidade com normas ISO e governança interna, prevenindo alterações não rastreadas."
                  align="left"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Registro cronológico de cadastros, entradas, ajustes, fechamentos diários e reaberturas autorizadas.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search size={13} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filtrar auditoria..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005A7D]"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500 sticky top-0">
                  <th className="py-2.5 px-4">Data / Hora</th>
                  <th className="py-2.5 px-3">Usuário</th>
                  <th className="py-2.5 px-3">Evento</th>
                  <th className="py-2.5 px-3">Alvo</th>
                  <th className="py-2.5 px-4">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Nenhum evento de auditoria registrado ainda.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.slice(0, 120).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                        {log.user}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold uppercase text-slate-700">
                          {log.action.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#003E58] whitespace-nowrap">
                        {log.targetLabel}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{log.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // MODO HISTÓRICO DIÁRIO
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <History size={19} className="text-[#005A7D]" />
                <span>Histórico Diário de Fechamentos &amp; Conformidade</span>
              </h2>
              <StockInfoTooltip
                title="Histórico de Fechamentos Diários"
                description="Arquivo consolidado de todos os fechamentos diários auditados com dados de contagem física, estoque teórico e balanço de massa."
                calculation="Exibe o histórico cronológico de snapshots. Permite exportar para CSV e reabrir dias quando autorizado."
                source="Snapshots imutáveis gravados a cada fechamento diário."
                interpretation="Permite auditar a evolução da acurácia de inventário ao longo dos meses."
                align="left"
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Compare evolução de estoque teórico vs. físico, divergências diárias, Acabado, EcoA, EcoB e EREMA. Clique em um dia para abrir o snapshot completo.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportHistoryCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Download size={14} /> Exportar CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer no-print"
            >
              <Printer size={14} /> Imprimir
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data inicial</label>
            <input
              type="date"
              min={STOCK_GLOBAL_CUTOFF_DATE}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#005A7D]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data final</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#005A7D]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Filtrar material (cód./nome)</label>
            <div className="relative">
              <Search size={13} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={materialQuery}
                onChange={(e) => setMaterialQuery(e.target.value)}
                placeholder="Ex: Buteno, 20.40.10..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#005A7D]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Status de Conformidade</label>
            <select
              value={verdictFilter}
              onChange={(e) => setVerdictFilter(e.target.value as 'ALL' | 'BATEU' | 'ATENCAO' | 'NAO_BATEU')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white outline-none focus:border-[#005A7D]"
            >
              <option value="ALL">Todos os fechamentos</option>
              <option value="BATEU">Somente BATEU</option>
              <option value="ATENCAO">Somente ATENÇÃO</option>
              <option value="NAO_BATEU">Somente NÃO BATEU</option>
            </select>
          </div>
        </div>
      </div>

      {/* Gráfico Teórico vs Físico & Divergência */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
            Evolução Diária — Estoque Teórico vs. Físico (kg){materialQuery ? ` · Filtro: "${materialQuery}"` : ''}
          </h3>
          <StockInfoTooltip
            title="Evolução Teórico vs Físico"
            description="Gráfico comparativo diário das barras de Estoque Teórico (azul) e Físico Contado (verde), com linha de divergência em kg (vermelho)."
            calculation="Calculado a partir de cada fechamento gravado no período filtrado."
            source="Snapshots de fechamentos diários."
            interpretation="Barras alinhadas e linha de divergência próxima de zero indicam acurácia elevada e apontamentos consistentes."
            align="right"
          />
        </div>
        {chartData.length === 0 ? (
          <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 p-6">
            <ShieldCheck size={28} className="text-slate-300 mb-2" />
            <p className="font-bold text-slate-700">Nenhum fechamento gravado no período selecionado.</p>
            <p className="mt-1">
              Realize a primeira contagem física na aba <strong>Contagem &amp; Fechamento</strong> para popular o histórico diário.
            </p>
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(value: unknown, name: string) => [formatKg(Number(value)), name]}
                  contentStyle={{ borderRadius: 12, border: '1px solid #cbd5e1', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="teorico" name="Teórico Final (kg)" fill="#005A7D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="fisico" name="Físico Contado (kg)" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="divergencia"
                  name="Divergência (kg)"
                  stroke="#e11d48"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Tabela Histórica */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-black uppercase tracking-wider text-slate-700">
              Registros Históricos Fechados ({filteredClosings.length})
            </span>
            <StockInfoTooltip
              title="Registros Históricos Fechados"
              description="Lista de snapshots diários fechados. Clique em qualquer linha para abrir a visualização detalhada do fechamento daquele dia."
              calculation="Cada registro contém os totais consolidados de balanço de massa, saídas, perdas e veredito final."
              source="Base de snapshots diários."
              interpretation="Veredito BATEU (verde), ATENÇÃO (amarelo) ou NÃO BATEU (vermelho)."
              align="left"
            />
          </div>
          <span className="text-[11px] text-slate-500">
            Clique na linha para ver os itens
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[980px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-3 text-center">Conformidade</th>
                <th className="py-3 px-3 text-right">Teórico Total</th>
                <th className="py-3 px-3 text-right">Físico Total</th>
                <th className="py-3 px-3 text-right">Diferença</th>
                <th className="py-3 px-3 text-right">Acabado</th>
                <th className="py-3 px-3 text-right">EcoA</th>
                <th className="py-3 px-3 text-right">EcoB Ger.</th>
                <th className="py-3 px-3 text-right">Prod. EREMA</th>
                <th className="py-3 px-3">Fechado por</th>
                <th className="py-3 px-4 text-right">Detalhe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClosings.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-500">
                    Nenhum fechamento diário encontrado para os filtros atuais.
                  </td>
                </tr>
              ) : (
                filteredClosings.map((c) => {
                  const theoTotal = c.lines
                    .filter((l) => isKgUnit(l.unit))
                    .reduce((s, l) => s + l.theoreticalFinalKg, 0);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedClosing(c)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-black text-slate-900 whitespace-nowrap">
                        {formatDateBR(c.date)}
                        {c.status === 'reaberto' && (
                          <span className="ml-1.5 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            Reaberto
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {renderVerdictBadge(c.massBalance.verdict)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatKg(theoTotal)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatKg(c.massBalance.physicalFinalTotalStockKg)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={`font-black ${
                            c.massBalance.verdict === 'BATEU'
                              ? 'text-emerald-700'
                              : c.massBalance.verdict === 'ATENCAO'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {c.massBalance.unexplainedDiffKg > 0 ? '+' : ''}
                          {formatKg(c.massBalance.unexplainedDiffKg)}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          {formatPct(c.massBalance.unexplainedDiffPct)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                        {formatKg(c.massBalance.acabadoKg)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-blue-700">
                        {formatKg(c.massBalance.ecoAKg)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                        {formatKg(c.massBalance.ecoBGeneratedKg)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-cyan-800">
                        {formatKg(c.massBalance.eremaProducedKg)}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{c.closedBy}</div>
                        <div className="text-[10px] text-slate-400">v{c.version}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedClosing(c);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#005A7D]/10 text-[#003E58] hover:bg-[#005A7D] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Eye size={13} /> Abrir
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* HISTÓRICO DE CARGAS DO EXCEL DA LOGÍSTICA (MATRIZ × GALPÃO DEP:401) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <FileSpreadsheet size={16} className="text-emerald-700 shrink-0" />
            <span className="font-black uppercase tracking-wider text-slate-800">
              Histórico de Cargas — Excel da Logística ({(dataset.logisticsImports || []).length})
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Registro permanente de cada planilha carregada (data, arquivo, itens atualizados, novos cadastros e totais Matriz/Galpão)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[920px]">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Data Contagem</th>
                <th className="py-2.5 px-3">Arquivo / Aba</th>
                <th className="py-2.5 px-3 text-right">Atualizados</th>
                <th className="py-2.5 px-3 text-right">Novos Cad.</th>
                <th className="py-2.5 px-3 text-right bg-emerald-50/60 text-emerald-900">Total Matriz</th>
                <th className="py-2.5 px-3 text-right bg-indigo-50/60 text-indigo-900">Galpão (DEP:401)</th>
                <th className="py-2.5 px-3 text-right bg-slate-100 text-slate-900">Total Geral</th>
                <th className="py-2.5 px-4">Importado por / Data-Hora</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(dataset.logisticsImports || []).length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Nenhuma carga de Excel da logística registrada ainda. Use o botão <strong>CARREGAR EXCEL DA LOGÍSTICA</strong> no topo da Gestão de Estoque.
                  </td>
                </tr>
              ) : (
                (dataset.logisticsImports || []).map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono font-black text-[#003E58] whitespace-nowrap">
                      {formatDateBR(rec.countDate)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{rec.fileName}</div>
                      <div className="text-[10px] text-slate-500">
                        Aba: <strong className="font-mono">{rec.sheetName}</strong> · {rec.totalItemsInFile} itens lidos
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-800 whitespace-nowrap">
                      {rec.updatedCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold whitespace-nowrap">
                      {rec.createdCount > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                          +{rec.createdCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-900 bg-emerald-50/25 whitespace-nowrap">
                      <div>{formatKg(rec.totalMatrizKg)}</div>
                      {rec.totalMatrizUn > 0 && (
                        <div className="text-[10px] text-emerald-700">+ {formatStockQty(rec.totalMatrizUn, 'un')}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-indigo-900 bg-indigo-50/25 whitespace-nowrap">
                      <div>{formatKg(rec.totalGalpaoKg)}</div>
                      {rec.totalGalpaoUn > 0 && (
                        <div className="text-[10px] text-indigo-700">+ {formatStockQty(rec.totalGalpaoUn, 'un')}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black text-slate-900 bg-slate-50/60 whitespace-nowrap">
                      <div>{formatKg(rec.totalGeneralKg)}</div>
                      {rec.totalGeneralUn > 0 && (
                        <div className="text-[10px] text-[#005A7D]">+ {formatStockQty(rec.totalGeneralUn, 'un')}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-slate-800">{rec.importedBy}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {new Date(rec.importedAt).toLocaleString('pt-BR')}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DETALHE DO FECHAMENTO */}
      {selectedClosing && (
        <div className="fixed inset-0 z-[130] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-[#003E58] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                  <span>Snapshot de Fechamento · {formatDateBR(selectedClosing.date)}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white/15 font-mono">
                    v{selectedClosing.version} · {selectedClosing.status.toUpperCase()}
                  </span>
                </h3>
                <p className="text-[11px] text-cyan-100 mt-0.5">
                  Fechado por {selectedClosing.closedBy} em{' '}
                  {new Date(selectedClosing.closedAt).toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {onOpenClosingDate && (
                  <button
                    type="button"
                    onClick={() => {
                      const dt = selectedClosing.date;
                      setSelectedClosing(null);
                      onOpenClosingDate(dt);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Abrir na Tela de Fechamento
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedClosing(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Resumo de Massa do Snapshot */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Lado A (Disp.)</span>
                    <StockInfoTooltip
                      title="Lado A · Massa Disponível"
                      description="Massa física disponível no dia do snapshot: Estoque Inicial + Entradas Externas ± Ajustes."
                      calculation="Total Lado A do fechamento auditado."
                      source="Snapshot imutável gravado."
                      align="right"
                    />
                  </div>
                  <strong className="text-sm font-mono font-black text-slate-900 block mt-0.5">
                    {formatKg(selectedClosing.massBalance.leftSideTotalKg)}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Lado B (Dest.+Fís.)</span>
                    <StockInfoTooltip
                      title="Lado B · Destinos + Físico"
                      description="Massa apurada no fim do dia: Acabado + EcoA + Perda EREMA + Estoque Físico Contado."
                      calculation="Total Lado B do fechamento auditado."
                      source="Snapshot imutável gravado."
                      align="right"
                    />
                  </div>
                  <strong className="text-sm font-mono font-black text-slate-900 block mt-0.5">
                    {formatKg(selectedClosing.massBalance.rightSideTotalKg)}
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Divergência</span>
                    <StockInfoTooltip
                      title="Divergência do Fechamento"
                      description="Diferença não explicada entre Lado B e Lado A apurada no snapshot."
                      calculation="Lado B − Lado A (kg e %)."
                      source="Snapshot imutável gravado."
                      align="right"
                    />
                  </div>
                  <strong className="text-sm font-mono font-black text-slate-900 block mt-0.5">
                    {selectedClosing.massBalance.unexplainedDiffKg > 0 ? '+' : ''}
                    {formatKg(selectedClosing.massBalance.unexplainedDiffKg)} (
                    {formatPct(selectedClosing.massBalance.unexplainedDiffPct)})
                  </strong>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-center">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Veredito</span>
                    <StockInfoTooltip
                      title="Veredito de Conformidade"
                      description="Avaliação do fechamento frente aos limites configurados (BATEU, ATENÇÃO ou NÃO BATEU)."
                      source="Critérios de conformidade da data."
                      align="right"
                    />
                  </div>
                  <div className="mt-1">{renderVerdictBadge(selectedClosing.massBalance.verdict)}</div>
                </div>
              </div>

              {selectedClosing.notes && (
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-blue-950">
                  <strong>Observações do Fechamento:</strong> {selectedClosing.notes}
                </div>
              )}

              {/* Linhas por Material */}
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[820px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                      <th className="py-2.5 px-3">Código / Material</th>
                      <th className="py-2.5 px-2.5 text-right">Inicial</th>
                      <th className="py-2.5 px-2.5 text-right">Entradas (+)</th>
                      <th className="py-2.5 px-2.5 text-right text-rose-700">Saídas (−)</th>
                      <th className="py-2.5 px-2.5 text-right">Ret./Ger.</th>
                      <th className="py-2.5 px-2.5 text-right">Cons./Alim.</th>
                      <th className="py-2.5 px-2.5 text-right">Teórico</th>
                      <th className="py-2.5 px-2.5 text-right">Físico</th>
                      <th className="py-2.5 px-3 text-right">Dif.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedClosing.lines.map((l) => (
                      <tr key={l.materialId}>
                        <td className="py-2 px-3">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                            <span>{l.materialName}</span>
                            {!isKgUnit(l.unit) && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9px] font-black uppercase">
                                {l.unit} · fora do total kg
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {l.materialCode || 'Sem código'} · {l.materialCategory}
                            {l.lotNumber ? ` · Lote ${l.lotNumber}` : ''}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">{formatStockQty(l.initialKg, l.unit)}</td>
                        <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                          {l.externalEntriesKg > 0 ? `+${formatStockQty(l.externalEntriesKg, l.unit)}` : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-rose-700">
                          {(l.stockExitsKg || 0) > 0 ? `−${formatStockQty(l.stockExitsKg || 0, l.unit)}` : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-cyan-800">
                          {l.systemRole === 'ecob_pendente'
                            ? l.machineFlowInKg > 0
                              ? `+${formatStockQty(l.machineFlowInKg, l.unit)}`
                              : '—'
                            : l.eremaReturnKg > 0
                              ? `+${formatStockQty(l.eremaReturnKg, l.unit)}`
                              : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono">
                          {l.machineFlowOutKg > 0 ? `-${formatStockQty(l.machineFlowOutKg, l.unit)}` : '—'}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-bold text-[#003E58]">
                          {formatStockQty(l.theoreticalFinalKg, l.unit)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-bold text-slate-900">
                          {formatStockQty(l.physicalCountKg, l.unit)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold">
                          {l.differenceKg !== null
                            ? `${l.differenceKg > 0 ? '+' : ''}${formatStockQty(l.differenceKg, l.unit)}`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
