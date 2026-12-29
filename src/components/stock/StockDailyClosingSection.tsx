import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Scale,
  Calendar,
  Download,
  Printer,
  CopyCheck,
  Search,
  Layers,
  FileSpreadsheet,
} from 'lucide-react';
import { ProductionEntry } from '../../types';
import {
  StockManagementDataset,
  StockDailyClosing,
} from '../../types/stockManagement';
import {
  computeDailyClosingPreview,
  formatDateBR,
  formatKg,
  formatPct,
  formatStockQty,
  getLocalIsoDate,
  isKgUnit,
  normalizeUnit,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';
import { OFFICIAL_BASELINE_TAG } from '../../data/stockAuditedClosingsSeed';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockDailyClosingSectionProps {
  dataset: StockManagementDataset;
  productionData: ProductionEntry[];
  canCloseDay: boolean;
  canReopenDay: boolean;
  currentUserName: string;
  initialDate?: string;
  onCloseDay: (closing: StockDailyClosing) => void;
  onReopenDay: (date: string, reason: string) => void;
}

export const StockDailyClosingSection: React.FC<StockDailyClosingSectionProps> = ({
  dataset,
  productionData,
  canCloseDay,
  canReopenDay,
  currentUserName,
  initialDate,
  onCloseDay,
  onReopenDay,
}) => {
  const defaultDate = (() => {
    const today = getLocalIsoDate(0);
    return today < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : today;
  })();
  const [selectedDate, setSelectedDate] = useState(
    initialDate && initialDate >= STOCK_GLOBAL_CUTOFF_DATE ? initialDate : defaultDate
  );
  const [materialSearch, setMaterialSearch] = useState('');
  const [showUnmovedGroup, setShowUnmovedGroup] = useState(false);
  const [extraIncludedIds, setExtraIncludedIds] = useState<string[]>([]);
  const [physicalInputs, setPhysicalInputs] = useState<Record<string, string>>({});
  const [lotSelections, setLotSelections] = useState<Record<string, { lotId?: string; lotNumber?: string }>>({});
  const [closingNotes, setClosingNotes] = useState('');
  const [feedbackError, setFeedbackError] = useState('');

  // Modal de Reabertura
  const [isReopenModalOpen, setIsReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  useEffect(() => {
    if (initialDate && initialDate >= STOCK_GLOBAL_CUTOFF_DATE) {
      setSelectedDate(initialDate);
    }
  }, [initialDate]);

  const existingClosing = useMemo(
    () => dataset.closings.find((c) => c.date === selectedDate) || null,
    [dataset.closings, selectedDate]
  );

  const isLocked = existingClosing?.status === 'fechado';

  // Ao trocar a data, pré-preenche com os valores salvos se houver fechamento/reabertura
  useEffect(() => {
    setFeedbackError('');
    setExtraIncludedIds([]);
    if (existingClosing) {
      const nextInputs: Record<string, string> = {};
      const nextLots: Record<string, { lotId?: string; lotNumber?: string }> = {};
      existingClosing.lines.forEach((l) => {
        if (l.physicalCountKg !== null && l.physicalCountKg !== undefined) {
          nextInputs[l.materialId] = String(l.physicalCountKg);
        }
        if (l.lotId || l.lotNumber) {
          nextLots[l.materialId] = { lotId: l.lotId, lotNumber: l.lotNumber };
        }
      });
      setPhysicalInputs(nextInputs);
      setLotSelections(nextLots);
      setClosingNotes(existingClosing.notes || '');
    } else {
      setPhysicalInputs({});
      setLotSelections({});
      setClosingNotes('');
    }
  }, [selectedDate, existingClosing?.id, existingClosing?.status, existingClosing?.version]);

  const parsedPhysicalCounts = useMemo(() => {
    const out: Record<string, number | null> = {};
    Object.entries(physicalInputs).forEach(([matId, raw]) => {
      const trimmed = String(raw ?? '').trim();
      if (trimmed === '') {
        out[matId] = null;
      } else {
        const n = Number(trimmed.replace(',', '.'));
        out[matId] = Number.isFinite(n) ? n : null;
      }
    });
    return out;
  }, [physicalInputs]);

  const preview = useMemo(
    () =>
      computeDailyClosingPreview({
        date: selectedDate,
        dataset,
        productionData,
        physicalCountsByMaterialId: parsedPhysicalCounts,
        selectedLotsByMaterialId: lotSelections,
      }),
    [selectedDate, dataset, productionData, parsedPhysicalCounts, lotSelections]
  );

  const favoriteIdSet = useMemo(
    () => new Set(dataset.materials.filter((m) => !!m.isFavorite).map((m) => m.id)),
    [dataset.materials]
  );

  // Se o dia está fechado, exibimos o snapshot imutável gravado
  const allActiveLines = isLocked && existingClosing ? existingClosing.lines : preview.lines;
  const activeMassBalance = isLocked && existingClosing ? existingClosing.massBalance : preview.massBalance;
  const tubeteActiveLine = useMemo(() => {
    const tubId = preview.tubeteConsumption.materialId;
    if (!tubId) return null;
    return allActiveLines.find((l) => l.materialId === tubId) || null;
  }, [allActiveLines, preview.tubeteConsumption.materialId]);

  // Regra de itens exigidos: considera SOMENTE produtos que tiveram lançamento / movimentação / saldo
  // Produtos sem nenhum lançamento e zerados NÃO são pendentes, NÃO bloqueiam o Fechar Dia e NÃO entram no contador de pendências.
  const hasMaterialMovementOrBalance = useMemo(() => {
    return (l: (typeof allActiveLines)[number]) => {
      // 1. Saldo inicial vindo de fechamento anterior
      if (Math.abs(l.initialKg) > 0.001) return true;
      // 2. Movimentações ocorridas no dia de referência selecionado:
      if (Math.abs(l.externalEntriesKg) > 0.001) return true;
      if (Math.abs(l.stockExitsKg || 0) > 0.001) return true;
      if (Math.abs(l.eremaReturnKg) > 0.001) return true;
      if (Math.abs(l.authorizedAdjustmentsKg) > 0.001) return true;
      if (Math.abs(l.machineFlowInKg) > 0.001) return true;
      if (Math.abs(l.machineFlowOutKg) > 0.001) return true;
      if (Math.abs(l.theoreticalFinalKg) > 0.001) return true;
      // 3. Contagem física digitada pelo usuário na tela para este dia (lançamento manual direto)
      if (l.physicalCountKg !== null) return true;
      const directInput = physicalInputs[l.materialId];
      if (directInput !== undefined && directInput.trim() !== '') return true;
      if (extraIncludedIds.includes(l.materialId)) return true;
      // 4. Primeiro lançamento histórico registrado a partir de 28/12/2026
      const hasPastEntry = dataset.entries.some(
        (e) =>
          e.materialId === l.materialId &&
          e.date >= STOCK_GLOBAL_CUTOFF_DATE &&
          e.date <= selectedDate &&
          (Number(e.quantityKg) || 0) > 0
      );
      if (hasPastEntry) return true;

      const hasPastConsumption = (dataset.consumptionComplements || []).some(
        (c) =>
          c.materialId === l.materialId &&
          c.date >= STOCK_GLOBAL_CUTOFF_DATE &&
          c.date <= selectedDate &&
          (Number(c.quantityKg) || 0) > 0
      );
      if (hasPastConsumption) return true;

      const hasPastClosingWithCount = dataset.closings.some(
        (c) =>
          c.date >= STOCK_GLOBAL_CUTOFF_DATE &&
          c.date < selectedDate &&
          c.lines.some(
            (prevL) => prevL.materialId === l.materialId && prevL.physicalCountKg !== null && prevL.physicalCountKg > 0.001
          )
      );
      if (hasPastClosingWithCount) return true;

      return false;
    };
  }, [physicalInputs, extraIncludedIds, dataset.entries, dataset.consumptionComplements, dataset.closings, selectedDate]);

  // Linhas obrigatórias para conferência:
  // Se fechado, mantém todas as linhas gravadas no snapshot;
  // Se aberto, SOMENTE produtos que tiveram movimentação, saldo ou contagem física informada
  const requiredLines = useMemo(() => {
    if (isLocked) return allActiveLines;
    const base = allActiveLines.filter(hasMaterialMovementOrBalance);
    return [...base].sort(
      (a, b) =>
        Number(favoriteIdSet.has(b.materialId)) - Number(favoriteIdSet.has(a.materialId)) ||
        (a.materialCode || '').localeCompare(b.materialCode || '', 'pt-BR')
    );
  }, [allActiveLines, isLocked, hasMaterialMovementOrBalance, favoriteIdSet]);

  // Linhas sem lançamento no período (zeradas e sem movimentação — não exigidas)
  const unmovedLines = useMemo(() => {
    if (isLocked) return [];
    return allActiveLines
      .filter((l) => !hasMaterialMovementOrBalance(l))
      .sort((a, b) => (a.materialCode || '').localeCompare(b.materialCode || '', 'pt-BR'));
  }, [allActiveLines, isLocked, hasMaterialMovementOrBalance]);

  const activeLines = useMemo(() => {
    if (isLocked) return allActiveLines;
    if (showUnmovedGroup) {
      return [...requiredLines, ...unmovedLines];
    }
    return requiredLines;
  }, [allActiveLines, isLocked, showUnmovedGroup, requiredLines, unmovedLines]);

  const visibleLines = useMemo(() => {
    const q = materialSearch.trim().toLowerCase();
    if (!q) return activeLines;
    // Ao digitar na busca, pesquisa em TODOS os 297 itens cadastrados para permitir incluir/contar qualquer SKU instantaneamente
    return allActiveLines
      .filter((l) =>
        `${l.materialName} ${l.materialCode} ${l.materialCategory} ${l.lotNumber || ''}`.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          Number(hasMaterialMovementOrBalance(b)) - Number(hasMaterialMovementOrBalance(a)) ||
          Number(favoriteIdSet.has(b.materialId)) - Number(favoriteIdSet.has(a.materialId)) ||
          (a.materialCode || '').localeCompare(b.materialCode || '', 'pt-BR')
      );
  }, [activeLines, allActiveLines, materialSearch, favoriteIdSet, hasMaterialMovementOrBalance]);

  // Itens pendentes: apenas itens com lançamento que ainda não tiveram contagem física digitada
  const missingCounts = useMemo(() => {
    if (isLocked) return 0;
    return requiredLines.filter((l) => l.physicalCountKg === null).length;
  }, [isLocked, requiredLines]);

  const countedRequiredCount = useMemo(() => {
    return requiredLines.filter((l) => l.physicalCountKg !== null).length;
  }, [requiredLines]);

  const logisticsMaterialsForSelectedDate = useMemo(
    () =>
      dataset.materials.filter(
        (m) =>
          (m.lastLogisticsDate || '').slice(0, 10) === selectedDate &&
          typeof m.matrizQty === 'number' &&
          Number.isFinite(m.matrizQty)
      ),
    [dataset.materials, selectedDate]
  );

  const handleCopyTheoreticalToPhysical = () => {
    if (isLocked) return;
    const next: Record<string, string> = { ...physicalInputs };
    requiredLines.forEach((l) => {
      next[l.materialId] = String(Math.max(0, l.theoreticalFinalKg));
    });
    setPhysicalInputs(next);
  };

  const handlePullLogisticsPhysical = () => {
    if (isLocked || logisticsMaterialsForSelectedDate.length === 0) return;
    const next: Record<string, string> = { ...physicalInputs };
    logisticsMaterialsForSelectedDate.forEach((m) => {
      if (typeof m.matrizQty === 'number' && Number.isFinite(m.matrizQty)) {
        next[m.id] = String(m.matrizQty);
      }
    });
    setPhysicalInputs(next);
  };

  const handleConfirmCloseDay = () => {
    setFeedbackError('');
    if (isLocked) {
      setFeedbackError('Este dia já está fechado. Reabra com motivo autorizado antes de fechar novamente.');
      return;
    }
    if (missingCounts > 0) {
      const missingNames = requiredLines
        .filter((l) => l.physicalCountKg === null)
        .map((l) => l.materialName)
        .slice(0, 3)
        .join(', ');
      const more = missingCounts > 3 ? ` e mais ${missingCounts - 3}` : '';
      setFeedbackError(
        `Existem ${missingCounts} material(is) com lançamento sem contagem física digitada (${missingNames}${more}). Preencha a contagem física (use 0 se zerado) para fechar o dia.`
      );
      return;
    }

    const now = new Date().toISOString();
    // Grava no snapshot imutável todos os itens conferidos/movimentados com seus valores reais,
    // e itens sem lançamento com 0 automático sem gerar divergência
    const snapshotLines = preview.lines.map((l) => {
      const isReq = hasMaterialMovementOrBalance(l);
      if (isReq || l.physicalCountKg !== null) {
        return l;
      }
      return {
        ...l,
        initialKg: 0,
        initialSource: 'zero_inicial' as const,
        externalEntriesKg: 0,
        stockExitsKg: 0,
        eremaReturnKg: 0,
        authorizedAdjustmentsKg: 0,
        machineFlowInKg: 0,
        machineFlowOutKg: 0,
        theoreticalFinalKg: 0,
        physicalCountKg: 0,
        differenceKg: 0,
        differencePct: 0,
        status: 'ok' as const,
        alertMessage: undefined,
      };
    });

    const rawNotes = closingNotes.trim();
    const finalNotes =
      selectedDate === STOCK_GLOBAL_CUTOFF_DATE && !rawNotes.includes(OFFICIAL_BASELINE_TAG)
        ? `${rawNotes ? `${rawNotes} ` : ''}${OFFICIAL_BASELINE_TAG}`
        : rawNotes || undefined;

    const snapshot: StockDailyClosing = {
      id: `closing_${selectedDate}`,
      date: selectedDate,
      status: 'fechado',
      lines: snapshotLines,
      massBalance: preview.massBalance,
      notes: finalNotes,
      closedAt: now,
      closedBy: currentUserName,
      reopenHistory: existingClosing?.reopenHistory || [],
      version: (existingClosing?.version || 0) + 1,
    };
    onCloseDay(snapshot);
  };

  const handleExportClosingCsv = () => {
    const headers = [
      'Data',
      'Status Fechamento',
      'Código',
      'Material',
      'Categoria',
      'Unidade',
      'Lote',
      'Estoque Inicial',
      'Entradas Externas',
      'Saídas / Galpão',
      'Retorno EREMA',
      'Ajustes',
      'Consumo Produção',
      'EcoB Gerado',
      'Teórico Final (Matriz)',
      'Físico Matriz',
      'Galpão (DEP:401)',
      'Total (Matriz + Galpão)',
      'Diferença',
      'Diferença (%)',
      'Status',
    ];
    const rows = activeLines.map((l) => {
      const matObj = dataset.materials.find((m) => m.id === l.materialId);
      const galpaoVal = l.galpaoKg ?? Number((matObj?.galpaoQty ?? 0).toFixed(2));
      const matrizBase = l.physicalCountKg !== null ? l.physicalCountKg : l.theoreticalFinalKg;
      const totalCombined = Number((matrizBase + galpaoVal).toFixed(2));
      return [
        selectedDate,
        isLocked ? 'FECHADO' : 'PRÉVIA',
        l.materialCode || '',
        l.materialName,
        l.materialCategory,
        normalizeUnit(l.unit),
        l.lotNumber || '',
        l.initialKg,
        l.externalEntriesKg,
        l.stockExitsKg || 0,
        l.eremaReturnKg,
        l.authorizedAdjustmentsKg,
        l.machineFlowOutKg,
        l.machineFlowInKg,
        l.theoreticalFinalKg,
        l.physicalCountKg ?? '',
        galpaoVal,
        totalCombined,
        l.differenceKg ?? '',
        l.differencePct ?? '',
        l.status.toUpperCase(),
      ];
    });
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'))
      .join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fechamento_estoque_${selectedDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const verdictStyle =
    activeMassBalance.verdict === 'BATEU'
      ? {
          box: 'bg-emerald-50 border-emerald-300 text-emerald-950',
          badge: 'bg-emerald-600 text-white',
          label: 'BATEU · CONFORME',
          icon: <CheckCircle2 size={20} className="text-emerald-600" />,
        }
      : activeMassBalance.verdict === 'ATENCAO'
        ? {
            box: 'bg-amber-50 border-amber-300 text-amber-950',
            badge: 'bg-amber-500 text-white',
            label: 'ATENÇÃO · DIVERGÊNCIA LEVE',
            icon: <AlertTriangle size={20} className="text-amber-600" />,
          }
        : {
            box: 'bg-rose-50 border-rose-300 text-rose-950',
            badge: 'bg-rose-600 text-white',
            label: 'NÃO BATEU · DIVERGÊNCIA CRÍTICA',
            icon: <XCircle size={20} className="text-rose-600" />,
          };

  return (
    <div className="space-y-4">
      {/* Cabeçalho & Seletor de Data de Referência */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <Scale size={19} className="text-[#005A7D]" />
                <span>Contagem Diária Física &amp; Fechamento do Dia</span>
              </h2>
              <StockInfoTooltip
                title="Contagem Diária & Fechamento"
                description="Conferência física diária auditada com snapshot de dados imutável ao fechar. Compara contagem física com o teórico gerado a partir dos apontamentos."
                calculation="Gera balanço de massa único e cálculo de divergência por material e consolidado."
                source="Contagem física de pátio + Apontamentos de produção integrados."
                interpretation="O fechamento congela a versão do dia. Reaberturas exigem justificativa e ficam registradas na trilha de auditoria."
                align="left"
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Início oficial do controle em <strong>28/12/2026</strong> (contagem física = saldo inicial). A partir de <strong>29/12</strong>, o consumo usa a produção do dia anterior (ou acumula automaticamente desde a última contagem se houver dias sem fechamento).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5">
              <Calendar size={14} className="text-[#005A7D]" />
              <span className="text-[11px] font-bold uppercase text-slate-500">Data Ref.:</span>
              <input
                type="date"
                min={STOCK_GLOBAL_CUTOFF_DATE}
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-mono font-black text-slate-900 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleExportClosingCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <Download size={14} /> CSV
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

        {selectedDate < STOCK_GLOBAL_CUTOFF_DATE && (
          <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 font-semibold">
            Data anterior ao início oficial do controle (<strong>28/12/2026</strong>). Histórico e pendências anteriores são ignorados sem alterar apontamentos de produção.
          </div>
        )}

        {/* Status do fechamento da data selecionada */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            {isLocked && existingClosing ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black uppercase text-[11px]">
                <Lock size={13} />{' '}
                {selectedDate === STOCK_GLOBAL_CUTOFF_DATE
                  ? `Saldo Inicial Oficial (v${existingClosing.version})`
                  : `Dia Fechado (Snapshot v${existingClosing.version})`}
              </span>
            ) : existingClosing?.status === 'reaberto' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500 text-white font-black uppercase text-[11px]">
                <Unlock size={13} /> Fechamento Reaberto (Aguardando Novo Fechamento)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-900 font-black uppercase text-[11px]">
                Aberto para Contagem Física
              </span>
            )}

            <span className="text-slate-600">
              {selectedDate === STOCK_GLOBAL_CUTOFF_DATE ? (
                <>
                  Marco inicial oficial: <strong>Contagem física 28/12/2026 = Saldo inicial (sem consumo descontado)</strong>
                </>
              ) : (
                <>
                  Saldo inicial:{' '}
                  <strong>
                    {preview.previousClosingDate
                      ? `Fechamento de ${formatDateBR(preview.previousClosingDate)}`
                      : 'Saldo inicial zero'}
                  </strong>
                  {preview.productionPeriodFrom && preview.productionPeriodTo && (
                    <>
                      {' · '}Produção descontada:{' '}
                      <strong className="text-[#005A7D]">
                        {preview.productionPeriodFrom === preview.productionPeriodTo
                          ? `${formatDateBR(preview.productionPeriodTo)} (dia anterior)`
                          : `${formatDateBR(preview.productionPeriodFrom)} a ${formatDateBR(preview.productionPeriodTo)} (acumulado)`}
                      </strong>
                    </>
                  )}
                </>
              )}
            </span>

            {isLocked && existingClosing && (
              <span className="text-slate-500">
                Fechado por <strong>{existingClosing.closedBy}</strong> em{' '}
                <strong>{new Date(existingClosing.closedAt).toLocaleString('pt-BR')}</strong>
              </span>
            )}

            <StockInfoTooltip
              title="Status do Fechamento Diário"
              description="Estado operacional do dia selecionado: Aberto para contagem, Fechado (bloqueado com snapshot) ou Reaberto para retificação."
              calculation="Fechamento gera versão congelada (v1, v2...). Reabertura arquiva o histórico e permite novo fechamento."
              source="Base de fechamentos diários auditados."
              interpretation="Dias fechados impedem digitação física acidental. Reaberturas exigem justificativa e ficam registradas na auditoria."
              align="left"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            {!isLocked && canCloseDay && logisticsMaterialsForSelectedDate.length > 0 && (
              <button
                type="button"
                onClick={handlePullLogisticsPhysical}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-black text-emerald-900 cursor-pointer"
                title="Preenche o físico da Matriz com a contagem carregada do Excel da logística para esta data"
              >
                <FileSpreadsheet size={13} /> Puxar Físico da Logística ({logisticsMaterialsForSelectedDate.length})
              </button>
            )}
            {!isLocked && canCloseDay && (
              <button
                type="button"
                onClick={handleCopyTheoreticalToPhysical}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                title="Preenche os campos físicos com o valor teórico como ponto de partida para conferência"
              >
                <CopyCheck size={13} /> Preencher com Teórico
              </button>
            )}
            {isLocked && canReopenDay && (
              <button
                type="button"
                onClick={() => {
                  setReopenReason('');
                  setIsReopenModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black uppercase cursor-pointer"
              >
                <Unlock size={13} /> Reabrir Dia (com Motivo)
              </button>
            )}
          </div>
        </div>

        {/* Apontamentos do dia trazidos automaticamente */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-emerald-700 block">Acabado Apontado</span>
              <StockInfoTooltip
                title="Acabado Apontado"
                description="Produção líquida total de bobinas e fitas apontada pelas máquinas de Extrusão e Corte no dia."
                calculation="Soma da produção líquida acabada dos operadores nas ordens do dia."
                source="Fichas operacionais de produção diárias."
                interpretation="Componente nobre do Lado B (Destinos) no balanço de massa do dia."
                align="left"
              />
            </div>
            <span className="text-base font-mono tabular-nums font-black text-emerald-950 mt-0.5 block">
              {formatKg(activeMassBalance.acabadoKg)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-blue-700 block">EcoA (Curitiba)</span>
              <StockInfoTooltip
                title="EcoA (Curitiba)"
                description="Massa de apara limpa EcoA gerada no dia e destinada ao envio para Curitiba."
                calculation="Soma dos apontamentos de apara EcoA no dia."
                source="Apontamentos de perdas/aparas das extrusoras."
                interpretation="Saída definitiva local do ciclo de massa."
                align="center"
              />
            </div>
            <span className="text-base font-mono tabular-nums font-black text-blue-950 mt-0.5 block">
              {formatKg(activeMassBalance.ecoAKg)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-amber-700 block">EcoB Gerado</span>
              <StockInfoTooltip
                title="EcoB Gerado"
                description="Aparas de partida e refil geradas no dia destinadas à alimentação da EREMA."
                calculation="Soma dos apontamentos de apara EcoB no dia."
                source="Apontamentos operacionais de perdas das extrusoras."
                interpretation="Alimenta o saldo de EcoB Pendente e não deve ser descontado duplamente no estoque virgem."
                align="center"
              />
            </div>
            <span className="text-base font-mono tabular-nums font-black text-amber-950 mt-0.5 block">
              {formatKg(activeMassBalance.ecoBGeneratedKg)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-cyan-50/70 border border-cyan-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-cyan-800 block">Produzido EREMA</span>
              <StockInfoTooltip
                title="Produzido EREMA"
                description="Volume de grãos reciclados gerados no dia pela máquina recicladora EREMA."
                calculation="Soma da produção apontada da EREMA no dia."
                source="Apontamento de produção do setor EREMA."
                interpretation="Retorna 100% como novo estoque físico de 'Polietileno Reciclado Manaus'."
                align="center"
              />
            </div>
            <span className="text-base font-mono tabular-nums font-black text-cyan-950 mt-0.5 block">
              {formatKg(activeMassBalance.eremaProducedKg)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-rose-700 block">Perda EREMA</span>
              <StockInfoTooltip
                title="Perda EREMA"
                description="Diferença entre o EcoB alimentado na EREMA e os grãos plásticos reciclados produzidos no dia."
                calculation="EcoB Alimentado − Produzido EREMA."
                source="Balanço diário da operação EREMA."
                interpretation="Perda física inevitável de processo (voláteis, borras de filtro, degaseificação) que fecha a equação de massa."
                align="right"
              />
            </div>
            <span className="text-base font-mono tabular-nums font-black text-rose-900 mt-0.5 block">
              {formatKg(activeMassBalance.eremaLossKg)}
            </span>
          </div>
        </div>
      </div>

      {/* EQUAÇÃO ÚNICA DE CONFERÊNCIA DE MASSA DO DIA */}
      <div className={`rounded-2xl border-2 p-4 sm:p-5 shadow-2xs ${verdictStyle.box}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-black/10">
          <div className="flex items-center gap-2.5">
            {verdictStyle.icon}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black uppercase tracking-wide">
                  Conferência de Massa do Dia — Cálculo Único de Conformidade
                </h3>
                <StockInfoTooltip
                  title="Cálculo Único de Conformidade"
                  description="Equação mestra de balanço de massa: a matéria que entra mais o estoque inicial deve igualar as saídas físicas mais o estoque final."
                  calculation="Lado A (Estoque Inicial + Entradas + Ajustes) = Lado B (Acabado + EcoA + Perda EREMA + Estoque Final)."
                  source="Consolidação diária de apontamentos de chão de fábrica e inventário físico."
                  interpretation="BATEU: divergência ≤ 0,5% ou ≤ 50 kg. ATENÇÃO: divergência entre 0,5% e 1,5%. NÃO BATEU: divergência > 1,5%."
                  align="left"
                />
              </div>
              <p className="text-[11px] opacity-80">
                Estoque total inicial + Entradas − Saídas (Galpão/Retiradas) = Acabado + EcoA + Perda EREMA + Estoque total físico final
              </p>
            </div>
          </div>
          <span className={`px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider shrink-0 ${verdictStyle.badge}`}>
            {verdictStyle.label}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
          {/* Lado A */}
          <div className="bg-white/90 rounded-xl border border-slate-200 p-3.5 text-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Lado A · Massa Disponível no Dia
              </span>
              <StockInfoTooltip
                title="Lado A · Massa Disponível no Dia"
                description="Massa física total de materiais que estava disponível na fábrica durante o dia."
                calculation="Estoque Total Inicial (fechamento anterior) + Entradas Recebidas − Saídas / Transf. Galpão ± Ajustes Autorizados."
                source="Snapshot do dia anterior + Movimentações (Entradas e Saídas)."
                interpretation="Representa a oferta total de massa na fábrica a ser explicada nas saídas de produção ou estocada ao fim do dia."
                align="left"
              />
            </div>
            <div className="flex justify-between text-xs">
              <span>Estoque total inicial (resinas + rec. + EcoB pend.)</span>
              <strong className="font-mono tabular-nums">{formatKg(activeMassBalance.initialTotalStockKg)}</strong>
            </div>
            <div className="flex justify-between text-xs">
              <span>+ Entradas (abastec. / retorno galpão)</span>
              <strong className="font-mono tabular-nums">{formatKg(activeMassBalance.externalEntriesKg)}</strong>
            </div>
            {(activeMassBalance.stockExitsKg || 0) > 0 && (
              <div className="flex justify-between text-xs text-rose-700">
                <span>− Saídas / Transf. Galpão</span>
                <strong className="font-mono tabular-nums">
                  −{formatKg(activeMassBalance.stockExitsKg || 0)}
                </strong>
              </div>
            )}
            {activeMassBalance.authorizedAdjustmentsKg !== 0 && (
              <div className="flex justify-between text-xs text-amber-800">
                <span>± Ajustes autorizados</span>
                <strong className="font-mono tabular-nums">
                  {activeMassBalance.authorizedAdjustmentsKg > 0 ? '+' : ''}
                  {formatKg(activeMassBalance.authorizedAdjustmentsKg)}
                </strong>
              </div>
            )}
            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-black text-[#003E58]">
              <span>TOTAL LADO A</span>
              <span className="font-mono tabular-nums">{formatKg(activeMassBalance.leftSideTotalKg)}</span>
            </div>
          </div>

          {/* Lado B */}
          <div className="bg-white/90 rounded-xl border border-slate-200 p-3.5 text-slate-800 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Lado B · Destinos + Estoque Físico Final
              </span>
              <StockInfoTooltip
                title="Lado B · Destinos + Estoque Físico Final"
                description="Massa física total apurada no fim do dia entre o que saiu transformado e o que sobrou no estoque."
                calculation="Acabado Líquido + EcoA Curitiba + Perda EREMA + Estoque Físico Contado no Pátio."
                source="Apontamentos de produção do dia + Contagem física realizada."
                interpretation="Em um sistema sem perdas não registradas ou furtos, Lado B deve ser exatamente igual ao Lado A."
                align="left"
              />
            </div>
            <div className="flex justify-between text-xs">
              <span>Acabado líquido (cliente)</span>
              <strong className="font-mono tabular-nums">{formatKg(activeMassBalance.acabadoKg)}</strong>
            </div>
            <div className="flex justify-between text-xs">
              <span>+ EcoA (Curitiba)</span>
              <strong className="font-mono tabular-nums">{formatKg(activeMassBalance.ecoAKg)}</strong>
            </div>
            <div className="flex justify-between text-xs">
              <span>+ Perda EREMA (Alim. − Prod.)</span>
              <strong className="font-mono tabular-nums">{formatKg(activeMassBalance.eremaLossKg)}</strong>
            </div>
            <div className="flex justify-between text-xs">
              <span>+ Estoque total físico final</span>
              <strong className="font-mono tabular-nums">
                {formatKg(activeMassBalance.physicalFinalTotalStockKg)}
              </strong>
            </div>
            <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-black text-[#003E58]">
              <span>TOTAL LADO B</span>
              <span className="font-mono tabular-nums">{formatKg(activeMassBalance.rightSideTotalKg)}</span>
            </div>
          </div>

          {/* Divergência */}
          <div className="bg-white/95 rounded-xl border border-slate-200 p-4 flex flex-col justify-center items-center text-center relative">
            <div className="flex items-center justify-center gap-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Divergência Não Explicada (Lado B − Lado A)
              </span>
              <StockInfoTooltip
                title="Divergência Não Explicada"
                description="Diferença matemática entre o total apurado (Lado B) e o total disponível (Lado A)."
                calculation="Diferença (kg) = Lado B − Lado A. Divergência (%) = (Diferença ÷ Lado A) × 100."
                source="Comparação entre a massa disponível e a massa rastreada."
                interpretation="OK / BATEU: até ±0,5% (ou 50 kg). ATENÇÃO: entre ±0,5% e ±1,5%. CRÍTICO: acima de ±1,5% (exige auditoria de pesagem e apontamentos)."
                align="right"
              />
            </div>
            <div
              className={`text-3xl font-mono tabular-nums font-black mt-1 ${
                activeMassBalance.verdict === 'BATEU'
                  ? 'text-emerald-700'
                  : activeMassBalance.verdict === 'ATENCAO'
                    ? 'text-amber-700'
                    : 'text-rose-700'
              }`}
            >
              {activeMassBalance.unexplainedDiffKg > 0 ? '+' : ''}
              {formatKg(activeMassBalance.unexplainedDiffKg)}
            </div>
            <div className="text-sm font-mono font-bold text-slate-600 mt-0.5">
              {formatPct(activeMassBalance.unexplainedDiffPct)}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">
              Limites: Atenção &gt; {dataset.config.warningThresholdPct}% · Crítico &gt;{' '}
              {dataset.config.criticalThresholdPct}%
            </div>
          </div>
        </div>
      </div>

      {/* TABELA POR MATERIAL PARA CONTAGEM FÍSICA */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider text-slate-800">
                Conferência Material por Material
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#005A7D]/10 text-[#005A7D] border border-[#005A7D]/20">
                {countedRequiredCount} de {requiredLines.length} itens conferidos
              </span>
              {missingCounts > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                  <AlertTriangle size={11} /> {missingCounts} pendente{missingCounts > 1 ? 's' : ''}
                </span>
              ) : requiredLines.length > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  <CheckCircle2 size={11} /> 100% dos movimentados conferidos
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-600">
                  Sem movimentação nesta data
                </span>
              )}
              <StockInfoTooltip
                title="Itens Exigidos na Contagem"
                description="Regra de conferência auditada: exige contagem física apenas para itens que tiveram movimentação (saldo inicial, entradas, consumo ou produção)."
                calculation="Itens conferidos / Itens com movimentação ativa. Produtos zerados sem lançamento não bloqueiam o Fechar Dia."
                source="Histórico de movimentações e apontamentos da data selecionada."
                interpretation="100% conferido habilita o botão Fechar Dia; itens pendentes bloqueiam até serem informados ou conferidos."
                align="left"
              />
            </div>
            <span className="text-[11px] text-slate-500 block mt-0.5">
              Exigidos apenas produtos com movimentação ou saldo ({requiredLines.length} itens). Produtos sem lançamento não bloqueiam o fechamento ({unmovedLines.length} zerados na base).
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isLocked && unmovedLines.length > 0 && (
              <button
                type="button"
                onClick={() => setShowUnmovedGroup((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                  showUnmovedGroup
                    ? 'bg-slate-700 border-slate-700 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Exibir ou recolher produtos sem lançamento no período"
              >
                {showUnmovedGroup
                  ? 'Ocultar itens sem lançamento'
                  : `Ver sem lançamento (${unmovedLines.length})`}
              </button>
            )}
            <div className="relative w-full sm:w-64">
              <Search size={13} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => setMaterialSearch(e.target.value)}
                placeholder="Buscar qualquer item (cód./nome)..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-[#005A7D]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1060px] text-xs">
            <thead>
              <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Material / Código / Lote</th>
                <th className="py-3 px-2.5 text-right bg-slate-100/70 text-slate-800 font-black">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Estoque Inicial</span>
                    <StockInfoTooltip
                      title="Estoque Inicial"
                      description="Saldo inicial de cada material no início do dia de referência."
                      calculation="Vem do Físico Contado no fechamento do dia anterior (para 26/12: contagem auditada informada pelo usuário)."
                      source="Snapshot do último fechamento fechado."
                      interpretation="Ponto de partida teórico para cálculo do saldo atual do material."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-2.5 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Entradas (+)</span>
                    <StockInfoTooltip
                      title="Entradas de Estoque"
                      description="Volume físico recebido na fábrica (abastecimento novo ou retorno do galpão) no período."
                      calculation="Soma das entradas registradas a partir do fechamento anterior até a data de referência."
                      source="Botão ENTRADA / Entradas & Saídas."
                      interpretation="Soma ao saldo disponível (+)."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-2.5 text-right text-rose-700">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Saídas (−)</span>
                    <StockInfoTooltip
                      title="Saídas / Transf. Galpão"
                      description="Saídas físicas da fábrica registradas pelo botão SAÍDA (transferência fábrica → galpão ou retiradas)."
                      calculation="Soma das saídas registradas no período. Subtrai do teórico final."
                      source="Botão SAÍDA / Entradas & Saídas."
                      interpretation="Reduz o saldo teórico esperado na fábrica (−)."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-2.5 text-right">Ret. EREMA / Gerado</th>
                <th className="py-3 px-2.5 text-right">Ajustes</th>
                <th className="py-3 px-2.5 text-right bg-amber-50/70 text-amber-950 font-black">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>
                      {selectedDate === STOCK_GLOBAL_CUTOFF_DATE
                        ? 'Consumo (Inicial)'
                        : preview.productionPeriodFrom && preview.productionPeriodTo
                          ? preview.productionPeriodFrom === preview.productionPeriodTo
                            ? `Consumo (${formatDateBR(preview.productionPeriodTo).slice(0, 5)})`
                            : `Consumo (${formatDateBR(preview.productionPeriodFrom).slice(0, 5)}–${formatDateBR(preview.productionPeriodTo).slice(0, 5)})`
                          : 'Consumo'}
                    </span>
                    <StockInfoTooltip
                      title="Consumo da Produção"
                      description="A partir de 29/12, utiliza a produção do dia anterior (D-1). Se houver dias sem fechamento, acumula toda a produção desde a última contagem até a contagem atual."
                      calculation="Resinas/Reciclado: Consumo Real apontado OU Produção Bruta × % Receita. Tubete (un): soma direta de Tubetes de Volumes + Tubetes Eco B dos apontamentos."
                      source="Apontamentos operacionais de produção."
                      interpretation="Subtrai do estoque inicial para compor o estoque teórico final."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-3 text-right bg-blue-50/60 text-[#003E58] font-black">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Teórico Final</span>
                    <StockInfoTooltip
                      title="Teórico Final"
                      description="Saldo que o sistema calculou que deveria existir no estoque com base nas movimentações registradas."
                      calculation="Estoque Inicial + Entradas − Saídas (Galpão/Retiradas) + Retorno EREMA/Gerado ± Ajustes − Consumo da Produção."
                      source="Cálculo matemático automático antes da contagem física."
                      interpretation="Base de comparação para a contagem física real. Divergências apontam sobras ou faltas."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-3 text-right bg-amber-100/50 text-amber-950 font-black w-36">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Físico Matriz</span>
                    <StockInfoTooltip
                      title="Físico Contado (Matriz)"
                      description="Quantidade real medida fisicamente na fábrica (Matriz) em kg ou unidades conforme o item."
                      calculation="Informado manualmente pelo conferente ou carregado via Excel da logística."
                      source="Contagem física de pátio / Excel da logística (coluna MATRIZ)."
                      interpretation="Substitui o saldo teórico da Matriz e passa a ser o novo estoque inicial ao fechar."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-3 text-right bg-indigo-50/70 text-indigo-900 font-black">
                  Galpão (DEP:401)
                </th>
                <th className="py-3 px-3 text-right bg-slate-100 text-slate-900 font-black">
                  Total (M+G)
                </th>
                <th className="py-3 px-3 text-right font-black">
                  <div className="inline-flex items-center justify-end gap-1">
                    <span>Diferença</span>
                    <StockInfoTooltip
                      title="Diferença Físico vs Teórico"
                      description="Variação entre o que foi contado fisicamente na Matriz e o que o sistema calculou no teórico final."
                      calculation="Diferença = Físico Matriz − Teórico Final."
                      source="Comparação direta linha a linha por material."
                      interpretation="Zero = Perfeita aderência. Negativo = Falta física ou sobra de consumo. Positivo = Sobra física ou falta de apontamento."
                      align="right"
                    />
                  </div>
                </th>
                <th className="py-3 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLines.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-500 text-xs">
                    Nenhum produto com movimentação nesta data.{' '}
                    {!showUnmovedGroup && unmovedLines.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowUnmovedGroup(true)}
                        className="text-[#005A7D] underline font-bold ml-1 cursor-pointer"
                      >
                        Exibir itens cadastrados sem lançamento ({unmovedLines.length})
                      </button>
                    )}
                  </td>
                </tr>
              )}
              {visibleLines.map((line) => {
                const matObj = dataset.materials.find((m) => m.id === line.materialId);
                const matLots = matObj?.lots || [];
                const selectedLot = lotSelections[line.materialId];
                const hasMove = hasMaterialMovementOrBalance(line);

                return (
                  <tr key={line.materialId} className={`hover:bg-slate-50/60 ${!hasMove ? 'bg-slate-50/30' : ''}`}>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{line.materialName}</span>
                        {!hasMove && (
                          <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 font-semibold border border-slate-200">
                            Sem lançamento
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono">{line.materialCode || 'Sem código'}</span>
                        <span>·</span>
                        <span>{line.materialCategory}</span>
                        {!isKgUnit(line.unit) && (
                          <span className="px-1.5 py-0.2 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 font-bold">
                            {normalizeUnit(line.unit)} · fora do total kg
                          </span>
                        )}
                        {line.systemRole === 'ecob_pendente' && (
                          <span className="text-amber-700 font-bold">(Fórmula EcoB Pendente)</span>
                        )}
                      </div>
                      {!isLocked && matLots.length > 0 && (
                        <div className="mt-1 flex items-center gap-1">
                          <Layers size={11} className="text-[#005A7D] shrink-0" />
                          <select
                            value={selectedLot?.lotId || ''}
                            onChange={(e) => {
                              const found = matLots.find((l) => l.id === e.target.value);
                              setLotSelections((prev) => ({
                                ...prev,
                                [line.materialId]: found
                                  ? { lotId: found.id, lotNumber: found.lotNumber }
                                  : {},
                              }));
                            }}
                            className="text-[10px] font-mono bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5 text-slate-700 outline-none"
                          >
                            <option value="">Lote ref. (opcional)</option>
                            {matLots.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.lotNumber} ({formatStockQty(l.quantityKg, line.unit)})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {isLocked && line.lotNumber && (
                        <div className="text-[10px] font-mono text-[#005A7D] mt-0.5">
                          Lote ref.: {line.lotNumber}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatStockQty(line.initialKg, line.unit)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                      {line.externalEntriesKg > 0 ? `+${formatStockQty(line.externalEntriesKg, line.unit)}` : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-rose-700 font-semibold whitespace-nowrap">
                      {(line.stockExitsKg || 0) > 0 ? `−${formatStockQty(line.stockExitsKg || 0, line.unit)}` : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-cyan-800 whitespace-nowrap">
                      {line.systemRole === 'ecob_pendente'
                        ? line.machineFlowInKg > 0
                          ? `+${formatStockQty(line.machineFlowInKg, line.unit)}`
                          : '—'
                        : line.eremaReturnKg > 0
                          ? `+${formatStockQty(line.eremaReturnKg, line.unit)}`
                          : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-amber-800 whitespace-nowrap">
                      {line.authorizedAdjustmentsKg !== 0
                        ? `${line.authorizedAdjustmentsKg > 0 ? '+' : ''}${formatStockQty(line.authorizedAdjustmentsKg, line.unit)}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      <div>
                        {line.machineFlowOutKg > 0 ? `-${formatStockQty(line.machineFlowOutKg, line.unit)}` : '—'}
                      </div>
                      {preview.tubeteConsumption.materialId &&
                        line.materialId === preview.tubeteConsumption.materialId &&
                        preview.tubeteConsumption.totalTubetes > 0 && (
                          <div className="text-[9.5px] font-mono text-cyan-800 font-semibold mt-0.5">
                            {preview.tubeteConsumption.totalTubetesVolumes.toLocaleString('pt-BR')} vol. +{' '}
                            {preview.tubeteConsumption.totalTubetesEcoB.toLocaleString('pt-BR')} Eco B
                          </div>
                        )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black text-[#003E58] bg-blue-50/40 whitespace-nowrap">
                      <span className={line.theoreticalFinalKg < 0 ? 'text-rose-600' : ''}>
                        {formatStockQty(line.theoreticalFinalKg, line.unit)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right bg-amber-50/30">
                      {isLocked ? (
                        <span className="font-mono tabular-nums font-black text-slate-900">
                          {formatStockQty(line.physicalCountKg, line.unit)}
                        </span>
                      ) : (
                        <input
                          type="number"
                          step={isKgUnit(line.unit) ? '0.01' : '1'}
                          value={physicalInputs[line.materialId] ?? ''}
                          onChange={(e) =>
                            setPhysicalInputs((prev) => ({
                              ...prev,
                              [line.materialId]: e.target.value,
                            }))
                          }
                          placeholder={
                            hasMove
                              ? `Digitar ${normalizeUnit(line.unit)}...`
                              : `Opcional (${normalizeUnit(line.unit)})...`
                          }
                          className={`w-28 text-right px-2.5 py-1.5 rounded-lg border text-xs font-mono font-black text-slate-900 outline-none ${
                            hasMove
                              ? 'border-amber-300 bg-white focus:border-[#005A7D]'
                              : 'border-slate-200 bg-slate-50/60 focus:border-[#005A7D] focus:bg-white'
                          }`}
                        />
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-indigo-900 bg-indigo-50/30 whitespace-nowrap">
                      {formatStockQty(line.galpaoKg ?? Number((matObj?.galpaoQty ?? 0).toFixed(2)), line.unit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black text-slate-900 bg-slate-50/70 whitespace-nowrap">
                      {formatStockQty(
                        Number(
                          (
                            (line.physicalCountKg !== null ? line.physicalCountKg : line.theoreticalFinalKg) +
                            (line.galpaoKg ?? Number((matObj?.galpaoQty ?? 0).toFixed(2)))
                          ).toFixed(2)
                        ),
                        line.unit
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {line.differenceKg !== null ? (
                        <div>
                          <span
                            className={`font-black ${
                              line.status === 'critico'
                                ? 'text-rose-700'
                                : line.status === 'atencao'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {line.differenceKg > 0 ? '+' : ''}
                            {formatStockQty(line.differenceKg, line.unit)}
                          </span>
                          <span className="block text-[10px] text-slate-500">
                            {formatPct(line.differencePct)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {line.status === 'ok' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase">
                          OK
                        </span>
                      )}
                      {line.status === 'atencao' && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-black uppercase"
                          title={line.alertMessage}
                        >
                          Atenção
                        </span>
                      )}
                      {line.status === 'critico' && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-black uppercase"
                          title={line.alertMessage}
                        >
                          Crítico
                        </span>
                      )}
                      {line.alertMessage && (
                        <span className="block text-[9.5px] text-slate-500 mt-0.5 max-w-[140px] truncate" title={line.alertMessage}>
                          {line.alertMessage}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Rodapé de Fechamento */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-3 no-print">
          {feedbackError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{feedbackError}</span>
            </div>
          )}

          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <input
              type="text"
              disabled={isLocked}
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              placeholder="Observações do fechamento diário (justificativas de divergência, pendências de pesagem...)"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 outline-none focus:border-[#005A7D] disabled:bg-slate-100"
            />
            {!isLocked && canCloseDay && (
              <button
                type="button"
                onClick={handleConfirmCloseDay}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#005A7D] hover:bg-[#003E58] text-white text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer shrink-0 active:scale-[0.98]"
              >
                <Lock size={15} />
                <span>Fechar Dia ({formatDateBR(selectedDate)})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* CONFERÊNCIA DETALHADA DO CONSUMO DE TUBETE (VOLUMES + ECO B POR APONTAMENTO) */}
      {selectedDate > STOCK_GLOBAL_CUTOFF_DATE &&
        (preview.tubeteConsumption.totalTubetes > 0 || (tubeteActiveLine && tubeteActiveLine.initialKg > 0)) && (
          <div className="bg-white rounded-2xl border border-cyan-200/90 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-cyan-50/70 border-b border-cyan-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-black uppercase tracking-wider text-cyan-950">
                    Conferência de Consumo de Tubete — Apontamentos do Período (Volumes + Eco B)
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-black bg-cyan-900 text-white">
                    −{formatStockQty(preview.tubeteConsumption.totalTubetes, 'un')}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold bg-white text-cyan-900 border border-cyan-200">
                    Volumes: {preview.tubeteConsumption.totalTubetesVolumes.toLocaleString('pt-BR')} un (
                    {preview.tubeteConsumption.totalVolumes.toLocaleString('pt-BR')} vol) + Eco B:{' '}
                    {preview.tubeteConsumption.totalTubetesEcoB.toLocaleString('pt-BR')} un
                  </span>
                  {preview.tubeteConsumption.totalManualComplements !== 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      Compl.: {preview.tubeteConsumption.totalManualComplements > 0 ? '+' : ''}
                      {formatStockQty(preview.tubeteConsumption.totalManualComplements, 'un')}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-cyan-900/80 mt-0.5">
                  Teórico do Tubete = Saldo inicial + Abastecimento − Total de tubete usado nos apontamentos{' '}
                  {preview.productionPeriodFrom && preview.productionPeriodTo ? (
                    <strong>
                      (
                      {preview.productionPeriodFrom === preview.productionPeriodTo
                        ? formatDateBR(preview.productionPeriodTo)
                        : `${formatDateBR(preview.productionPeriodFrom)} a ${formatDateBR(preview.productionPeriodTo)}`}
                      )
                    </strong>
                  ) : null}
                  . Item em unidades (<strong>un</strong>) — fora do balanço de massa em kg.
                </p>
              </div>
              {tubeteActiveLine && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono bg-white/90 border border-cyan-200 rounded-xl px-3 py-2 shrink-0">
                  <span className="text-slate-600">
                    Inicial: <strong className="text-slate-900">{formatStockQty(tubeteActiveLine.initialKg, 'un')}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-emerald-700">
                    Entr.: <strong>+{formatStockQty(tubeteActiveLine.externalEntriesKg, 'un')}</strong>
                  </span>
                  {(tubeteActiveLine.stockExitsKg || 0) > 0 && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span className="text-rose-700">
                        Saídas: <strong>−{formatStockQty(tubeteActiveLine.stockExitsKg || 0, 'un')}</strong>
                      </span>
                    </>
                  )}
                  <span className="text-slate-300">|</span>
                  <span className="text-amber-700">
                    Consumo: <strong>−{formatStockQty(tubeteActiveLine.machineFlowOutKg, 'un')}</strong>
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-[#003E58]">
                    Teórico: <strong className="font-black">{formatStockQty(tubeteActiveLine.theoreticalFinalKg, 'un')}</strong>
                  </span>
                  {tubeteActiveLine.physicalCountKg !== null && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span className="text-slate-900">
                        Físico: <strong className="font-black">{formatStockQty(tubeteActiveLine.physicalCountKg, 'un')}</strong>
                      </span>
                    </>
                  )}
                  {tubeteActiveLine.differenceKg !== null && (
                    <>
                      <span className="text-slate-300">|</span>
                      <span
                        className={
                          tubeteActiveLine.status === 'critico'
                            ? 'text-rose-700 font-black'
                            : tubeteActiveLine.status === 'atencao'
                              ? 'text-amber-700 font-black'
                              : 'text-emerald-700 font-black'
                        }
                      >
                        Dif.: {tubeteActiveLine.differenceKg > 0 ? '+' : ''}
                        {formatStockQty(tubeteActiveLine.differenceKg, 'un')}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {preview.tubeteConsumption.entries.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 text-center">
                Nenhum apontamento com consumo de tubete registrado na janela de produção deste fechamento.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[780px] text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3.5">Data Prod.</th>
                      <th className="py-2.5 px-3">Máquina / Turno</th>
                      <th className="py-2.5 px-3">Operador</th>
                      <th className="py-2.5 px-3">Lote Tubete</th>
                      <th className="py-2.5 px-3 text-right">Volumes</th>
                      <th className="py-2.5 px-3 text-right">Tubete Volumes</th>
                      <th className="py-2.5 px-3 text-right">Tubete Eco B</th>
                      <th className="py-2.5 px-3.5 text-right bg-cyan-50/60 text-cyan-950 font-black">
                        Total Tubete
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.tubeteConsumption.entries.map((item) => (
                      <tr key={item.entryId} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {formatDateBR(item.date)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-900">{item.machine}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600">{item.shift}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-700">{item.operator}</td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {item.tubeteLot || '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {item.volumesCount.toLocaleString('pt-BR')} vol
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                          {formatStockQty(item.tubetesVolumes, 'un')}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-amber-800 whitespace-nowrap">
                          {formatStockQty(item.tubetesEcoB, 'un')}
                        </td>
                        <td className="py-2 px-3.5 text-right font-mono tabular-nums font-black text-cyan-950 bg-cyan-50/40 whitespace-nowrap">
                          {formatStockQty(item.totalTubetes, 'un')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-cyan-50/60 border-t-2 border-cyan-200 font-black text-cyan-950">
                      <td colSpan={4} className="py-2.5 px-3.5 text-[11px] uppercase tracking-wider">
                        Total Descontado ({preview.tubeteConsumption.entries.length} apontamento
                        {preview.tubeteConsumption.entries.length > 1 ? 's' : ''})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {preview.tubeteConsumption.totalVolumes.toLocaleString('pt-BR')} vol
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatStockQty(preview.tubeteConsumption.totalTubetesVolumes, 'un')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-900">
                        {formatStockQty(preview.tubeteConsumption.totalTubetesEcoB, 'un')}
                      </td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-sm">
                        −{formatStockQty(preview.tubeteConsumption.totalTubetes, 'un')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

      {/* Histórico de Reaberturas do dia (se houver) */}
      {existingClosing && existingClosing.reopenHistory && existingClosing.reopenHistory.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 text-xs">
          <h4 className="font-black uppercase tracking-wider text-amber-900 mb-2">
            Auditoria de Reaberturas deste Fechamento
          </h4>
          <ul className="space-y-1 text-amber-950">
            {existingClosing.reopenHistory.map((ev, idx) => (
              <li key={idx}>
                <strong>{new Date(ev.reopenedAt).toLocaleString('pt-BR')}</strong> · {ev.reopenedBy} —{' '}
                <em>{ev.reason}</em>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* MODAL DE REABERTURA COM MOTIVO OBRIGATÓRIO */}
      {isReopenModalOpen && (
        <div className="fixed inset-0 z-[130] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <Unlock size={20} />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">
                  Reabrir Fechamento de {formatDateBR(selectedDate)}?
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  A reabertura ficará registrada permanentemente na trilha de auditoria com seu usuário, data/hora e motivo obrigatório.
                </p>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                Motivo da Reabertura *
              </label>
              <textarea
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Ex: NF de entrada de Buteno lançada em atraso, recontagem de palete..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-amber-500 resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsReopenModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!reopenReason.trim()}
                onClick={() => {
                  onReopenDay(selectedDate, reopenReason.trim());
                  setIsReopenModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-black uppercase cursor-pointer"
              >
                Confirmar Reabertura
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
