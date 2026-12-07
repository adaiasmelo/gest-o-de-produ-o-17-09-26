import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Package, Plus, Minus, Search, Wrench, CheckCircle2, X, History,
  Image as ImageIcon, Upload, Camera, AlertCircle, Maximize2
} from 'lucide-react';
import { MaintenanceInventoryItem, MaintenanceInventoryTransaction, SystemUser } from '../types';

interface AlmoxarifadoCounterViewProps {
  items: MaintenanceInventoryItem[];
  transactions: MaintenanceInventoryTransaction[];
  setItems: React.Dispatch<React.SetStateAction<MaintenanceInventoryItem[]>>;
  setTransactions: React.Dispatch<React.SetStateAction<MaintenanceInventoryTransaction[]>>;
  loggedUser: SystemUser | null;
  MACHINES_LIST: string[];
  CATEGORIES: string[];
  onOpenNewItemModal?: () => void;
  openNewItemTrigger?: number;
  focusCheckoutTrigger?: number;
}

export const AlmoxarifadoCounterView: React.FC<AlmoxarifadoCounterViewProps> = ({
  items,
  transactions,
  setItems,
  setTransactions,
  loggedUser,
  MACHINES_LIST,
  CATEGORIES,
  onOpenNewItemModal,
  openNewItemTrigger = 0,
  focusCheckoutTrigger = 0,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [withdrawalQty, setWithdrawalQty] = useState<number>(1);
  const [machineDest, setMachineDest] = useState<string>(MACHINES_LIST[0] || 'Geral / Oficina / Manutenção');
  const [mechanicName, setMechanicName] = useState<string>('');
  const [withdrawalNotes, setWithdrawalNotes] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  // Built-in New Product Modal state (replaces window.prompt)
  const [isNewItemModalOpen, setIsNewItemModalOpen] = useState(false);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<string>(CATEGORIES[0] || 'Rolamentos');
  const [formUnit, setFormUnit] = useState('Un');
  const [formMinStock, setFormMinStock] = useState<number>(2);
  const [formCurrentStock, setFormCurrentStock] = useState<number>(1);
  const [formLocation, setFormLocation] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const selectedItem = useMemo(
    () => (selectedItemId ? items.find(i => i.id === selectedItemId) || null : null),
    [items, selectedItemId]
  );

  // Open new item modal when triggered from parent header button
  useEffect(() => {
    if (openNewItemTrigger > 0) {
      setFormCode(`PÇ-${Math.floor(1000 + Math.random() * 9000)}`);
      setFormName('');
      setFormCategory(CATEGORIES[0] || 'Rolamentos');
      setFormUnit('Un');
      setFormMinStock(2);
      setFormCurrentStock(1);
      setFormLocation('');
      setFormImageUrl('');
      setIsNewItemModalOpen(true);
    }
  }, [openNewItemTrigger, CATEGORIES]);

  // Focus checkout or search when triggered from parent header "Dar Baixa" button
  useEffect(() => {
    if (focusCheckoutTrigger > 0) {
      if (selectedItem) {
        qtyInputRef.current?.focus();
      } else {
        searchInputRef.current?.focus();
      }
    }
  }, [focusCheckoutTrigger, selectedItem]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  // Quick filter items for counter search
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(
      i =>
        i.name.toLowerCase().includes(q) ||
        i.code.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  // Handle Counter Withdrawal (Baixa)
  const handleCounterWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      showFeedback('error', 'Selecione um produto na lista ao lado para dar baixa.');
      return;
    }
    const qty = Number(withdrawalQty);
    if (qty <= 0) {
      showFeedback('error', 'Informe uma quantidade válida maior que zero.');
      return;
    }
    if (qty > selectedItem.currentStock) {
      showFeedback(
        'error',
        `Quantidade solicitada (${qty}) é maior que o saldo disponível (${selectedItem.currentStock} ${selectedItem.unit}).`
      );
      return;
    }

    const updatedStock = selectedItem.currentStock - qty;
    const nowIso = new Date().toISOString();
    setItems(prev =>
      prev.map(i =>
        i.id === selectedItem.id ? { ...i, currentStock: updatedStock, updatedAt: nowIso } : i
      )
    );

    const sectorMatch =
      machineDest.toLowerCase().includes('cast') || machineDest.toLowerCase().includes('extrusora')
        ? 'Extrusão'
        : machineDest.toLowerCase().includes('fita')
        ? 'Corte de Fita'
        : 'Manutenção';

    const tx: MaintenanceInventoryTransaction = {
      id: `tx-${Date.now()}`,
      itemId: selectedItem.id,
      itemName: selectedItem.name,
      itemCode: selectedItem.code,
      type: 'retirada',
      quantity: qty,
      machine: machineDest,
      sector: sectorMatch,
      technician: mechanicName.trim() || loggedUser?.name || 'Balcão Almoxarifado',
      date: nowIso.slice(0, 10),
      notes: withdrawalNotes.trim() || 'Retirada rápida no balcão',
      unitCost: selectedItem.unitCost,
      updatedAt: nowIso,
      userId: loggedUser?.id,
    };

    setTransactions(prev => [tx, ...prev]);

    setWithdrawalQty(1);
    setWithdrawalNotes('');
    setMechanicName('');
    setSelectedItemId(null);

    showFeedback(
      'success',
      `Baixa de ${qty} ${selectedItem.unit} de "${selectedItem.name}" registrada para ${machineDest}.`
    );
  };

  // Handle New Product File / Camera Upload
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = uploadEvent => {
      const result = uploadEvent.target?.result as string;
      if (result) setFormImageUrl(result);
    };
    reader.readAsDataURL(file);
  };

  // Save new product from counter modal
  const handleCreateNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formName.trim()) {
      showFeedback('error', 'Informe o código SKU e o nome do produto.');
      return;
    }

    const nowIso = new Date().toISOString();
    const initialQty = Math.max(0, Number(formCurrentStock) || 0);
    const newItem: MaintenanceInventoryItem = {
      id: `inv-${Date.now()}`,
      code: formCode.trim().toUpperCase(),
      name: formName.trim(),
      category: formCategory,
      unit: formUnit.trim() || 'Un',
      minStock: Math.max(0, Number(formMinStock) || 0),
      currentStock: initialQty,
      unitCost: 0,
      location: formLocation.trim(),
      imageUrl: formImageUrl.trim(),
      updatedAt: nowIso,
      userId: loggedUser?.id,
    };

    setItems(prev => [newItem, ...prev]);

    if (initialQty > 0) {
      const tx: MaintenanceInventoryTransaction = {
        id: `tx-${Date.now()}`,
        itemId: newItem.id,
        itemName: newItem.name,
        itemCode: newItem.code,
        type: 'entrada',
        quantity: initialQty,
        machine: 'Geral / Oficina / Manutenção',
        sector: 'Manutenção',
        technician: loggedUser?.name || 'Balcão Almoxarifado',
        date: nowIso.slice(0, 10),
        notes: 'Cadastro inicial no balcão',
        unitCost: 0,
        updatedAt: nowIso,
        userId: loggedUser?.id,
      };
      setTransactions(prev => [tx, ...prev]);
    }

    setIsNewItemModalOpen(false);
    setSelectedItemId(newItem.id);
    showFeedback('success', `Produto "${newItem.name}" (${newItem.code}) cadastrado no estoque.`);
  };

  return (
    <div className="lg:h-full flex flex-col gap-2.5 min-h-0 lg:overflow-hidden">
      {/* Inline Non-Blocking Feedback Toast */}
      {feedback && (
        <div
          className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 shadow-xs shrink-0 animate-in fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Top Row: Search Catalog (Left) + Checkout Panel (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 shrink-0">
        {/* Left Column: Product Finder (6 cols) */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-300/90 shadow-sm p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
              <Search size={14} className="text-blue-600" />
              <span>Pesquisar Produto no Balcão</span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                {searchResults.length} {searchResults.length === 1 ? 'item' : 'itens'}
              </span>
              {onOpenNewItemModal && (
                <button
                  type="button"
                  onClick={onOpenNewItemModal}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-wide flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus size={12} />
                  <span>Cadastrar</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Digite o código (ex: ROL-6204) ou nome da peça..."
              className="w-full pl-8 pr-8 py-1.5 rounded-xl bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Shows ~3 items directly with internal scrollbar for the rest */}
          <div className="h-[164px] overflow-y-auto custom-scrollbar pr-1 space-y-1.5">
            {searchResults.map(item => {
              const isSelected = selectedItemId === item.id;
              const isLow = item.currentStock <= item.minStock;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedItemId(prev => (prev === item.id ? null : item.id));
                    setWithdrawalQty(1);
                  }}
                  className={`px-3 py-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-400 shadow-2xs'
                      : 'bg-slate-50/70 border-slate-200 hover:bg-blue-50/40 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.imageUrl ? (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setZoomedImageUrl(item.imageUrl || null);
                        }}
                        title="Ampliar foto do produto"
                        className="w-10 h-10 rounded-lg overflow-hidden border border-slate-300 shrink-0 bg-white relative group cursor-zoom-in"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Maximize2 size={11} />
                        </span>
                      </button>
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                        <Package size={16} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-mono font-bold text-blue-700">{item.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium truncate">{item.category}</span>
                        {item.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{item.location}</span>
                          </>
                        )}
                      </div>
                      <h4 className="font-bold text-slate-900 text-xs truncate">{item.name}</h4>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <div className={`text-sm font-black ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>
                      {item.currentStock}{' '}
                      <span className="text-[11px] font-semibold text-slate-500">{item.unit}</span>
                    </div>
                    {isLow && (
                      <span className="text-[9px] font-black uppercase text-rose-600 block leading-none">
                        Baixo
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {searchResults.length === 0 && (
              <div className="h-full flex items-center justify-center text-center text-slate-500 font-medium text-xs">
                Nenhum produto encontrado para &quot;{searchQuery}&quot;
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Compact Checkout Panel (6 cols) */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-300/90 shadow-sm p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 mb-2.5">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-blue-600" />
              <span>Balcão de Saída (Dar Baixa)</span>
            </h3>
            {selectedItem ? (
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="text-[11px] font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <X size={12} />
                <span>Limpar seleção</span>
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-slate-500">Atendimento Imediato</span>
            )}
          </div>

          {selectedItem ? (
            <form onSubmit={handleCounterWithdrawal} className="flex-1 flex flex-col justify-between gap-2.5">
              {/* Selected Item Strip */}
              <div className="px-3 py-2 rounded-xl bg-blue-50/90 border border-blue-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                    <span className="font-mono font-bold text-blue-800">{selectedItem.code}</span>
                    {selectedItem.location && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{selectedItem.location}</span>
                      </>
                    )}
                  </div>
                  <h4 className="font-black text-slate-900 text-xs truncate">{selectedItem.name}</h4>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Disponível</span>
                  <span className="text-xs font-black text-emerald-700">
                    {selectedItem.currentStock} {selectedItem.unit}
                  </span>
                </div>
              </div>

              {/* Compact 2-column form fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Quantidade a Retirar *
                  </label>
                  <input
                    ref={qtyInputRef}
                    type="number"
                    min="1"
                    max={Math.max(1, selectedItem.currentStock)}
                    required
                    value={withdrawalQty}
                    onChange={e => setWithdrawalQty(Number(e.target.value))}
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-1.5 text-sm font-black text-slate-900 tabular-nums outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Máquina / Destino *
                  </label>
                  <select
                    value={machineDest}
                    onChange={e => setMachineDest(e.target.value)}
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  >
                    {MACHINES_LIST.map(m => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Técnico / Mecânico *
                  </label>
                  <input
                    type="text"
                    required
                    value={mechanicName}
                    onChange={e => setMechanicName(e.target.value)}
                    placeholder="Nome do colaborador"
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Motivo / OS / Obs.
                  </label>
                  <input
                    type="text"
                    value={withdrawalNotes}
                    onChange={e => setWithdrawalNotes(e.target.value)}
                    placeholder="Ex: Troca preventiva / OS #4892"
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Minus size={14} />
                <span>Confirmar Baixa no Balcão</span>
              </button>
            </form>
          ) : (
            <div className="flex-1 min-h-[190px] flex flex-col items-center justify-center text-center px-4 bg-slate-50/80 rounded-xl border border-dashed border-slate-300">
              <Package className="w-8 h-8 text-slate-400 mb-2" />
              <p className="text-xs font-bold text-slate-700">Nenhum produto selecionado</p>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-xs">
                Clique em uma peça na lista ao lado para exibir os dados e registrar a saída no balcão.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent 4 Movements (Always Visible on Single Screen) */}
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-slate-300/90 shadow-sm p-3.5 flex flex-col gap-2 overflow-hidden">
        <div className="flex items-center justify-between shrink-0">
          <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <History size={15} className="text-blue-600" />
            <span>Últimas Movimentações Realizadas no Balcão</span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            Exibindo até 4 recentes · {transactions.length} total
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-600">
                <th className="py-2 px-3">Data</th>
                <th className="py-2 px-3">Tipo</th>
                <th className="py-2 px-3">Produto</th>
                <th className="py-2 px-3 text-right">Qtd</th>
                <th className="py-2 px-3">Máquina</th>
                <th className="py-2 px-3">Técnico</th>
                <th className="py-2 px-3">Observações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {transactions.slice(0, 4).map(tx => (
                <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-1.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {tx.date}
                  </td>
                  <td className="py-1.5 px-3 whitespace-nowrap">
                    <span
                      className={`font-black text-[10px] uppercase ${
                        tx.type === 'retirada' ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {tx.type === 'retirada' ? 'Retirada' : 'Entrada'}
                    </span>
                  </td>
                  <td className="py-1.5 px-3 font-bold text-slate-900 truncate max-w-[240px]">
                    {tx.itemCode ? (
                      <span className="font-mono text-blue-700 mr-1">[{tx.itemCode}]</span>
                    ) : null}
                    {tx.itemName}
                  </td>
                  <td
                    className={`py-1.5 px-3 text-right font-black tabular-nums whitespace-nowrap ${
                      tx.type === 'retirada' ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {tx.type === 'retirada' ? `-${tx.quantity}` : `+${tx.quantity}`}
                  </td>
                  <td className="py-1.5 px-3 font-semibold text-slate-700 truncate max-w-[160px]">
                    {tx.machine}
                  </td>
                  <td className="py-1.5 px-3 text-slate-600 truncate max-w-[140px]">
                    {tx.technician}
                  </td>
                  <td className="py-1.5 px-3 text-slate-500 truncate max-w-[200px]">
                    {tx.notes || '-'}
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500 font-medium text-xs">
                    Nenhuma movimentação registrada no balcão ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Zoomed Product Image */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs"
          onClick={() => setZoomedImageUrl(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-white rounded-2xl overflow-hidden p-3 border border-slate-300 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-200">
              <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                Visualização da Peça
              </span>
              <button
                type="button"
                onClick={() => setZoomedImageUrl(null)}
                className="text-slate-500 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-2 flex items-center justify-center bg-slate-100 rounded-xl mt-2 max-h-[70vh]">
              <img
                src={zoomedImageUrl}
                alt="Produto Ampliado"
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[65vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Built-In Cadastrar Novo Produto */}
      {isNewItemModalOpen && (
        <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-300 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 bg-blue-600 text-white flex items-center justify-between shrink-0">
              <h3 className="text-sm font-black uppercase tracking-wider">
                Cadastrar Novo Produto no Almoxarifado
              </h3>
              <button
                type="button"
                onClick={() => setIsNewItemModalOpen(false)}
                className="text-blue-100 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateNewItem} className="p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Código SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={e => setFormCode(e.target.value)}
                    placeholder="Ex: ROL-6205"
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 uppercase outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Categoria *
                  </label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value)}
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500"
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                  Nome / Descrição do Produto *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="Ex: Rolamento de Esferas 6205 2RS"
                  className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              {/* Photo Upload: File, Camera, or URL */}
              <div className="p-3 rounded-xl bg-slate-100/80 border border-slate-300 space-y-2">
                <span className="block text-[10px] font-black uppercase text-slate-700">
                  Foto do Produto (Opcional)
                </span>
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-xl border border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {formImageUrl ? (
                      <img
                        src={formImageUrl}
                        alt="Preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-slate-300" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <input
                      type="url"
                      value={formImageUrl}
                      onChange={e => setFormImageUrl(e.target.value)}
                      placeholder="Cole a URL da imagem da internet..."
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-500"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageFileChange}
                      />
                      <input
                        ref={cameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={handleImageFileChange}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Upload size={12} className="text-blue-600" />
                        <span>Arquivo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Camera size={12} className="text-blue-600" />
                        <span>Câmera</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Unidade *
                  </label>
                  <input
                    type="text"
                    required
                    value={formUnit}
                    onChange={e => setFormUnit(e.target.value)}
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Est. Mínimo
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formMinStock}
                    onChange={e => setFormMinStock(Number(e.target.value))}
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 tabular-nums outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                    Qtd Inicial *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formCurrentStock}
                    onChange={e => setFormCurrentStock(Number(e.target.value))}
                    className="w-full bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 tabular-nums outline-none focus:bg-white focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase text-slate-700 mb-1">
                  Localização no Almoxarifado
                </label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={e => setFormLocation(e.target.value)}
                  placeholder="Ex: Prateleira A1"
                  className="w-full bg-slate-100 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:bg-white focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsNewItemModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold uppercase cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase shadow-xs cursor-pointer"
                >
                  Cadastrar Produto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
