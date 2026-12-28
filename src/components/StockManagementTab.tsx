import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  LayoutDashboard,
  Package,
  ArrowDownToLine,
  Factory,
  Split,
  Recycle,
  Scale,
  History,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Search,
  Star,
  RefreshCw,
  Layers,
  X,
  Truck,
} from 'lucide-react';
import { ProductionEntry, StockManagementPermissions } from '../types';
import {
  StockAuditEntry,
  StockComplianceConfig,
  StockConsumptionComplement,
  StockDailyClosing,
  StockEremaProcessRecord,
  StockManagementDataset,
  StockMaterial,
  StockMaterialLot,
  StockMovementEntry,
  StockOutputComplement,
} from '../types/stockManagement';
import {
  fetchRemoteStockDataset,
  loadLocalStockDataset,
  saveStockAuditLogs,
  saveStockClosings,
  saveStockConfig,
  saveStockConsumptionComplements,
  saveStockEntries,
  saveStockEremaRecords,
  saveStockMaterials,
  saveStockOutputComplements,
  subscribeStockRealtime,
} from '../services/stockManagementService';
import {
  computeOverviewSummary,
  formatDateBR,
  formatKg,
  formatPct,
  formatStockQty,
  getLocalIsoDate,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../utils/stockManagementCalculations';
import { StockCatalogSection } from './stock/StockCatalogSection';
import { StockReplenishmentSection } from './stock/StockReplenishmentSection';
import { StockEntriesSection } from './stock/StockEntriesSection';
import { StockConsumptionAndOutputsSection } from './stock/StockConsumptionAndOutputsSection';
import { StockDailyClosingSection } from './stock/StockDailyClosingSection';
import { StockHistoryAndComplianceSection } from './stock/StockHistoryAndComplianceSection';
import { StockInfoTooltip } from './stock/StockInfoTooltip';

export type StockSubSection =
  | 'overview'
  | 'replenishment'
  | 'catalog'
  | 'entries'
  | 'consumption'
  | 'outputs'
  | 'erema'
  | 'closing'
  | 'history'
  | 'compliance';

interface StockManagementTabProps {
  productionData: ProductionEntry[];
  currentUserName: string;
  isAdmin: boolean;
  isReadOnlyAccount: boolean;
  stockPermissions?: StockManagementPermissions;
}

export const StockManagementTab: React.FC<StockManagementTabProps> = ({
  productionData,
  currentUserName,
  isAdmin,
  isReadOnlyAccount,
  stockPermissions,
}) => {
  const [dataset, setDataset] = useState<StockManagementDataset>(() => loadLocalStockDataset());
  const [activeSub, setActiveSub] = useState<StockSubSection>('overview');
  const [isSyncing, setIsSyncing] = useState(false);
  const [closingTargetDate, setClosingTargetDate] = useState<string | undefined>(undefined);

  // Busca e filtro na Visão Geral (297 itens)
  const [overviewSearch, setOverviewSearch] = useState('');
  const [overviewScope, setOverviewScope] = useState<'favorites' | 'with_activity' | 'all'>('favorites');

  // Permissões granulares efetivas
  const canEdit = !isReadOnlyAccount && (isAdmin || stockPermissions?.manageEntries !== false);
  const canManageCatalog = !isReadOnlyAccount && (isAdmin || stockPermissions?.manageCatalog !== false);
  const canCloseDay = !isReadOnlyAccount && (isAdmin || stockPermissions?.closeDay !== false);
  const canReopenDay = !isReadOnlyAccount && (isAdmin || !!stockPermissions?.reopenDay);
  const canManageConfig = !isReadOnlyAccount && (isAdmin || !!stockPermissions?.manageConfig);

  const syncRemote = useCallback(async () => {
    setIsSyncing(true);
    try {
      const remote = await fetchRemoteStockDataset();
      setDataset(remote);
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    syncRemote();
    const unsub = subscribeStockRealtime((field, payload) => {
      setDataset((prev) => ({
        ...prev,
        [field]: payload,
      }));
    });
    return () => {
      if (unsub) unsub();
    };
  }, [syncRemote]);

  const appendAudit = useCallback(
    (
      prevLogs: StockAuditEntry[],
      action: StockAuditEntry['action'],
      targetId: string,
      targetLabel: string,
      details: string
    ): StockAuditEntry[] => {
      const entry: StockAuditEntry = {
        id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        user: currentUserName || 'Sistema',
        action,
        targetId,
        targetLabel,
        details,
      };
      const next = [entry, ...(prevLogs || [])].slice(0, 400);
      saveStockAuditLogs(next);
      return next;
    },
    [currentUserName]
  );

  // =========================================================================
  // HANDLERS DE PERSISTÊNCIA & AUDITORIA (100% ISOLADOS DA PRODUÇÃO EXISTENTE)
  // =========================================================================
  const handleSaveMaterial = (mat: StockMaterial, isNew: boolean) => {
    setDataset((prev) => {
      const nextMaterials = isNew
        ? [mat, ...prev.materials]
        : prev.materials.map((m) => (m.id === mat.id ? mat : m));
      saveStockMaterials(nextMaterials);
      const nextLogs = appendAudit(
        prev.auditLogs,
        isNew ? 'material_criado' : 'material_editado',
        mat.id,
        mat.name,
        `${mat.code ? `[${mat.code}] ` : ''}${mat.name} (${mat.category})`
      );
      return { ...prev, materials: nextMaterials, auditLogs: nextLogs };
    });
  };

  const handleToggleMaterialActive = (mat: StockMaterial) => {
    const nextActive = !mat.active;
    const updated: StockMaterial = {
      ...mat,
      active: nextActive,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserName,
    };
    setDataset((prev) => {
      const nextMaterials = prev.materials.map((m) => (m.id === mat.id ? updated : m));
      saveStockMaterials(nextMaterials);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'material_status',
        mat.id,
        mat.name,
        `${nextActive ? 'Reativado' : 'Inativado'}: ${mat.code ? `[${mat.code}] ` : ''}${mat.name} — histórico preservado`
      );
      return { ...prev, materials: nextMaterials, auditLogs: nextLogs };
    });
  };

  const handleToggleMaterialFavorite = (mat: StockMaterial) => {
    const nextFav = !mat.isFavorite;
    const updated: StockMaterial = {
      ...mat,
      isFavorite: nextFav,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserName,
    };
    setDataset((prev) => {
      const nextMaterials = prev.materials.map((m) => (m.id === mat.id ? updated : m));
      saveStockMaterials(nextMaterials);
      return { ...prev, materials: nextMaterials };
    });
  };

  const handleUpdateMaterialLots = (materialId: string, lots: StockMaterialLot[], summary: string) => {
    setDataset((prev) => {
      const mat = prev.materials.find((m) => m.id === materialId);
      const nextMaterials = prev.materials.map((m) =>
        m.id === materialId
          ? { ...m, lots, updatedAt: new Date().toISOString(), updatedBy: currentUserName }
          : m
      );
      saveStockMaterials(nextMaterials);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'lote_atualizado',
        materialId,
        mat?.name || materialId,
        summary
      );
      return { ...prev, materials: nextMaterials, auditLogs: nextLogs };
    });
  };

  const handleSaveEntry = (entry: StockMovementEntry, isNew: boolean, syncLotToCatalog?: boolean) => {
    setDataset((prev) => {
      const nextEntries = isNew
        ? [entry, ...prev.entries]
        : prev.entries.map((e) => (e.id === entry.id ? entry : e));
      saveStockEntries(nextEntries);

      let nextMaterials = prev.materials;
      if (syncLotToCatalog && entry.lotNumberSnapshot) {
        const mat = prev.materials.find((m) => m.id === entry.materialId);
        if (mat) {
          const lotExists = (mat.lots || []).some(
            (l) => l.lotNumber.toLowerCase() === entry.lotNumberSnapshot!.toLowerCase()
          );
          if (!lotExists) {
            const newLot: StockMaterialLot = {
              id: `lot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              lotNumber: entry.lotNumberSnapshot,
              supplier: entry.supplierOrOrigin || '',
              entryDate: entry.date,
              quantityKg: entry.quantityKg,
              status: 'ativo',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            nextMaterials = prev.materials.map((m) =>
              m.id === mat.id
                ? { ...m, lots: [newLot, ...(m.lots || [])], updatedAt: new Date().toISOString() }
                : m
            );
            saveStockMaterials(nextMaterials);
          }
        }
      }

      const nextLogs = appendAudit(
        prev.auditLogs,
        isNew ? 'entrada_criada' : 'entrada_editada',
        entry.id,
        entry.materialNameSnapshot,
        `${formatDateBR(entry.date)} · ${entry.type} · ${formatStockQty(entry.quantityKg, entry.unitSnapshot)}${
          entry.reason ? ` · Motivo: ${entry.reason}` : ''
        }`
      );
      return { ...prev, entries: nextEntries, materials: nextMaterials, auditLogs: nextLogs };
    });
  };

  const handleDeleteEntry = (entry: StockMovementEntry) => {
    setDataset((prev) => {
      const nextEntries = prev.entries.filter((e) => e.id !== entry.id);
      saveStockEntries(nextEntries);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'entrada_excluida',
        entry.id,
        entry.materialNameSnapshot,
        `${formatDateBR(entry.date)} · ${entry.type} · ${formatStockQty(entry.quantityKg, entry.unitSnapshot)}`
      );
      return { ...prev, entries: nextEntries, auditLogs: nextLogs };
    });
  };

  const handleSaveConsumptionComplement = (item: StockConsumptionComplement) => {
    setDataset((prev) => {
      const next = [item, ...prev.consumptionComplements];
      saveStockConsumptionComplements(next);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'consumo_complemento_criado',
        item.id,
        item.materialNameSnapshot,
        `${formatDateBR(item.date)} · ${item.machine} · ${formatKg(item.quantityKg)} · Motivo: ${item.reason}`
      );
      return { ...prev, consumptionComplements: next, auditLogs: nextLogs };
    });
  };

  const handleDeleteConsumptionComplement = (item: StockConsumptionComplement) => {
    setDataset((prev) => {
      const next = prev.consumptionComplements.filter((x) => x.id !== item.id);
      saveStockConsumptionComplements(next);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'consumo_complemento_excluido',
        item.id,
        item.materialNameSnapshot,
        `${formatDateBR(item.date)} · ${formatKg(item.quantityKg)}`
      );
      return { ...prev, consumptionComplements: next, auditLogs: nextLogs };
    });
  };

  const handleSaveOutputComplement = (item: StockOutputComplement) => {
    setDataset((prev) => {
      const next = [item, ...prev.outputComplements];
      saveStockOutputComplements(next);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'saida_complemento_criado',
        item.id,
        item.category.toUpperCase(),
        `${formatDateBR(item.date)} · ${formatKg(item.quantityKg)} · Motivo: ${item.reason}`
      );
      return { ...prev, outputComplements: next, auditLogs: nextLogs };
    });
  };

  const handleDeleteOutputComplement = (item: StockOutputComplement) => {
    setDataset((prev) => {
      const next = prev.outputComplements.filter((x) => x.id !== item.id);
      saveStockOutputComplements(next);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'saida_complemento_excluido',
        item.id,
        item.category.toUpperCase(),
        `${formatDateBR(item.date)} · ${formatKg(item.quantityKg)}`
      );
      return { ...prev, outputComplements: next, auditLogs: nextLogs };
    });
  };

  const handleSaveEremaRecord = (item: StockEremaProcessRecord) => {
    setDataset((prev) => {
      const next = [item, ...prev.eremaRecords];
      saveStockEremaRecords(next);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'erema_registro_salvo',
        item.id,
        `EREMA ${formatDateBR(item.date)}`,
        `EcoB Alim.: ${formatKg(item.ecoBFedKg)} · Prod. Manual: ${formatKg(item.manualProducedKg)}`
      );
      return { ...prev, eremaRecords: next, auditLogs: nextLogs };
    });
  };

  const handleDeleteEremaRecord = (item: StockEremaProcessRecord) => {
    setDataset((prev) => {
      const next = prev.eremaRecords.filter((x) => x.id !== item.id);
      saveStockEremaRecords(next);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'erema_registro_excluido',
        item.id,
        `EREMA ${formatDateBR(item.date)}`,
        `EcoB Alim.: ${formatKg(item.ecoBFedKg)}`
      );
      return { ...prev, eremaRecords: next, auditLogs: nextLogs };
    });
  };

  const handleCloseDay = (snapshot: StockDailyClosing) => {
    setDataset((prev) => {
      const existsIdx = prev.closings.findIndex((c) => c.date === snapshot.date);
      const nextClosings =
        existsIdx >= 0
          ? prev.closings.map((c, idx) => (idx === existsIdx ? snapshot : c))
          : [snapshot, ...prev.closings];
      saveStockClosings(nextClosings);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'fechamento_realizado',
        snapshot.id,
        formatDateBR(snapshot.date),
        `${snapshot.massBalance.verdict} · v${snapshot.version} · Dif.: ${formatKg(snapshot.massBalance.unexplainedDiffKg)} (${formatPct(snapshot.massBalance.unexplainedDiffPct)})`
      );
      return { ...prev, closings: nextClosings, auditLogs: nextLogs };
    });
  };

  const handleReopenDay = (date: string, reason: string) => {
    setDataset((prev) => {
      const now = new Date().toISOString();
      const nextClosings = prev.closings.map((c) =>
        c.date === date
          ? {
              ...c,
              status: 'reaberto' as const,
              reopenHistory: [
                ...(c.reopenHistory || []),
                { reopenedAt: now, reopenedBy: currentUserName, reason },
              ],
            }
          : c
      );
      saveStockClosings(nextClosings);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'fechamento_reaberto',
        `closing_${date}`,
        formatDateBR(date),
        `Motivo: ${reason}`
      );
      return { ...prev, closings: nextClosings, auditLogs: nextLogs };
    });
  };

  const handleSaveConfig = (config: StockComplianceConfig) => {
    setDataset((prev) => {
      saveStockConfig(config);
      const nextLogs = appendAudit(
        prev.auditLogs,
        'config_atualizada',
        'stock_config',
        'Limites de Conformidade',
        `Atenção: ${config.warningThresholdPct}% · Crítico: ${config.criticalThresholdPct}%`
      );
      return { ...prev, config, auditLogs: nextLogs };
    });
  };

  // =========================================================================
  // RESUMO GERAL & ESTOQUE ATUAL POR MATERIAL
  // =========================================================================
  const overview = useMemo(
    () => computeOverviewSummary(dataset, productionData),
    [dataset, productionData]
  );

  const currentStockByMaterialId = useMemo(() => {
    const map: Record<string, number> = {};
    overview.materialKpis.forEach((k) => {
      map[k.material.id] = k.currentKg;
    });
    return map;
  }, [overview.materialKpis]);

  const filteredOverviewCards = useMemo(() => {
    const q = overviewSearch.trim().toLowerCase();
    const list = overview.materialKpis.filter((k) => {
      if (q) {
        return `${k.material.code} ${k.material.name} ${k.material.category}`.toLowerCase().includes(q);
      }
      if (overviewScope === 'favorites') return !!k.material.isFavorite;
      if (overviewScope === 'with_activity') {
        return Math.abs(k.currentKg) > 0.001 || k.activeLotsCount > 0 || k.belowMin || k.negative;
      }
      return true;
    });
    return [...list].sort(
      (a, b) =>
        Number(!!b.material.isFavorite) - Number(!!a.material.isFavorite) ||
        Math.abs(b.currentKg) - Math.abs(a.currentKg) ||
        (a.material.code || '').localeCompare(b.material.code || '', 'pt-BR')
    );
  }, [overview.materialKpis, overviewSearch, overviewScope]);

  const statusPill =
    overview.overallStatus === 'ok'
      ? { label: 'CONFORME · OK', cls: 'bg-emerald-500/15 text-emerald-100 border-emerald-400/40', icon: <CheckCircle2 size={14} className="text-emerald-300" /> }
      : overview.overallStatus === 'atencao'
        ? { label: 'ATENÇÃO · PENDÊNCIAS', cls: 'bg-amber-500/20 text-amber-100 border-amber-300/50', icon: <AlertTriangle size={14} className="text-amber-300" /> }
        : { label: 'CRÍTICO · VERIFICAR', cls: 'bg-rose-500/25 text-rose-100 border-rose-300/60', icon: <XCircle size={14} className="text-rose-300" /> };

  const SUB_TABS: Array<{ id: StockSubSection; label: string; icon: React.ReactNode; badge?: string }> = [
    { id: 'overview', label: 'Visão Geral', icon: <LayoutDashboard size={14} /> },
    { id: 'replenishment', label: 'Abastecimento Estoque', icon: <Truck size={14} /> },
    { id: 'catalog', label: 'Cadastro', icon: <Package size={14} />, badge: String(dataset.materials.length) },
    { id: 'entries', label: 'Entradas', icon: <ArrowDownToLine size={14} /> },
    { id: 'consumption', label: 'Consumo Máq.', icon: <Factory size={14} /> },
    { id: 'outputs', label: 'Saídas', icon: <Split size={14} /> },
    { id: 'erema', label: 'EREMA', icon: <Recycle size={14} /> },
    { id: 'closing', label: 'Contagem & Fechamento', icon: <Scale size={14} /> },
    { id: 'history', label: 'Histórico', icon: <History size={14} /> },
    { id: 'compliance', label: 'Fórmulas & Alertas', icon: <BookOpen size={14} /> },
  ];

  return (
    <div className="space-y-4 pb-8">
      {/* HEADER PRINCIPAL DO MÓDULO */}
      <div className="rounded-2xl bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#006B8F] text-white p-4 sm:p-5 shadow-md border border-[#005A7D]/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-white/15 border border-white/20 shrink-0">
              <Boxes size={22} className="text-[#C5F028]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black uppercase tracking-wide">
                  Gestão de Estoque
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-white/15 border border-white/20 text-[10px] font-mono font-bold text-[#C5F028]">
                  {dataset.materials.length} ITENS NA BASE
                </span>
              </div>
              <p className="text-xs text-cyan-100 mt-0.5">
                Ciclo Contínuo Fechado de Conformidade · Estoque → Máquinas → Acabado / EcoA / EcoB → EREMA → Estoque
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-black uppercase tracking-wider ${statusPill.cls}`}>
              {statusPill.icon}
              <span>{statusPill.label}</span>
            </div>
            <button
              type="button"
              onClick={syncRemote}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-60"
              title="Sincronizar dados da Gestão de Estoque"
            >
              <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
              <span>{isSyncing ? 'Sincronizando...' : 'Atualizar'}</span>
            </button>
          </div>
        </div>

        {/* SUB-NAVEGAÇÃO DO MÓDULO */}
        <div className="mt-4 pt-3 border-t border-white/15 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex items-center gap-1.5 min-w-max">
            {SUB_TABS.map((tab) => {
              const active = activeSub === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSub(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#C5F028] text-[#003E58] shadow-sm'
                      : 'bg-white/10 hover:bg-white/20 text-white/90'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${
                        active ? 'bg-[#003E58]/15 text-[#003E58]' : 'bg-white/15 text-cyan-100'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* SEÇÃO 1: VISÃO GERAL                                                */}
      {/* =================================================================== */}
      {activeSub === 'overview' && (
        <div className="space-y-4">
          {/* Alertas Ativos */}
          {overview.alerts.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <AlertTriangle size={14} className="text-amber-600" />
                    <span>Alertas de Conformidade ({overview.alerts.length})</span>
                  </span>
                  <StockInfoTooltip
                    title="Alertas de Conformidade"
                    description="Avisos automáticos gerados pelo sistema sobre divergências em fechamentos, itens com estoque abaixo do mínimo cadastrado ou saldos negativos."
                    calculation="Comparação automática entre saldo atual e estoque mínimo, além de conferência do veredito de cada fechamento."
                    source="Fechamentos diários e cadastro de materiais"
                    interpretation="Crítico (vermelho) exige ação imediata de conferência ou reposição. Atenção (amarelo) indica divergência moderada ou estoque baixo."
                    align="left"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSub('compliance')}
                  className="text-[11px] font-bold text-[#005A7D] hover:underline cursor-pointer"
                >
                  Configurar limites
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {overview.alerts.slice(0, 6).map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => {
                      if (al.category === 'fechamento_pendente' || al.category === 'divergencia') {
                        setClosingTargetDate(al.date || overview.yesterdayIso);
                        setActiveSub('closing');
                      } else {
                        setActiveSub('catalog');
                      }
                    }}
                    className={`text-left p-3 rounded-xl border flex items-start gap-2.5 transition-all cursor-pointer hover:shadow-xs ${
                      al.severity === 'critico'
                        ? 'bg-rose-50/80 border-rose-200 text-rose-950'
                        : 'bg-amber-50/80 border-amber-200 text-amber-950'
                    }`}
                  >
                    {al.severity === 'critico' ? (
                      <XCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-black">{al.title}</div>
                      <div className="text-[11px] opacity-85 mt-0.5">{al.description}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* KPIs Principais do Fluxo (Mês Atual & Último Fechamento) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                  Estoque Atual Total (kg)
                </span>
                <StockInfoTooltip
                  title="Estoque Atual Total (kg)"
                  description="Soma consolidada em kg de todas as matérias-primas e materiais controlados em massa (itens em unidade, como Tubete, são exibidos separadamente e não entram na soma em kg)."
                  calculation="Saldo inicial oficial (28/12) / Último fechamento físico + Entradas posteriores − Consumo da produção (a partir de 29/12, usando produção do dia anterior) + Retornos EREMA."
                  source="Último fechamento oficial auditado acrescido de movimentações e apontamentos integrados."
                  interpretation="Representa a massa física total controlada em kg. Itens por unidade (ex.: Tubete em un) aparecem indicados à parte."
                  align="left"
                />
              </div>
              <div className="text-xl font-mono tabular-nums font-black text-[#003E58] mt-1">
                {formatKg(overview.totalCurrentStockKg)}
              </div>
              <span className="text-[10px] text-slate-500 block">
                {overview.latestClosing
                  ? overview.latestClosing.date === STOCK_GLOBAL_CUTOFF_DATE && getLocalIsoDate(0) <= STOCK_GLOBAL_CUTOFF_DATE
                    ? `Saldo inicial oficial ${formatDateBR(overview.latestClosing.date)}`
                    : `Base ${formatDateBR(overview.latestClosing.date)} + mov.`
                  : 'Aguardando contagem inicial'}
              </span>
              {overview.nonKgActiveItems.length > 0 && (
                <span className="text-[10px] font-mono font-bold text-[#005A7D] block mt-0.5">
                  +{' '}
                  {overview.nonKgActiveItems
                    .map((i) => `${formatStockQty(i.qty, i.unit)} (${i.name.split(' ')[0]})`)
                    .join(' · ')}
                </span>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                  Entradas Externas (Mês)
                </span>
                <StockInfoTooltip
                  title="Entradas Externas (Mês)"
                  description="Total acumulado em kg de matéria-prima e insumos recebidos de fornecedores externos no mês corrente."
                  calculation="Soma de todas as entradas do tipo 'Compra Externa' registradas na aba Entradas no período."
                  source="Aba Entradas / Notas Fiscais e Lotes recebidos"
                  interpretation="Alimenta o Estoque Inicial nos balanços de massa e justifica o aumento do saldo disponível para as máquinas."
                  align="left"
                />
              </div>
              <div className="text-xl font-mono tabular-nums font-black text-emerald-800 mt-1">
                {formatKg(overview.totalExternalEntriesKg)}
              </div>
              <span className="text-[10px] text-slate-500">Compras / recebimentos</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 block">
                  Consumo Máquinas (Mês)
                </span>
                <StockInfoTooltip
                  title="Consumo Máquinas (Mês)"
                  description="Massa total em kg de resinas, aditivos e tubetes consumida pelas linhas de Extrusão e Corte de Fita no mês."
                  calculation="Consumo Real apontado nas ordens + Consumo Teórico por receita cadastrada + Complementos avulsos."
                  source="Apontamentos de produção integrados de Extrusão e Corte de Fita"
                  interpretation="É a saída do Estoque que alimenta o processamento das linhas. Quanto maior a produção, maior o consumo correspondente."
                  align="center"
                />
              </div>
              <div className="text-xl font-mono tabular-nums font-black text-blue-900 mt-1">
                {formatKg(overview.totalConsumptionKg)}
              </div>
              <span className="text-[10px] text-slate-500">Real + teórico por receita</span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan-800 block">
                  Produzido EREMA (Mês)
                </span>
                <StockInfoTooltip
                  title="Produzido EREMA (Mês)"
                  description="Total em kg de grãos reciclados gerados pela recicladora EREMA que retornam como matéria-prima utilizável."
                  calculation="Soma da produção apontada da EREMA no mês (ou registros de reprocessamento manual)."
                  source="Apontamentos do setor EREMA / Reciclagem"
                  interpretation="Retorna 100% como estoque de Reciclado Manaus. O EcoB pendente indica o saldo de aparas ainda a reprocessar."
                  align="right"
                />
              </div>
              <div className="text-xl font-mono tabular-nums font-black text-cyan-950 mt-1">
                {formatKg(overview.totalEremaProducedKg)}
              </div>
              <span className="text-[10px] text-slate-500">
                EcoB pend.: <strong className="font-mono">{formatKg(overview.currentEcoBPendingKg)}</strong>
              </span>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                  Último Fechamento
                </span>
                <StockInfoTooltip
                  title="Último Fechamento"
                  description="Resultado da última conferência diária de balanço de massa e contagem física auditada."
                  calculation="Diferença Não Explicada = Lado B (Saídas + Físico) − Lado A (Origens + Inicial)."
                  source="Aba Contagem & Fechamento (último dia fechado registrado)"
                  interpretation="BATEU (verde): divergência ≤ 0,5% ou ≤ 50 kg. ATENÇÃO (amarelo): entre 0,5% e 1,5%. CRÍTICO (vermelho): divergência > 1,5%."
                  align="right"
                />
              </div>
              {overview.latestClosing ? (
                <>
                  <div
                    className={`text-xl font-mono tabular-nums font-black mt-1 ${
                      overview.latestClosing.massBalance.verdict === 'BATEU'
                        ? 'text-emerald-700'
                        : overview.latestClosing.massBalance.verdict === 'ATENCAO'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                    }`}
                  >
                    {overview.latestClosing.massBalance.unexplainedDiffKg > 0 ? '+' : ''}
                    {formatKg(overview.latestClosing.massBalance.unexplainedDiffKg)}
                  </div>
                  <span className="text-[10px] text-slate-600 font-semibold">
                    {formatDateBR(overview.latestClosing.date)} · {overview.latestClosing.massBalance.verdict} (
                    {formatPct(overview.latestClosing.massBalance.unexplainedDiffPct)})
                  </span>
                </>
              ) : (
                <>
                  <div className="text-base font-black text-slate-400 mt-1.5">Pendente</div>
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackDate =
                        getLocalIsoDate(0) < STOCK_GLOBAL_CUTOFF_DATE
                          ? STOCK_GLOBAL_CUTOFF_DATE
                          : getLocalIsoDate(0);
                      setClosingTargetDate(fallbackDate);
                      setActiveSub('closing');
                    }}
                    className="text-[11px] font-bold text-[#005A7D] hover:underline cursor-pointer"
                  >
                    Fazer contagem inicial →
                  </button>
                </>
              )}
            </div>
          </div>

          {/* DIAGRAMA VISUAL INTERATIVO DO CICLO CONTÍNUO FECHADO */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  Fluxo do Ciclo Contínuo Fechado de Conformidade
                </h2>
                <p className="text-[11px] text-slate-500">
                  Clique em qualquer etapa do fluxo para abrir os lançamentos, apontamentos integrados ou fechamento diário.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSub('compliance')}
                className="text-[11px] font-bold text-[#005A7D] hover:underline cursor-pointer self-start sm:self-auto"
              >
                Ver equações sem dupla contagem →
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-9 gap-2.5 items-center">
              {/* 1. ESTOQUE */}
              <div className="lg:col-span-2 p-3.5 rounded-xl bg-[#003E58]/5 border border-[#005A7D]/25 hover:border-[#005A7D] transition-all">
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveSub('entries')}
                    className="text-[10px] font-black uppercase tracking-wider text-[#005A7D] hover:underline cursor-pointer text-left"
                  >
                    1. Estoque (Matéria-Prima)
                  </button>
                  <StockInfoTooltip
                    title="Etapa 1: Estoque (Matéria-Prima)"
                    description="Armazenagem de resinas virgens, recicladas e insumos prontos para abastecimento das linhas produtivas."
                    calculation="Saldo Físico Auditado + Entradas de compras externas + Retorno de reciclado EREMA."
                    source="Silos, bag houses e depósitos de matérias-primas."
                    interpretation="Ponto de partida do ciclo. O material aqui estocado é transferido para as extrusoras."
                    align="left"
                  />
                </div>
                <div
                  onClick={() => setActiveSub('entries')}
                  className="cursor-pointer"
                >
                  <div className="text-base font-mono font-black text-[#003E58] mt-1">
                    {formatKg(overview.totalCurrentStockKg)}
                  </div>
                  <div className="text-[10px] text-slate-600 mt-1">
                    Entradas mês: <strong className="font-mono">{formatKg(overview.totalExternalEntriesKg)}</strong>
                  </div>
                </div>
              </div>

              <div className="hidden lg:flex justify-center text-slate-400">
                <ArrowRight size={18} />
              </div>

              {/* 2. MÁQUINAS */}
              <div className="lg:col-span-2 p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 hover:border-blue-500 transition-all">
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveSub('consumption')}
                    className="text-[10px] font-black uppercase tracking-wider text-blue-700 hover:underline cursor-pointer text-left"
                  >
                    2. Máquinas (Extrusão / Corte)
                  </button>
                  <StockInfoTooltip
                    title="Etapa 2: Máquinas (Extrusão / Corte)"
                    description="Transformação da matéria-prima nas extrusoras de filme stretch e cortadeiras de fita adesiva."
                    calculation="Consumo Real ou Teórico = Produção Bruta convertida conforme receitas de resina."
                    source="Apontamentos operacionais de Extrusão e Corte."
                    interpretation="Consome o estoque e gera três destinos físicos: Acabado, EcoA e EcoB."
                    align="left"
                  />
                </div>
                <div
                  onClick={() => setActiveSub('consumption')}
                  className="cursor-pointer"
                >
                  <div className="text-base font-mono font-black text-blue-950 mt-1">
                    {formatKg(overview.totalConsumptionKg)}
                  </div>
                  <div className="text-[10px] text-blue-800/80 mt-1">
                    Consumo integrado dos apontamentos
                  </div>
                </div>
              </div>

              <div className="hidden lg:flex justify-center text-slate-400">
                <ArrowRight size={18} />
              </div>

              {/* 3. SAÍDAS + EREMA */}
              <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 hover:border-emerald-500 transition-all">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveSub('outputs')}
                      className="text-[10px] font-black uppercase text-emerald-800 hover:underline cursor-pointer text-left"
                    >
                      3A. Acabado &amp; EcoA
                    </button>
                    <StockInfoTooltip
                      title="Etapa 3A: Acabado & EcoA"
                      description="Destinos externos nobres gerados pelas máquinas de produção."
                      calculation="Acabado Líquido (bobinas/fitas prontas para faturamento) + EcoA (aparas limpas para Curitiba)."
                      source="Apontamentos de produção e romaneios de remessa EcoA."
                      interpretation="Saídas definitivas do ciclo local que reduzem o estoque de insumos sem dupla contagem."
                      align="right"
                    />
                  </div>
                  <div
                    onClick={() => setActiveSub('outputs')}
                    className="cursor-pointer"
                  >
                    <div className="text-xs font-mono font-black text-emerald-950 mt-1">
                      Acab.: {formatKg(overview.totalAcabadoKg)}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-blue-800">
                      EcoA: {formatKg(overview.totalEcoAKg)}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-cyan-50/70 border border-cyan-200 hover:border-cyan-500 transition-all">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => setActiveSub('erema')}
                      className="text-[10px] font-black uppercase text-cyan-900 hover:underline cursor-pointer text-left"
                    >
                      3B. EcoB → EREMA → Estoque
                    </button>
                    <StockInfoTooltip
                      title="Etapa 3B: EcoB e EREMA"
                      description="Ciclo contínuo interno de reaproveitamento de perdas e aparas."
                      calculation="EcoB Gerado (aparas chão) → Alimentação EREMA → Grãos reciclados retornam ao estoque."
                      source="Apontamentos de perda e reciclagem EREMA."
                      interpretation="Fecha o ciclo de sustentabilidade: o que era apara vira matéria-prima reciclada utilizável."
                      align="right"
                    />
                  </div>
                  <div
                    onClick={() => setActiveSub('erema')}
                    className="cursor-pointer"
                  >
                    <div className="text-xs font-mono font-black text-amber-800 mt-1">
                      EcoB Ger.: {formatKg(overview.totalEcoBGeneratedKg)}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-cyan-900">
                      Ret. EREMA: {formatKg(overview.totalEremaProducedKg)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ESTOQUE ATUAL POR MATERIAL (FAVORITOS + BUSCA INSTANTÂNEA NA BASE DE DEZEMBRO) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
                    <Star size={16} className="text-amber-500 fill-amber-400" />
                    <span>Estoque Atual por Material — Acesso Rápido &amp; Busca na Base ({dataset.materials.length})</span>
                  </h2>
                  <StockInfoTooltip
                    title="Acesso Rápido & Base de Materiais"
                    description="Catálogo de materiais cadastrados com saldos estimados em tempo real e destaque para resinas e itens principais da fábrica."
                    calculation="Saldo individual por código = Último Físico + Entradas − Consumo Máquinas + Retornos EREMA."
                    source={`Base oficial de dezembro com ${dataset.materials.length} itens cadastrados e movimentações diárias.`}
                    interpretation="Itens favoritos (estrela) aparecem primeiro. Filtre por 'Com Saldo' para ver apenas o que possui movimentação ativa."
                    align="left"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Resinas e materiais principais destacados. Pesquise por código ou descrição para localizar qualquer um dos {dataset.materials.length} itens cadastrados.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search size={13} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={overviewSearch}
                    onChange={(e) => setOverviewSearch(e.target.value)}
                    placeholder="Buscar código ou descrição..."
                    className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#005A7D]"
                  />
                  {overviewSearch && (
                    <button
                      type="button"
                      onClick={() => setOverviewSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setOverviewScope('favorites')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      overviewScope === 'favorites' ? 'bg-[#005A7D] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Principais ({overview.materialKpis.filter((k) => k.material.isFavorite).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverviewScope('with_activity')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      overviewScope === 'with_activity' ? 'bg-[#005A7D] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Com Saldo
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverviewScope('all')}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      overviewScope === 'all' ? 'bg-[#005A7D] text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Todos ({overview.materialKpis.length})
                  </button>
                </div>
              </div>
            </div>

            {filteredOverviewCards.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Nenhum item encontrado para o filtro atual.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {filteredOverviewCards.slice(0, 48).map((kpi) => (
                    <div
                      key={kpi.material.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        kpi.negative
                          ? 'bg-rose-50/70 border-rose-200'
                          : kpi.belowMin
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-slate-50/60 border-slate-200/90 hover:border-[#005A7D]/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            {kpi.material.isFavorite && (
                              <Star size={11} className="text-amber-500 fill-amber-400 shrink-0" />
                            )}
                            <span className="font-mono text-[10px] font-bold text-[#005A7D] truncate">
                              {kpi.material.code || 'Sem código'}
                            </span>
                          </div>
                          <div
                            className="text-xs font-black text-slate-900 leading-snug mt-0.5 line-clamp-2"
                            title={kpi.material.name}
                          >
                            {kpi.material.name}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              kpi.negative
                                ? 'bg-rose-600 text-white'
                                : kpi.belowMin
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {kpi.negative ? 'Negativo' : kpi.belowMin ? 'Mínimo' : 'OK'}
                          </span>
                          <StockInfoTooltip
                            title={kpi.material.name}
                            description={`Saldo estimado do item ${kpi.material.code || ''} (${kpi.material.category}). Estoque de segurança mínimo: ${formatStockQty(kpi.material.minStock, kpi.material.unit)}.`}
                            calculation="Saldo inicial / último fechamento físico auditado + Entradas registradas − Consumos de ordens (D-1 a partir de 29/12) e complementos."
                            source={kpi.sourceLabel}
                            interpretation={
                              kpi.negative
                                ? 'Crítico: saldo negativo detectado, indicando falta de lançamento de entrada ou divergência de apontamento.'
                                : kpi.belowMin
                                  ? 'Atenção: saldo abaixo do estoque de segurança mínimo cadastrado.'
                                  : 'OK: saldo em nível operacional adequado.'
                            }
                            align="right"
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-baseline justify-between gap-2">
                        <span
                          className={`text-lg font-mono tabular-nums font-black ${
                            kpi.negative ? 'text-rose-700' : 'text-slate-900'
                          }`}
                        >
                          {formatStockQty(kpi.currentKg, kpi.material.unit)}
                        </span>
                        <span className="text-[10px] text-slate-500 truncate">{kpi.material.category}</span>
                      </div>

                      <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between text-[10px] text-slate-500">
                        <span className="truncate">{kpi.sourceLabel}</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 shrink-0">
                          <Layers size={10} /> {kpi.activeLotsCount}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {filteredOverviewCards.length > 48 && (
                  <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                    <span>
                      Exibindo os primeiros 48 de <strong>{filteredOverviewCards.length}</strong> itens. Use a busca acima ou abra o menu Cadastro para ver todos.
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSub('catalog')}
                      className="font-bold text-[#005A7D] hover:underline cursor-pointer"
                    >
                      Abrir Cadastro Completo →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* SEÇÃO: ABASTECIMENTO DE ESTOQUE */}
      {activeSub === 'replenishment' && (
        <StockReplenishmentSection
          materials={dataset.materials}
          entries={dataset.entries}
          closings={dataset.closings}
          productionData={productionData}
          consumptionComplements={dataset.consumptionComplements}
          outputComplements={dataset.outputComplements}
          eremaRecords={dataset.eremaRecords}
          canEdit={canEdit}
          currentUserName={currentUserName}
          onSaveReplenishment={(entry, syncLotToCatalog) =>
            handleSaveEntry(entry, true, syncLotToCatalog)
          }
          onDeleteReplenishment={handleDeleteEntry}
        />
      )}

      {/* SEÇÃO 2: CADASTRO DE MATERIAIS & LOTES */}
      {activeSub === 'catalog' && (
        <StockCatalogSection
          materials={dataset.materials}
          currentStockByMaterialId={currentStockByMaterialId}
          canManage={canManageCatalog}
          currentUserName={currentUserName}
          onSaveMaterial={handleSaveMaterial}
          onToggleActive={handleToggleMaterialActive}
          onToggleFavorite={handleToggleMaterialFavorite}
          onUpdateMaterialLots={handleUpdateMaterialLots}
        />
      )}

      {/* SEÇÃO 3: ENTRADAS DE ESTOQUE */}
      {activeSub === 'entries' && (
        <StockEntriesSection
          materials={dataset.materials}
          entries={dataset.entries}
          canEdit={canEdit}
          currentUserName={currentUserName}
          onSaveEntry={handleSaveEntry}
          onDeleteEntry={handleDeleteEntry}
        />
      )}

      {/* SEÇÕES 4, 5, 6: CONSUMO INTEGRADO, SAÍDAS E EREMA */}
      {(activeSub === 'consumption' || activeSub === 'outputs' || activeSub === 'erema') && (
        <StockConsumptionAndOutputsSection
          mode={
            activeSub === 'consumption'
              ? 'consumo'
              : activeSub === 'outputs'
                ? 'saidas'
                : 'erema'
          }
          productionData={productionData}
          materials={dataset.materials}
          consumptionComplements={dataset.consumptionComplements}
          outputComplements={dataset.outputComplements}
          eremaRecords={dataset.eremaRecords}
          canEdit={canEdit}
          currentUserName={currentUserName}
          onSaveConsumptionComplement={handleSaveConsumptionComplement}
          onDeleteConsumptionComplement={handleDeleteConsumptionComplement}
          onSaveOutputComplement={handleSaveOutputComplement}
          onDeleteOutputComplement={handleDeleteOutputComplement}
          onSaveEremaRecord={handleSaveEremaRecord}
          onDeleteEremaRecord={handleDeleteEremaRecord}
        />
      )}

      {/* SEÇÃO 7: CONTAGEM FÍSICA & FECHAMENTO DO DIA */}
      {activeSub === 'closing' && (
        <StockDailyClosingSection
          dataset={dataset}
          productionData={productionData}
          canCloseDay={canCloseDay}
          canReopenDay={canReopenDay}
          currentUserName={currentUserName}
          initialDate={closingTargetDate}
          onCloseDay={handleCloseDay}
          onReopenDay={handleReopenDay}
        />
      )}

      {/* SEÇÃO 8 & CONFORMIDADE */}
      {(activeSub === 'history' || activeSub === 'compliance') && (
        <StockHistoryAndComplianceSection
          mode={activeSub === 'history' ? 'historico' : 'conformidade'}
          dataset={dataset}
          canManageConfig={canManageConfig}
          onSaveConfig={handleSaveConfig}
          onOpenClosingDate={(dt) => {
            setClosingTargetDate(dt);
            setActiveSub('closing');
          }}
        />
      )}
    </div>
  );
};
