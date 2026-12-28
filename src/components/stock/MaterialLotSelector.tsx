import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, ChevronDown, Package, Layers, Check, AlertCircle, Star } from 'lucide-react';
import { StockMaterial, StockMaterialLot } from '../../types/stockManagement';
import { formatDateBR, formatStockQty } from '../../utils/stockManagementCalculations';

interface MaterialLotSelectorProps {
  materials: StockMaterial[];
  selectedMaterialId: string;
  selectedLotId?: string;
  manualLotNumber?: string;
  onSelectMaterial: (material: StockMaterial) => void;
  onSelectLot?: (lot: StockMaterialLot | null, manualLotNumber: string) => void;
  showLotSelector?: boolean;
  includeInactiveIfSelected?: boolean;
  disabled?: boolean;
  label?: string;
  compact?: boolean;
}

const LOT_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  ativo: { label: 'Ativo', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  em_uso: { label: 'Em uso', cls: 'text-blue-700 bg-blue-50 border-blue-200' },
  esgotado: { label: 'Esgotado', cls: 'text-slate-500 bg-slate-100 border-slate-200' },
  bloqueado: { label: 'Bloqueado', cls: 'text-rose-700 bg-rose-50 border-rose-200' },
  inativo: { label: 'Inativo', cls: 'text-slate-500 bg-slate-100 border-slate-200' },
};

const MAX_DROPDOWN_RENDER = 60;

