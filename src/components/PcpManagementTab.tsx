import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Calendar,
  SlidersHorizontal,
  RefreshCw,
  ClipboardList,
  History,
  Factory,
  Scissors,
  RotateCcw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Eye,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import { ProductionEntry, RibbonCuttingEntry } from '../types';
import {
  PcpCapacityConfig,
  PcpDataset,
  PcpEvaluatedOrder,
  PcpExcelParsePreview,
  PcpLoadRecord,
  PcpRecipeConfig,
  PcpRequisitionRecord,
  PcpResinGroupKey,
} from '../types/pcpPlanning';
import {
  computePcpPlanning,
  DEFAULT_PCP_CAPACITIES,
  DEFAULT_PCP_RECIPES,
  formatPcpKg,
  formatPcpM2,
  formatPcpNumber,
} from '../utils/pcpPlanningCalculations';
import {
  fetchRemotePcpDataset,
  loadLocalPcpDataset,
  savePcpDataset,
} from '../services/pcpPlanningService';
import { loadLocalStockDataset } from '../services/stockManagementService';
import { StockManagementDataset } from '../types/stockManagement';
import { formatDateBR } from '../utils/stockManagementCalculations';
import { formatMaterialWithThickness } from '../utils/extrusionMaterialUtils';
import { PcpExcelUploadModal } from './pcp/PcpExcelUploadModal';
import { PcpRequisitionModal } from './pcp/PcpRequisitionModal';

type PcpSubTab = 'planning' | 'orders' | 'history';

const QUICK_DAYS_OPTIONS = [3, 4, 5, 7];

interface PcpManagementTabProps {
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  currentUserName: string;
  isReadOnlyAccount: boolean;
  systemName?: string;
  systemLogo?: string | null;
}

