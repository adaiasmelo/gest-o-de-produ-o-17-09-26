import React, { useMemo, useState } from 'react';
import {
  Truck,
  Plus,
  Trash2,
  Save,
  X,
  Search,
  CheckCircle2,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import { ProductionEntry } from '../../types';
import {
  StockMaterial,
  StockMovementEntry,
  StockConsumptionComplement,
  StockDailyClosing,
  StockOutputComplement,
  StockEremaProcessRecord,
} from '../../types/stockManagement';
import { MaterialLotSelector } from './MaterialLotSelector';
import {
  formatDateBR,
  formatKg,
  formatStockQty,
  getLocalIsoDate,
  shiftIsoDate,
  isKgUnit,
  normalizeUnit,
  buildIntegratedConsumption,
  buildIntegratedOutputs,
  getRangeEremaSummary,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockReplenishmentSectionProps {
  materials: StockMaterial[];
  entries: StockMovementEntry[];
  closings?: StockDailyClosing[];
  productionData: ProductionEntry[];
  consumptionComplements: StockConsumptionComplement[];
  outputComplements?: StockOutputComplement[];
  eremaRecords?: StockEremaProcessRecord[];
  canEdit: boolean;
  currentUserName: string;
  onSaveReplenishment: (entry: StockMovementEntry, syncLotToCatalog: boolean) => void;
  onDeleteReplenishment: (entry: StockMovementEntry) => void;
}

export const StockReplenishmentSection: React.FC<StockReplenishmentSectionProps> = ({
  materials,
  entries,
  closings = [],
  productionData,
  consumptionComplements,
  outputComplements = [],
  eremaRecords = [],
  canEdit,
  currentUserName,
  onSaveReplenishment,
  onDeleteReplenishment,
}) => {
  const defaultBalanceDate = (() => {
    const today = getLocalIsoDate(0);
    return today < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : today;
  })();

  const [balanceDate, setBalanceDate] = useState<string>(defaultBalanceDate);
  const [searchMaterial, setSearchMaterial] = useState('');

  // Formulário de novo abastecimento
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formDate, setFormDate] = useState<string>(defaultBalanceDate);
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
  const [historyDateFrom, setHistoryDateFrom] = useState(STOCK_GLOBAL_CUTOFF_DATE);
  const [historyDateTo, setHistoryDateTo] = useState('');
  const [deleteConfirmEntry, setDeleteConfirmEntry] = useState<StockMovementEntry | null>(null);

  const targetDay = (balanceDate || '').slice(0, 10);
  const prodCutoffDay = shiftIsoDate(targetDay, -1);
  const hasProdDeductionWindow =
    targetDay > STOCK_GLOBAL_CUTOFF_DATE && prodCutoffDay >= STOCK_GLOBAL_CUTOFF_DATE;

  // Snapshot oficial de saldo inicial (28/12/2026)
  const baselineClosing = useMemo(() => {
    return (
      closings.find(
        (c) => c.date === STOCK_GLOBAL_CUTOFF_DATE && c.status === 'fechado'
      ) || null
    );
  }, [closings]);

  // Filtra movimentações de entrada e saída ocorridas a partir do corte oficial (28/12/2026)
  const replenishmentEntries = useMemo(() => {
    return (entries || []).filter(
      (e) =>
        (e.type === 'entrada_externa' || e.type === 'saida_estoque') &&
        (e.date || '').slice(0, 10) >= STOCK_GLOBAL_CUTOFF_DATE
    );
  }, [entries]);

  // Consumo integrado das máquinas usando regra D-1: a partir de 29/12, desconta produção de [28/12 .. targetDay - 1]
  const { lines: integratedConsumptionLines } = useMemo(() => {
    if (!hasProdDeductionWindow) {
      return { lines: [] as ReturnType<typeof buildIntegratedConsumption>['lines'] };
    }
    return buildIntegratedConsumption(
      productionData,
      materials,
      consumptionComplements,
      STOCK_GLOBAL_CUTOFF_DATE,
      prodCutoffDay
    );
  }, [hasProdDeductionWindow, productionData, materials, consumptionComplements, prodCutoffDay]);

  // EcoB gerado no período [28/12 .. targetDay - 1] (somente a partir de 29/12)
  const ecoBGeneratedInWindow = useMemo(() => {
    if (!hasProdDeductionWindow) return 0;
    return buildIntegratedOutputs(
      productionData,
      outputComplements,
      STOCK_GLOBAL_CUTOFF_DATE,
      prodCutoffDay
    ).reduce((s, o) => s + o.ecoBKg, 0);
  }, [hasProdDeductionWindow, productionData, outputComplements, prodCutoffDay]);

  // EREMA consolidada no período [28/12 .. targetDay - 1] (somente a partir de 29/12)
  const eremaWindowSummary = useMemo(() => {
    if (!hasProdDeductionWindow) {
      return { totalProducedEremaKg: 0, effectiveEcoBFedKg: 0 };
    }
    return getRangeEremaSummary(STOCK_GLOBAL_CUTOFF_DATE, prodCutoffDay, productionData, eremaRecords);
  }, [hasProdDeductionWindow, prodCutoffDay, productionData, eremaRecords]);

  // Mapeamento de saldos resultantes por material até a data selecionada
  const materialBalanceSummaries = useMemo(() => {
    if (targetDay < STOCK_GLOBAL_CUTOFF_DATE) {
      return [];
    }

    return materials
      .map((mat) => {
        const baseLine = baselineClosing?.lines.find((l) => l.materialId === mat.id);
        const initialBaseQty =
          baseLine && baseLine.physicalCountKg !== null ? Number(baseLine.physicalCountKg) : 0;

        // Entradas e saídas com data >= 28/12 e <= targetDay (nunca retroage)
        const matEntries = replenishmentEntries.filter(
          (e) => e.materialId === mat.id && (e.date || '').slice(0, 10) <= targetDay
        );
        const totalReplenishedQty = matEntries
          .filter((e) => e.type === 'entrada_externa')
          .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
        const totalExitsQty = matEntries
          .filter((e) => e.type === 'saida_estoque')
          .reduce((s, e) => s + Math.abs(Number(e.quantityKg) || 0), 0);

        const isRecycledErema =
          mat.systemRole === 'reciclado_erema' ||
          (mat.code || '').trim() === '20.40.10.41.0003' ||
          mat.name.toUpperCase().includes('RECICLADO MANAUS');
        const isEcoBPending = mat.systemRole === 'ecob_pendente';

        const eremaProducedKg = isRecycledErema ? eremaWindowSummary.totalProducedEremaKg : 0;
        const ecoBGenKg = isEcoBPending ? ecoBGeneratedInWindow : 0;
        const ecoBFedKg = isEcoBPending ? eremaWindowSummary.effectiveEcoBFedKg : 0;

        const galpaoQty = Number((mat.galpaoQty ?? 0).toFixed(2));
        const logDate = (mat.lastLogisticsDate || '').slice(0, 10);
        const useLogisticsMatriz =
          Boolean(logDate) &&
          logDate <= targetDay &&
          typeof mat.matrizQty === 'number' &&
          Number.isFinite(mat.matrizQty);

        const hasAnyActivity =
          initialBaseQty !== 0 ||
          totalReplenishedQty !== 0 ||
          totalExitsQty !== 0 ||
          eremaProducedKg !== 0 ||
          ecoBGenKg !== 0 ||
          ecoBFedKg !== 0 ||
          galpaoQty !== 0 ||
          (useLogisticsMatriz && Math.abs(mat.matrizQty ?? 0) > 0.001);

        if (!hasAnyActivity) {
          return {
            material: mat,
            hasMovement: false,
            initialBaseQty: 0,
            totalReplenishedQty: 0,
            totalExitsQty: 0,
            eremaProducedKg: 0,
            ecoBGenKg: 0,
            consumedQty: 0,
            resultingBalanceQty: 0,
            galpaoQty: 0,
            totalCombinedQty: 0,
            earliestDate: null as string | null,
            entriesCount: 0,
            isRecycledErema,
            isEcoBPending,
          };
        }

        let consumedQty = 0;
        let resultingBalanceQty = 0;

        if (useLogisticsMatriz) {
          const postLogEntries = replenishmentEntries.filter((e) => {
            const d = (e.date || '').slice(0, 10);
            return e.materialId === mat.id && d > logDate && d <= targetDay;
          });
          const postLogIn = postLogEntries
            .filter((e) => e.type === 'entrada_externa')
            .reduce((s, e) => s + (Number(e.quantityKg) || 0), 0);
          const postLogOut = postLogEntries
            .filter((e) => e.type === 'saida_estoque')
            .reduce((s, e) => s + Math.abs(Number(e.quantityKg) || 0), 0);
          if (hasProdDeductionWindow && prodCutoffDay >= logDate) {
            consumedQty = integratedConsumptionLines
              .filter((c) => {
                const cDay = (c.date || '').slice(0, 10);
                return c.materialId === mat.id && cDay >= logDate && cDay <= prodCutoffDay;
              })
              .reduce((s, c) => s + c.quantityKg, 0);
          }
          resultingBalanceQty = Number(
            ((mat.matrizQty ?? 0) + postLogIn - postLogOut - consumedQty).toFixed(2)
          );
        } else {
          if (isEcoBPending) {
            consumedQty = ecoBFedKg;
          } else if (hasProdDeductionWindow) {
            const earliestStart =
              initialBaseQty > 0 || isRecycledErema
                ? STOCK_GLOBAL_CUTOFF_DATE
                : matEntries.reduce(
                    (min, e) => ((e.date || '').slice(0, 10) < min ? (e.date || '').slice(0, 10) : min),
                    (matEntries[0]?.date || STOCK_GLOBAL_CUTOFF_DATE).slice(0, 10)
                  );
            consumedQty = integratedConsumptionLines
              .filter((c) => {
                const cDay = (c.date || '').slice(0, 10);
                return c.materialId === mat.id && cDay >= earliestStart && cDay <= prodCutoffDay;
              })
              .reduce((s, c) => s + c.quantityKg, 0);
          }

          resultingBalanceQty = isEcoBPending
            ? Number((initialBaseQty + totalReplenishedQty - totalExitsQty + ecoBGenKg - ecoBFedKg).toFixed(2))
            : Number((initialBaseQty + totalReplenishedQty - totalExitsQty + eremaProducedKg - consumedQty).toFixed(2));
        }

        const totalCombinedQty = Number((resultingBalanceQty + galpaoQty).toFixed(2));

        const earliestDate =
          initialBaseQty > 0
            ? STOCK_GLOBAL_CUTOFF_DATE
            : useLogisticsMatriz
              ? logDate
              : matEntries.length > 0
                ? matEntries.reduce(
                    (min, e) => ((e.date || '').slice(0, 10) < min ? (e.date || '').slice(0, 10) : min),
                    (matEntries[0].date || '').slice(0, 10)
                  )
                : STOCK_GLOBAL_CUTOFF_DATE;

        return {
          material: mat,
          hasMovement: true,
          initialBaseQty,
          totalReplenishedQty,
          totalExitsQty: Number(totalExitsQty.toFixed(2)),
          eremaProducedKg,
          ecoBGenKg,
          consumedQty: Number(consumedQty.toFixed(2)),
          resultingBalanceQty,
          galpaoQty,
          totalCombinedQty,
          earliestDate,
          entriesCount: matEntries.length,
          isRecycledErema,
          isEcoBPending,
        };
      })
      .filter((item) => item.hasMovement)
      .sort(
        (a, b) =>
          Number(isKgUnit(b.material.unit)) - Number(isKgUnit(a.material.unit)) ||
          b.totalCombinedQty - a.totalCombinedQty
      );
  }, [
    materials,
    baselineClosing,
    replenishmentEntries,
    targetDay,
    hasProdDeductionWindow,
    integratedConsumptionLines,
    prodCutoffDay,
    eremaWindowSummary,
    ecoBGeneratedInWindow,
  ]);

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

  // KPIs agregados em kg (exclui itens por unidade como Tubete 'un')
  const totalInitialAndReplenishedKg = useMemo(() => {
    return Number(
      materialBalanceSummaries
        .filter((i) => isKgUnit(i.material.unit))
        .reduce((s, i) => s + i.initialBaseQty + i.totalReplenishedQty, 0)
        .toFixed(2)
    );
  }, [materialBalanceSummaries]);

  const totalNewReplenishmentsKg = useMemo(() => {
    return Number(
      materialBalanceSummaries
        .filter((i) => isKgUnit(i.material.unit))
        .reduce((s, i) => s + i.totalReplenishedQty, 0)
        .toFixed(2)
    );
  }, [materialBalanceSummaries]);

  const totalExitsAllKg = useMemo(() => {
    return Number(
      materialBalanceSummaries
        .filter((i) => isKgUnit(i.material.unit))
        .reduce((s, i) => s + i.totalExitsQty, 0)
        .toFixed(2)
    );
  }, [materialBalanceSummaries]);

  const totalConsumedAllKg = useMemo(() => {
    return Number(
      materialBalanceSummaries
        .filter((i) => isKgUnit(i.material.unit) && !i.isEcoBPending)
        .reduce((s, i) => s + i.consumedQty, 0)
        .toFixed(2)
    );
  }, [materialBalanceSummaries]);

  const totalResultingBalanceAllKg = useMemo(() => {
    return Number(
      materialBalanceSummaries
        .filter((i) => isKgUnit(i.material.unit))
        .reduce((s, i) => s + i.resultingBalanceQty, 0)
        .toFixed(2)
    );
  }, [materialBalanceSummaries]);

  const totalGalpaoAllKg = useMemo(() => {
    return Number(
      materialBalanceSummaries
        .filter((i) => isKgUnit(i.material.unit))
        .reduce((s, i) => s + i.galpaoQty, 0)
        .toFixed(2)
    );
  }, [materialBalanceSummaries]);

  const totalCombinedAllKg = useMemo(
    () => Number((totalResultingBalanceAllKg + totalGalpaoAllKg).toFixed(2)),
    [totalResultingBalanceAllKg, totalGalpaoAllKg]
  );

  const nonKgBalances = useMemo(
    () => materialBalanceSummaries.filter((i) => !isKgUnit(i.material.unit)),
    [materialBalanceSummaries]
  );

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

  const selectedFormMat = useMemo(
    () => materials.find((m) => m.id === formMaterialId) || null,
    [materials, formMaterialId]
  );

  const handleOpenNewForm = () => {
    setFormDate(balanceDate >= STOCK_GLOBAL_CUTOFF_DATE ? balanceDate : defaultBalanceDate);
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
    if (formDate < STOCK_GLOBAL_CUTOFF_DATE) {
      setFormError(`Data mínima permitida é ${formatDateBR(STOCK_GLOBAL_CUTOFF_DATE)} (início oficial do controle).`);
      return;
    }
    const mat = materials.find((m) => m.id === formMaterialId);
    if (!mat) {
      setFormError('Selecione um material cadastrado.');
      return;
    }
    const qty = Number(formQuantity.replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError(`Informe uma quantidade válida maior que zero (${normalizeUnit(mat.unit)}).`);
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
                Início Oficial 28/12/2026
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Base inicial oficial em <strong>28/12/2026</strong>. Novos abastecimentos aplicam-se{' '}
              <strong>somente para frente</strong> a partir da data lançada. A partir de{' '}
              <strong>29/12</strong>, o consumo desconta a produção do dia anterior (D-1).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 text-xs">
            <Calendar size={14} className="text-[#005A7D]" />
            <span className="font-semibold text-slate-700">Saldo até:</span>
            <input
              type="date"
              min={STOCK_GLOBAL_CUTOFF_DATE}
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

      {/* CARDS DE RESUMO KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CARD 1: SALDO INICIAL + ABASTECIDO (KG) */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-[#005A7D]/40 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Base 28/12 + Abastec. (kg)
            </span>
            <StockInfoTooltip
              title="Base Inicial + Abastecimentos (kg)"
              formula="Saldo inicial oficial 28/12 (kg) + Novos abastecimentos registrados (>= 28/12 e <= data selecionada). Itens em unidade (ex.: Tubete) não entram no total em kg."
              source={`Saldo inicial 28/12 e abastecimentos até ${formatDateBR(balanceDate)}`}
              interpretation="Massa total disponível em kg antes do desconto de consumo da produção."
            />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 tracking-tight">
            {formatKg(totalInitialAndReplenishedKg)}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 flex-wrap">
            <span className="text-emerald-700 font-bold">
              Entradas: +{formatKg(totalNewReplenishmentsKg)}
            </span>
            {totalExitsAllKg > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[10px] border border-rose-200">
                −{formatKg(totalExitsAllKg)} Saídas
              </span>
            )}
            {eremaWindowSummary.totalProducedEremaKg > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 font-bold text-[10px] border border-cyan-200">
                +{formatKg(eremaWindowSummary.totalProducedEremaKg)} EREMA
              </span>
            )}
          </div>
        </div>

        {/* CARD 2: CONSUMO DESCONTADO */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-amber-300 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Consumo Descontado (kg)
            </span>
            <StockInfoTooltip
              title="Consumo da Produção Descontado"
              formula="A partir de 29/12, soma o consumo das máquinas da produção do dia anterior até a data selecionada (28/12 .. data − 1)."
              source={
                hasProdDeductionWindow
                  ? `Produção de ${formatDateBR(STOCK_GLOBAL_CUTOFF_DATE)} até ${formatDateBR(prodCutoffDay)}`
                  : 'Em 28/12 (saldo inicial) não há consumo descontado'
              }
              interpretation="Desconta apenas a produção encerrada a partir de 28/12 (aplicada a partir de 29/12)."
            />
          </div>
          <div className="mt-2 text-2xl font-black text-amber-700 tracking-tight">
            {formatKg(totalConsumedAllKg)}
          </div>
          <div className="mt-1 flex flex-col gap-0.5 text-[11px] text-slate-500">
            <span>
              {hasProdDeductionWindow
                ? `Produção ${formatDateBR(STOCK_GLOBAL_CUTOFF_DATE)}–${formatDateBR(prodCutoffDay)}`
                : 'A partir de 29/12 (prod. dia anterior)'}
            </span>
            {nonKgBalances.some((b) => b.consumedQty > 0) && (
              <span className="font-mono font-bold text-cyan-800">
                −{' '}
                {nonKgBalances
                  .filter((b) => b.consumedQty > 0)
                  .map((b) => `${formatStockQty(b.consumedQty, b.material.unit)} (${b.material.name.split(' ')[0]})`)
                  .join(' · ')}
              </span>
            )}
          </div>
        </div>

        {/* CARD 3: SALDO RESULTANTE MATRIZ / GALPÃO / TOTAL (KG) */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-emerald-300 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Saldo Matriz / Galpão / Total
            </span>
            <StockInfoTooltip
              title="Saldo Separado por Local (kg)"
              formula="Matriz = Base 28/12 (ou Logística) + Entradas − Saídas + EREMA − Consumo D-1. Total Geral = Matriz + Galpão (DEP:401). Exclui itens em unidade."
              source="Cálculo contínuo + Excel da logística"
              interpretation="Exibe o saldo na Matriz (fábrica), no Galpão DEP:401 e o Total Geral somado."
            />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-800 tracking-tight">
            {formatKg(totalCombinedAllKg)}
          </div>
          <div className="mt-1 flex flex-col gap-0.5 text-[11px] text-slate-600 font-mono">
            <span>
              Matriz: <strong className="text-emerald-900">{formatKg(totalResultingBalanceAllKg)}</strong> · Galpão:{' '}
              <strong className="text-indigo-800">{formatKg(totalGalpaoAllKg)}</strong>
            </span>
            {nonKgBalances.length > 0 && (
              <span className="font-bold text-[#005A7D]">
                +{' '}
                {nonKgBalances
                  .map((b) => `${formatStockQty(b.totalCombinedQty, b.material.unit)} (${b.material.name.split(' ')[0]})`)
                  .join(' · ')}
              </span>
            )}
          </div>
        </div>

        {/* CARD 4: ITENS COM SALDO / ABASTECIDOS */}
        <div className="relative bg-white rounded-2xl p-4 border border-slate-200 shadow-xs hover:border-blue-300 transition-all">
          <div className="flex items-start justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Itens Controlados
            </span>
            <StockInfoTooltip
              title="Materiais com Saldo ou Abastecimento"
              formula="Contagem de materiais cadastrados que possuem saldo inicial (28/12), abastecimento ativo ou retorno EREMA."
              source="Base oficial de dezembro (156 itens)"
              interpretation={`Mostra quantos dos ${materials.length} itens do cadastro possuem saldo controlado na data consultada.`}
            />
          </div>
          <div className="mt-2 text-2xl font-black text-[#005A7D] tracking-tight">
            {materialBalanceSummaries.length}{' '}
            <span className="text-xs font-semibold text-slate-500">de {materials.length}</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
            <span>8 itens iniciais 28/12 + novos lançamentos</span>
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
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Data do Abastecimento <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  min={STOCK_GLOBAL_CUTOFF_DATE}
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-[#005A7D] outline-hidden bg-white"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Aplica saldo a partir deste dia em diante.
                </span>
              </div>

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

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Quantidade ({normalizeUnit(selectedFormMat?.unit)}) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  placeholder={isKgUnit(selectedFormMat?.unit) ? 'Ex: 25000' : 'Ex: 1000'}
                  value={formQuantity}
                  onChange={(e) => setFormQuantity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 focus:ring-2 focus:ring-[#005A7D] outline-hidden"
                />
              </div>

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
                Saldo Resultante por Material Controlado
              </h3>
              <StockInfoTooltip
                title="Saldo Resultante por Material"
                formula="Saldo = Saldo Inicial 28/12 + Abastecimentos (<= data) + Retorno EREMA/EcoB − Consumo Produção (D-1 a partir de 29/12)."
                source={`Posição em ${formatDateBR(balanceDate)}`}
                interpretation="Mostra o saldo disponível em kg ou unidades (Tubete em un não entra no total em kg)."
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Posição em <strong>{formatDateBR(balanceDate)}</strong>{' '}
              {hasProdDeductionWindow
                ? `(descontando produção de ${formatDateBR(STOCK_GLOBAL_CUTOFF_DATE)} até ${formatDateBR(prodCutoffDay)}).`
                : '(saldo inicial oficial de 28/12/2026 — consumo começa a descontar a partir de 29/12).'}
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
            Nenhum material com saldo encontrado para a data {formatDateBR(balanceDate)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/80 text-[11px] font-bold uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Material / Insumo</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4 text-right">Saldo Inicial 28/12</th>
                  <th className="py-3 px-4 text-right">Abastec. / Ret.</th>
                  <th className="py-3 px-4 text-right">Consumo Descontado</th>
                  <th className="py-3 px-4 text-right bg-emerald-50/70 text-emerald-900">Matriz</th>
                  <th className="py-3 px-4 text-right bg-indigo-50/70 text-indigo-900">Galpão (DEP:401)</th>
                  <th className="py-3 px-4 text-right bg-slate-200/60 text-slate-900">Total</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMaterialBalances.map((item) => {
                  const isPositive = item.resultingBalanceQty > 0;
                  const isZero = Math.abs(item.resultingBalanceQty) < 0.01;
                  const unit = item.material.unit || 'kg';

                  return (
                    <tr
                      key={item.material.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
                        {item.material.code || '—'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{item.material.name}</span>
                          {!isKgUnit(unit) && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                              {normalizeUnit(unit)} · fora do total kg
                            </span>
                          )}
                          {item.isRecycledErema && (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800">
                              EREMA
                            </span>
                          )}
                        </div>
                        {item.earliestDate && (
                          <span className="text-[10px] font-normal text-slate-400 block mt-0.5">
                            Controle a partir de {formatDateBR(item.earliestDate)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {item.material.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {formatStockQty(item.initialBaseQty, unit)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div className="text-emerald-700">
                          {item.totalReplenishedQty > 0
                            ? `+${formatStockQty(item.totalReplenishedQty, unit)}`
                            : item.totalExitsQty === 0
                              ? '—'
                              : ''}
                        </div>
                        {item.totalExitsQty > 0 && (
                          <span className="text-[10px] text-rose-700 font-bold block bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 mt-0.5">
                            −{formatStockQty(item.totalExitsQty, unit)} Saída/Galpão
                          </span>
                        )}
                        {item.isRecycledErema && item.eremaProducedKg > 0 && (
                          <span className="text-[10px] text-cyan-800 font-bold block bg-cyan-50 px-1.5 py-0.5 rounded border border-cyan-200 mt-0.5">
                            +{formatKg(item.eremaProducedKg)} Prod. EREMA
                          </span>
                        )}
                        {item.isEcoBPending && item.ecoBGenKg > 0 && (
                          <span className="text-[10px] text-amber-800 font-bold block bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 mt-0.5">
                            +{formatKg(item.ecoBGenKg)} EcoB Gerado
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-amber-700 whitespace-nowrap">
                        {item.consumedQty > 0 ? `−${formatStockQty(item.consumedQty, unit)}` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-sm bg-emerald-50/30 whitespace-nowrap">
                        <span
                          className={
                            item.resultingBalanceQty < 0
                              ? 'text-rose-700'
                              : isZero
                                ? 'text-slate-500'
                                : 'text-emerald-800'
                          }
                        >
                          {formatStockQty(item.resultingBalanceQty, unit)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-indigo-900 bg-indigo-50/30 whitespace-nowrap">
                        {formatStockQty(item.galpaoQty, unit)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-sm text-slate-900 bg-slate-50/70 whitespace-nowrap">
                        {formatStockQty(item.totalCombinedQty, unit)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {item.resultingBalanceQty < 0 ? (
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
                Histórico de Entradas &amp; Saídas de Estoque (a partir de 28/12/2026)
              </h3>
              <StockInfoTooltip
                title="Histórico de Entradas e Saídas"
                formula="Lista cronológica de todas as entradas (abastecimentos / retornos do galpão) e saídas (transferências para o galpão / retiradas) registradas a partir de 28/12/2026."
                source="Auditoria e persistência de estoque"
                interpretation="Permite auditar data, tipo (Entrada/Saída), lote, quantidade, destino/origem e responsável."
              />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Exibindo <strong>{filteredHistory.length}</strong> movimentação(ões) registrada(s).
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
              min={STOCK_GLOBAL_CUTOFF_DATE}
              placeholder="De"
              value={historyDateFrom}
              onChange={(e) => setHistoryDateFrom(e.target.value)}
              className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 outline-hidden"
            />
            <span className="text-xs text-slate-400">até</span>
            <input
              type="date"
              min={STOCK_GLOBAL_CUTOFF_DATE}
              placeholder="Até"
              value={historyDateTo}
              onChange={(e) => setHistoryDateTo(e.target.value)}
              className="px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 outline-hidden"
            />
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            Nenhuma entrada ou saída registrada após o saldo inicial de 28/12/2026.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/80 text-[11px] font-bold uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Material / Insumo</th>
                  <th className="py-3 px-4 text-right">Quantidade</th>
                  <th className="py-3 px-4">Lote</th>
                  <th className="py-3 px-4">Origem / Destino</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Observações</th>
                  {canEdit && <th className="py-3 px-4 text-center">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((entry) => {
                  const mat = materials.find((m) => m.id === entry.materialId);
                  const unit = mat?.unit || entry.unitSnapshot || 'kg';
                  const isSaida = entry.type === 'saida_estoque';
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {formatDateBR(entry.date)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-black uppercase ${
                            isSaida
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isSaida ? 'SAÍDA (−)' : 'ENTRADA (+)'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700 whitespace-nowrap">
                        {entry.materialCodeSnapshot || '—'}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-800">
                        {entry.materialNameSnapshot}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-black whitespace-nowrap ${
                          isSaida ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {isSaida ? '−' : '+'}
                        {formatStockQty(Math.abs(entry.quantityKg), unit)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {entry.lotNumberSnapshot || '—'}
                      </td>
                      <td className={`py-3 px-4 ${isSaida ? 'text-rose-700 font-semibold' : 'text-slate-600'}`}>
                        {isSaida ? entry.reason || entry.supplierOrOrigin || '—' : entry.supplierOrOrigin || '—'}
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
                  );
                })}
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
              <strong>
                {formatStockQty(deleteConfirmEntry.quantityKg, deleteConfirmEntry.unitSnapshot)}
              </strong>{' '}
              do material <strong>{deleteConfirmEntry.materialNameSnapshot}</strong> com data{' '}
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