export const MaterialLotSelector: React.FC<MaterialLotSelectorProps> = ({
  materials,
  selectedMaterialId,
  selectedLotId = '',
  manualLotNumber = '',
  onSelectMaterial,
  onSelectLot,
  showLotSelector = true,
  includeInactiveIfSelected = true,
  disabled = false,
  label = 'Material / Matéria-prima',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const selectedMaterial = useMemo(
    () => materials.find((m) => m.id === selectedMaterialId) || null,
    [materials, selectedMaterialId]
  );

  const favoritesCount = useMemo(
    () => materials.filter((m) => m.active && m.isFavorite).length,
    [materials]
  );

  const visibleMaterials = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials
      .filter((m) => m.active || (includeInactiveIfSelected && m.id === selectedMaterialId))
      .filter((m) => (!onlyFavorites || !!m.isFavorite || !!q))
      .filter((m) => {
        if (!q) return true;
        const lotMatch = (m.lots || []).some((l) =>
          `${l.lotNumber} ${l.supplier}`.toLowerCase().includes(q)
        );
        return (
          m.name.toLowerCase().includes(q) ||
          (m.code || '').toLowerCase().includes(q) ||
          m.category.toLowerCase().includes(q) ||
          lotMatch
        );
      })
      .sort(
        (a, b) =>
          Number(!!b.isFavorite) - Number(!!a.isFavorite) ||
          Number(b.active) - Number(a.active) ||
          (a.code || '').localeCompare(b.code || '', 'pt-BR') ||
          a.name.localeCompare(b.name, 'pt-BR')
      );
  }, [materials, query, onlyFavorites, includeInactiveIfSelected, selectedMaterialId]);

  const renderedMaterials = useMemo(
    () => visibleMaterials.slice(0, MAX_DROPDOWN_RENDER),
    [visibleMaterials]
  );

  const availableLots = useMemo(() => {
    if (!selectedMaterial) return [];
    return [...(selectedMaterial.lots || [])].sort((a, b) =>
      (b.entryDate || '').localeCompare(a.entryDate || '')
    );
  }, [selectedMaterial]);

  const selectedLot = useMemo(
    () => availableLots.find((l) => l.id === selectedLotId) || null,
    [availableLots, selectedLotId]
  );

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div ref={wrapperRef} className="relative">
        {label && (
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
            {label}
          </label>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((v) => !v)}
          className={`w-full flex items-center justify-between gap-2 px-3 ${
            compact ? 'py-2' : 'py-2.5'
          } rounded-xl border text-left transition-all ${
            disabled
              ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
              : open
                ? 'bg-white border-[#005A7D] ring-2 ring-[#005A7D]/15 cursor-pointer'
                : 'bg-white border-slate-300 hover:border-[#005A7D]/60 cursor-pointer'
          }`}
        >
          <div className="min-w-0 flex items-center gap-2">
            <Package size={15} className="text-[#005A7D] shrink-0" />
            {selectedMaterial ? (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {selectedMaterial.isFavorite && (
                    <Star size={12} className="text-amber-500 fill-amber-400 shrink-0" />
                  )}
                  <span className="text-sm font-bold text-slate-900 truncate">
                    {selectedMaterial.name}
                  </span>
                  {!selectedMaterial.active && (
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                      Inativo
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                  <span>
                    Cód:{' '}
                    <strong className="font-mono text-slate-700">
                      {selectedMaterial.code?.trim() ? selectedMaterial.code : 'Sem código'}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>{selectedMaterial.category}</span>
                  <span>•</span>
                  <span className="font-mono">{selectedMaterial.unit || 'kg'}</span>
                  <span>•</span>
                  <span>
                    {(selectedMaterial.lots || []).length}{' '}
                    {(selectedMaterial.lots || []).length === 1 ? 'lote' : 'lotes'}
                  </span>
                </div>
              </div>
            ) : (
              <span className="text-sm text-slate-400">
                Selecione ou busque por código/descrição ({materials.filter((m) => m.active).length} itens)...
              </span>
            )}
          </div>
          <ChevronDown
            size={16}
            className={`text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
            <div className="p-2 border-b border-slate-100 bg-slate-50 space-y-1.5">
              <div className="flex items-center gap-2">
                <Search size={14} className="text-slate-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar por código (ex: 20.40.10.10.0025), descrição ou lote..."
                  className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites(false)}
                    className={`px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                      !onlyFavorites
                        ? 'bg-[#005A7D] text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Todos ({materials.filter((m) => m.active).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites(true)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold cursor-pointer transition-colors ${
                      onlyFavorites
                        ? 'bg-amber-500 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-amber-50'
                    }`}
                  >
                    <Star size={10} className={onlyFavorites ? 'fill-white' : 'text-amber-500 fill-amber-400'} />
                    <span>Principais ({favoritesCount})</span>
                  </button>
                </div>
                <span className="text-slate-400 font-semibold">
                  {visibleMaterials.length} encontrado{visibleMaterials.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {renderedMaterials.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Nenhum material encontrado para &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <>
                  {renderedMaterials.map((mat) => {
                    const isSel = mat.id === selectedMaterialId;
                    const activeLots = (mat.lots || []).filter(
                      (l) => l.status === 'ativo' || l.status === 'em_uso'
                    ).length;
                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => {
                          onSelectMaterial(mat);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSel ? 'bg-[#005A7D]/8' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {mat.isFavorite && (
                              <Star size={11} className="text-amber-500 fill-amber-400 shrink-0" />
                            )}
                            <span className="text-xs font-bold text-slate-900 truncate">{mat.name}</span>
                            {!mat.active && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">
                                Inativo
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-semibold text-slate-700">
                              {mat.code?.trim() ? mat.code : 'Sem código'}
                            </span>
                            <span>·</span>
                            <span>{mat.category}</span>
                            <span>·</span>
                            <span>{mat.unit || 'kg'}</span>
                            <span>·</span>
                            <span>
                              {activeLots} {activeLots === 1 ? 'lote ativo' : 'lotes ativos'}
                            </span>
                          </div>
                        </div>
                        {isSel && <Check size={15} className="text-[#005A7D] shrink-0" />}
                      </button>
                    );
                  })}
                  {visibleMaterials.length > MAX_DROPDOWN_RENDER && (
                    <div className="px-3 py-2 bg-slate-50 text-[10px] font-semibold text-slate-500 text-center">
                      Mostrando {MAX_DROPDOWN_RENDER} de {visibleMaterials.length} itens — digite código ou descrição para filtrar instantaneamente.
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Dados carregados automaticamente do cadastro */}
      {selectedMaterial && !compact && (
        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Código</span>
            <span className="font-mono font-bold text-slate-800">
              {selectedMaterial.code?.trim() ? selectedMaterial.code : 'Em branco (editável no Cadastro)'}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Tipo / Categoria</span>
            <span className="font-bold text-slate-800">{selectedMaterial.category}</span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase text-slate-400">Unidade</span>
            <span className="font-mono font-bold text-slate-800">{selectedMaterial.unit || 'kg'}</span>
          </div>
        </div>
      )}

      {/* Seleção de lote vinculado ao material */}
      {showLotSelector && selectedMaterial && onSelectLot && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1">
              <Layers size={12} className="text-[#005A7D]" />
              <span>Lote Vinculado ({availableLots.length})</span>
            </label>
            <select
              disabled={disabled}
              value={selectedLotId}
              onChange={(e) => {
                const lot = availableLots.find((l) => l.id === e.target.value) || null;
                onSelectLot(lot, lot ? lot.lotNumber : manualLotNumber);
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-[#005A7D] outline-none disabled:bg-slate-100"
            >
              <option value="">
                {availableLots.length > 0
                  ? '— Selecionar lote cadastrado (ou informar abaixo) —'
                  : '— Nenhum lote cadastrado para este material —'}
              </option>
              {availableLots.map((lot) => {
                const st = LOT_STATUS_LABEL[lot.status]?.label || lot.status;
                return (
                  <option key={lot.id} value={lot.id}>
                    {lot.lotNumber} · {lot.supplier || 'Sem fornecedor'} · {formatStockQty(lot.quantityKg, selectedMaterial?.unit)} ({st})
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              Nº do Lote do Lançamento
            </label>
            <input
              type="text"
              disabled={disabled}
              value={manualLotNumber}
              onChange={(e) => {
                const val = e.target.value.toUpperCase();
                const matched = availableLots.find((l) => l.lotNumber.toUpperCase() === val) || null;
                onSelectLot(matched, val);
              }}
              placeholder="Carrega do lote ou digite novo nº..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold text-slate-800 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-[#005A7D] outline-none disabled:bg-slate-100"
            />
          </div>

          {selectedLot && (
            <div className="sm:col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 rounded-lg bg-[#005A7D]/5 border border-[#005A7D]/20 text-[11px] text-slate-700">
              <span>
                Lote: <strong className="font-mono text-[#003E58]">{selectedLot.lotNumber}</strong>
              </span>
              {selectedLot.supplier && (
                <span>
                  Fornecedor: <strong>{selectedLot.supplier}</strong>
                </span>
              )}
              {selectedLot.entryDate && (
                <span>
                  Entrada: <strong>{formatDateBR(selectedLot.entryDate)}</strong>
                </span>
              )}
              {selectedLot.expiryDate && (
                <span>
                  Validade: <strong>{formatDateBR(selectedLot.expiryDate)}</strong>
                </span>
              )}
              <span>
                Qtd. lote: <strong className="font-mono">{formatStockQty(selectedLot.quantityKg, selectedMaterial?.unit)}</strong>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase ${
                  LOT_STATUS_LABEL[selectedLot.status]?.cls || 'bg-slate-100 text-slate-600'
                }`}
              >
                {LOT_STATUS_LABEL[selectedLot.status]?.label || selectedLot.status}
              </span>
            </div>
          )}

          {selectedMaterial.active === false && (
            <div className="sm:col-span-2 flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
              <AlertCircle size={13} className="shrink-0" />
              <span>Este material está inativo no cadastro. Mantido apenas para preservação histórica.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