export const PcpManagementTab: React.FC<PcpManagementTabProps> = ({
  productionData,
  ribbonEntries,
  currentUserName,
  isReadOnlyAccount,
  systemName = 'Gestão Industrial',
  systemLogo,
}) => {
  const [dataset, setDataset] = useState<PcpDataset>(() => loadLocalPcpDataset());
  const [stockDataset, setStockDataset] = useState<StockManagementDataset>(() =>
    loadLocalStockDataset()
  );
  const [coverageDays, setCoverageDays] = useState<number>(5);
  const [customDaysInput, setCustomDaysInput] = useState<string>('5');
  const [activeSubTab, setActiveSubTab] = useState<PcpSubTab>('planning');
  const [showParameters, setShowParameters] = useState<boolean>(false);

  // Modals
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [selectedOpDetail, setSelectedOpDetail] = useState<PcpEvaluatedOrder | null>(null);
  const [requisitionModal, setRequisitionModal] = useState<{
    open: boolean;
    mode: 'generate' | 'view';
    record: PcpRequisitionRecord | null;
  }>({ open: false, mode: 'generate', record: null });

  // Filters for OPs tab
  const [ordersSectorFilter, setOrdersSectorFilter] = useState<'all' | 'cast1' | 'cast2' | 'fita'>(
    'all'
  );
  const [ordersScopeFilter, setOrdersScopeFilter] = useState<'in_period' | 'all'>('in_period');
  const [ordersSearch, setOrdersSearch] = useState<string>('');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Sincronização inicial (respeita cache/backoff, não toca em /tv nem em Gestão de Estoque)
  useEffect(() => {
    let active = true;
    fetchRemotePcpDataset(false).then((remote) => {
      if (active) setDataset(remote);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistDataset = useCallback((next: PcpDataset) => {
    setDataset(next);
    void savePcpDataset(next);
  }, []);

  const handleRefreshStockSnapshot = () => {
    setStockDataset(loadLocalStockDataset());
    setFeedbackBanner('Saldos da Gestão de Estoque (Matriz e Galpão DEP:401) atualizados.');
    setTimeout(() => setFeedbackBanner(null), 3500);
  };

  const handleSelectDays = (days: number) => {
    const safe = Math.max(1, Math.min(60, Math.round(days)));
    setCoverageDays(safe);
    setCustomDaysInput(String(safe));
  };

  const handleConfirmExcelImport = (preview: PcpExcelParsePreview, confirmedFileDate: string) => {
    const loadId = `load-${Date.now()}`;
    const loadRecord: PcpLoadRecord = {
      id: loadId,
      fileName: preview.fileName,
      fileDate: confirmedFileDate,
      loadedAt: new Date().toISOString(),
      loadedBy: currentUserName || 'Usuário',
      summary: preview.summary,
    };

    const next: PcpDataset = {
      ...dataset,
      activeOrders: preview.orders,
      activeLoadId: loadId,
      activeFileName: preview.fileName,
      activeFileDate: confirmedFileDate,
      deductionBaseDate: confirmedFileDate,
      manualProducedOverrides: {},
      loadHistory: [loadRecord, ...(dataset.loadHistory || [])].slice(0, 50),
      updatedAt: new Date().toISOString(),
    };

    persistDataset(next);
    setStockDataset(loadLocalStockDataset());
    setFeedbackBanner(
      `Programação "${preview.fileName}" (${formatDateBR(confirmedFileDate)}) gravada com ${preview.summary.totalOrders} OPs.`
    );
    setTimeout(() => setFeedbackBanner(null), 5000);
  };

  const handleRecipeChange = (
    family: 'ATX' | 'LC',
    resin: PcpResinGroupKey,
    rawVal: string
  ) => {
    if (isReadOnlyAccount) return;
    const num = Math.max(0, Math.min(100, Number(rawVal.replace(',', '.')) || 0));
    const nextRecipes: PcpRecipeConfig = {
      ...dataset.recipes,
      [family]: {
        ...dataset.recipes[family],
        [resin]: Number(num.toFixed(2)),
      },
    };
    persistDataset({ ...dataset, recipes: nextRecipes });
  };

  const handleCapacityChange = <K extends keyof PcpCapacityConfig>(
    key: K,
    value: PcpCapacityConfig[K]
  ) => {
    if (isReadOnlyAccount) return;
    persistDataset({
      ...dataset,
      capacities: {
        ...dataset.capacities,
        [key]: value,
      },
    });
  };

  const handleRestoreDefaults = () => {
    if (isReadOnlyAccount) return;
    persistDataset({
      ...dataset,
      recipes: {
        ATX: { ...DEFAULT_PCP_RECIPES.ATX },
        LC: { ...DEFAULT_PCP_RECIPES.LC },
      },
      capacities: { ...DEFAULT_PCP_CAPACITIES },
    });
    setFeedbackBanner('Receitas ATX/LC e capacidades padrão (20.000 kg/dia) restauradas.');
    setTimeout(() => setFeedbackBanner(null), 3500);
  };

  const handleManualProducedOverride = (orderId: string, rawVal: string) => {
    if (isReadOnlyAccount) return;
    const trimmed = rawVal.trim();
    const nextOverrides = { ...dataset.manualProducedOverrides };
    if (trimmed === '') {
      delete nextOverrides[orderId];
    } else {
      const parsed = Math.max(0, Number(trimmed.replace(',', '.')) || 0);
      nextOverrides[orderId] = Number(parsed.toFixed(2));
    }
    persistDataset({
      ...dataset,
      manualProducedOverrides: nextOverrides,
    });
  };

  const handleSaveRequisition = (record: PcpRequisitionRecord) => {
    const next: PcpDataset = {
      ...dataset,
      requisitionHistory: [record, ...(dataset.requisitionHistory || [])].slice(0, 100),
      updatedAt: new Date().toISOString(),
    };
    persistDataset(next);
  };

  // Cálculo completo do PCP
  const computation = useMemo(
    () =>
      computePcpPlanning({
        orders: dataset.activeOrders,
        coverageDays,
        recipes: dataset.recipes,
        capacities: dataset.capacities,
        deductionBaseDate: dataset.deductionBaseDate,
        manualProducedOverrides: dataset.manualProducedOverrides,
        productionData,
        ribbonEntries,
        stockDataset,
      }),
    [
      dataset.activeOrders,
      dataset.recipes,
      dataset.capacities,
      dataset.deductionBaseDate,
      dataset.manualProducedOverrides,
      coverageDays,
      productionData,
      ribbonEntries,
      stockDataset,
    ]
  );

  const atxRecipeSum = Number(
    (
      dataset.recipes.ATX.hexeno +
      dataset.recipes.ATX.buteno +
      dataset.recipes.ATX.metaloceno +
      dataset.recipes.ATX.vistamaxx
    ).toFixed(2)
  );
  const lcRecipeSum = Number(
    (
      dataset.recipes.LC.buteno +
      dataset.recipes.LC.metaloceno +
      dataset.recipes.LC.vistamaxx +
      dataset.recipes.LC.hexeno
    ).toFixed(2)
  );

  const totalResinOrderKg = useMemo(
    () => Number(computation.resinRows.reduce((s, r) => s + r.orderKg, 0).toFixed(2)),
    [computation.resinRows]
  );

  // Lista filtrada para a sub-aba OPs no Período
  const filteredEvaluatedOrders = useMemo(() => {
    const combined = [
      ...computation.evaluatedExtrusionOrders,
      ...computation.evaluatedFitaOrders,
    ];

    const q = ordersSearch.trim().toLowerCase();

    return combined.filter((ev) => {
      if (ordersScopeFilter === 'in_period') {
        const showCompletedWithProduction = ev.isCompleted && ev.alreadyProducedQty > 0;
        if (!ev.includedInPeriod && !showCompletedWithProduction) return false;
      }
      if (ordersSectorFilter === 'cast1' && ev.order.machine !== 'Cast 1') return false;
      if (ordersSectorFilter === 'cast2' && ev.order.machine !== 'Cast 2') return false;
      if (ordersSectorFilter === 'fita' && ev.order.sector !== 'fita') return false;
      if (q) {
        const matLabel = formatMaterialWithThickness(ev.order.extrusionType, ev.resolvedThickness);
        const hay = `${ev.order.op} ${ev.order.productCode} ${ev.order.description} ${ev.order.machine} ${matLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    computation.evaluatedExtrusionOrders,
    computation.evaluatedFitaOrders,
    ordersScopeFilter,
    ordersSectorFilter,
    ordersSearch,
  ]);

  const filteredUnlinkedEntries = useMemo(() => {
    const q = ordersSearch.trim().toLowerCase();
    return computation.unlinkedExtrusionEntries.filter((u) => {
      if (ordersSectorFilter === 'fita') return false;
      if (ordersSectorFilter === 'cast1' && u.machine !== 'Cast 1') return false;
      if (ordersSectorFilter === 'cast2' && u.machine !== 'Cast 2') return false;
      if (q) {
        const matLabel = formatMaterialWithThickness(u.materialType, u.thickness);
        const hay = `${u.date} ${u.shift} ${u.operator} ${u.machine} ${matLabel} ${u.explicitOpRef || ''} ${u.reason}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [computation.unlinkedExtrusionEntries, ordersSectorFilter, ordersSearch]);

  const hasOrders = dataset.activeOrders.length > 0;

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-5 space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-black tracking-tight text-[#003E58]">
              PCP — Planejamento de Materiais
            </h1>
          </div>
          <p className="text-xs text-slate-600">
            {hasOrders ? (
              <>
                Programação ativa: <strong className="text-slate-900">{dataset.activeFileName}</strong>
                {dataset.activeFileDate ? ` · Data ${formatDateBR(dataset.activeFileDate)}` : ''}
                {` · ${dataset.activeOrders.length} OPs carregadas`}
                {computation.stockSnapshotDate
                  ? ` · Estoque ref. ${formatDateBR(computation.stockSnapshotDate)}`
                  : ''}
              </>
            ) : (
              'Importe a planilha diária do PCP (.xlsm / .xlsx) para calcular necessidade de resinas, jumbos de fita e gerar a requisição para a logística.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRefreshStockSnapshot}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            title="Atualizar leitura dos saldos da Gestão de Estoque"
          >
            <RefreshCw size={14} />
            <span>Atualizar Estoque</span>
          </button>

          {!isReadOnlyAccount && (
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#005A7D] hover:bg-[#003E58] text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <FileSpreadsheet size={15} />
              <span>Carregar Excel do PCP</span>
            </button>
          )}

          <button
            type="button"
            disabled={!hasOrders}
            onClick={() =>
              setRequisitionModal({ open: true, mode: 'generate', record: null })
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A8D419] hover:bg-[#95be14] disabled:opacity-40 disabled:cursor-not-allowed text-[#003E58] text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            <Printer size={15} />
            <span>Gerar Requisição</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
          <span>{feedbackBanner}</span>
        </div>
      )}

      {/* Horizon & Parameters Control Strip */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Seletor de Dias */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              <Calendar size={15} className="text-[#005A7D]" />
              <span>Cobertura:</span>
            </div>
            <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-slate-50">
              {QUICK_DAYS_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleSelectDays(d)}
                  className={`px-3 py-1.5 text-xs font-bold font-mono transition-colors cursor-pointer border-r border-slate-300 last:border-r-0 ${
                    coverageDays === d
                      ? 'bg-[#003E58] text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {d} dias
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="pcp-custom-days"
                className="text-xs text-slate-600 font-medium"
              >
                Outro:
              </label>
              <input
                id="pcp-custom-days"
                type="number"
                min={1}
                max={60}
                step={1}
                value={customDaysInput}
                onChange={(e) => {
                  setCustomDaysInput(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1 && n <= 60) {
                    setCoverageDays(Math.round(n));
                  }
                }}
                className="w-16 px-2 py-1.5 text-xs font-mono font-bold text-center border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
              />
              <span className="text-xs text-slate-500">dias</span>
            </div>
          </div>

          {/* Base de abatimento + botão expandir receitas/capacidades */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="pcp-deduction-date" className="text-slate-600 font-medium whitespace-nowrap">
                Abater produzido desde:
              </label>
              <input
                id="pcp-deduction-date"
                type="date"
                disabled={isReadOnlyAccount}
                value={dataset.deductionBaseDate}
                onChange={(e) => {
                  if (!e.target.value) return;
                  persistDataset({ ...dataset, deductionBaseDate: e.target.value });
                }}
                className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowParameters((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <SlidersHorizontal size={14} className="text-[#005A7D]" />
              <span>Receitas ATX/LC & Capacidades</span>
              {showParameters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
          </div>
        </div>

        {/* Collapsible Editable Recipes & Capacities Panel */}
        {showParameters && (
          <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Receita ATX */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#003E58]">
                    Receita Padrão — ATX
                  </span>
                  <span
                    className={`text-[11px] font-mono font-bold ${
                      Math.abs(atxRecipeSum - 100) < 0.01 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    Soma: {formatPcpNumber(atxRecipeSum, 1)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['hexeno', 'Hexeno (%)'],
                      ['buteno', 'Buteno (%)'],
                      ['metaloceno', 'Metaloceno (%)'],
                      ['vistamaxx', 'Vistamaxx / Cola (%)'],
                    ] as Array<[PcpResinGroupKey, string]>
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-[11px] text-slate-600 mb-0.5">{label}</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        disabled={isReadOnlyAccount}
                        value={dataset.recipes.ATX[key]}
                        onChange={(e) => handleRecipeChange('ATX', key, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Receita LC */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#005A7D]">
                    Receita Padrão — LC
                  </span>
                  <span
                    className={`text-[11px] font-mono font-bold ${
                      Math.abs(lcRecipeSum - 100) < 0.01 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    Soma: {formatPcpNumber(lcRecipeSum, 1)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['buteno', 'Buteno (%)'],
                      ['metaloceno', 'Metaloceno (%)'],
                      ['vistamaxx', 'Vistamaxx / Cola (%)'],
                      ['hexeno', 'Hexeno (%)'],
                    ] as Array<[PcpResinGroupKey, string]>
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-[11px] text-slate-600 mb-0.5">{label}</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        disabled={isReadOnlyAccount}
                        value={dataset.recipes.LC[key]}
                        onChange={(e) => handleRecipeChange('LC', key, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Capacidades e Fita */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    Capacidade Diária & Jumbos
                  </span>
                  {!isReadOnlyAccount && (
                    <button
                      type="button"
                      onClick={handleRestoreDefaults}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005A7D] hover:underline cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      <span>Restaurar padrão</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Cast 1 (kg/dia)
                    </label>
                    <input
                      type="number"
                      step="500"
                      min="1000"
                      disabled={isReadOnlyAccount}
                      value={dataset.capacities.cast1KgPerDay}
                      onChange={(e) =>
                        handleCapacityChange(
                          'cast1KgPerDay',
                          Math.max(1000, Number(e.target.value) || 20000)
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Cast 2 (kg/dia)
                    </label>
                    <input
                      type="number"
                      step="500"
                      min="1000"
                      disabled={isReadOnlyAccount}
                      value={dataset.capacities.cast2KgPerDay}
                      onChange={(e) =>
                        handleCapacityChange(
                          'cast2KgPerDay',
                          Math.max(1000, Number(e.target.value) || 20000)
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      m² médios por Jumbo
                    </label>
                    <input
                      type="number"
                      step="10"
                      min="500"
                      disabled={isReadOnlyAccount}
                      value={dataset.capacities.jumboAvgM2}
                      onChange={(e) =>
                        handleCapacityChange(
                          'jumboAvgM2',
                          Math.max(500, Number(e.target.value) || DEFAULT_PCP_CAPACITIES.jumboAvgM2)
                        )
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-0.5">
                      Unidade Estoque Jumbo
                    </label>
                    <select
                      disabled={isReadOnlyAccount}
                      value={dataset.capacities.jumboStockUnitMode}
                      onChange={(e) =>
                        handleCapacityChange(
                          'jumboStockUnitMode',
                          e.target.value === 'jumbos' ? 'jumbos' : 'm2'
                        )
                      }
                      className="w-full px-2 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                    >
                      <option value="m2">Já em m²</option>
                      <option value="jumbos">Em un. de Jumbo</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-700">
                  <span className="text-[11px] text-slate-600">
                    Vínculo Cast 1/2: automático (Nº OP → Máq + Material + Espessura · FIFO)
                  </span>
                  <select
                    disabled={isReadOnlyAccount}
                    value={dataset.capacities.fitaHorizonMode}
                    onChange={(e) =>
                      handleCapacityChange(
                        'fitaHorizonMode',
                        e.target.value === 'capacity' ? 'capacity' : 'date'
                      )
                    }
                    className="px-2 py-1 text-[11px] border border-slate-300 rounded bg-white text-slate-800"
                    title="Critério da janela de dias para OPs de Fita PP"
                  >
                    <option value="date">Fita: por data programada</option>
                    <option value="capacity">Fita: por capacidade m²/dia</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
        {(
          [
            {
              id: 'planning',
              label: 'Necessidade × Estoque × Pedido',
              icon: <ClipboardList size={15} />,
            },
            {
              id: 'orders',
              label: `OPs no Período (${computation.periodTotals.extrusionOpsCount + computation.periodTotals.fitaOpsCount})`,
              icon: <Factory size={15} />,
            },
            {
              id: 'history',
              label: `Histórico (${dataset.requisitionHistory.length} req. · ${dataset.loadHistory.length} cargas)`,
              icon: <History size={15} />,
            },
          ] as Array<{ id: PcpSubTab; label: string; icon: React.ReactNode }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSubTab(tab.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
              activeSubTab === tab.id
                ? 'border-[#003E58] text-[#003E58]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Empty state if no PCP file loaded yet (on planning & orders tabs) */}
      {!hasOrders && activeSubTab !== 'history' ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-[#005A7D] mx-auto flex items-center justify-center">
            <FileSpreadsheet size={24} />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="text-base font-bold text-slate-900">
              Nenhuma programação do PCP carregada
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Carregue o arquivo diário do PCP (ex.: <strong className="font-mono">PROGRAMAÇÃO TOTAL.xlsm</strong>)
              contendo as abas <strong>EXTRUSORA</strong>, <strong>CAST 2</strong> e <strong>FITA PP</strong> para
              calcular o saldo a produzir, a necessidade de resinas (ATX e LC), os jumbos de fita e gerar a
              requisição para a logística.
            </p>
          </div>
          {!isReadOnlyAccount && (
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#005A7D] hover:bg-[#003E58] text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <FileSpreadsheet size={15} />
              <span>Carregar Excel do PCP</span>
            </button>
          )}
        </div>
      ) : null}

      {/* TAB 1: PLANEJAMENTO & NECESSIDADE */}
      {activeSubTab === 'planning' && hasOrders && (
        <div className="space-y-5">
          {/* Executive KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Extrusão no Período ({coverageDays}d)
              </p>
              <p className="text-2xl font-black font-mono tabular-nums text-slate-900">
                {formatPcpKg(computation.periodTotals.totalExtrusionRemainingKg, 0)}
              </p>
              <p className="text-[11px] text-slate-600 font-mono">
                ATX {formatPcpKg(computation.periodTotals.atxRemainingKg, 0)} · LC{' '}
                {formatPcpKg(computation.periodTotals.lcRemainingKg, 0)}
              </p>
              <p className="text-[11px] text-slate-500">
                Cast 1: {formatPcpKg(computation.periodTotals.cast1RemainingKg, 0)} · Cast 2:{' '}
                {formatPcpKg(computation.periodTotals.cast2RemainingKg, 0)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Pedido Total de Resinas
              </p>
              <p
                className={`text-2xl font-black font-mono tabular-nums ${
                  totalResinOrderKg > 0 ? 'text-[#003E58]' : 'text-emerald-700'
                }`}
              >
                {formatPcpKg(totalResinOrderKg, 0)}
              </p>
              <p className="text-[11px] text-slate-600">
                {totalResinOrderKg > 0
                  ? `${computation.resinRows.filter((r) => r.orderKg > 0).length} de 4 insumos com saldo insuficiente na Matriz`
                  : 'Estoque atual da Matriz cobre todo o período'}
              </p>
              <p className="text-[11px] text-slate-500">
                Já produzido abatido:{' '}
                <strong className="font-mono text-slate-700">
                  {formatPcpKg(computation.periodTotals.totalExtrusionAlreadyProducedKg, 0)}
                </strong>
                {computation.periodTotals.totalExtrusionAlreadyProducedVolumes > 0
                  ? ` (${formatPcpNumber(
                      computation.periodTotals.totalExtrusionAlreadyProducedVolumes,
                      Number.isInteger(computation.periodTotals.totalExtrusionAlreadyProducedVolumes) ? 0 : 1
                    )} vol)`
                  : ''}
                {computation.periodTotals.completedExtrusionOpsCount > 0
                  ? ` · ${computation.periodTotals.completedExtrusionOpsCount} OP(s) concluída(s)`
                  : ''}
              </p>
              {computation.periodTotals.unlinkedExtrusionEntriesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveSubTab('orders')}
                  className="text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer text-left"
                >
                  {computation.periodTotals.unlinkedExtrusionEntriesCount} lançamento(s) sem OP vinculada (
                  {formatPcpKg(computation.periodTotals.unlinkedExtrusionKg, 0)}) → conferir
                </button>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Corte de Fita no Período ({coverageDays}d)
              </p>
              <p className="text-2xl font-black font-mono tabular-nums text-slate-900">
                {formatPcpM2(computation.fitaSummary.totalRemainingM2InPeriod, 0)}
              </p>
              <p className="text-[11px] text-slate-600">
                {computation.fitaSummary.ordersCountInPeriod} OP(s) ·{' '}
                {computation.fitaSummary.totalUnitsInPeriod.toLocaleString('pt-BR')} un
              </p>
              <p className="text-[11px] text-slate-500">
                Slitting de jumbo · Sem consumo de resina
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Pedido de Jumbos (Fita PP)
              </p>
              <p
                className={`text-2xl font-black font-mono tabular-nums ${
                  computation.fitaSummary.orderM2 > 0 ? 'text-[#003E58]' : 'text-emerald-700'
                }`}
              >
                {computation.fitaSummary.orderM2 > 0
                  ? `${formatPcpNumber(computation.fitaSummary.orderJumbos, 1)} jumbos`
                  : '0 jumbos'}
              </p>
              <p className="text-[11px] text-slate-600 font-mono">
                {computation.fitaSummary.orderM2 > 0
                  ? `Diferença: ${formatPcpM2(computation.fitaSummary.orderM2, 0)} (${Math.ceil(
                      computation.fitaSummary.orderJumbos
                    )} un)`
                  : computation.fitaSummary.matrizCoverageDays !== null
                    ? `Matriz cobre ${formatPcpNumber(computation.fitaSummary.matrizCoverageDays, 1)} dias`
                    : 'Sem saldo pendente de fita'}
              </p>
              <p className="text-[11px] text-slate-500">
                Matriz: {formatPcpM2(computation.fitaSummary.matrizTotalM2, 0)} · Galpão:{' '}
                {formatPcpM2(computation.fitaSummary.galpaoTotalM2, 0)}
              </p>
            </div>
          </div>

          {/* Recipe warning if sum != 100 */}
          {(Math.abs(atxRecipeSum - 100) >= 0.01 || Math.abs(lcRecipeSum - 100) >= 0.01) && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-center gap-2.5">
              <AlertTriangle size={16} className="text-amber-600 shrink-0" />
              <span>
                Atenção: a soma da receita está diferente de 100% (ATX: {formatPcpNumber(atxRecipeSum, 1)}% · LC:{' '}
                {formatPcpNumber(lcRecipeSum, 1)}%). Ajuste em "Receitas ATX/LC & Capacidades".
              </span>
            </div>
          )}

          {/* TABLE 1: EXTRUSÃO — RESINAS (NACIONAL × IMPORTADO SEPARADOS) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Factory size={16} className="text-[#003E58]" />
                <h2 className="text-sm font-bold text-slate-900">
                  Extrusão — Necessidade × Estoque Matriz × Pedido à Logística
                </h2>
              </div>
              <p className="text-[11px] text-slate-600">
                Capacidade janela ({coverageDays}d): Cast 1 {formatPcpKg(computation.cast1CapacityWindowKg, 0)} ·
                Cast 2 {formatPcpKg(computation.cast2CapacityWindowKg, 0)} · Nacional × Importado separados
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-4">Material / Origem (Nacional × Importado)</th>
                    <th className="py-2.5 px-3 text-right">Receita ATX / LC</th>
                    <th className="py-2.5 px-3 text-right">Necessidade ({coverageDays}d)</th>
                    <th className="py-2.5 px-3 text-right">Estoque Matriz</th>
                    <th className="py-2.5 px-3 text-right">Ref. Galpão (DEP:401)</th>
                    <th className="py-2.5 px-4 text-right">Pedido Logística</th>
                    <th className="py-2.5 px-4 text-right">Autonomia Matriz</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {computation.resinRows.map((row) => (
                    <React.Fragment key={row.groupKey}>
                      {/* Group summary row */}
                      <tr className="bg-white hover:bg-slate-50/50">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 text-sm">{row.groupLabel}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                            ATX: {formatPcpKg(row.necessityFromATXKg, 1)} · LC: {formatPcpKg(row.necessityFromLCKg, 1)}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatPcpNumber(row.atxPercent, 1)}% / {formatPcpNumber(row.lcPercent, 1)}%
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatPcpKg(row.totalNecessityKg, 1)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                          {formatPcpKg(row.matrizTotalKg, 1)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {formatPcpKg(row.galpaoTotalKg, 1)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums font-black whitespace-nowrap ${
                            row.orderKg > 0
                              ? 'text-[#003E58] bg-sky-50/70'
                              : 'text-emerald-700 bg-emerald-50/60'
                          }`}
                        >
                          {row.orderKg > 0 ? formatPcpKg(row.orderKg, 1) : '0 kg'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {row.matrizCoverageDays !== null ? (
                            <span
                              className={
                                row.coveredByMatriz
                                  ? 'font-bold text-emerald-700'
                                  : 'font-semibold text-amber-700'
                              }
                            >
                              {formatPcpNumber(row.matrizCoverageDays, 1)} dias
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>

                      {/* Separated Nacional × Importado lines */}
                      {row.origins.map((orig) => (
                        <tr
                          key={orig.materialId}
                          className="bg-slate-50/50 text-[11px] text-slate-600"
                        >
                          <td className="py-1.5 pl-8 pr-4">
                            <span className="font-mono text-slate-500">{orig.code}</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-semibold text-slate-700">{orig.origin}</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span>{orig.name}</span>
                          </td>
                          <td className="py-1.5 px-3 text-right text-slate-400">—</td>
                          <td className="py-1.5 px-3 text-right text-slate-400">—</td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-800 font-medium">
                            {formatPcpKg(orig.matrizKg, 1)}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-500">
                            {formatPcpKg(orig.galpaoKg, 1)}
                          </td>
                          <td className="py-1.5 px-4 text-right text-slate-400" colSpan={2}>
                            Total item: {formatPcpKg(orig.totalKg, 1)}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 border-t-2 border-slate-300 font-bold text-xs">
                    <td colSpan={2} className="py-3 px-4 uppercase tracking-wide text-slate-700">
                      Total Extrusão ({coverageDays} dias)
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatPcpKg(
                        computation.resinRows.reduce((s, r) => s + r.totalNecessityKg, 0),
                        1
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                      {formatPcpKg(
                        computation.resinRows.reduce((s, r) => s + r.matrizTotalKg, 0),
                        1
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatPcpKg(
                        computation.resinRows.reduce((s, r) => s + r.galpaoTotalKg, 0),
                        1
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#003E58] bg-sky-50/70">
                      {formatPcpKg(totalResinOrderKg, 1)}
                    </td>
                    <td className="py-3 px-4 text-right text-[11px] text-slate-500 font-normal">
                      Fórmula: máx(0, nec − matriz)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* TABLE 2: FITA PP (SLITTING DE JUMBO — ZERO RESINA) */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scissors size={16} className="text-emerald-700" />
                <h2 className="text-sm font-bold text-slate-900">
                  Corte de Fita PP — Necessidade de Jumbos (Slitting · Sem cálculo de resina)
                </h2>
              </div>
              <p className="text-[11px] text-slate-600">
                Base: {formatPcpNumber(dataset.capacities.jumboAvgM2, 1)} m²/jumbo
                {computation.fitaSummary.horizonEndDate
                  ? ` · OPs com data até ${formatDateBR(computation.fitaSummary.horizonEndDate)}`
                  : ` · Janela por capacidade (${formatPcpM2(dataset.capacities.fitaM2PerDay * coverageDays, 0)})`}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-4">Item / Jumbo no Estoque</th>
                    <th className="py-2.5 px-3 text-right">Necessidade ({coverageDays}d)</th>
                    <th className="py-2.5 px-3 text-right">Estoque Matriz (m²)</th>
                    <th className="py-2.5 px-3 text-right">Ref. Galpão (m²)</th>
                    <th className="py-2.5 px-4 text-right">Pedido (m²)</th>
                    <th className="py-2.5 px-4 text-right">Jumbos Estimados</th>
                    <th className="py-2.5 px-4 text-right">Autonomia Matriz</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr className="bg-white font-semibold">
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900 text-sm">
                        Consolidado Fita PP (Corte de Jumbo)
                      </p>
                      <p className="text-[11px] text-slate-500 font-normal mt-0.5">
                        {computation.fitaSummary.ordersCountInPeriod} OP(s) no período · Já produzido
                        abatido: {formatPcpM2(computation.fitaSummary.totalAlreadyProducedM2, 0)}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatPcpM2(computation.fitaSummary.totalRemainingM2InPeriod, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatPcpM2(computation.fitaSummary.matrizTotalM2, 0)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatPcpM2(computation.fitaSummary.galpaoTotalM2, 0)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-black ${
                        computation.fitaSummary.orderM2 > 0
                          ? 'text-[#003E58] bg-sky-50/70'
                          : 'text-emerald-700 bg-emerald-50/60'
                      }`}
                    >
                      {computation.fitaSummary.orderM2 > 0
                        ? formatPcpM2(computation.fitaSummary.orderM2, 0)
                        : '0 m²'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {computation.fitaSummary.orderJumbos > 0
                        ? `${formatPcpNumber(computation.fitaSummary.orderJumbos, 2)} (${Math.ceil(
                            computation.fitaSummary.orderJumbos
                          )} un)`
                        : '0'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {computation.fitaSummary.matrizCoverageDays !== null ? (
                        <span
                          className={
                            computation.fitaSummary.coveredByMatriz
                              ? 'font-bold text-emerald-700'
                              : 'font-semibold text-amber-700'
                          }
                        >
                          {formatPcpNumber(computation.fitaSummary.matrizCoverageDays, 1)} dias
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>

                  {/* Individual jumbo items from stock */}
                  {computation.fitaSummary.jumboItems.map((j) => (
                    <tr key={j.materialId} className="bg-slate-50/50 text-[11px] text-slate-600">
                      <td className="py-1.5 pl-8 pr-4">
                        <span className="font-mono text-slate-500">{j.code}</span>
                        <span className="mx-1.5 text-slate-300">·</span>
                        <span>{j.name}</span>
                      </td>
                      <td className="py-1.5 px-3 text-right text-slate-400">—</td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {formatPcpM2(j.matrizM2, 0)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {formatPcpM2(j.galpaoM2, 0)}
                      </td>
                      <td className="py-1.5 px-4 text-right text-slate-400" colSpan={3}>
                        Saldo estoque ({dataset.capacities.jumboStockUnitMode === 'jumbos' ? 'convertido de un.' : 'm² direto'}): Total{' '}
                        {formatPcpM2(j.totalM2, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OPS NO PERÍODO */}
      {activeSubTab === 'orders' && hasOrders && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', 'Todos os setores'],
                    ['cast1', 'Cast 1'],
                    ['cast2', 'Cast 2'],
                    ['fita', 'Fita PP'],
                  ] as Array<['all' | 'cast1' | 'cast2' | 'fita', string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setOrdersSectorFilter(id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                      ordersSectorFilter === id
                        ? 'bg-[#003E58] text-white border-[#003E58]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}

                <span className="text-slate-300 mx-1">|</span>

                <button
                  type="button"
                  onClick={() => setOrdersScopeFilter('in_period')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                    ordersScopeFilter === 'in_period'
                      ? 'bg-cyan-50 text-[#003E58] border-[#005A7D]'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  No período ({coverageDays}d)
                </button>
                <button
                  type="button"
                  onClick={() => setOrdersScopeFilter('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                    ordersScopeFilter === 'all'
                      ? 'bg-cyan-50 text-[#003E58] border-[#005A7D]'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Todas ({dataset.activeOrders.length})
                </button>
              </div>

              <div className="relative w-full lg:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={ordersSearch}
                  onChange={(e) => setOrdersSearch(e.target.value)}
                  placeholder="Buscar OP, código, material ou descrição..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                />
              </div>
            </div>

            <div className="px-4 py-2.5 bg-slate-50/50 border-b border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  Apontamentos vinculados desde <strong>{formatDateBR(dataset.deductionBaseDate)}</strong>: Cast 1{' '}
                  <strong className="font-mono text-slate-900">
                    {formatPcpKg(computation.periodTotals.cast1MatchedProductionKg, 0)}
                  </strong>{' '}
                  · Cast 2{' '}
                  <strong className="font-mono text-slate-900">
                    {formatPcpKg(computation.periodTotals.cast2MatchedProductionKg, 0)}
                  </strong>
                  {computation.periodTotals.totalExtrusionAlreadyProducedVolumes > 0 && (
                    <>
                      {' '}
                      (
                      <strong className="font-mono text-slate-900">
                        {formatPcpNumber(
                          computation.periodTotals.totalExtrusionAlreadyProducedVolumes,
                          Number.isInteger(computation.periodTotals.totalExtrusionAlreadyProducedVolumes) ? 0 : 1
                        )}{' '}
                        vol
                      </strong>
                      )
                    </>
                  )}
                  {' · '}Fita (OP){' '}
                  <strong className="font-mono text-slate-900">
                    {formatPcpM2(computation.periodTotals.fitaAlreadyProducedM2, 0)}
                  </strong>
                </span>
                {computation.periodTotals.completedExtrusionOpsCount > 0 && (
                  <span className="font-semibold text-emerald-700">
                    · {computation.periodTotals.completedExtrusionOpsCount} OP(s) concluída(s) fora da necessidade
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {computation.periodTotals.unlinkedExtrusionEntriesCount > 0 && (
                  <span className="font-semibold text-amber-700">
                    {computation.periodTotals.unlinkedExtrusionEntriesCount} sem OP vinculada (
                    {formatPcpKg(computation.periodTotals.unlinkedExtrusionKg, 0)})
                  </span>
                )}
                <span className="text-slate-500">
                  Extrusão: vínculo automático (Nº OP → Máq + Material + Espessura · FIFO)
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3">Período</th>
                    <th className="py-2.5 px-3">OP</th>
                    <th className="py-2.5 px-3">Máquina</th>
                    <th className="py-2.5 px-3">Material / Esp.</th>
                    <th className="py-2.5 px-3">Código / Descrição</th>
                    <th className="py-2.5 px-3">Data Prog.</th>
                    <th className="py-2.5 px-3 text-right">Programado</th>
                    <th className="py-2.5 px-3 text-right">Já Produzido (Auto)</th>
                    <th className="py-2.5 px-3 text-right">Saldo a Produzir</th>
                    <th className="py-2.5 px-3 text-right">Entra no Período</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEvaluatedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-xs text-slate-500">
                        Nenhuma OP corresponde aos filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    filteredEvaluatedOrders.map((ev) => {
                      const isExt = ev.order.sector === 'extrusao';
                      const hasManual = Object.prototype.hasOwnProperty.call(
                        dataset.manualProducedOverrides,
                        ev.order.id
                      );
                      const fmt = (v: number) => (isExt ? formatPcpKg(v, 0) : formatPcpM2(v, 0));
                      const extLabel = isExt
                        ? formatMaterialWithThickness(
                            ev.order.extrusionType || 'OUTRO',
                            ev.resolvedThickness
                          )
                        : 'FITA';

                      return (
                        <tr
                          key={ev.order.id}
                          className={
                            ev.isCompleted
                              ? 'bg-emerald-50/35 text-slate-600 hover:bg-emerald-50/60'
                              : ev.includedInPeriod
                                ? 'bg-white hover:bg-slate-50/70'
                                : 'bg-slate-50/40 text-slate-500 hover:bg-slate-50'
                          }
                        >
                          <td className="py-2 px-3 whitespace-nowrap text-[11px] font-bold">
                            {ev.isCompleted ? (
                              <span className="text-emerald-700">Concluída</span>
                            ) : ev.includedInPeriod ? (
                              <span className={ev.isPartialInPeriod ? 'text-amber-700' : 'text-[#003E58]'}>
                                {ev.isPartialInPeriod ? 'Parcial' : 'No período'}
                              </span>
                            ) : (
                              <span className="text-slate-400">Fora</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {ev.order.op}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-700">
                            {ev.order.machine}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-bold font-mono">
                            {ev.order.sector === 'fita' ? (
                              <span className="text-emerald-700">FITA</span>
                            ) : ev.order.extrusionType === 'ATX' ? (
                              <span className="text-[#003E58]">{extLabel}</span>
                            ) : ev.order.extrusionType === 'LC' ? (
                              <span className="text-cyan-700">{extLabel}</span>
                            ) : (
                              <span className="text-amber-700">{extLabel}</span>
                            )}
                          </td>
                          <td className="py-2 px-3 max-w-xs">
                            <p className="text-slate-900 font-medium truncate" title={ev.order.description}>
                              {ev.order.description}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500">
                              {ev.order.productCode || 'Sem código'}
                              {ev.order.inferredJumboHint ? ` · Jumbo ${ev.order.inferredJumboHint}` : ''}
                            </p>
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {ev.order.scheduledDate
                              ? formatDateBR(ev.order.scheduledDate)
                              : ev.order.scheduledDateRaw || '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {fmt(ev.programmedQty)}
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap">
                            {isExt ? (
                              <div className="inline-flex flex-col items-end gap-0.5">
                                <span
                                  className={`font-mono tabular-nums font-bold ${
                                    ev.alreadyProducedQty > 0 ? 'text-slate-900' : 'text-slate-400 font-normal'
                                  }`}
                                >
                                  {formatPcpKg(ev.alreadyProducedQty, 0)}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500">
                                  {formatPcpNumber(
                                    ev.alreadyProducedVolumes,
                                    Number.isInteger(ev.alreadyProducedVolumes) ? 0 : 1
                                  )}{' '}
                                  vol/pal
                                  {ev.deductionSource === 'op_match'
                                    ? ' · OP'
                                    : ev.deductionSource === 'fifo_machine_material_thickness'
                                      ? ' · FIFO'
                                      : ''}
                                </span>
                                {ev.linkedEntries.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOpDetail(ev)}
                                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#005A7D] hover:text-[#003E58] hover:underline cursor-pointer mt-0.5"
                                  >
                                    <Eye size={11} />
                                    <span>
                                      {ev.linkedEntries.length}{' '}
                                      {ev.linkedEntries.length === 1 ? 'lançamento' : 'lançamentos'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="inline-flex flex-col items-end">
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  disabled={isReadOnlyAccount}
                                  value={
                                    hasManual
                                      ? dataset.manualProducedOverrides[ev.order.id]
                                      : ev.alreadyProducedQty
                                  }
                                  onChange={(e) => handleManualProducedOverride(ev.order.id, e.target.value)}
                                  className={`w-24 px-2 py-1 text-right text-xs font-mono tabular-nums border rounded bg-white focus:outline-none focus:border-[#005A7D] ${
                                    hasManual
                                      ? 'border-[#005A7D] text-[#003E58] font-bold'
                                      : 'border-slate-200 text-slate-700'
                                  }`}
                                  title="Já produzido em m² (edite para sobrescrever manualmente)"
                                />
                                <span className="text-[10px] text-slate-400">
                                  {ev.deductionSource === 'manual'
                                    ? 'manual'
                                    : ev.deductionSource === 'op_match'
                                      ? 'auto (OP)'
                                      : '0'}
                                </span>
                              </div>
                            )}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                              ev.isCompleted ? 'text-emerald-700' : 'text-slate-900'
                            }`}
                          >
                            {fmt(ev.remainingQty)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#003E58] whitespace-nowrap">
                            {ev.includedQtyInPeriod > 0 ? fmt(ev.includedQtyInPeriod) : '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lançamentos de Extrusão sem OP vinculada (conferência — nunca descartados) */}
          {filteredUnlinkedEntries.length > 0 && (
            <div className="bg-white border border-amber-300 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-amber-50/80 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-600 shrink-0" />
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-amber-950">
                      Lançamentos sem OP vinculada ({filteredUnlinkedEntries.length})
                    </h3>
                    <p className="text-[11px] text-amber-900/80">
                      Apontamentos de extrusão (ou excedentes acima do programado) desde{' '}
                      {formatDateBR(dataset.deductionBaseDate)} que não casaram com nenhuma OP ativa — mantidos aqui
                      para conferência sem descarte.
                    </p>
                  </div>
                </div>
                <div className="text-right font-mono text-xs font-bold text-amber-950">
                  Total sem vínculo:{' '}
                  {formatPcpKg(
                    filteredUnlinkedEntries.reduce((s, u) => s + u.unlinkedKg, 0),
                    0
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-amber-50/40 border-b border-amber-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      <th className="py-2 px-3">Data</th>
                      <th className="py-2 px-3">Turno</th>
                      <th className="py-2 px-3">Operador</th>
                      <th className="py-2 px-3">Máquina</th>
                      <th className="py-2 px-3">Material / Esp.</th>
                      <th className="py-2 px-3 text-right">Kg Líquido sem vínculo</th>
                      <th className="py-2 px-3 text-right">Volumes</th>
                      <th className="py-2 px-3">Motivo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-100">
                    {filteredUnlinkedEntries.map((u, idx) => (
                      <tr key={`${u.entryId}-${idx}`} className="hover:bg-amber-50/30">
                        <td className="py-2 px-3 font-mono whitespace-nowrap text-slate-800">
                          {formatDateBR(u.date)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-700">{u.shift}</td>
                        <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                          {u.operator}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-700">{u.machine}</td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {formatMaterialWithThickness(u.materialType, u.thickness) || '—'}
                          {u.explicitOpRef ? (
                            <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                              (OP {u.explicitOpRef})
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-amber-900 whitespace-nowrap">
                          {formatPcpKg(u.unlinkedKg, 0)}
                          {u.partiallyLinkedKg > 0.01 && (
                            <span className="block text-[10px] font-normal text-slate-500">
                              de {formatPcpKg(u.entryTotalNetKg, 0)} ({formatPcpKg(u.partiallyLinkedKg, 0)} já alocados)
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatPcpNumber(
                            u.unlinkedVolumes,
                            Number.isInteger(u.unlinkedVolumes) ? 0 : 1
                          )}{' '}
                          vol
                        </td>
                        <td className="py-2 px-3 text-slate-700">{u.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HISTÓRICO DE CARGAS E REQUISIÇÕES */}
      {activeSubTab === 'history' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* Requisições geradas */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Requisições Geradas à Logística ({dataset.requisitionHistory.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3">Número</th>
                    <th className="py-2.5 px-3">Data / Período</th>
                    <th className="py-2.5 px-3">Solicitante</th>
                    <th className="py-2.5 px-3 text-right">Resinas Pedido</th>
                    <th className="py-2.5 px-3 text-right">Fita Pedido</th>
                    <th className="py-2.5 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataset.requisitionHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                        Nenhuma requisição gerada até o momento.
                      </td>
                    </tr>
                  ) : (
                    dataset.requisitionHistory.map((req) => {
                      const totResin = req.resinLines.reduce((s, l) => s + l.orderKg, 0);
                      return (
                        <tr key={req.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-bold text-[#003E58] whitespace-nowrap">
                            {req.number}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                            {formatDateBR(req.referenceDate)} · {req.coverageDays}d
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{req.requester}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatPcpKg(totResin, 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {req.fitaSummary.orderM2 > 0
                              ? `${formatPcpM2(req.fitaSummary.orderM2, 0)} (${formatPcpNumber(
                                  req.fitaSummary.orderJumbos,
                                  1
                                )}j)`
                              : '0 m²'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setRequisitionModal({
                                  open: true,
                                  mode: 'view',
                                  record: req,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:border-[#005A7D] text-[#005A7D] text-[11px] font-semibold cursor-pointer"
                            >
                              <Eye size={12} />
                              <span>Ver / Imprimir</span>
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

          {/* Histórico de cargas do Excel */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                Histórico de Cargas do Excel do PCP ({dataset.loadHistory.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3">Data Arquivo</th>
                    <th className="py-2.5 px-3">Arquivo / Responsável</th>
                    <th className="py-2.5 px-3 text-right">OPs</th>
                    <th className="py-2.5 px-3 text-right">ATX / LC (kg)</th>
                    <th className="py-2.5 px-3 text-right">Fita (m²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataset.loadHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                        Nenhuma carga do Excel do PCP registrada ainda.
                      </td>
                    </tr>
                  ) : (
                    dataset.loadHistory.map((load) => (
                      <tr key={load.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {formatDateBR(load.fileDate)}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-900 truncate max-w-[220px]" title={load.fileName}>
                            {load.fileName}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {load.loadedBy} · {new Date(load.loadedAt).toLocaleString('pt-BR')}
                          </p>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {load.summary.opsCast1} / {load.summary.opsCast2} / {load.summary.opsFita}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatPcpKg(load.summary.totalKgATX, 0)} / {formatPcpKg(load.summary.totalKgLC, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                          {formatPcpM2(load.summary.totalM2Fita, 0)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Detalhe dos Lançamentos Vinculados à OP */}
      {selectedOpDetail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          onClick={() => setSelectedOpDetail(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-black text-[#003E58]">
                    OP {selectedOpDetail.order.op}
                  </h3>
                  <span className="text-xs font-semibold text-slate-600">
                    · {selectedOpDetail.order.machine} ·{' '}
                    {formatMaterialWithThickness(
                      selectedOpDetail.order.extrusionType || 'OUTRO',
                      selectedOpDetail.resolvedThickness
                    )}
                  </span>
                  {selectedOpDetail.isCompleted && (
                    <span className="text-[11px] font-bold text-emerald-700 uppercase">
                      · Concluída
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700 truncate" title={selectedOpDetail.order.description}>
                  {selectedOpDetail.order.description}
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  Cód. {selectedOpDetail.order.productCode || '—'}
                  {selectedOpDetail.order.scheduledDate
                    ? ` · Data Prog.: ${formatDateBR(selectedOpDetail.order.scheduledDate)}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOpDetail(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
                aria-label="Fechar detalhes da OP"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 px-5 py-3.5 border-b border-slate-200 bg-white">
              <div className="border border-slate-200 rounded-lg px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Programado (Líq.)
                </p>
                <p className="text-base font-black font-mono tabular-nums text-slate-900">
                  {formatPcpKg(selectedOpDetail.programmedQty, 0)}
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2 bg-sky-50/40">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Já Produzido ({selectedOpDetail.linkedEntries.length}{' '}
                  {selectedOpDetail.linkedEntries.length === 1 ? 'apont.' : 'aponts.'})
                </p>
                <p className="text-base font-black font-mono tabular-nums text-[#003E58]">
                  {formatPcpKg(selectedOpDetail.alreadyProducedQty, 0)}
                </p>
                <p className="text-[11px] font-mono text-slate-600">
                  {formatPcpNumber(
                    selectedOpDetail.alreadyProducedVolumes,
                    Number.isInteger(selectedOpDetail.alreadyProducedVolumes) ? 0 : 1
                  )}{' '}
                  volumes / pallets
                </p>
              </div>
              <div className="border border-slate-200 rounded-lg px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                  Saldo a Produzir
                </p>
                <p
                  className={`text-base font-black font-mono tabular-nums ${
                    selectedOpDetail.isCompleted ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {formatPcpKg(selectedOpDetail.remainingQty, 0)}
                </p>
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-4">Data</th>
                    <th className="py-2.5 px-3">Turno</th>
                    <th className="py-2.5 px-3">Operador</th>
                    <th className="py-2.5 px-3">Material / Esp.</th>
                    <th className="py-2.5 px-3 text-right">Kg Líquido</th>
                    <th className="py-2.5 px-3 text-right">Volumes</th>
                    <th className="py-2.5 px-4">Vínculo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedOpDetail.linkedEntries.map((item, idx) => (
                    <tr key={`${item.entryId}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono whitespace-nowrap text-slate-800">
                        {formatDateBR(item.date)}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">{item.shift}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{item.operator}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {formatMaterialWithThickness(item.materialType, item.thickness) || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatPcpKg(item.allocatedKg, 0)}
                        {item.isSplitAllocation && (
                          <span className="block text-[10px] font-normal text-slate-500">
                            parcela de {formatPcpKg(item.entryTotalNetKg, 0)}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatPcpNumber(
                          item.allocatedVolumes,
                          Number.isInteger(item.allocatedVolumes) ? 0 : 1
                        )}{' '}
                        vol
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-600 whitespace-nowrap">
                        {item.matchType === 'op_match'
                          ? `Nº OP (${item.explicitOpRef})`
                          : 'FIFO · Máq + Mat + Esp'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
              <span>Somatório automático de peso líquido dos apontamentos da extrusão.</span>
              <button
                type="button"
                onClick={() => setSelectedOpDetail(null)}
                className="px-3.5 py-1.5 rounded-lg bg-[#003E58] hover:bg-[#002a3d] text-white text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Preview Modal */}
      <PcpExcelUploadModal
        open={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onConfirmImport={handleConfirmExcelImport}
      />

      {/* Requisition Modal */}
      <PcpRequisitionModal
        open={requisitionModal.open}
        mode={requisitionModal.mode}
        existingRequisition={requisitionModal.record}
        computation={computation}
        existingHistory={dataset.requisitionHistory}
        defaultRequester={currentUserName}
        sourceFileName={dataset.activeFileName}
        sourceFileDate={dataset.activeFileDate}
        jumboAvgM2={dataset.capacities.jumboAvgM2}
        systemName={systemName}
        systemLogo={systemLogo}
        onClose={() => setRequisitionModal({ open: false, mode: 'generate', record: null })}
        onSaveRequisition={handleSaveRequisition}
      />
    </div>
  );
};
