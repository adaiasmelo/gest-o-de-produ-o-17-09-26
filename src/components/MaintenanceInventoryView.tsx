import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Package, Plus, Minus, Search, Filter, AlertTriangle, TrendingDown, TrendingUp,
  Wrench, FileText, Download, Calendar, User, CheckCircle2, X, RefreshCw, Layers,
  DollarSign, MapPin, Tag, ShieldAlert, Check, Edit2, Trash2, BarChart3, History,
  Image as ImageIcon, Upload, Camera, ExternalLink, Maximize2
} from 'lucide-react';


import { MaintenanceInventoryItem, MaintenanceInventoryTransaction, MaintenanceInventoryCategory, SystemUser } from '../types';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface MaintenanceInventoryViewProps {
  loggedUser: SystemUser | null;
  systemLogo?: string;
  systemName?: string;
}

const DEFAULT_INVENTORY_ITEMS: MaintenanceInventoryItem[] = [
  { id: 'inv-1', code: 'ROL-6204', name: 'Rolamento Rigido de Esferas 6204 2RS', category: 'Rolamentos', unit: 'Un', minStock: 4, currentStock: 14, unitCost: 35.50, location: 'Almoxarifado Prateleira A1', imageUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=300&auto=format&fit=crop&q=80', updatedAt: new Date().toISOString() },
  { id: 'inv-2', code: 'ROL-6308', name: 'Rolamento de Esferas 6308 C3', category: 'Rolamentos', unit: 'Un', minStock: 2, currentStock: 5, unitCost: 120.00, location: 'Almoxarifado Prateleira A2', imageUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=300&auto=format&fit=crop&q=80', updatedAt: new Date().toISOString() },
  { id: 'inv-3', code: 'PAR-M830', name: 'Parafuso Allen Cab. Cilíndrica M8x30 Inox', category: 'Fixadores & Parafusos', unit: 'Pç', minStock: 50, currentStock: 220, unitCost: 1.80, location: 'Gaveteiro B1', imageUrl: 'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?w=300&auto=format&fit=crop&q=80', updatedAt: new Date().toISOString() },
  { id: 'inv-4', code: 'MAN-PU8', name: 'Mangueira Poliuretano (PU) Azul 8mm', category: 'Mangueiras', unit: 'Metros', minStock: 20, currentStock: 85, unitCost: 8.50, location: 'Suporte Rolos M-02', imageUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=300&auto=format&fit=crop&q=80', updatedAt: new Date().toISOString() },
  { id: 'inv-5', code: 'CON-ENG8', name: 'Conexão Engate Rápido Reto 8mm x 1/4', category: 'Conexões & Tubos', unit: 'Un', minStock: 10, currentStock: 38, unitCost: 14.20, location: 'Gaveteiro C4', imageUrl: 'https://images.unsplash.com/photo-1616401784845-180882ba9ba8?w=300&auto=format&fit=crop&q=80', updatedAt: new Date().toISOString() },
  { id: 'inv-6', code: 'COR-HTD8M', name: 'Correia Sincronizada HTD 8M 1120', category: 'Diversos', unit: 'Un', minStock: 2, currentStock: 6, unitCost: 245.00, location: 'Prateleira Especial D', imageUrl: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?w=300&auto=format&fit=crop&q=80', updatedAt: new Date().toISOString() },
];

const MACHINES_LIST = [
  'Extrusora Cast 1',
  'Extrusora Cast 2',
  'Corte de Fita Lintech',
  'Corte de Fita Wultec / Autech',
  'Corte de Fita Ghezzi',
  'Recicladora Erema',
  'Geral / Oficina / Manutenção',
];

const CATEGORIES: MaintenanceInventoryCategory[] = [
  'Rolamentos',
  'Fixadores & Parafusos',
  'Conexões & Tubos',
  'Mangueiras',
  'Elétrica',
  'Hidráulica',
  'Pneumática',
  'Ferramentas',
  'Diversos',
];

export const MaintenanceInventoryView: React.FC<MaintenanceInventoryViewProps> = ({
  loggedUser,
  systemLogo,
  systemName = 'MANUPACKAGING'
}) => {
  const [items, setItems] = useState<MaintenanceInventoryItem[]>(() => {
    try {
      const stored = localStorage.getItem('manupackaging_maintenance_inventory_items');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_INVENTORY_ITEMS;
  });

  const [transactions, setTransactions] = useState<MaintenanceInventoryTransaction[]>(() => {
    try {
      const stored = localStorage.getItem('manupackaging_maintenance_inventory_transactions');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('manupackaging_maintenance_inventory_items', JSON.stringify(items));
    } catch {}
  }, [items]);

  useEffect(() => {
    try {
      localStorage.setItem('manupackaging_maintenance_inventory_transactions', JSON.stringify(transactions));
    } catch {}
  }, [transactions]);

  const [activeTab, setActiveTab] = useState<'catalog' | 'transactions' | 'indicators'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todos');

  // Lightbox / Image Zoom Modal state
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);

  // Modals state
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaintenanceInventoryItem | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<string>('Rolamentos');
  const [formUnit, setFormUnit] = useState('Un');
  const [formMinStock, setFormMinStock] = useState<number>(5);
  const [formCurrentStock, setFormCurrentStock] = useState<number>(10);
  const [formUnitCost, setFormUnitCost] = useState<number>(0);
  const [formLocation, setFormLocation] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');

  // Camera capture ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Withdrawal Modal state
  const [isWithdrawalModalOpen, setIsWithdrawalModalOpen] = useState(false);
  const [selectedItemForWithdrawal, setSelectedItemForWithdrawal] = useState<MaintenanceInventoryItem | null>(null);
  const [withdrawalQty, setWithdrawalQty] = useState<number>(1);
  const [withdrawalMachine, setWithdrawalMachine] = useState<string>('Extrusora Cast 1');
  const [withdrawalTechnician, setWithdrawalTechnician] = useState<string>(loggedUser?.name || '');
  const [withdrawalNotes, setWithdrawalNotes] = useState<string>('');

  // Add Stock (Entrada) Modal state
  const [isAddStockModalOpen, setIsAddStockModalOpen] = useState(false);
  const [selectedItemForAddStock, setSelectedItemForAddStock] = useState<MaintenanceInventoryItem | null>(null);
  const [addStockQty, setAddStockQty] = useState<number>(10);
  const [addStockNotes, setAddStockNotes] = useState<string>('Compra / Reposição de Almoxarifado');

  // Filtered items
  const filteredItems = useMemo(() => {
    return items.filter(i => {
      const matchesSearch = i.name.toLowerCase().includes(searchQuery.toLowerCase()) || i.code.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCat = categoryFilter === 'Todos' || i.category === categoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [items, searchQuery, categoryFilter]);

  // KPIs
  const totalItemsCount = items.length;
  const totalStockUnits = items.reduce((acc, i) => acc + (Number(i.currentStock) || 0), 0);
  const totalInventoryValue = items.reduce((acc, i) => acc + ((Number(i.currentStock) || 0) * (Number(i.unitCost) || 0)), 0);
  const lowStockCount = items.filter(i => (Number(i.currentStock) || 0) <= (Number(i.minStock) || 0)).length;

  // Handle Image File Upload (PC or Mobile)
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const result = uploadEvent.target?.result as string;
      if (result) {
        setFormImageUrl(result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Handle Save Item (Create or Update)
  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formCode.trim()) {
      alert('Por favor, informe o código e o nome do produto.');
      return;
    }

    if (editingItem) {
      setItems(prev => prev.map(i => i.id === editingItem.id ? {
        ...i,
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        category: formCategory,
        unit: formUnit.trim(),
        minStock: Number(formMinStock) || 0,
        currentStock: Number(formCurrentStock) || 0,
        unitCost: Number(formUnitCost) || 0,
        location: formLocation.trim(),
        imageUrl: formImageUrl.trim(),
        updatedAt: new Date().toISOString()
      } : i));
    } else {
      const newItem: MaintenanceInventoryItem = {
        id: `inv-${Date.now()}`,
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        category: formCategory,
        unit: formUnit.trim() || 'Un',
        minStock: Number(formMinStock) || 5,
        currentStock: Number(formCurrentStock) || 0,
        unitCost: Number(formUnitCost) || 0,
        location: formLocation.trim(),
        imageUrl: formImageUrl.trim(),
        updatedAt: new Date().toISOString(),
        userId: loggedUser?.id
      };
      setItems(prev => [newItem, ...prev]);

      if (newItem.currentStock > 0) {
        const tx: MaintenanceInventoryTransaction = {
          id: `tx-${Date.now()}`,
          itemId: newItem.id,
          itemName: newItem.name,
          itemCode: newItem.code,
          type: 'entrada',
          quantity: newItem.currentStock,
          machine: 'Geral / Oficina / Manutenção',
          sector: 'Manutenção',
          technician: loggedUser?.name || 'Sistema',
          date: new Date().toISOString().slice(0, 10),
          notes: 'Cadastro inicial / Saldo de partida',
          unitCost: newItem.unitCost,
          updatedAt: new Date().toISOString(),
          userId: loggedUser?.id
        };
        setTransactions(prev => [tx, ...prev]);
      }
    }

    setIsItemModalOpen(false);
    setEditingItem(null);
    setFormCode('');
    setFormName('');
    setFormMinStock(5);
    setFormCurrentStock(10);
    setFormUnitCost(0);
    setFormLocation('');
    setFormImageUrl('');
  };

  const handleOpenEditItem = (item: MaintenanceInventoryItem) => {
    setEditingItem(item);
    setFormCode(item.code);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormUnit(item.unit);
    setFormMinStock(item.minStock);
    setFormCurrentStock(item.currentStock);
    setFormUnitCost(item.unitCost || 0);
    setFormLocation(item.location || '');
    setFormImageUrl(item.imageUrl || '');
    setIsItemModalOpen(true);
  };

  const handleDeleteItem = (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir este item do estoque de manutenção?')) {
      setItems(prev => prev.filter(i => i.id !== id));
    }
  };

  // Handle Withdrawal (Retirada)
  const handleExecuteWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForWithdrawal) return;
    const qty = Number(withdrawalQty);
    if (qty <= 0) {
      alert('Informe uma quantidade válida para retirada.');
      return;
    }
    if (qty > selectedItemForWithdrawal.currentStock) {
      alert(`Quantidade solicitada (${qty}) é maior que o estoque atual em mãos (${selectedItemForWithdrawal.currentStock}).`);
      return;
    }

    const updatedStock = selectedItemForWithdrawal.currentStock - qty;

    setItems(prev => prev.map(i => i.id === selectedItemForWithdrawal.id ? { ...i, currentStock: updatedStock, updatedAt: new Date().toISOString() } : i));

    const sectorMatch = withdrawalMachine.toLowerCase().includes('cast') || withdrawalMachine.toLowerCase().includes('extrusora') ? 'Extrusão' : withdrawalMachine.toLowerCase().includes('fita') ? 'Corte de Fita' : withdrawalMachine.toLowerCase().includes('erema') ? 'Reciclagem' : 'Manutenção';

    const tx: MaintenanceInventoryTransaction = {
      id: `tx-${Date.now()}`,
      itemId: selectedItemForWithdrawal.id,
      itemName: selectedItemForWithdrawal.name,
      itemCode: selectedItemForWithdrawal.code,
      type: 'retirada',
      quantity: qty,
      machine: withdrawalMachine,
      sector: sectorMatch,
      technician: withdrawalTechnician.trim() || loggedUser?.name || 'Técnico Manutenção',
      date: new Date().toISOString().slice(0, 10),
      notes: withdrawalNotes.trim() || 'Retirada de material para manutenção industrial',
      unitCost: selectedItemForWithdrawal.unitCost,
      updatedAt: new Date().toISOString(),
      userId: loggedUser?.id
    };

    setTransactions(prev => [tx, ...prev]);
    setIsWithdrawalModalOpen(false);
    setSelectedItemForWithdrawal(null);
    setWithdrawalQty(1);
    setWithdrawalNotes('');
  };

  // Handle Add Stock (Entrada)
  const handleExecuteAddStock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAddStock) return;
    const qty = Number(addStockQty);
    if (qty <= 0) {
      alert('Informe uma quantidade válida para entrada.');
      return;
    }

    const updatedStock = selectedItemForAddStock.currentStock + qty;

    setItems(prev => prev.map(i => i.id === selectedItemForAddStock.id ? { ...i, currentStock: updatedStock, updatedAt: new Date().toISOString() } : i));

    const tx: MaintenanceInventoryTransaction = {
      id: `tx-${Date.now()}`,
      itemId: selectedItemForAddStock.id,
      itemName: selectedItemForAddStock.name,
      itemCode: selectedItemForAddStock.code,
      type: 'entrada',
      quantity: qty,
      machine: 'Geral / Oficina / Manutenção',
      sector: 'Manutenção',
      technician: loggedUser?.name || 'Almoxarifado',
      date: new Date().toISOString().slice(0, 10),
      notes: addStockNotes.trim() || 'Reposição de estoque',
      unitCost: selectedItemForAddStock.unitCost,
      updatedAt: new Date().toISOString(),
      userId: loggedUser?.id
    };

    setTransactions(prev => [tx, ...prev]);
    setIsAddStockModalOpen(false);
    setSelectedItemForAddStock(null);
    setAddStockQty(10);
    setAddStockNotes('Reposição de estoque');
  };

  // Export PDF Report for Inventory & Consumption
  const handleExportPdfReport = () => {
    try {
      const doc = new jsPDF('landscape', 'mm', 'a4');
      const nowStr = new Date().toLocaleDateString('pt-BR');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(6, 82, 102);
      doc.text(`${systemName} — RELATÓRIO DE ESTOQUE & CONSUMO DE MANUTENÇÃO`, 14, 15);

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text(`Gerado em: ${nowStr} | Total de Itens Cadastrados: ${totalItemsCount} | Valor Total Estimado: R$ ${totalInventoryValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`, 14, 22);

      // Table 1: Inventory Items Catalog
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(30, 41, 59);
      doc.text('1. Posição Atual do Almoxarifado de Manutenção', 14, 32);

      const catalogRows = items.map(i => [
        i.code,
        i.name,
        i.category,
        `${i.currentStock} ${i.unit}`,
        `${i.minStock} ${i.unit}`,
        i.currentStock <= i.minStock ? 'ESTOQUE BAIXO ⚠️' : 'Normal ✅',
        i.unitCost ? `R$ ${Number(i.unitCost).toFixed(2)}` : '-',
        i.location || '-'
      ]);

      autoTable(doc, {
        startY: 36,
        head: [['Código', 'Descrição do Produto', 'Categoria', 'Estoque Atual', 'Est. Mínimo', 'Status', 'Custo Unit.', 'Localização']],
        body: catalogRows,
        theme: 'grid',
        headStyles: { fillColor: [6, 82, 102], textColor: 255, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
        alternateRowStyles: { fillColor: [244, 248, 249] }
      });

      // Table 2: Recent Transactions / Withdrawals
      const finalY = (doc as any).lastAutoTable?.finalY || 120;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(30, 41, 59);
      doc.text('2. Histórico de Movimentações & Retiradas por Máquina', 14, finalY + 14);

      const txRows = transactions.length > 0 ? transactions.slice(0, 50).map(t => [
        t.date,
        t.type === 'retirada' ? 'RETIRADA 📤' : t.type === 'entrada' ? 'ENTRADA 📥' : 'AJUSTE ⚙️',
        t.itemCode ? `${t.itemCode} - ${t.itemName}` : t.itemName,
        `${t.quantity}`,
        t.machine,
        t.technician,
        t.notes || '-'
      ]) : [['-', 'Nenhuma movimentação registrada', '-', '-', '-', '-', '-']];

      autoTable(doc, {
        startY: finalY + 18,
        head: [['Data', 'Tipo', 'Produto', 'Qtd', 'Máquina Destino', 'Técnico / Responsável', 'Observações / OS']],
        body: txRows,
        theme: 'grid',
        headStyles: { fillColor: [157, 187, 40], textColor: 30, fontStyle: 'bold', fontSize: 9 },
        bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
        alternateRowStyles: { fillColor: [248, 250, 252] }
      });

      doc.save(`Estoque_Manutencao_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Erro ao gerar PDF de estoque:', err);
      alert('Erro ao gerar relatório em PDF.');
    }
  };

  // Consumption by Machine Aggregates
  const consumptionByMachine = useMemo(() => {
    const map: Record<string, { totalWithdrawals: number; itemsCount: number; list: MaintenanceInventoryTransaction[] }> = {};
    MACHINES_LIST.forEach(m => {
      map[m] = { totalWithdrawals: 0, itemsCount: 0, list: [] };
    });

    transactions.filter(t => t.type === 'retirada').forEach(t => {
      const mach = t.machine || 'Geral / Oficina / Manutenção';
      if (!map[mach]) {
        map[mach] = { totalWithdrawals: 0, itemsCount: 0, list: [] };
      }
      map[mach].totalWithdrawals += Number(t.quantity) || 0;
      map[mach].itemsCount += 1;
      map[mach].list.push(t);
    });

    return map;
  }, [transactions]);

  return (
    <div className="space-y-6">
      {/* Top Header & Actions Bar */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800 text-xs font-black uppercase tracking-wider mb-2">
                <Package className="w-4 h-4 text-cyan-600" />
                Almoxarifado &amp; Peças Industriais
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Controle de Estoque de Manutenção</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Gerenciamento de rolamentos, parafusos, conexões, mangueiras e rastreio de consumo por máquina.</p>
            </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <button
            type="button"
            onClick={() => {
              if (items.length > 0) {
                setSelectedItemForWithdrawal(items[0]);
                setWithdrawalQty(1);
                setIsWithdrawalModalOpen(true);
              } else {
                alert('Cadastre um produto primeiro para poder dar baixa.');
              }
            }}
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Minus size={15} />
            <span>Fazer Retirada / Baixa</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportPdfReport()}
            className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Download size={15} />
            <span>Baixar Relatório PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setFormCode(`PÇ-${Math.floor(1000 + Math.random() * 9000)}`);
              setFormName('');
              setFormCategory('Rolamentos');
              setFormUnit('Un');
              setFormMinStock(5);
              setFormCurrentStock(15);
              setFormUnitCost(0);
              setFormLocation('Almoxarifado Principal');
              setFormImageUrl('');
              setIsItemModalOpen(true);
            }}
            className="flex-1 md:flex-none px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
          >
            <Plus size={16} />
            <span>Cadastrar Produto</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-black uppercase tracking-wider text-slate-400">Total de Itens</span>
            <div className="text-2xl sm:text-3xl font-black text-slate-900">{totalItemsCount}</div>
            <p className="text-[11px] text-slate-500 font-medium">Cadastrados no catálogo</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-600 flex items-center justify-center">
            <Package size={24} />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-black uppercase tracking-wider text-slate-400">Unidades em Estoque</span>
            <div className="text-2xl sm:text-3xl font-black text-emerald-600">{totalStockUnits.toLocaleString('pt-BR')}</div>
            <p className="text-[11px] text-slate-500 font-medium">Soma de saldos atuais</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Layers size={24} />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-black uppercase tracking-wider text-slate-400">Valor Estimado</span>
            <div className="text-2xl sm:text-3xl font-black text-blue-600">
              R$ {totalInventoryValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-slate-500 font-medium">Patrimônio em peças</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <DollarSign size={24} />
          </div>
        </div>

        <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-xs font-black uppercase tracking-wider text-rose-500">Atenção / Reposição</span>
              <div className="text-2xl sm:text-3xl font-black text-rose-600">{lowStockCount}</div>
              <p className="text-[11px] text-rose-500 font-medium">Itens abaixo do mínimo</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
          </div>
      </div>

      {/* Sub-tabs switch */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2 max-w-lg">
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'catalog' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Package size={15} />
          <span>Catálogo &amp; Estoque</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('transactions')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'transactions' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <History size={15} />
          <span>Extrato de Movimentações</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('indicators')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activeTab === 'indicators' ? 'bg-cyan-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <BarChart3 size={15} />
          <span>Indicadores por Máquina</span>
        </button>
      </div>

      {/* TAB 1: CATALOG & STOCK */}
      {activeTab === 'catalog' && (
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar por código ou nome do produto..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-cyan-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-cyan-500"
              >
                <option value="Todos">Todas as Categorias</option>
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-black uppercase tracking-wider text-slate-600">
                  <th className="py-3.5 px-4 w-16 text-center">Foto</th>
                  <th className="py-3.5 px-4">Código / SKU</th>
                  <th className="py-3.5 px-4">Produto</th>
                  <th className="py-3.5 px-4">Categoria</th>
                  <th className="py-3.5 px-4 text-center">Estoque Atual</th>
                  <th className="py-3.5 px-4 text-center">Est. Mínimo</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Custo Unit.</th>
                  <th className="py-3.5 px-4 text-center">Ações Rápidas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredItems.map(item => {
                  const isLow = item.currentStock <= item.minStock;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-center">
                        {item.imageUrl ? (
                          <div 
                            onClick={() => setZoomedImageUrl(item.imageUrl!)}
                            className="w-11 h-11 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-2xs cursor-pointer group relative mx-auto flex items-center justify-center hover:ring-2 hover:ring-cyan-500 transition-all"
                            title="Clique para ampliar a imagem"
                          >
                            <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300" />
                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <Maximize2 size={12} />
                            </div>
                          </div>
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mx-auto" title="Sem foto">
                            <ImageIcon size={18} />
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-cyan-700">{item.code}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.name}</div>
                        {item.location && <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1"><MapPin size={11} /> {item.location}</div>}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">{item.category}</span>
                      </td>
                      <td className="py-3.5 px-4 text-center font-black text-base text-slate-900">
                        {item.currentStock} <span className="text-xs font-normal text-slate-500">{item.unit}</span>
                      </td>
                      <td className="py-3.5 px-4 text-center text-slate-600 font-semibold">
                        {item.minStock} {item.unit}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {isLow ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-black uppercase tracking-wider">
                            <AlertTriangle size={12} /> Baixo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black uppercase tracking-wider">
                            <CheckCircle2 size={12} /> Normal
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-700">
                        {item.unitCost ? `R$ ${Number(item.unitCost).toFixed(2)}` : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedItemForWithdrawal(item);
                              setWithdrawalQty(1);
                              setIsWithdrawalModalOpen(true);
                            }}
                            title="Fazer Retirada / Baixa para Máquina"
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Minus size={13} /> Retirar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedItemForAddStock(item);
                              setAddStockQty(10);
                              setIsAddStockModalOpen(true);
                            }}
                            title="Adicionar / Comprar Estoque"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus size={13} /> Entrar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditItem(item)}
                            title="Editar Produto"
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            title="Excluir Produto"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredItems.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-400 font-medium">
                      Nenhum produto encontrado no estoque.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TRANSACTIONS AUDIT TRAIL */}
      {activeTab === 'transactions' && (
        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">Extrato Completo de Movimentações (Entradas &amp; Retiradas)</h3>
            <span className="text-xs font-bold text-slate-500">{transactions.length} registros</span>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-black uppercase tracking-wider text-slate-600">
                  <th className="py-3.5 px-4">Data</th>
                  <th className="py-3.5 px-4">Tipo</th>
                  <th className="py-3.5 px-4">Produto</th>
                  <th className="py-3.5 px-4 text-center">Quantidade</th>
                  <th className="py-3.5 px-4">Máquina Destino</th>
                  <th className="py-3.5 px-4">Responsável</th>
                  <th className="py-3.5 px-4">Observações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {transactions.map(tx => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-slate-600">{tx.date}</td>
                    <td className="py-3.5 px-4">
                      {tx.type === 'retirada' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-black uppercase">Retirada 📤</span>
                      ) : tx.type === 'entrada' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black uppercase">Entrada 📥</span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-black uppercase">Ajuste ⚙️</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {tx.itemCode ? <span className="font-mono text-cyan-700 mr-1.5">[{tx.itemCode}]</span> : null}
                      {tx.itemName}
                    </td>
                    <td className="py-3.5 px-4 text-center font-black text-slate-900">
                      {tx.type === 'retirada' ? `-${tx.quantity}` : `+${tx.quantity}`}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-700">{tx.machine}</td>
                    <td className="py-3.5 px-4 text-slate-600">{tx.technician}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">{tx.notes || '-'}</td>
                  </tr>
                ))}
                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                      Nenhuma movimentação registrada no período.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INDICATORS / CONSUMPTION BY MACHINE */}
      {activeTab === 'indicators' && (
        <div className="space-y-6">
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/90 shadow-xs space-y-4">
            <div>
              <h3 className="text-base font-black text-slate-900 uppercase tracking-tight">Indicadores de Consumo de Peças por Máquina</h3>
              <p className="text-xs text-slate-500 mt-0.5">Visão consolidada de quanto cada equipamento recebeu de materiais de manutenção do almoxarifado.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {MACHINES_LIST.map(mach => {
                const data = consumptionByMachine[mach] || { totalWithdrawals: 0, itemsCount: 0, list: [] };
                return (
                  <div key={mach} className="p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase text-cyan-800 tracking-wider flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-cyan-600" />
                          {mach}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-[10px] font-black uppercase">
                          {data.itemsCount} baixas
                        </span>
                      </div>
                      <div className="text-3xl font-black text-slate-900 mt-2">
                        {data.totalWithdrawals} <span className="text-xs text-slate-500 font-normal">unidades/peças</span>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-2.5 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-600 uppercase">Últimos Materiais Retirados:</div>
                      {data.list.length > 0 ? (
                        data.list.slice(0, 3).map(tx => (
                          <div key={tx.id} className="text-xs text-slate-700 flex items-center justify-between bg-white p-2 rounded-xl border border-slate-200/60">
                            <span className="font-medium truncate max-w-[160px]" title={tx.itemName}>{tx.itemName}</span>
                            <span className="font-mono font-black text-rose-600 shrink-0">-{tx.quantity}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-slate-400 italic">Nenhum material retirado para esta máquina.</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LIGHTBOX / ZOOMED IMAGE */}
      {zoomedImageUrl && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200" onClick={() => setZoomedImageUrl(null)}>
          <div className="relative max-w-3xl w-full bg-slate-900 rounded-3xl overflow-hidden p-3 border border-slate-700 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-2 text-white">
              <span className="text-xs font-black uppercase tracking-wider text-slate-300">Visualização Ampliada do Produto</span>
              <button onClick={() => setZoomedImageUrl(null)} className="text-slate-400 hover:text-white p-1 rounded-xl bg-slate-800 hover:bg-slate-700 transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-2 flex items-center justify-center bg-black rounded-2xl min-h-[300px] max-h-[75vh]">
              <img src={zoomedImageUrl} alt="Produto Ampliado" className="max-w-full max-h-[70vh] object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT PRODUCT */}
      {isItemModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-6 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <h3 className="text-lg font-black uppercase tracking-tight">
                {editingItem ? 'Editar Produto de Manutenção' : 'Cadastrar Novo Produto no Almoxarifado'}
              </h3>
              <button onClick={() => setIsItemModalOpen(false)} className="text-slate-400 hover:text-white transition-colors">
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Código / SKU *</label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={e => setFormCode(e.target.value)}
                    placeholder="Ex: ROL-6204"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-slate-800 uppercase outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Categoria *</label>
                  <select
                    value={formCategory}
                    onChange={e => setFormCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Nome / Descrição Completa *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={e => setFormName(e.target.value)}
                  placeholder="Ex: Rolamento Rígido de Esferas 6204 2RS"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              {/* IMAGE ATTACHMENT SECTION */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <label className="block text-xs font-black uppercase text-slate-700 flex items-center justify-between">
                  <span>Foto / Imagem do Produto</span>
                  <span className="text-[10px] font-medium text-slate-400">Opcional</span>
                </label>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                  {/* Thumbnail preview */}
                  <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-2xs relative group">
                    {formImageUrl ? (
                      <>
                        <img src={formImageUrl} alt="Preview" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setFormImageUrl('')}
                          className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[10px] font-bold uppercase"
                        >
                          Remover
                        </button>
                      </>
                    ) : (
                      <ImageIcon className="w-8 h-8 text-slate-300" />
                    )}
                  </div>

                  <div className="flex-1 space-y-2 w-full">
                    {/* URL Input */}
                    <input
                      type="url"
                      value={formImageUrl}
                      onChange={e => setFormImageUrl(e.target.value)}
                      placeholder="Cole o link da imagem da internet (URL)..."
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                    />

                    {/* File / Camera Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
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
                        className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                      >
                        <Upload size={13} className="text-cyan-600" />
                        <span>Carregar do Computador / Celular</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="px-3 py-2 rounded-xl bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Camera size={13} className="text-cyan-600" />
                        <span>Tirar Foto (Câmera)</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Unidade *</label>
                  <input
                    type="text"
                    required
                    value={formUnit}
                    onChange={e => setFormUnit(e.target.value)}
                    placeholder="Un, Metros, Kg..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Estoque Mínimo *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formMinStock}
                    onChange={e => setFormMinStock(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Estoque Inicial *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formCurrentStock}
                    onChange={e => setFormCurrentStock(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Custo Unitário Estimado (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formUnitCost}
                    onChange={e => setFormUnitCost(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black uppercase text-slate-700 mb-1">Localização (Prateleira / Estante)</label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={e => setFormLocation(e.target.value)}
                    placeholder="Ex: Prateleira A1"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsItemModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer"
                >
                  {editingItem ? 'Salvar Alterações' : 'Cadastrar Produto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: WITHDRAWAL / BAIXA */}
      {isWithdrawalModalOpen && selectedItemForWithdrawal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 bg-rose-600 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest bg-rose-800 px-2 py-0.5 rounded-full">Saída de Material</span>
                <h3 className="text-lg font-black uppercase tracking-tight mt-1">Retirada para Manutenção</h3>
              </div>
              <button onClick={() => setIsWithdrawalModalOpen(false)} className="text-rose-200 hover:text-white transition-colors cursor-pointer">
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleExecuteWithdrawal} className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-mono font-bold text-cyan-700">{selectedItemForWithdrawal.code}</div>
                <div className="text-sm font-black text-slate-900">{selectedItemForWithdrawal.name}</div>
                <div className="text-xs text-slate-600 font-medium">Estoque Disponível: <strong className="text-emerald-700">{selectedItemForWithdrawal.currentStock} {selectedItemForWithdrawal.unit}</strong></div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Quantidade a Retirar *</label>
                <input
                  type="number"
                  min="1"
                  max={selectedItemForWithdrawal.currentStock}
                  required
                  value={withdrawalQty}
                  onChange={e => setWithdrawalQty(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-base font-black text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Máquina / Equipamento Destino *</label>
                <select
                  value={withdrawalMachine}
                  onChange={e => setWithdrawalMachine(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
                >
                  {MACHINES_LIST.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Técnico / Responsável pela Retirada *</label>
                <input
                  type="text"
                  required
                  value={withdrawalTechnician}
                  onChange={e => setWithdrawalTechnician(e.target.value)}
                  placeholder="Nome do mecânico ou eletricista"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Motivo / OS / Observações</label>
                <textarea
                  rows={2}
                  value={withdrawalNotes}
                  onChange={e => setWithdrawalNotes(e.target.value)}
                  placeholder="Ex: Troca preventiva de rolamento do motor principal..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-medium text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsWithdrawalModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer"
                >
                  Confirmar Retirada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD STOCK / ENTRADA */}
      {isAddStockModalOpen && selectedItemForAddStock && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-6 bg-emerald-600 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-800 px-2 py-0.5 rounded-full">Entrada de Material</span>
                <h3 className="text-lg font-black uppercase tracking-tight mt-1">Reposição de Estoque</h3>
              </div>
              <button onClick={() => setIsAddStockModalOpen(false)} className="text-emerald-200 hover:text-white transition-colors cursor-pointer">
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleExecuteAddStock} className="p-6 space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-xs font-mono font-bold text-cyan-700">{selectedItemForAddStock.code}</div>
                <div className="text-sm font-black text-slate-900">{selectedItemForAddStock.name}</div>
                <div className="text-xs text-slate-600 font-medium">Estoque Atual: <strong className="text-cyan-700">{selectedItemForAddStock.currentStock} {selectedItemForAddStock.unit}</strong></div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Quantidade a Adicionar *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={addStockQty}
                  onChange={e => setAddStockQty(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-base font-black text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-700 mb-1">Nota Fiscal / Motivo da Entrada</label>
                <input
                  type="text"
                  value={addStockNotes}
                  onChange={e => setAddStockNotes(e.target.value)}
                  placeholder="Ex: NF 45892 / Compra de almoxarifado"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddStockModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer"
                >
                  Confirmar Entrada
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
