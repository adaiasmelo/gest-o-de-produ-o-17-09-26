import React, { useMemo, useState } from 'react';
import {
  Pencil,
  Trash2,
  Save,
  X,
  ArrowDownToLine,
  ArrowUpFromLine,
  Recycle,
  SlidersHorizontal,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import {
  StockMaterial,
  StockMaterialLot,
  StockMovementEntry,
  StockEntryType,
} from '../../types/stockManagement';
import { MaterialLotSelector } from './MaterialLotSelector';
import {
  formatDateBR,
  formatKg,
  formatStockQty,
  getLocalIsoDate,
  isKgUnit,
  normalizeUnit,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockEntriesSectionProps {
  materials: StockMaterial[];
  entries: StockMovementEntry[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  currentUserName: string;
  onSaveEntry: (entry: StockMovementEntry, isNew: boolean, syncLotToCatalog: boolean) => void;
  onDeleteEntry: (entry: StockMovementEntry) => void;
}

const ENTRY_TYPE_META: Record<
  StockEntryType,
  { label: string; shortLabel: string; badgeClass: string; icon: React.ReactNode }
> = {
  entrada_externa: {
    label: 'Entrada (Abastecimento / Retorno Galpão)',
    shortLabel: 'Entrada (+)',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: <ArrowDownToLine size={13} />,
  },
  saida_estoque: {
    label: 'Saída (Transf. Fábrica → Galpão / Retirada)',
    shortLabel: 'Saída (−)',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    icon: <ArrowUpFromLine size={13} />,
  },
  retorno_erema: {
    label: 'Retorno EREMA (Manual / Complemento)',
    shortLabel: 'Retorno EREMA',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    icon: <Recycle size={13} />,
  },
  ajuste_autorizado: {
    label: 'Ajuste Autorizado (Positivo ou Negativo)',
    shortLabel: 'Ajuste Autorizado',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <SlidersHorizontal size={13} />,
  },
};

export const StockEntriesSection: React.FC<StockEntriesSectionProps> = ({
  materials,
  entries,
  canCreate,
  canEdit,
  canDelete,
  currentUserName,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const initialToday = getLocalIsoDate(0) < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : getLocalIsoDate(0);
  const [dateFrom, setDateFrom] = useState(STOCK_GLOBAL_CUTOFF_DATE);
  const [dateTo, setDateTo] = useState(initialToday);
  const [materialFilter, setMaterialFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | StockEntryType>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<StockMovementEntry | null>(null);
  const [formDate, setFormDate] = useState(initialToday);
  const [formType, setFormType] = useState<StockEntryType>('entrada_externa');
  const [formMaterialId, setFormMaterialId] = useState('');
  const [formLotId, setFormLotId] = useState('');
  const [formLotNumber, setFormLotNumber] = useState('');
  const [formQuantity, setFormQuantity] = useState('');
  const [formSupplier, setFormSupplier] = useState('');
  const [formDocNF, setFormDocNF] = useState('');
  const [formResponsible, setFormResponsible] = useState(currentUserName);
  const [formReason, setFormReason] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [syncLotToCatalog, setSyncLotToCatalog] = useState(true);
  const [formError, setFormError] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<StockMovementEntry | null>(null);

  const filteredEntries = useMemo(() => {
    return [...entries]
      .filter((e) => {
        if (e.date < STOCK_GLOBAL_CUTOFF_DATE) return false;
        if (dateFrom && e.date < dateFrom) return false;
        if (dateTo && e.date > dateTo) return false;
        if (materialFilter !== 'ALL' && e.materialId !== materialFilter) return false;
        if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [entries, dateFrom, dateTo, materialFilter, typeFilter]);

  const totals = useMemo(() => {
    let ext = 0;
    let exits = 0;
    let ret = 0;
    let adj = 0;
    filteredEntries.forEach((e) => {
      const liveMat = materials.find((m) => m.id === e.materialId);
      const unit = liveMat?.unit || e.unitSnapshot || 'kg';
      if (!isKgUnit(unit)) return;
      if (e.type === 'entrada_externa') ext += e.quantityKg;
      else if (e.type === 'saida_estoque') exits += Math.abs(e.quantityKg);
      else if (e.type === 'retorno_erema') ret += e.quantityKg;
      else if (e.type === 'ajuste_autorizado') adj += e.quantityKg;
    });
    return { ext, exits, ret, adj };
  }, [filteredEntries, materials]);

  const selectedFormMaterial = useMemo(
    () => materials.find((m) => m.id === formMaterialId) || null,
    [materials, formMaterialId]
  );
  const selectedFormUnit = normalizeUnit(selectedFormMaterial?.unit);

  const openNewModal = (presetType: StockEntryType = 'entrada_externa') => {
    const firstActive = materials.find((m) => m.active && m.isFavorite) || materials.find((m) => m.active);
    setEditingEntry(null);
    setFormDate(initialToday);
    setFormType(presetType);
    setFormMaterialId(firstActive?.id || '');
    setFormLotId('');
    setFormLotNumber('');
    setFormQuantity('');
    setFormSupplier(
      presetType === 'retorno_erema'
        ? 'EREMA (Reciclagem Interna)'
        : presetType === 'saida_estoque'
          ? 'Transferência Fábrica → Galpão'
          : ''
    );
    setFormDocNF('');
    setFormResponsible(currentUserName);
    setFormReason(presetType === 'saida_estoque' ? 'Transferência Fábrica → Galpão' : '');
    setFormNotes('');
    setSyncLotToCatalog(presetType === 'entrada_externa');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (entry: StockMovementEntry) => {
    setEditingEntry(entry);
    setFormDate(entry.date);
    setFormType(entry.type);
    setFormMaterialId(entry.materialId);
    setFormLotId(entry.lotId || '');
    setFormLotNumber(entry.lotNumberSnapshot || '');
    setFormQuantity(String(entry.quantityKg));
    setFormSupplier(entry.supplierOrOrigin || '');
    setFormDocNF(entry.documentNF || '');
    setFormResponsible(entry.responsible || currentUserName);
    setFormReason(entry.reason || '');
    setFormNotes(entry.notes || '');
    setSyncLotToCatalog(false);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSelectMaterial = (mat: StockMaterial) => {
    setFormMaterialId(mat.id);
    const activeLot = (mat.lots || []).find((l) => l.status === 'em_uso' || l.status === 'ativo');
    if (activeLot) {
      setFormLotId(activeLot.id);
      setFormLotNumber(activeLot.lotNumber);
      if (!formSupplier && activeLot.supplier) setFormSupplier(activeLot.supplier);
    } else {
      setFormLotId('');
      setFormLotNumber('');
    }
  };

  const handleSelectLot = (lot: StockMaterialLot | null, manualNum: string) => {
    setFormLotId(lot?.id || '');
    setFormLotNumber(manualNum);
    if (lot?.supplier && !formSupplier) {
      setFormSupplier(lot.supplier);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mat = materials.find((m) => m.id === formMaterialId);
    if (!mat) {
      setFormError('Selecione um material cadastrado.');
      return;
    }
    const qty = Number(String(formQuantity).replace(',', '.'));
    if (!Number.isFinite(qty) || qty === 0) {
      setFormError('Informe uma quantidade válida (diferente de zero).');
      return;
    }
    if (formType !== 'ajuste_autorizado' && qty < 0) {
      setFormError('Informe um valor positivo (o sistema aplica + nas entradas e − automaticamente nas saídas).');
      return;
    }
    if (formType === 'saida_estoque' && !formReason.trim()) {
      setFormError('Destino / Motivo obrigatório para Saída de Estoque (ex.: Transferência Fábrica → Galpão).');
      return;
    }
    if (formType === 'ajuste_autorizado' && !formReason.trim()) {
      setFormError('Motivo obrigatório para Ajuste Autorizado.');
      return;
    }

    const now = new Date().toISOString();
    const payload: StockMovementEntry = editingEntry
      ? {
          ...editingEntry,
          date: formDate,
          type: formType,
          materialId: mat.id,
          materialCodeSnapshot: mat.code || '',
          materialNameSnapshot: mat.name,
          materialCategorySnapshot: mat.category,
          unitSnapshot: mat.unit || 'kg',
          lotId: formLotId || undefined,
          lotNumberSnapshot: formLotNumber.trim() || undefined,
          quantityKg: Number(qty.toFixed(2)),
          supplierOrOrigin: formSupplier.trim(),
          documentNF: formDocNF.trim().toUpperCase() || undefined,
          responsible: formResponsible.trim() || currentUserName,
          reason: formReason.trim() || undefined,
          notes: formNotes.trim() || undefined,
          updatedAt: now,
          updatedBy: currentUserName,
        }
      : {
          id: `stkent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: formDate,
          type: formType,
          materialId: mat.id,
          materialCodeSnapshot: mat.code || '',
          materialNameSnapshot: mat.name,
          materialCategorySnapshot: mat.category,
          unitSnapshot: mat.unit || 'kg',
          lotId: formLotId || undefined,
          lotNumberSnapshot: formLotNumber.trim() || undefined,
          quantityKg: Number(qty.toFixed(2)),
          supplierOrOrigin: formSupplier.trim(),
          documentNF: formDocNF.trim().toUpperCase() || undefined,
          responsible: formResponsible.trim() || currentUserName,
          reason: formReason.trim() || undefined,
          notes: formNotes.trim() || undefined,
          createdAt: now,
          createdBy: currentUserName,
        };

    onSaveEntry(
      payload,
      !editingEntry,
      formType !== 'saida_estoque' && syncLotToCatalog && !!formLotNumber.trim() && !formLotId
    );
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho & Botões Rápidos */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900">
                Entradas &amp; Saídas de Estoque, Retornos EREMA &amp; Ajustes
              </h2>
              <StockInfoTooltip
                title="Movimentações de Estoque (Entradas & Saídas)"
                description="Histórico completo e auditado de entradas na fábrica (abastecimento novo ou retorno do galpão), saídas (transferência fábrica → galpão ou retiradas), retornos EREMA e ajustes autorizados."
                calculation="Teórico do fechamento = Saldo Inicial + Entradas − Saídas + Retorno EREMA ± Ajustes − Consumo Produção."
                source="Notas fiscais, transferências fábrica ↔ galpão e auditoria interna."
                interpretation="Entradas somam (+) no saldo e no teórico; Saídas subtraem (−) do saldo e do teórico."
                align="left"
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Registre entradas (abastecimento novo / retorno do galpão), saídas (transferência fábrica → galpão / retiradas), retornos EREMA e ajustes com trilha de auditoria.
            </p>
          </div>
          {canCreate && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openNewModal('entrada_externa')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-xs cursor-pointer transition-all"
              >
                <ArrowDownToLine size={15} />
                <span>ENTRADA</span>
              </button>
              <button
                type="button"
                onClick={() => openNewModal('saida_estoque')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shadow-xs cursor-pointer transition-all"
              >
                <ArrowUpFromLine size={15} />
                <span>SAÍDA</span>
              </button>
              <button
                type="button"
                onClick={() => openNewModal('retorno_erema')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
              >
                <Recycle size={15} />
                <span>Retorno EREMA</span>
              </button>
              <button
                type="button"
                onClick={() => openNewModal('ajuste_autorizado')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
              >
                <SlidersHorizontal size={15} />
                <span>Ajuste Autorizado</span>
              </button>
            </div>
          )}
        </div>

        {/* Resumo do período filtrado */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                Entradas (Período)
              </span>
              <StockInfoTooltip
                title="Entradas de Estoque (Período)"
                description="Total em kg de abastecimentos novos e retornos do galpão registrados no período filtrado."
                calculation="Soma das quantidades em kg dos lançamentos de Entrada (+)."
                source="Notas fiscais, recebimentos e retornos do galpão."
                interpretation="Soma no saldo e no teórico do fechamento."
                align="right"
              />
            </div>
            <span className="text-lg font-mono tabular-nums font-black text-emerald-900 mt-0.5 block">
              +{formatKg(totals.ext)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 block">
                Saídas / Galpão (Período)
              </span>
              <StockInfoTooltip
                title="Saídas / Transferências para o Galpão"
                description="Total em kg de materiais transferidos da fábrica para o galpão ou retirados do estoque no período filtrado."
                calculation="Soma das quantidades em kg dos lançamentos de Saída (−)."
                source="Transferências fábrica → galpão e retiradas registradas."
                interpretation="Subtrai do saldo e do teórico do fechamento (inicial + entradas − saídas − consumo)."
                align="right"
              />
            </div>
            <span className="text-lg font-mono tabular-nums font-black text-rose-800 mt-0.5 block">
              −{formatKg(totals.exits)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-cyan-50/70 border border-cyan-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-800 block">
                Retornos EREMA Manuais
              </span>
              <StockInfoTooltip
                title="Retornos EREMA Manuais"
                description="Entradas manuais de resina recuperada na EREMA inseridas como suprimento utilizável."
                calculation="Soma dos registros de retorno manual com fornecedor EREMA."
                source="Apontamentos avulsos de granulados reciclados."
                interpretation="Soma-se ao estoque utilizável para reabastecimento das extrusoras."
                align="right"
              />
            </div>
            <span className="text-lg font-mono tabular-nums font-black text-cyan-950 mt-0.5 block">
              {formatKg(totals.ret)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
                Saldo de Ajustes Autorizados
              </span>
              <StockInfoTooltip
                title="Saldo de Ajustes Autorizados"
                description="Lançamentos de acerto físico autorizados por liderança para correção de desvios pontuais."
                calculation="Soma algébrica de ajustes positivos (+) e negativos (-)."
                source="Inventários rotativos e auditorias de almoxarifado."
                interpretation="Valores altos indicam necessidade de revisão nos apontamentos de máquina ou contagens anteriores."
                align="right"
              />
            </div>
            <span className="text-lg font-mono tabular-nums font-black text-amber-950 mt-0.5 block">
              {totals.adj >= 0 ? '+' : ''}
              {formatKg(totals.adj)}
            </span>
          </div>
        </div>

        {/* Filtros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data inicial</label>
            <input
              type="date"
              min={STOCK_GLOBAL_CUTOFF_DATE}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Data final</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Material</label>
            <select
              value={materialFilter}
              onChange={(e) => setMaterialFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
            >
              <option value="ALL">Todos os materiais</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.code ? `(${m.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center gap-1">
              <Filter size={11} /> Tipo de lançamento
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
            >
              <option value="ALL">Todos os tipos</option>
              <option value="entrada_externa">Entrada (+)</option>
              <option value="saida_estoque">Saída / Transf. Galpão (−)</option>
              <option value="retorno_erema">Retorno EREMA</option>
              <option value="ajuste_autorizado">Ajuste Autorizado</option>
            </select>
          </div>
        </div>
      </div>

      {/* Lista de Entradas */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px] text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Data</th>
                <th className="py-3 px-4">Tipo</th>
                <th className="py-3 px-4">Material (Vínculo Histórico)</th>
                <th className="py-3 px-3">Lote</th>
                <th className="py-3 px-4 text-right">Qtd.</th>
                <th className="py-3 px-4">Origem / Destino / Doc</th>
                <th className="py-3 px-4">Responsável / Motivo / Obs.</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Nenhuma entrada, saída ou ajuste registrado no período selecionado.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const meta = ENTRY_TYPE_META[entry.type];
                  const liveMat = materials.find((m) => m.id === entry.materialId);
                  const isSaida = entry.type === 'saida_estoque';
                  const isNegativeDisplay = isSaida || entry.quantityKg < 0;
                  const absQty = Math.abs(entry.quantityKg);
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {formatDateBR(entry.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${meta.badgeClass}`}
                        >
                          {meta.icon}
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">
                          {liveMat?.name || entry.materialNameSnapshot}
                          {liveMat && !liveMat.active && (
                            <span className="ml-1.5 text-[10px] font-semibold text-slate-400">(inativo)</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {entry.materialCodeSnapshot || liveMat?.code || 'Sem código'} · {entry.materialCategorySnapshot}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                        {entry.lotNumberSnapshot || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-black whitespace-nowrap">
                        <span className={isNegativeDisplay ? 'text-rose-600' : 'text-emerald-700'}>
                          {isNegativeDisplay ? '−' : '+'}
                          {formatStockQty(absQty, liveMat?.unit || entry.unitSnapshot)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className={`font-semibold ${isSaida ? 'text-rose-800' : 'text-slate-800'}`}>
                          {entry.supplierOrOrigin || entry.reason || '—'}
                        </div>
                        {entry.documentNF && (
                          <div className="text-[11px] font-mono text-slate-500">Doc/NF: {entry.documentNF}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-700">{entry.responsible}</div>
                        {entry.reason && (
                          <div
                            className={`text-[11px] font-medium ${
                              isSaida ? 'text-rose-700' : 'text-amber-800'
                            }`}
                          >
                            {isSaida ? 'Destino/Motivo:' : 'Motivo:'} {entry.reason}
                          </div>
                        )}
                        {entry.notes && (
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">{entry.notes}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditModal(entry)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                            title="Editar lançamento"
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(entry)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer ml-1"
                            title="Excluir lançamento"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL DE LANÇAMENTO DE ENTRADA / AJUSTE */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
            <div
              className={`px-5 py-4 text-white flex items-center justify-between ${
                formType === 'saida_estoque'
                  ? 'bg-rose-700'
                  : formType === 'entrada_externa'
                    ? 'bg-emerald-700'
                    : 'bg-[#003E58]'
              }`}
            >
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">
                  {editingEntry
                    ? 'Editar Movimentação de Estoque'
                    : formType === 'saida_estoque'
                      ? 'Nova SAÍDA de Estoque (Transf. Galpão / Retirada)'
                      : formType === 'entrada_externa'
                        ? 'Nova ENTRADA de Estoque (Abastecimento / Retorno Galpão)'
                        : 'Novo Lançamento de Estoque'}
                </h3>
                <p className="text-[11px] text-white/90 mt-0.5">
                  {formType === 'saida_estoque'
                    ? 'Subtrai do saldo e do teórico do fechamento (transferência fábrica → galpão ou retirada).'
                    : 'Ao selecionar o material cadastrado, código, tipo, unidade e lotes vinculados são carregados automaticamente.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {formError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Tipo de Movimento *
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => {
                      const next = e.target.value as StockEntryType;
                      setFormType(next);
                      if (next === 'saida_estoque') {
                        setSyncLotToCatalog(false);
                        if (!formReason) setFormReason('Transferência Fábrica → Galpão');
                        if (!formSupplier) setFormSupplier('Transferência Fábrica → Galpão');
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 outline-none focus:border-[#005A7D]"
                  >
                    <option value="entrada_externa">Entrada (+) — Abastecimento / Retorno Galpão</option>
                    <option value="saida_estoque">Saída (−) — Transf. Fábrica → Galpão / Retirada</option>
                    <option value="retorno_erema">Retorno EREMA (Complemento Manual)</option>
                    <option value="ajuste_autorizado">Ajuste Autorizado (Motivo Obrigatório)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    min={STOCK_GLOBAL_CUTOFF_DATE}
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#005A7D]"
                  />
                </div>
              </div>

              {/* Seletor pesquisável com carregamento automático de código, categoria, unidade e lotes */}
              <MaterialLotSelector
                materials={materials}
                selectedMaterialId={formMaterialId}
                selectedLotId={formLotId}
                manualLotNumber={formLotNumber}
                onSelectMaterial={handleSelectMaterial}
                onSelectLot={handleSelectLot}
              />

              {!editingEntry && formType !== 'saida_estoque' && formLotNumber.trim() && !formLotId && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#005A7D] bg-[#005A7D]/5 border border-[#005A7D]/20 rounded-xl px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncLotToCatalog}
                    onChange={(e) => setSyncLotToCatalog(e.target.checked)}
                    className="rounded border-slate-300 text-[#005A7D]"
                  />
                  <span>
                    Cadastrar automaticamente o lote <strong className="font-mono">{formLotNumber.trim()}</strong> no cadastro deste material
                  </span>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Quantidade ({selectedFormUnit}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={formType === 'ajuste_autorizado' ? undefined : '0'}
                    step={isKgUnit(selectedFormUnit) ? '0.01' : '1'}
                    inputMode={isKgUnit(selectedFormUnit) ? 'decimal' : 'numeric'}
                    value={formQuantity}
                    onChange={(e) => setFormQuantity(e.target.value)}
                    placeholder={
                      formType === 'ajuste_autorizado'
                        ? 'Ex: +150 ou -80'
                        : isKgUnit(selectedFormUnit)
                          ? 'Ex: 38469,7'
                          : 'Ex: 777'
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-black text-slate-900 outline-none focus:border-[#005A7D]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    {formType === 'saida_estoque' ? 'Destino / Local' : 'Origem / Fornecedor'}
                  </label>
                  <input
                    type="text"
                    value={formSupplier}
                    onChange={(e) => setFormSupplier(e.target.value)}
                    placeholder={
                      formType === 'saida_estoque'
                        ? 'Ex: Galpão, Expedição...'
                        : 'Ex: Braskem, Retorno do Galpão...'
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-800 outline-none focus:border-[#005A7D]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Documento / NF / Romaneio
                  </label>
                  <input
                    type="text"
                    value={formDocNF}
                    onChange={(e) => setFormDocNF(e.target.value)}
                    placeholder="Ex: NF 12458 ou ROM-01"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 outline-none focus:border-[#005A7D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Responsável *
                  </label>
                  <input
                    type="text"
                    required
                    value={formResponsible}
                    onChange={(e) => setFormResponsible(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    {formType === 'saida_estoque'
                      ? 'Destino / Motivo * (Obrigatório)'
                      : `Motivo ${formType === 'ajuste_autorizado' ? '* (Obrigatório)' : '(opcional)'}`}
                  </label>
                  <input
                    type="text"
                    required={formType === 'ajuste_autorizado' || formType === 'saida_estoque'}
                    value={formReason}
                    onChange={(e) => setFormReason(e.target.value)}
                    placeholder={
                      formType === 'saida_estoque'
                        ? 'Ex: Transferência Fábrica → Galpão, Retirada...'
                        : formType === 'ajuste_autorizado'
                          ? 'Justifique o ajuste autorizado...'
                          : 'Motivo ou referência adicional'
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-800 outline-none focus:border-[#005A7D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Detalhes de pesagem, conferência de NF, observações gerais..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 outline-none focus:border-[#005A7D] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Save size={14} />
                  <span>{editingEntry ? 'Salvar Alterações' : 'Gravar Lançamento'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmação de Exclusão */}
      {confirmDelete && (
        <div className="fixed inset-0 z-[130] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">Excluir Lançamento de Estoque?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Esta ação removerá apenas este lançamento da aba Gestão de Estoque (
                  <strong>{confirmDelete.materialNameSnapshot}</strong> ·{' '}
                  <strong>{formatStockQty(confirmDelete.quantityKg, confirmDelete.unitSnapshot)}</strong> em{' '}
                  <strong>{formatDateBR(confirmDelete.date)}</strong>) e ficará registrada na auditoria.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEntry(confirmDelete);
                  setConfirmDelete(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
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
