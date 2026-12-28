import React, { useMemo, useState } from 'react';
import {
  Truck,
  Plus,
  Trash2,
  Save,
  X,
  Filter,
  Search,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import { ProductionEntry } from '../../types';
import {
  StockMaterial,
  StockMovementEntry,
  StockConsumptionComplement,
} from '../../types/stockManagement';
import { MaterialLotSelector } from './MaterialLotSelector';
import {
  formatDateBR,
  formatKg,
  getLocalIsoDate,
  buildIntegratedConsumption,
  isEremaMachine,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockReplenishmentSectionProps {
  materials: StockMaterial[];
  entries: StockMovementEntry[];
  productionData: ProductionEntry[];
  consumptionComplements: StockConsumptionComplement[];
  canEdit: boolean;
  currentUserName: string;
  onSaveReplenishment: (entry: StockMovementEntry, syncLotToCatalog: boolean) => void;
  onDeleteReplenishment: (entry: StockMovementEntry) => void;
}

export const StockReplenishmentSection: React.FC<StockReplenishmentSectionProps> = ({
  materials,
  entries,
  productionData,
  consumptionComplements,
  canEdit,
  currentUserName,
  onSaveReplenishment,
  onDeleteReplenishment,
}) => {
  // Data de referência para consulta de saldo (o saldo aplica-se exclusivamente para a frente, nunca para trás)
  const [balanceDate, setBalanceDate] = useState<string>(getLocalIsoDate(0));
  const [searchMaterial, setSearchMaterial] = useState('');

  // Formulário de novo abastecimento
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formDate, setFormDate] = useState<string>(getLocalIsoDate(0));
  const [formMaterialId, setFormMaterialId] = useState<string>('');
  const [formLotNumber, setFormLotNumber] = useState<string>('');
  const [formQuantity, setFormQuantity] = useState<string>('');
  const [formSupplier, setFormSupplier] = useState<string>('');
  const [formDocNF, setFormDocNF] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formResponsible, setFormResponsible] = useState<string>(currentUserName);
  const [formError, setFormError] = useState<string>('');
  const [syncLotToCatalog, setSyncLotToCatalog] = useState(true);

  // Histórico e filtros
  const [historySearch, setHistorySearch] = useState('');
  const [historyDateFrom, setHistoryDateFrom] = useState('');
  const [historyDateTo, setHistoryDateTo] = useState('');
  const [deleteConfirmEntry, setDeleteConfirmEntry] = useState<StockMovementEntry | null>(null);

  const targetDay = (balanceDate || '').slice(0, 10);

  // Filtra apenas abastecimentos (entradas externas) ocorridas a partir do corte cronológico
  const replenishmentEntries = useMemo(() => {
    return (entries || []).filter(
      (e) => e.type === 'entrada_externa' && (e.date || '').slice(0, 10) >= STOCK_GLOBAL_CUTOFF_DATE
    );
  }, [entries]);

  // Consumo integrado das máquinas estritamente a partir da data de corte 26/12/2026 até a data consultada
  const { lines: integratedConsumptionLines } = useMemo(() => {
    return buildIntegratedConsumption(
      productionData,
      materials,
      consumptionComplements,
      STOCK_GLOBAL_CUTOFF_DATE,
      targetDay
    );
  }, [productionData, materials, consumptionComplements, targetDay]);

  // EREMA produzido estritamente com data >= 26/12/2026 e <= balanceDate
  const eremaProducedByDate = useMemo(() => {
    let sum = 0;
    (productionData || []).forEach((p) => {
      const pDay = (p.date || '').slice(0, 10);
      if (
        pDay &&
        pDay >= STOCK_GLOBAL_CUTOFF_DATE &&
        pDay <= targetDay &&
        isEremaMachine(p.machine)
      ) {
        if (!p.isNoWorkDay && !p.isStandaloneDowntime && !p.isMaintenanceEntry) {
          sum += Math.max(0, Number(p.netWeight) || 0);
        }
      }
    });
    return sum;
  }, [productionData, targetDay]);

  // Mapeamento de saldos resultantes por material até a data selecionada
  const materialBalanceSummaries = useMemo(() => {
    // Se a data consultada for anterior ao corte 26/12/2026, retorna saldo zerado (histórico zerado)
    if (targetDay < STOCK_GLOBAL_CUTOFF_DATE) {
      return [];
    }

    // Materiais que possuem abastecimento OU são Reciclado EREMA
    return materials
      .map((mat) => {
        // 1. Abastecimentos com data <= balanceDate (nunca retroage)
        const matEntries = replenishmentEntries.filter(
          (e) => e.materialId === mat.id && (e.date || '').slice(0, 10) <= targetDay
        );
        const totalReplenishedKg = matEntries.reduce(
          (s, e) => s + (Number(e.quantityKg) || 0),
          0
        );

        const isRecycledErema =
          mat.systemRole === 'reciclado_erema' ||
          (mat.code || '').trim() === '20.40.10.41.0003' ||
          mat.name.toUpperCase().includes('RECICLADO MANAUS');

        if (totalReplenishedKg === 0 && !isRecycledErema) {
          return {
            material: mat,
            hasMovement: false,
            totalReplenishedKg: 0,
            eremaProducedKg: 0,
            consumedKg: 0,
            resultingBalanceKg: 0,
            earliestDate: null,
            latestDate: null,
            entriesCount: 0,
            isRecycledErema: false,
          };
        }

        // 2. Consumo descontado a partir da primeira data de abastecimento daquele material até balanceDate
        let consumedKg = 0;
        let earliestDate: string | null = null;
        let latestDate: string | null = null;

        if (matEntries.length > 0) {
          earliestDate = matEntries.reduce(
            (min, e) => ((e.date || '').slice(0, 10) < min ? (e.date || '').slice(0, 10) : min),
            (matEntries[0].date || '').slice(0, 10)
          );
          latestDate = matEntries.reduce(
            (max, e) => ((e.date || '').slice(0, 10) > max ? (e.date || '').slice(0, 10) : max),
            (matEntries[0].date || '').slice(0, 10)
          );
          // Soma apenas o consumo de datas >= earliestDate e <= targetDay
          consumedKg = integratedConsumptionLines
            .filter((c) => {
              const cDay = (c.date || '').slice(0, 10);
              return c.materialId === mat.id && cDay >= earliestDate! && cDay <= targetDay;
            })
            .reduce((s, c) => s + c.quantityKg, 0);
        } else if (isRecycledErema) {
          // Consumo de reciclado nas extrusoras a partir do corte 26/12/2026 até a data consultada
          consumedKg = integratedConsumptionLines
            .filter((c) => {
              const cDay = (c.date || '').slice(0, 10);
              return c.materialId === mat.id && cDay >= STOCK_GLOBAL_CUTOFF_DATE && cDay <= targetDay;
            })
            .reduce((s, c) => s + c.quantityKg, 0);
        }

        let resultingBalanceKg = 0;
        if (isRecycledErema) {
          // Saldo Reciclado = Produzido EREMA (>= 26/12) + Abastecido externo - Consumo nas máquinas
          resultingBalanceKg = Number(
            (eremaProducedByDate + totalReplenishedKg - consumedKg).toFixed(2)
          );
        } else {
          // Saldo Teórico = Abastecido - Consumo
          resultingBalanceKg = Number((totalReplenishedKg - consumedKg).toFixed(2));
        }

        return {
          material: mat,
          hasMovement: true,
          totalReplenishedKg,
          eremaProducedKg: isRecycledErema ? eremaProducedByDate : 0,
          consumedKg: Number(consumedKg.toFixed(2)),
          resultingBalanceKg,
          earliestDate: isRecycledErema ? STOCK_GLOBAL_CUTOFF_DATE : earliestDate,
          latestDate,
          entriesCount: matEntries.length,
          isRecycledErema,
        };
      })
      .filter((item) => item.hasMovement);
  }, [
    materials,
    replenishmentEntries,
    balanceDate,
    integratedConsumptionLines,
    eremaProducedByDate,
  ]);

  // Lista de materiais com filtro de busca
  const filteredMaterialBalances = useMemo(() => {
    const q = searchMaterial.trim().toLowerCase();
    if (!q) return materialBalanceSummaries;
    return materialBalanceSummaries.filter(
      (item) =>
        item.material.name.toLowerCase().includes(q) ||
        (item.material.code || '').toLowerCase().includes(q) ||
        item.material.category.toLowerCase().includes(q)
    );
  }, [materialBalanceSummaries, searchMaterial]);

  // KPIs agregados
  // Total abastecido de matérias-primas (Buteno, Metaloceno, Hexeno, Vistamaxx, Tubete, Aditivo) = 91.244,0 kg em 26/12
  const totalReplenishedAllKg = useMemo(() => {
    return replenishmentEntries
      .filter((e) => (e.date || '').slice(0, 10) <= targetDay)
      .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
  }, [replenishmentEntries, targetDay]);

  const totalConsumedAllKg = useMemo(() => {
    return materialBalanceSummaries.reduce((s, i) => s + i.consumedKg, 0);
  }, [materialBalanceSummaries]);

  const totalResultingBalanceAllKg = useMemo(() => {
    return materialBalanceSummaries.reduce((s, i) => s + i.resultingBalanceKg, 0);
  }, [materialBalanceSummaries]);

  // Histórico filtrado de registros de abastecimento
  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return [...replenishmentEntries]
      .filter((e) => {
        if (historyDateFrom && e.date < historyDateFrom) return false;
        if (historyDateTo && e.date > historyDateTo) return false;
        if (!q) return true;
        return (
          e.materialNameSnapshot.toLowerCase().includes(q) ||
          e.materialCodeSnapshot.toLowerCase().includes(q) ||
          (e.lotNumberSnapshot || '').toLowerCase().includes(q) ||
          (e.supplierOrOrigin || '').toLowerCase().includes(q) ||
          (e.documentNF || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [replenishmentEntries, historySearch, historyDateFrom, historyDateTo]);

  const handleOpenNewForm = () => {
    setFormDate(balanceDate || getLocalIsoDate(0));
    const firstActive = materials.find((m) => m.active);
    setFormMaterialId(firstActive?.id || '');
    setFormLotNumber('');
    setFormQuantity('');
    setFormSupplier('');
    setFormDocNF('');
    setFormNotes('');
    setFormResponsible(currentUserName);
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formDate) {
      setFormError('Informe a data do abastecimento.');
      return;
    }
    const mat = materials.find((m) => m.id === formMaterialId);
    if (!mat) {
      setFormError('Selecione um material cadastrado.');
      return;
    }
    const qty = Number(formQuantity.replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('Informe uma quantidade válida maior que zero (kg).');
      return;
    }

    const newEntry: StockMovementEntry = {
      id: `abast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: formDate,
      type: 'entrada_externa',
      materialId: mat.id,
      materialCodeSnapshot: mat.code,
      materialNameSnapshot: mat.name,
      materialCategorySnapshot: mat.category,
      unitSnapshot: mat.unit || 'kg',
      lotNumberSnapshot: formLotNumber.trim() || undefined,
      quantityKg: Number(qty.toFixed(2)),
      supplierOrOrigin: formSupplier.trim() || 'Fornecedor Externo',
      documentNF: formDocNF.trim() || undefined,
      responsible: formResponsible.trim() || currentUserName || 'Almoxarifado',
      reason: 'Abastecimento Estoque',
      notes: formNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
      createdBy: currentUserName || 'Sistema',
    };

    onSaveReplenishment(newEntry, syncLotToCatalog);
    setIsFormOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* CABEÇALHO DA SEÇÃO DE ABASTECIMENTO */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-xl bg-[#005A7D]/10 text-[#005A7D] shrink-0 border border-[#005A7D]/20">
            <Truck size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-black text-slate-900 uppercase tracking-wide">
                Abastecimento de Estoque
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Entradas de Matéria-Prima
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Registre os abastecimentos de Buteno, Metaloceno, Hexeno, Vistamaxx, Aditivos, Tubetes
              e demais materiais. O abastecimento aplica-se <strong>somente para frente</strong> a partir da data informada,
              sem alterar saldos ou fechamentos anteriores.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          {/* SELETOR DE DATA DE REFERÊNCIA DO SALDO */}
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 text-xs">
            <Calendar size={14} className="text-[#005A7D]" />
            <span className="font-semibold text-slate-700">Saldo até:</span>
            <input
              type="date"
              value={balanceDate}
              onChange={(e) => setBalanceDate(e.target.value)}
              className="bg-white px-2 py-1 rounded-md border border-slate-300 font-bold text-slate-800 text-xs focus:ring-2 focus:ring-[#005A7D] outline-hidden cursor-pointer"
            />
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={handleOpenNewForm}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#005A7D] hover:bg-[#004763] text-white text-xs font-bold shadow-xs hover:shadow-md transition-all cursor-pointer"
            >
              <Plus size={16} />
              <span>+ Registrar Abastecimento</span>
            </button>
          )}
        </div>
      </div>

      {/* CARDS DE RESUMO KPI (COM TOOLTIPS ⓘ) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CARD 1: TOTAL ABASTECIDO */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-[#005A7D]/40 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Abastecido
            </span>
            <StockInfoTooltip
              title="Total Abastecido Registrado"
              formula="Soma acumulada de matérias-primas abastecidas no período (>= 26/12/2026 e <= data selecionada)."
              source={`Registros de Abastecimento até ${formatDateBR(balanceDate)}`}
              interpretation="Quantidade física bruta de matérias-primas que entraram no estoque. O reciclado produzido na EREMA é apresentado separado."
            />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 tracking-tight">
            {formatKg(totalReplenishedAllKg)}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 flex-wrap">
            <span className="text-emerald-700 font-bold">Matérias-Primas</span>
            {eremaProducedByDate > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 font-bold text-[10px] border border-cyan-200">
                + {formatKg(eremaProducedByDate)} Reciclado EREMA
              </span>
            )}
          </div>
        </div>

        {/* CARD 2: CONSUMO PRODUÇÃO DESCONTADO */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-300 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Consumo Descontado
            </span>
            <StockInfoTooltip
              title="Consumo da Produção Descontado"
              formula="Soma do consumo das máquinas apontado nas receitas a partir da data de abastecimento de cada item (>= 26/12/2026) até a data consultada."
              source={`Apontamentos de Produção e Receitas até ${formatDateBR(balanceDate)}`}
              interpretation="Material efetivamente consumido na extrusão a partir da data em que o abastecimento passou a valer."
            />
          </div>
          <div className="mt-2 text-2xl font-black text-amber-700 tracking-tight">
            {formatKg(totalConsumedAllKg)}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span>Descontado das receitas reais desde 26/12</span>
          </div>
        </div>

        {/* CARD 3: SALDO ATUAL RESULTANTE */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-emerald-300 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Saldo Resultante
            </span>
            <StockInfoTooltip
              title="Saldo Atual Resultante Pós-Consumo"
              formula="Saldo = Total Abastecido (<= data) − Consumo Real da Produção (>= data do abastecimento e <= data) + Produzido EREMA."
              source="Cálculo contínuo fechado de estoque"
              interpretation="Quantidade líquida disponível em estoque para cada matéria-prima abastecida."
            />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-800 tracking-tight">
            {formatKg(totalResultingBalanceAllKg)}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className="font-semibold text-emerald-700">Saldo teórico pós-consumo</span>
          </div>
        </div>

        {/* CARD 4: MATERIAIS COM ABASTECIMENTO */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-blue-300 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Itens Abastecidos
            </span>
            <StockInfoTooltip
              title="Materiais com Abastecimento"
              formula="Contagem de materiais cadastrados que possuem ao menos 1 registro de abastecimento ativo ou retorno EREMA."
              source="Base de cadastro de materiais e abastecimento"
              interpretation={`Mostra quantos dos ${materials.length} itens do cadastro já receberam carga física de estoque no sistema.`}
            />
          </div>
          <div className="mt-2 text-2xl font-black text-[#005A7D] tracking-tight">
            {materialBalanceSummaries.length}{' '}
            <span className="text-xs font-semibold text-slate-500">de {materials.length}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span>6 itens iniciais + novos lançamentos</span>
          </div>
        </div>
      </div>

      {/* FORMULÁRIO MODAL / EXPANSÍVEL: NOVO ABASTECIMENTO */}
      {isFormOpen && (
        <div className="bg-white rounded-2xl p-6 border-2 border-[#005A7D]/30 shadow-lg animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-[#005A7D]/10 text-[#005A7D]">
                <Plus size={18} />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 uppercase">
                  Registrar Novo Abastecimento de Estoque
                </h3>
                <p className="text-xs text-slate-500">
                  Entradas futuras somam ao saldo a partir da data lançada (nunca retroage).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmitForm} className="mt-5 space-y-4">
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0 text-rose-600" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* DATA */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Data do Abastecimento <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden bg-white"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Aplica saldo a partir deste dia em diante.
                </span>
              </div>

              {/* SELEÇÃO DO MATERIAL PESQUISÁVEL NO CADASTRO */}
              <div className="md:col-span-2">
                <MaterialLotSelector
                  materials={materials}
                  selectedMaterialId={formMaterialId}
                  selectedLotId=""
                  manualLotNumber={formLotNumber}
                  onSelectMaterial={(m) => setFormMaterialId(m.id)}
                  onSelectLot={(_lot, lotNumber) => setFormLotNumber(lotNumber)}
                  label={`Material do Cadastro (${materials.length} itens cadastrados) *`}
                  showLotSelector={false}
                />
              </div>

              {/* QUANTIDADE KG */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Quantidade (kg) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  placeholder="Ex: 25.000 ou 63470"
                  value={formQuantity}
                  onChange={(e) => setFormQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>

              {/* LOTE */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Número do Lote (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: LOTE-2026-X1"
                  value={formLotNumber}
                  onChange={(e) => setFormLotNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>

              {/* FORNECEDOR */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Fornecedor / Origem (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Braskem / Dow / ExxonMobil"
                  value={formSupplier}
                  onChange={(e) => setFormSupplier(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>

              {/* DOCUMENTO / NF */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Nota Fiscal / Documento (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: NF-12345"
                  value={formDocNF}
                  onChange={(e) => setFormDocNF(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>

              {/* RESPONSÁVEL */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Responsável
                </label>
                <input
                  type="text"
                  value={formResponsible}
                  onChange={(e) => setFormResponsible(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>

              {/* OBSERVAÇÕES */}
              <div className="lg:col-span-3">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: Abastecimento regular de resina para produção"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncLotToCatalog}
                  onChange={(e) => setSyncLotToCatalog(e.target.checked)}
                  className="rounded text-[#005A7D] focus:ring-[#005A7D]"
                />
                <span>Vincular e atualizar lote no cadastro do material</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004763] text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Save size={15} />
                  <span>Registrar Abastecimento</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* SEÇÃO PRINCIPAL: TABELA DE SALDO RESULTANTE POR MATERIAL */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                Saldo Resultante por Material Abastecido
              </h3>
              <StockInfoTooltip
                title="Saldo Resultante por Matéria-Prima"
                formula="Saldo = Abastecido Acumulado (<= data) − Consumo Real Apontado (>= data abastecimento até data)."
                source={`Posição na data: ${formatDateBR(balanceDate)}`}
                interpretation="Mostra o saldo teórico líquido disponível de cada resina, tubete, aditivo e reciclado após o desconto da produção."
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Posição em <strong>{formatDateBR(balanceDate)}</strong> (descontando o consumo das receitas/apontamentos).
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por código ou descrição..."
              value={searchMaterial}
              onChange={(e) => setSearchMaterial(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
            />
          </div>
        </div>

        {filteredMaterialBalances.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            Nenhum material abastecido encontrado para a data {formatDateBR(balanceDate)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/80 text-[11px] font-bold uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Material / Insumo</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">
                    <span className="inline-flex items-center gap-1">
                      Total Abastecido
                      <StockInfoTooltip
                        title="Total Abastecido do Item"
                        formula="Soma dos abastecimentos com data <= data de referência selecionada."
                        source="Entradas de estoque"
                        interpretation="Volume total que ingressou no estoque deste material."
                      />
                    </span>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <span className="inline-flex items-center gap-1">
                      Consumo Descontado
                      <StockInfoTooltip
                        title="Consumo Descontado do Item"
                        formula="Consumo das máquinas calculado pelas receitas a partir da data do abastecimento até a data de referência."
                        source="Apontamentos de produção e receitas reais"
                        interpretation="Volume consumido na extrusão a partir do abastecimento."
                      />
                    </span>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <span className="inline-flex items-center gap-1">
                      Saldo Resultante (kg)
                      <StockInfoTooltip
                        title="Saldo Resultante Final"
                        formula="Saldo = Total Abastecido − Consumo Descontado."
                        source="Cálculo contínuo de estoque"
                        interpretation="Estoque teórico atual disponível."
                      />
                    </span>
                  </th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMaterialBalances.map((item) => {
                  const isPositive = item.resultingBalanceKg > 0;
                  const isZero = Math.abs(item.resultingBalanceKg) < 0.01;

                  return (
                    <tr
                      key={item.material.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                        {item.material.code || '—'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{item.material.name}</span>
                          {item.isRecycledErema && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800">
                              EREMA
                            </span>
                          )}
                        </div>
                        {item.earliestDate && (
                          <span className="text-[10px] font-normal text-slate-400 block mt-0.5">
                            Abastecido a partir de {formatDateBR(item.earliestDate)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {item.material.category}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {item.isRecycledErema ? (
                          <div>
                            <span className="text-slate-400 font-normal">
                              {item.totalReplenishedKg > 0 ? formatKg(item.totalReplenishedKg) : '0,0 kg'}
                            </span>
                            <span className="text-[10px] text-cyan-800 font-bold block bg-cyan-50 px-1.5 py-0.5 rounded border border-cyan-200 mt-0.5">
                              +{formatKg(item.eremaProducedKg)} Prod. EREMA
                            </span>
                          </div>
                        ) : (
                          formatKg(item.totalReplenishedKg)
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-amber-700 whitespace-nowrap">
                        {item.consumedKg > 0 ? `−${formatKg(item.consumedKg)}` : '0,0 kg'}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-sm whitespace-nowrap">
                        <span
                          className={
                            item.resultingBalanceKg < 0
                              ? 'text-rose-700'
                              : isZero
                                ? 'text-slate-500'
                                : 'text-emerald-800'
                          }
                        >
                          {formatKg(item.resultingBalanceKg)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {item.resultingBalanceKg < 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            <AlertTriangle size={11} /> Negativo
                          </span>
                        ) : isPositive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 size={11} /> Conforme
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                            Zerado
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SEÇÃO SECUNDÁRIA: HISTÓRICO DE ABASTECIMENTOS REGISTRADOS */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                Histórico de Lançamentos de Abastecimento
              </h3>
              <StockInfoTooltip
                title="Histórico de Abastecimentos"
                formula="Lista cronológica de todas as entradas de abastecimento registradas no sistema."
                source="Auditoria e persistência de estoque"
                interpretation="Permite auditar a data de entrada, lote, quantidade e responsável por cada abastecimento."
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Exibindo <strong>{filteredHistory.length}</strong> abastecimento(s) registrado(s).
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-full sm:w-60">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Filtrar histórico..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden"
              />
            </div>

            <input
              type="date"
              placeholder="De"
              value={historyDateFrom}
              onChange={(e) => setHistoryDateFrom(e.target.value)}
              className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 outline-hidden"
            />
            <span className="text-xs text-slate-400">até</span>
            <input
              type="date"
              placeholder="Até"
              value={historyDateTo}
              onChange={(e) => setHistoryDateTo(e.target.value)}
              className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 outline-hidden"
            />
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            Nenhum lançamento de abastecimento encontrado com os filtros atuais.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/80 text-[11px] font-bold uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Material / Insumo</th>
                  <th className="py-3 px-4 text-right">Quantidade (kg)</th>
                  <th className="py-3 px-4">Lote</th>
                  <th className="py-3 px-4">Fornecedor</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Observações</th>
                  {canEdit && <th className="py-3 px-4 text-center">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {formatDateBR(entry.date)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                      {entry.materialCodeSnapshot || '—'}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-800">
                      {entry.materialNameSnapshot}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 whitespace-nowrap">
                      +{formatKg(entry.quantityKg)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {entry.lotNumberSnapshot || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {entry.supplierOrOrigin || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {entry.responsible}
                    </td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs truncate">
                      {entry.notes || entry.reason || '—'}
                    </td>
                    {canEdit && (
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmEntry(entry)}
                          title="Excluir abastecimento"
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      {deleteConfirmEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <div className="p-2.5 rounded-xl bg-rose-100">
                <AlertTriangle size={22} />
              </div>
              <h4 className="text-base font-black text-slate-900">
                Confirmar Exclusão de Abastecimento
              </h4>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Deseja realmente excluir o abastecimento de{' '}
              <strong>{formatKg(deleteConfirmEntry.quantityKg)}</strong> do material{' '}
              <strong>{deleteConfirmEntry.materialNameSnapshot}</strong> com data{' '}
              <strong>{formatDateBR(deleteConfirmEntry.date)}</strong>?
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmEntry(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteReplenishment(deleteConfirmEntry);
                  setDeleteConfirmEntry(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
