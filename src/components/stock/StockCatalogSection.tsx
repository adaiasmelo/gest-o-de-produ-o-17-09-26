import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Power,
  Layers,
  X,
  Save,
  Package,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Star,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  StockMaterial,
  StockMaterialLot,
  StockLotStatus,
  StockMaterialRole,
} from '../../types/stockManagement';
import { ExtruderInsumoKey } from '../../types';
import { formatDateBR, formatStockQty, getLocalIsoDate } from '../../utils/stockManagementCalculations';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockCatalogSectionProps {
  materials: StockMaterial[];
  currentStockByMaterialId: Record<string, number>;
  stockByLocationByMaterialId?: Record<string, { matriz: number; galpao: number; total: number }>;
  canManage: boolean;
  currentUserName: string;
  onSaveMaterial: (material: StockMaterial, isNew: boolean) => void;
  onToggleActive: (material: StockMaterial) => void;
  onToggleFavorite?: (material: StockMaterial) => void;
  onUpdateMaterialLots: (materialId: string, lots: StockMaterialLot[], summary: string) => void;
}

const MATERIAL_CATEGORIES = [
  'Insumos',
  'Matéria-prima',
  'Produto acabado',
];

const ROLE_OPTIONS: Array<{ value: StockMaterialRole; label: string; help: string }> = [
  { value: 'resina', label: 'Resina / Matéria-prima', help: 'Entra nas máquinas e sai pelo consumo' },
  { value: 'aditivo', label: 'Aditivo / Agente de Pega', help: 'Entra nas máquinas e sai pelo consumo' },
  { value: 'ecob_pendente', label: 'EcoB Pendente (Aguardando EREMA)', help: 'Recebe EcoB gerado e sai para a EREMA' },
  { value: 'reciclado_erema', label: 'EcoB Reciclado EREMA (Utilizável)', help: 'Recebe retorno da EREMA e volta às máquinas' },
  { value: 'outro', label: 'Outro Material', help: 'Controle padrão de estoque por kg' },
];

const RECIPE_KEY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Sem vínculo automático com receita' },
  { value: 'buteno', label: 'Receita Extrusora → BUTENO' },
  { value: 'metaloceno', label: 'Receita Extrusora → METALOCENO' },
  { value: 'hexeno', label: 'Receita Extrusora → HEXENO' },
  { value: 'agente_pega', label: 'Receita Extrusora → AGENTE DE PEGA' },
  { value: 'dosadores', label: 'Receita Extrusora → DOSADORES / ADITIVO' },
  { value: 'reciclado', label: 'Receita Extrusora → RECICLADO (EREMA)' },
  { value: 'ecob_pendente', label: 'Fluxo Automático → ECOB PENDENTE' },
];

