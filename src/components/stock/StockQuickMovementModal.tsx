import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Save,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  StockMaterial,
  StockMaterialLot,
  StockMovementEntry,
} from '../../types/stockManagement';
import { MaterialLotSelector } from './MaterialLotSelector';
import {
  formatDateBR,
  formatStockQty,
  getLocalIsoDate,
  isKgUnit,
  normalizeUnit,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';

export type QuickMovementMode = 'entrada' | 'saida';

interface StockQuickMovementModalProps {
  isOpen: boolean;
  mode: QuickMovementMode;
  materials: StockMaterial[];
  currentStockByMaterialId?: Record<string, number>;
  currentUserName: string;
  onClose: () => void;
  onSwitchMode?: (mode: QuickMovementMode) => void;
  onSave: (entry: StockMovementEntry, syncLotToCatalog: boolean) => void;
}

const ENTRADA_ORIGIN_PRESETS = [
  'Abastecimento Novo (Fornecedor)',
  'Retorno do Galpão → Fábrica',
  'Transferência Interna',
];

const SAIDA_DESTINATION_PRESETS = [
  'Transferência Fábrica → Galpão',
  'Retirada / Consumo Avulso',
  'Devolução ao Fornecedor',
  'Expedição / Outra Unidade',
];

export const StockQuickMovementModal: React.FC<StockQuickMovementModalProps> = ({
  isOpen,
  mode,
  materials,
  currentStockByMaterialId,
  currentUserName,
  onClose,
  onSwitchMode,
  onSave,
}) => {
  const defaultToday =
    getLocalIsoDate(0) < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : getLocalIsoDate(0);

  const [formDate, setFormDate] = useState(defaultToday);
  const [formMaterialId, setFormMaterialId] = useState('');
  const [formLotId, setFormLotId] = useState('');
  const [formLotNumber, setFormLotNumber] = useState('');
  const [formQuantity, setFormQuantity] = useState('');
  const [formOriginOrDest, setFormOriginOrDest] = useState('');
  const [formDocNF, setFormDocNF] = useState('');
  const [formResponsible, setFormResponsible] = useState(currentUserName);
  const [formReason, setFormReason] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [syncLotToCatalog, setSyncLotToCatalog] = useState(true);
  const [formError, setFormError] = useState('');

  const isEntrada = mode === 'entrada';

  // Inicializa campos ao abrir ou alternar entre ENTRADA e SAÍDA
  useEffect(() => {
    if (!isOpen) return;
    const firstFav = materials.find((m) => m.active && m.isFavorite) || materials.find((m) => m.active);
    setFormDate(defaultToday);
    setFormMaterialId((prev) => (prev && materials.some((m) => m.id === prev) ? prev : firstFav?.id || ''));
    setFormQuantity('');
    setFormDocNF('');
    setFormResponsible(currentUserName || '');
    setFormNotes('');
    setFormError('');

    if (mode === 'entrada') {
      setFormOriginOrDest('Abastecimento Novo (Fornecedor)');
      setFormReason('');
      setSyncLotToCatalog(true);
    } else {
      setFormOriginOrDest('Transferência Fábrica → Galpão');
      setFormReason('Transferência Fábrica → Galpão');
      setSyncLotToCatalog(false);
    }
  }, [isOpen, mode, defaultToday, currentUserName, materials]);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === formMaterialId) || null,
    [materials, formMaterialId]
  );
  const unit = normalizeUnit(selectedMaterial?.unit);
  const currentBalance =
    selectedMaterial && currentStockByMaterialId
      ? currentStockByMaterialId[selectedMaterial.id] ?? null
      : null;

  const parsedQty = useMemo(() => {
    const n = Number(String(formQuantity).replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [formQuantity]);

  const projectedBalance =
    currentBalance !== null && parsedQty > 0
      ? Number((isEntrada ? currentBalance + parsedQty : currentBalance - parsedQty).toFixed(2))
      : null;

  const handleSelectMaterial = (mat: StockMaterial) => {
    setFormMaterialId(mat.id);
    const activeLot = (mat.lots || []).find((l) => l.status === 'em_uso' || l.status === 'ativo');
    if (activeLot) {
      setFormLotId(activeLot.id);
      setFormLotNumber(activeLot.lotNumber);
    } else {
      setFormLotId('');
      setFormLotNumber('');
    }
  };

  const handleSelectLot = (lot: StockMaterialLot | null, manualNum: string) => {
    setFormLotId(lot?.id || '');
    setFormLotNumber(manualNum);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formDate) {
      setFormError('Informe a data da movimentação.');
      return;
    }
    if (formDate < STOCK_GLOBAL_CUTOFF_DATE) {
      setFormError(
        `A data mínima permitida é ${formatDateBR(STOCK_GLOBAL_CUTOFF_DATE)} (início oficial do controle).`
      );
      return;
    }
    if (!selectedMaterial) {
      setFormError('Selecione um material do cadastro.');
      return;
    }
    const qty = Number(String(formQuantity).replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError(`Informe uma quantidade válida maior que zero (${unit}).`);
      return;
    }
    if (!formResponsible.trim()) {
      setFormError('Informe o responsável pela movimentação.');
      return;
    }
    if (!isEntrada && !formReason.trim()) {
      setFormError('Informe o destino / motivo da saída (ex.: Transferência Fábrica → Galpão).');
      return;
    }

    const now = new Date().toISOString();
    const entry: StockMovementEntry = {
      id: `${isEntrada ? 'stkent' : 'stksai'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: formDate,
      type: isEntrada ? 'entrada_externa' : 'saida_estoque',
      materialId: selectedMaterial.id,
      materialCodeSnapshot: selectedMaterial.code || '',
      materialNameSnapshot: selectedMaterial.name,
      materialCategorySnapshot: selectedMaterial.category,
      unitSnapshot: selectedMaterial.unit || 'kg',
      lotId: formLotId || undefined,
      lotNumberSnapshot: formLotNumber.trim() || undefined,
      quantityKg: Number(qty.toFixed(2)),
      supplierOrOrigin: isEntrada
        ? formOriginOrDest.trim() || 'Abastecimento / Retorno Galpão'
        : formReason.trim(),
      documentNF: formDocNF.trim().toUpperCase() || undefined,
      responsible: formResponsible.trim(),
      reason: isEntrada
        ? formOriginOrDest.trim() || 'Entrada de Estoque'
        : formReason.trim(),
      notes: formNotes.trim() || undefined,
      createdAt: now,
      createdBy: currentUserName || formResponsible.trim(),
    };

    const shouldSyncLot =
      isEntrada && syncLotToCatalog && !!formLotNumber.trim() && !formLotId;
    onSave(entry, shouldSyncLot);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden">
        {/* Header colorido conforme modo ENTRADA / SAÍDA */}
        <div
          className={`px-5 py-4 text-white flex items-center justify-between gap-3 ${
            isEntrada
              ? 'bg-gradient-to-r from-emerald-700 to-emerald-600'
              : 'bg-gradient-to-r from-rose-700 to-rose-600'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-white/15 border border-white/20 shrink-0">
              {isEntrada ? <ArrowDownToLine size={20} /> : <ArrowUpFromLine size={20} />}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider">
                {isEntrada ? 'Registrar ENTRADA de Estoque' : 'Registrar SAÍDA de Estoque'}
              </h3>
              <p className="text-[11px] text-white/90 mt-0.5">
                {isEntrada
                  ? 'Abastecimento novo ou retorno do galpão → SOMA no saldo e no teórico do fechamento (+).'
                  : 'Transferência fábrica → galpão ou retirada → SUBTRAI do saldo e do teórico do fechamento (−).'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onSwitchMode && (
              <div className="hidden sm:inline-flex rounded-lg bg-black/20 p-0.5 text-[10px] font-black uppercase">
                <button
                  type="button"
                  onClick={() => onSwitchMode('entrada')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                    isEntrada ? 'bg-white text-emerald-800' : 'text-white/80 hover:text-white'
                  }`}
                >
                  Entrada
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchMode('saida')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                    !isEntrada ? 'bg-white text-rose-800' : 'text-white/80 hover:text-white'
                  }`}
                >
                  Saída
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              aria-label="Fechar"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {formError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Atalhos rápidos de Origem (Entrada) ou Destino/Motivo (Saída) */}
          <div>
            <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1.5">
              {isEntrada ? 'Origem da Entrada (atalhos rápidos)' : 'Destino / Motivo da Saída *'}
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {(isEntrada ? ENTRADA_ORIGIN_PRESETS : SAIDA_DESTINATION_PRESETS).map((preset) => {
                const active = (isEntrada ? formOriginOrDest : formReason) === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      if (isEntrada) {
                        setFormOriginOrDest(preset);
                      } else {
                        setFormReason(preset);
                        setFormOriginOrDest(preset);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? isEntrada
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-rose-600 border-rose-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            {isEntrada ? (
              <input
                type="text"
                value={formOriginOrDest}
                onChange={(e) => setFormOriginOrDest(e.target.value)}
                placeholder="Ex: Braskem, Retorno do Galpão, Fornecedor..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-emerald-600"
              />
            ) : (
              <input
                type="text"
                required
                value={formReason}
                onChange={(e) => {
                  setFormReason(e.target.value);
                  setFormOriginOrDest(e.target.value);
                }}
                placeholder="Ex: Transferência Fábrica → Galpão, Retirada para expedição..."
                className="w-full px-3 py-2 rounded-xl border border-rose-300 text-xs font-semibold text-slate-900 outline-none focus:border-rose-600"
              />
            )}
          </div>

          {/* Seletor de Material + Lote */}
          <MaterialLotSelector
            materials={materials}
            selectedMaterialId={formMaterialId}
            selectedLotId={formLotId}
            manualLotNumber={formLotNumber}
            onSelectMaterial={handleSelectMaterial}
            onSelectLot={handleSelectLot}
            label={`Material (${materials.length} itens cadastrados) *`}
          />

          {isEntrada && formLotNumber.trim() && !formLotId && (
            <label className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50/70 border border-emerald-200 rounded-xl px-3 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={syncLotToCatalog}
                onChange={(e) => setSyncLotToCatalog(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              <span>
                Cadastrar automaticamente o lote <strong className="font-mono">{formLotNumber.trim()}</strong> no cadastro deste material
              </span>
            </label>
          )}

          {/* Quantidade, Data e Responsável */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Quantidade ({unit}) *
              </label>
              <input
                type="number"
                required
                min="0"
                step={isKgUnit(unit) ? '0.01' : '1'}
                inputMode={isKgUnit(unit) ? 'decimal' : 'numeric'}
                value={formQuantity}
                onChange={(e) => setFormQuantity(e.target.value)}
                placeholder={isKgUnit(unit) ? 'Ex: 38469,7' : 'Ex: 777'}
                className={`w-full px-3 py-2.5 rounded-xl border text-sm font-mono font-black outline-none ${
                  isEntrada
                    ? 'border-emerald-300 text-emerald-900 focus:border-emerald-600'
                    : 'border-rose-300 text-rose-900 focus:border-rose-600'
                }`}
              />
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

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Responsável *
              </label>
              <input
                type="text"
                required
                value={formResponsible}
                onChange={(e) => setFormResponsible(e.target.value)}
                placeholder="Nome do responsável"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
              />
            </div>
          </div>

          {/* Prévia do impacto no saldo */}
          {selectedMaterial && currentBalance !== null && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                isEntrada
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50/70 border-rose-200 text-rose-950'
              }`}
            >
              <div>
                <span className="text-[10px] font-bold uppercase opacity-75 block">
                  Impacto estimado no saldo ({selectedMaterial.code || selectedMaterial.name})
                </span>
                <span className="font-mono font-bold">
                  Saldo atual: {formatStockQty(currentBalance, unit)}
                  {parsedQty > 0 && (
                    <>
                      {' '}
                      {isEntrada ? '+' : '−'} {formatStockQty(parsedQty, unit)} ={' '}
                      <strong className={projectedBalance !== null && projectedBalance < 0 ? 'text-rose-700' : ''}>
                        {formatStockQty(projectedBalance, unit)}
                      </strong>
                    </>
                  )}
                </span>
              </div>
              {projectedBalance !== null && projectedBalance < 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black uppercase">
                  <AlertTriangle size={11} /> Saldo ficará negativo
                </span>
              )}
            </div>
          )}

          {/* Documento / NF (opcional) & Observação */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                {isEntrada ? 'Nota Fiscal / Doc (opcional)' : 'Romaneio / Doc (opcional)'}
              </label>
              <input
                type="text"
                value={formDocNF}
                onChange={(e) => setFormDocNF(e.target.value)}
                placeholder={isEntrada ? 'Ex: NF 12458' : 'Ex: ROM-042'}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800 outline-none focus:border-[#005A7D]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Observação
              </label>
              <input
                type="text"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder={
                  isEntrada
                    ? 'Detalhes do recebimento, quantidade de big bags, retorno do galpão...'
                    : 'Detalhes da transferência para o galpão, quantidade de big bags, conferente...'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 outline-none focus:border-[#005A7D]"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer active:scale-[0.98] ${
                isEntrada
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              <Save size={14} />
              <span>{isEntrada ? 'Confirmar Entrada (+)' : 'Confirmar Saída (−)'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