const LOT_STATUS_OPTIONS: Array<{ value: StockLotStatus; label: string; badge: string }> = [
  { value: 'ativo', label: 'Ativo', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { value: 'em_uso', label: 'Em uso', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'esgotado', label: 'Esgotado', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
  { value: 'bloqueado', label: 'Bloqueado', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  { value: 'inativo', label: 'Inativo', badge: 'bg-slate-100 text-slate-500 border-slate-200' },
];

const PAGE_SIZE = 50;

export const StockCatalogSection: React.FC<StockCatalogSectionProps> = ({
  materials,
  currentStockByMaterialId,
  stockByLocationByMaterialId,
  canManage,
  currentUserName,
  onSaveMaterial,
  onToggleActive,
  onToggleFavorite,
  onUpdateMaterialLots,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showAllRows, setShowAllRows] = useState(false);

  // Modal de Cadastro / Edição de Material
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMat, setEditingMat] = useState<StockMaterial | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Matéria-prima');
  const [formUnit, setFormUnit] = useState('kg');
  const [formMinStock, setFormMinStock] = useState('0');
  const [formActive, setFormActive] = useState(true);
  const [formFavorite, setFormFavorite] = useState(false);
  const [formRole, setFormRole] = useState<StockMaterialRole>('resina');
  const [formRecipeKey, setFormRecipeKey] = useState<string>('');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState('');

  // Modal de Gerenciamento de Lotes Vinculados
  const [lotsMaterialId, setLotsMaterialId] = useState<string | null>(null);
  const [editingLotId, setEditingLotId] = useState<string | null>(null);
  const [lotNumber, setLotNumber] = useState('');
  const [lotSupplier, setLotSupplier] = useState('');
  const [lotEntryDate, setLotEntryDate] = useState(getLocalIsoDate(0));
  const [lotExpiryDate, setLotExpiryDate] = useState('');
  const [lotQuantity, setLotQuantity] = useState('0');
  const [lotStatus, setLotStatus] = useState<StockLotStatus>('ativo');
  const [lotNotes, setLotNotes] = useState('');
  const [lotError, setLotError] = useState('');

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, categoryFilter, favoritesOnly]);

  const lotsMaterial = useMemo(
    () => materials.find((m) => m.id === lotsMaterialId) || null,
    [materials, lotsMaterialId]
  );

  const favoritesCount = useMemo(
    () => materials.filter((m) => !!m.isFavorite).length,
    [materials]
  );

  const categoriesAvailable = useMemo(() => {
    const set = new Set<string>(MATERIAL_CATEGORIES);
    materials.forEach((m) => {
      if (m.category) set.add(m.category);
    });
    return Array.from(set);
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase();
    return materials
      .filter((m) => {
        if (favoritesOnly && !m.isFavorite) return false;
        if (statusFilter === 'active' && !m.active) return false;
        if (statusFilter === 'inactive' && m.active) return false;
        if (categoryFilter !== 'ALL' && m.category !== categoryFilter) return false;
        if (!q) return true;
        const lotsStr = (m.lots || []).map((l) => `${l.lotNumber} ${l.supplier}`).join(' ');
        return `${m.code} ${m.name} ${m.category} ${m.notes || ''} ${lotsStr}`.toLowerCase().includes(q);
      })
      .sort(
        (a, b) =>
          Number(!!b.isFavorite) - Number(!!a.isFavorite) ||
          Number(b.active) - Number(a.active) ||
          (a.code || '').localeCompare(b.code || '', 'pt-BR') ||
          a.name.localeCompare(b.name, 'pt-BR')
      );
  }, [materials, search, statusFilter, categoryFilter, favoritesOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredMaterials.length / PAGE_SIZE));
  const displayedMaterials = useMemo(() => {
    if (showAllRows) return filteredMaterials;
    const start = (page - 1) * PAGE_SIZE;
    return filteredMaterials.slice(start, start + PAGE_SIZE);
  }, [filteredMaterials, page, showAllRows]);

  const openNewMaterialModal = () => {
    setEditingMat(null);
    setFormCode('');
    setFormName('');
    setFormCategory('Matéria-prima');
    setFormUnit('kg');
    setFormMinStock('0');
    setFormActive(true);
    setFormFavorite(false);
    setFormRole('resina');
    setFormRecipeKey('');
    setFormNotes('');
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditMaterialModal = (mat: StockMaterial) => {
    setEditingMat(mat);
    setFormCode(mat.code || '');
    setFormName(mat.name);
    setFormCategory(mat.category || 'Matéria-prima');
    setFormUnit(mat.unit || 'kg');
    setFormMinStock(String(mat.minStock ?? 0));
    setFormActive(mat.active);
    setFormFavorite(!!mat.isFavorite);
    setFormRole(mat.systemRole || 'outro');
    setFormRecipeKey(mat.recipeKey || '');
    setFormNotes(mat.notes || '');
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSubmitMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    const cleanCode = formCode.trim().toUpperCase();
    if (!cleanName) {
      setFormError('Informe o nome / descrição do material.');
      return;
    }
    if (cleanCode) {
      const dupCode = materials.find(
        (m) => m.id !== editingMat?.id && (m.code || '').trim().toUpperCase() === cleanCode
      );
      if (dupCode) {
        setFormError(`O código "${cleanCode}" já está vinculado ao material "${dupCode.name}".`);
        return;
      }
    } else {
      const dupNameNoCode = materials.find(
        (m) =>
          m.id !== editingMat?.id &&
          !(m.code || '').trim() &&
          m.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (dupNameNoCode) {
        setFormError(`Já existe um material sem código cadastrado com o nome "${dupNameNoCode.name}".`);
        return;
      }
    }

    const now = new Date().toISOString();
    const minVal = Math.max(0, Number(String(formMinStock).replace(',', '.')) || 0);

    const payload: StockMaterial = editingMat
      ? {
          ...editingMat,
          code: cleanCode,
          name: cleanName,
          category: formCategory.trim() || 'Insumos',
          unit: formUnit.trim() || 'kg',
          minStock: minVal,
          active: formActive,
          isFavorite: formFavorite,
          systemRole: formRole,
          recipeKey: (formRecipeKey || null) as ExtruderInsumoKey | 'ecob_pendente' | null,
          notes: formNotes.trim(),
          updatedAt: now,
          updatedBy: currentUserName,
        }
      : {
          id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: cleanCode,
          name: cleanName,
          category: formCategory.trim() || 'Insumos',
          unit: formUnit.trim() || 'kg',
          minStock: minVal,
          active: formActive,
          isFavorite: formFavorite,
          systemRole: formRole,
          recipeKey: (formRecipeKey || null) as ExtruderInsumoKey | 'ecob_pendente' | null,
          notes: formNotes.trim(),
          lots: [],
          createdAt: now,
          updatedAt: now,
          createdBy: currentUserName,
          updatedBy: currentUserName,
        };

    onSaveMaterial(payload, !editingMat);
    setIsModalOpen(false);
  };

  const resetLotForm = () => {
    setEditingLotId(null);
    setLotNumber('');
    setLotSupplier('');
    setLotEntryDate(getLocalIsoDate(0));
    setLotExpiryDate('');
    setLotQuantity('0');
    setLotStatus('ativo');
    setLotNotes('');
    setLotError('');
  };

  const openLotsModal = (mat: StockMaterial) => {
    setLotsMaterialId(mat.id);
    resetLotForm();
  };

  const startEditLot = (lot: StockMaterialLot) => {
    setEditingLotId(lot.id);
    setLotNumber(lot.lotNumber);
    setLotSupplier(lot.supplier || '');
    setLotEntryDate(lot.entryDate || getLocalIsoDate(0));
    setLotExpiryDate(lot.expiryDate || '');
    setLotQuantity(String(lot.quantityKg ?? 0));
    setLotStatus(lot.status || 'ativo');
    setLotNotes(lot.notes || '');
    setLotError('');
  };

  const handleSaveLot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lotsMaterial) return;
    const cleanNum = lotNumber.trim().toUpperCase();
    if (!cleanNum) {
      setLotError('Informe o número do lote.');
      return;
    }
    const qty = Math.max(0, Number(String(lotQuantity).replace(',', '.')) || 0);
    const now = new Date().toISOString();
    const existingLots = lotsMaterial.lots || [];

    const nextLots: StockMaterialLot[] = editingLotId
      ? existingLots.map((l) =>
          l.id === editingLotId
            ? {
                ...l,
                lotNumber: cleanNum,
                supplier: lotSupplier.trim(),
                entryDate: lotEntryDate,
                expiryDate: lotExpiryDate || undefined,
                quantityKg: qty,
                status: lotStatus,
                notes: lotNotes.trim(),
                updatedAt: now,
              }
            : l
        )
      : [
          {
            id: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            lotNumber: cleanNum,
            supplier: lotSupplier.trim(),
            entryDate: lotEntryDate,
            expiryDate: lotExpiryDate || undefined,
            quantityKg: qty,
            status: lotStatus,
            notes: lotNotes.trim(),
            createdAt: now,
            updatedAt: now,
          },
          ...existingLots,
        ];

    onUpdateMaterialLots(
      lotsMaterial.id,
      nextLots,
      `${editingLotId ? 'Lote editado' : 'Lote adicionado'}: ${cleanNum} (${lotsMaterial.name})`
    );
    resetLotForm();
  };

  const handleRemoveLot = (lot: StockMaterialLot) => {
    if (!lotsMaterial) return;
    const nextLots = (lotsMaterial.lots || []).filter((l) => l.id !== lot.id);
    onUpdateMaterialLots(
      lotsMaterial.id,
      nextLots,
      `Lote removido do cadastro: ${lot.lotNumber} (${lotsMaterial.name})`
    );
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho da seção Cadastro */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <Package size={19} className="text-[#005A7D]" />
                <span>Cadastro de Matérias-Primas, Materiais e Lotes</span>
              </h2>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#005A7D]/10 text-[#003E58] border border-[#005A7D]/20 text-[11px] font-black font-mono">
                {materials.length} cadastrados
              </span>
              <StockInfoTooltip
                title="Cadastro de Materiais e Lotes"
                description={`Base oficial de dezembro com ${materials.length} itens cadastrados (Insumos: ${materials.filter((m) => m.category === 'Insumos').length}, Matéria-prima: ${materials.filter((m) => m.category === 'Matéria-prima').length}, Produto acabado: ${materials.filter((m) => m.category === 'Produto acabado').length}).`}
                calculation="Campos de controle: Código oficial, Descrição, Categoria, Unidade, Papel no Balanço de Massa e Estoque Mínimo."
                source="Cadastro oficial de dezembro (cadastro-dezembro.csv) e cadastros efetuados pela equipe. Quantidades do CSV são ignoradas."
                interpretation="Saldos exibidos refletem exclusivamente os lançamentos e consumos reais do sistema. Itens sem movimentação não bloqueiam o fechamento."
                align="left"
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Cadastro oficial de dezembro ({materials.length} itens) separado por categoria. Saldos preservados exclusivamente a partir dos lançamentos do sistema.
            </p>
          </div>
          {canManage && (
            <button
              type="button"
              onClick={openNewMaterialModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer shrink-0 active:scale-[0.98]"
            >
              <Plus size={16} />
              <span>+ Novo cadastro de matéria-prima/material</span>
            </button>
          )}
        </div>

        {/* Resumo / Filtro Rápido por Categoria (Total 156 · Insumos 116 · Matéria-prima 18 · Produto acabado 22) */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'bg-[#005A7D] border-[#005A7D] text-white shadow-xs'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>Todos</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black ${
                categoryFilter === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {materials.length}
            </span>
          </button>
          {categoriesAvailable.map((cat) => {
            const count = materials.filter((m) => m.category === cat).length;
            const activeCat = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(activeCat ? 'ALL' : cat)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  activeCat
                    ? 'bg-[#005A7D] border-[#005A7D] text-white shadow-xs'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-[#005A7D]/50 hover:bg-slate-50'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black ${
                    activeCat ? 'bg-white/20 text-white' : 'bg-[#005A7D]/10 text-[#003E58]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Barra de Filtros + Acesso Rápido Favoritos */}
        <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="relative md:col-span-5">
            <Search size={14} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Busca instantânea por código (ex: 20.40.20.10.0014), descrição ou lote..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 focus:border-[#005A7D] outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Limpar busca"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="md:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:border-[#005A7D] outline-none"
          >
            <option value="ALL">Todas as categorias ({materials.length})</option>
            {categoriesAvailable.map((cat) => {
              const count = materials.filter((m) => m.category === cat).length;
              return (
                <option key={cat} value={cat}>
                  {cat} ({count})
                </option>
              );
            })}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="md:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 bg-white focus:border-[#005A7D] outline-none"
          >
            <option value="all">Todos ({materials.length})</option>
            <option value="active">Ativos ({materials.filter((m) => m.active).length})</option>
            <option value="inactive">Inativos ({materials.filter((m) => !m.active).length})</option>
          </select>
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`md:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-black transition-all cursor-pointer ${
              favoritesOnly
                ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                : 'bg-amber-50/70 border-amber-200 text-amber-900 hover:bg-amber-100'
            }`}
          >
            <Star size={14} className={favoritesOnly ? 'fill-white' : 'text-amber-500 fill-amber-400'} />
            <span>Principais ({favoritesCount})</span>
          </button>
        </div>
      </div>

      {/* Tabela de Materiais Cadastrados */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
          <span>
            Exibindo <strong>{displayedMaterials.length}</strong> de{' '}
            <strong>{filteredMaterials.length}</strong> itens filtrados (total no banco:{' '}
            <strong>{materials.length}</strong>)
          </span>
          <div className="flex items-center gap-2">
            {filteredMaterials.length > PAGE_SIZE && (
              <button
                type="button"
                onClick={() => setShowAllRows((v) => !v)}
                className="text-[#005A7D] font-bold hover:underline cursor-pointer"
              >
                {showAllRows ? `Paginar (${PAGE_SIZE}/pág.)` : `Exibir todos (${filteredMaterials.length})`}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1080px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3 text-center w-10" title="Favorito / Acesso rápido">★</th>
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Material / Descrição</th>
                <th className="py-3 px-3">Tipo / Categoria</th>
                <th className="py-3 px-2.5 text-center">Un.</th>
                <th className="py-3 px-3 text-right">Estoque Mín.</th>
                <th className="py-3 px-3 text-right bg-emerald-50/70 text-emerald-900">Matriz</th>
                <th className="py-3 px-3 text-right bg-indigo-50/70 text-indigo-900">Galpão (DEP:401)</th>
                <th className="py-3 px-3 text-right bg-slate-100 text-slate-900">Total</th>
                <th className="py-3 px-3">Lotes Vinculados</th>
                <th className="py-3 px-2.5 text-center">Status</th>
                <th className="py-3 px-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {displayedMaterials.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500">
                    Nenhum material encontrado com os filtros atuais.
                  </td>
                </tr>
              ) : (
                displayedMaterials.map((mat) => {
                  const loc = stockByLocationByMaterialId?.[mat.id];
                  const matrizQty = loc ? loc.matriz : (currentStockByMaterialId[mat.id] ?? 0);
                  const galpaoQty = loc ? loc.galpao : Number((mat.galpaoQty ?? 0).toFixed(2));
                  const totalQty = loc ? loc.total : Number((matrizQty + galpaoQty).toFixed(2));
                  const activeLots = (mat.lots || []).filter(
                    (l) => l.status === 'ativo' || l.status === 'em_uso'
                  );
                  const belowMin = mat.minStock > 0 && matrizQty < mat.minStock;
                  const negative = matrizQty < -0.01;

                  return (
                    <tr
                      key={mat.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        !mat.active ? 'opacity-65 bg-slate-50/40' : mat.isFavorite ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          disabled={!canManage || !onToggleFavorite}
                          onClick={() => onToggleFavorite && onToggleFavorite(mat)}
                          className={`p-1 rounded-md transition-colors ${
                            canManage && onToggleFavorite ? 'cursor-pointer hover:bg-amber-100/70' : 'cursor-default'
                          }`}
                          title={mat.isFavorite ? 'Remover dos principais/favoritos' : 'Destacar nos principais/favoritos'}
                        >
                          <Star
                            size={14}
                            className={
                              mat.isFavorite
                                ? 'text-amber-500 fill-amber-400'
                                : 'text-slate-300 hover:text-amber-400'
                            }
                          />
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-700 whitespace-nowrap">
                        {mat.code?.trim() ? (
                          mat.code
                        ) : (
                          <span className="text-[11px] font-sans font-medium text-slate-400 italic">
                            Em branco
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                          <span>{mat.name}</span>
                          {mat.origin === 'logistica_excel' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[9.5px] font-black uppercase">
                              Logística
                            </span>
                          )}
                        </div>
                        {mat.notes && (
                          <div className="text-[11px] text-slate-500 truncate max-w-xs" title={mat.notes}>
                            {mat.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium whitespace-nowrap">
                        {mat.category}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-600">{mat.unit || 'kg'}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatStockQty(mat.minStock, mat.unit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold bg-emerald-50/30 whitespace-nowrap">
                        <span
                          className={
                            negative
                              ? 'text-rose-600'
                              : belowMin
                                ? 'text-amber-700'
                                : 'text-emerald-950'
                          }
                        >
                          {formatStockQty(matrizQty, mat.unit)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-indigo-900 bg-indigo-50/30 whitespace-nowrap">
                        {formatStockQty(galpaoQty, mat.unit)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black text-slate-900 bg-slate-50/60 whitespace-nowrap">
                        {formatStockQty(totalQty, mat.unit)}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => openLotsModal(mat)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#005A7D] bg-white hover:bg-[#005A7D]/5 text-[11px] font-bold text-slate-700 transition-colors cursor-pointer"
                        >
                          <Layers size={13} className="text-[#005A7D]" />
                          <span>
                            {(mat.lots || []).length} lote{(mat.lots || []).length === 1 ? '' : 's'}
                          </span>
                          {activeLots.length > 0 && (
                            <span className="text-emerald-700 font-semibold">({activeLots.length} ativo)</span>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                        {mat.active ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                            <CheckCircle2 size={13} /> Ativo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                            Inativo
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openLotsModal(mat)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-[#005A7D] hover:bg-slate-100 cursor-pointer"
                            title="Gerenciar Lotes Vinculados"
                          >
                            <Layers size={15} />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditMaterialModal(mat)}
                                className="p-1.5 rounded-lg text-slate-600 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                                title="Editar cadastro"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleActive(mat)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  mat.active
                                    ? 'text-slate-500 hover:text-amber-700 hover:bg-amber-50'
                                    : 'text-emerald-600 hover:bg-emerald-50'
                                }`}
                                title={
                                  mat.active
                                    ? 'Inativar material (mantém histórico)'
                                    : 'Reativar material'
                                }
                              >
                                <Power size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação */}
        {!showAllRows && totalPages > 1 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-semibold">
              Página {page} de {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-700 cursor-pointer"
              >
                <ChevronLeft size={14} /> Anterior
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-700 cursor-pointer"
              >
                Próxima <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: CRIAR / EDITAR MATERIAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 bg-[#003E58] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">
                  {editingMat ? 'Editar Cadastro de Material' : 'Novo Cadastro de Matéria-Prima / Material'}
                </h3>
                <p className="text-[11px] text-cyan-100 mt-0.5">
                  Código pode ficar em branco e ser preenchido depois sem perder o histórico.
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

            <form onSubmit={handleSubmitMaterial} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              {formError && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Código (opcional)
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    placeholder="Ex: informar depois"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:border-[#005A7D] outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Nome do Material *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex: Buteno, Metaloceno, Aditivo Slip..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:border-[#005A7D] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Tipo / Categoria
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-[#005A7D] outline-none"
                  >
                    {categoriesAvailable.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Unidade
                  </label>
                  <input
                    type="text"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    placeholder="kg"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:border-[#005A7D] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Estoque Mínimo ({formUnit || 'kg'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={formMinStock}
                    onChange={(e) => setFormMinStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold text-slate-900 focus:border-[#005A7D] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Papel no Ciclo de Massa
                  </label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as StockMaterialRole)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-[#005A7D] outline-none"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    Vínculo com Receita de Extrusão
                  </label>
                  <select
                    value={formRecipeKey}
                    onChange={(e) => setFormRecipeKey(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:border-[#005A7D] outline-none"
                  >
                    {RECIPE_KEY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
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
                  placeholder="Especificação técnica, fornecedor habitual, aplicação..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:border-[#005A7D] outline-none resize-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="rounded border-slate-300 text-[#005A7D]"
                />
                <span>Material ativo para novos lançamentos</span>
              </label>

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
                  <span>{editingMat ? 'Salvar Alterações' : 'Cadastrar Material'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: LOTES VINCULADOS DO MATERIAL */}
      {lotsMaterial && (
        <div className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-4 bg-[#003E58] text-white flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                    <Layers size={16} className="text-[#C5F028]" />
                    <span>Lotes Vinculados · {lotsMaterial.name}</span>
                  </h3>
                  <StockInfoTooltip
                    title="Rastreabilidade por Lote"
                    description="Gerenciamento de lotes físicos recebidos ou gerados internamente, com número do lote, fornecedor, datas de entrada/validade e status."
                    calculation="A soma das quantidades dos lotes auxilia na conferência do saldo físico total do item."
                    source="Notas fiscais de fornecedores e apontamentos de lote interno."
                    interpretation="Lotes 'Ativo' e 'Em uso' ficam disponíveis para seleção instantânea nos lançamentos diários e contagens."
                    align="left"
                  />
                </div>
                <p className="text-[11px] text-cyan-100 mt-0.5">
                  Código: {lotsMaterial.code?.trim() ? lotsMaterial.code : 'Em branco'} · {lotsMaterial.category} · Unidade: {lotsMaterial.unit || 'kg'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLotsMaterialId(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {canManage && (
                <form
                  onSubmit={handleSaveLot}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                      {editingLotId ? 'Editando Lote Selecionado' : 'Adicionar Novo Lote ao Material'}
                    </span>
                    {editingLotId && (
                      <button
                        type="button"
                        onClick={resetLotForm}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Cancelar edição
                      </button>
                    )}
                  </div>

                  {lotError && (
                    <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                      {lotError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Nº do Lote *
                      </label>
                      <input
                        type="text"
                        required
                        value={lotNumber}
                        onChange={(e) => setLotNumber(e.target.value.toUpperCase())}
                        placeholder="Ex: LT-2026-001"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#005A7D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Fornecedor
                      </label>
                      <input
                        type="text"
                        value={lotSupplier}
                        onChange={(e) => setLotSupplier(e.target.value)}
                        placeholder="Ex: Braskem, Exxon, EREMA..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 outline-none focus:border-[#005A7D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Status do Lote
                      </label>
                      <select
                        value={lotStatus}
                        onChange={(e) => setLotStatus(e.target.value as StockLotStatus)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
                      >
                        {LOT_STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Data de Entrada
                      </label>
                      <input
                        type="date"
                        value={lotEntryDate}
                        onChange={(e) => setLotEntryDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 outline-none focus:border-[#005A7D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Validade (opcional)
                      </label>
                      <input
                        type="date"
                        value={lotExpiryDate}
                        onChange={(e) => setLotExpiryDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 outline-none focus:border-[#005A7D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                        Quantidade do Lote ({lotsMaterial.unit || 'kg'})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.1"
                        value={lotQuantity}
                        onChange={(e) => setLotQuantity(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 outline-none focus:border-[#005A7D]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <input
                      type="text"
                      value={lotNotes}
                      onChange={(e) => setLotNotes(e.target.value)}
                      placeholder="Observação do lote (certificado, laudo, localização)..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 outline-none focus:border-[#005A7D]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider cursor-pointer shrink-0"
                    >
                      <Save size={14} />
                      <span>{editingLotId ? 'Atualizar Lote' : 'Vincular Lote'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Tabela de Lotes do Material */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                      <th className="py-2.5 px-3">Nº Lote</th>
                      <th className="py-2.5 px-3">Fornecedor</th>
                      <th className="py-2.5 px-3">Entrada</th>
                      <th className="py-2.5 px-3">Validade</th>
                      <th className="py-2.5 px-3 text-right">Qtd.</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      {canManage && <th className="py-2.5 px-3 text-right">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(lotsMaterial.lots || []).length === 0 ? (
                      <tr>
                        <td colSpan={canManage ? 7 : 6} className="py-8 text-center text-slate-500">
                          Nenhum lote cadastrado para este material ainda.
                        </td>
                      </tr>
                    ) : (
                      lotsMaterial.lots.map((lot) => {
                        const stOpt = LOT_STATUS_OPTIONS.find((o) => o.value === lot.status);
                        return (
                          <tr key={lot.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                              {lot.lotNumber}
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">{lot.supplier || '—'}</td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {formatDateBR(lot.entryDate)}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {lot.expiryDate ? formatDateBR(lot.expiryDate) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-800">
                              {formatStockQty(lot.quantityKg, lotsMaterial.unit)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                                  stOpt?.badge || 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {stOpt?.label || lot.status}
                              </span>
                            </td>
                            {canManage && (
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => startEditLot(lot)}
                                  className="p-1 rounded text-slate-500 hover:text-blue-700 hover:bg-blue-50 cursor-pointer"
                                  title="Editar lote"
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLot(lot)}
                                  className="p-1 rounded text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer ml-1"
                                  title="Remover lote"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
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
