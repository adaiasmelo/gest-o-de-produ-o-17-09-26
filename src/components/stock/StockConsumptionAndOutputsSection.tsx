import React, { useMemo, useState } from 'react';
import {
  Factory,
  Recycle,
  Plus,
  Trash2,
  X,
  Save,
  AlertTriangle,
  ArrowRightLeft,
  Info,
} from 'lucide-react';
import { ProductionEntry } from '../../types';
import {
  StockMaterial,
  StockMaterialLot,
  StockConsumptionComplement,
  StockOutputComplement,
  StockOutputCategory,
  StockEremaProcessRecord,
} from '../../types/stockManagement';
import {
  buildIntegratedConsumption,
  buildIntegratedOutputs,
  getDailyEremaSummary,
  isEremaMachine,
  formatDateBR,
  formatKg,
  formatStockQty,
  isKgUnit,
  normalizeUnit,
  getLocalIsoDate,
  STOCK_GLOBAL_CUTOFF_DATE,
} from '../../utils/stockManagementCalculations';
import { MaterialLotSelector } from './MaterialLotSelector';
import { StockInfoTooltip } from './StockInfoTooltip';

interface StockConsumptionAndOutputsSectionProps {
  mode: 'consumo' | 'saidas' | 'erema';
  productionData: ProductionEntry[];
  materials: StockMaterial[];
  consumptionComplements: StockConsumptionComplement[];
  outputComplements: StockOutputComplement[];
  eremaRecords: StockEremaProcessRecord[];
  canCreate: boolean;
  canDelete: boolean;
  currentUserName: string;
  onAddConsumptionComplement: (item: StockConsumptionComplement) => void;
  onDeleteConsumptionComplement: (item: StockConsumptionComplement) => void;
  onAddOutputComplement: (item: StockOutputComplement) => void;
  onDeleteOutputComplement: (item: StockOutputComplement) => void;
  onSaveEremaRecord: (item: StockEremaProcessRecord) => void;
  onDeleteEremaRecord: (item: StockEremaProcessRecord) => void;
}

export const StockConsumptionAndOutputsSection: React.FC<StockConsumptionAndOutputsSectionProps> = ({
  mode,
  productionData,
  materials,
  consumptionComplements,
  outputComplements,
  eremaRecords,
  canCreate,
  canDelete,
  currentUserName,
  onAddConsumptionComplement,
  onDeleteConsumptionComplement,
  onAddOutputComplement,
  onDeleteOutputComplement,
  onSaveEremaRecord,
  onDeleteEremaRecord,
}) => {
  const todayClamped = getLocalIsoDate(0) < STOCK_GLOBAL_CUTOFF_DATE ? STOCK_GLOBAL_CUTOFF_DATE : getLocalIsoDate(0);
  const [dateFrom, setDateFrom] = useState(STOCK_GLOBAL_CUTOFF_DATE);
  const [dateTo, setDateTo] = useState(todayClamped);
  const [machineFilter, setMachineFilter] = useState('ALL');
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [materialFilter, setMaterialFilter] = useState('ALL');

  // Modal: Complemento de Consumo
  const [isConsModalOpen, setIsConsModalOpen] = useState(false);
  const [consDate, setConsDate] = useState(todayClamped);
  const [consMachine, setConsMachine] = useState('Cast 1');
  const [consShift, setConsShift] = useState('1º Turno');
  const [consMatId, setConsMatId] = useState('');
  const [consLotId, setConsLotId] = useState('');
  const [consLotNum, setConsLotNum] = useState('');
  const [consQty, setConsQty] = useState('');
  const [consReason, setConsReason] = useState('');
  const [consNotes, setConsNotes] = useState('');
  const [consError, setConsError] = useState('');

  // Modal: Complemento de Saída
  const [isOutModalOpen, setIsOutModalOpen] = useState(false);
  const [outDate, setOutDate] = useState(todayClamped);
  const [outMachine, setOutMachine] = useState('Cast 1');
  const [outShift, setOutShift] = useState('1º Turno');
  const [outCat, setOutCat] = useState<StockOutputCategory>('acabado');
  const [outQty, setOutQty] = useState('');
  const [outReason, setOutReason] = useState('');
  const [outError, setOutError] = useState('');

  // Modal: Registro EREMA (EcoB alimentado / complemento)
  const [isEremaModalOpen, setIsEremaModalOpen] = useState(false);
  const [eremaDate, setEremaDate] = useState(todayClamped);
  const [eremaShift, setEremaShift] = useState('Geral / Dia');
  const [eremaFedKg, setEremaFedKg] = useState('');
  const [eremaManualProdKg, setEremaManualProdKg] = useState('0');
  const [eremaLot, setEremaLot] = useState('');
  const [eremaNotes, setEremaNotes] = useState('');
  const [eremaError, setEremaError] = useState('');

  // 1. Consumo Integrado
  const { lines: rawConsumptionLines, entriesWithoutRecipe } = useMemo(
    () => buildIntegratedConsumption(productionData, materials, consumptionComplements, dateFrom, dateTo),
    [productionData, materials, consumptionComplements, dateFrom, dateTo]
  );

  const filteredConsumption = useMemo(() => {
    return rawConsumptionLines.filter((l) => {
      if (machineFilter !== 'ALL' && l.machine !== machineFilter) return false;
      if (shiftFilter !== 'ALL' && l.shift !== shiftFilter) return false;
      if (materialFilter !== 'ALL' && l.materialId !== materialFilter) return false;
      return true;
    });
  }, [rawConsumptionLines, machineFilter, shiftFilter, materialFilter]);

  const consumptionByMaterial = useMemo(() => {
    const map: Record<
      string,
      {
        name: string;
        code: string;
        unit: string;
        total: number;
        real: number;
        teorico: number;
        manual: number;
        volumesCount: number;
        tubeteVolumes: number;
        tubeteEcoB: number;
        hasTubeteBreakdown: boolean;
      }
    > = {};
    filteredConsumption.forEach((l) => {
      const mat = materials.find((m) => m.id === l.materialId);
      const unit = normalizeUnit(l.unit || mat?.unit || 'kg');
      if (!map[l.materialId]) {
        map[l.materialId] = {
          name: l.materialName,
          code: l.materialCode,
          unit,
          total: 0,
          real: 0,
          teorico: 0,
          manual: 0,
          volumesCount: 0,
          tubeteVolumes: 0,
          tubeteEcoB: 0,
          hasTubeteBreakdown: false,
        };
      }
      map[l.materialId].total += l.quantityKg;
      if (l.source === 'REAL') map[l.materialId].real += l.quantityKg;
      else if (l.source === 'TEORICO_RECEITA') map[l.materialId].teorico += l.quantityKg;
      else map[l.materialId].manual += l.quantityKg;

      if (l.tubeteVolumesQty !== undefined || l.tubeteEcoBQty !== undefined) {
        map[l.materialId].hasTubeteBreakdown = true;
        map[l.materialId].volumesCount += l.volumesCount || 0;
        map[l.materialId].tubeteVolumes += l.tubeteVolumesQty || 0;
        map[l.materialId].tubeteEcoB += l.tubeteEcoBQty || 0;
      }
    });
    return Object.entries(map)
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => Number(isKgUnit(b.unit)) - Number(isKgUnit(a.unit)) || b.total - a.total);
  }, [filteredConsumption, materials]);

  // 2. Saídas Integradas
  const rawOutputs = useMemo(
    () => buildIntegratedOutputs(productionData, outputComplements, dateFrom, dateTo),
    [productionData, outputComplements, dateFrom, dateTo]
  );

  const filteredOutputs = useMemo(() => {
    return rawOutputs.filter((o) => {
      if (machineFilter !== 'ALL' && o.machine !== machineFilter) return false;
      if (shiftFilter !== 'ALL' && o.shift !== shiftFilter) return false;
      return true;
    });
  }, [rawOutputs, machineFilter, shiftFilter]);

  const outputTotals = useMemo(() => {
    return filteredOutputs.reduce(
      (acc, o) => {
        acc.acabado += o.acabadoKg;
        acc.ecoA += o.ecoAKg;
        acc.ecoB += o.ecoBKg;
        acc.borra += o.borraKg;
        return acc;
      },
      { acabado: 0, ecoA: 0, ecoB: 0, borra: 0 }
    );
  }, [filteredOutputs]);

  // 3. EREMA consolidado por dia no período
  const eremaDailyRows = useMemo(() => {
    const dateSet = new Set<string>();
    (productionData || []).forEach((p) => {
      if (p.date && p.date >= dateFrom && p.date <= dateTo && isEremaMachine(p.machine)) {
        dateSet.add(p.date);
      }
    });
    (eremaRecords || []).forEach((r) => {
      if (r.date && r.date >= dateFrom && r.date <= dateTo) dateSet.add(r.date);
    });
    return Array.from(dateSet)
      .sort((a, b) => b.localeCompare(a))
      .map((d) => getDailyEremaSummary(d, productionData, eremaRecords));
  }, [productionData, eremaRecords, dateFrom, dateTo]);

  const eremaPeriodTotals = useMemo(() => {
    const fed = eremaDailyRows.reduce((s, r) => s + r.effectiveEcoBFedKg, 0);
    const prod = eremaDailyRows.reduce((s, r) => s + r.totalProducedEremaKg, 0);
    const loss = Number((fed - prod).toFixed(2));
    const yieldPct = fed > 0 ? Number(((prod / fed) * 100).toFixed(2)) : null;
    return { fed, prod, loss, yieldPct };
  }, [eremaDailyRows]);

  const availableMachines = useMemo(() => {
    const set = new Set<string>(['Cast 1', 'Cast 2']);
    rawConsumptionLines.forEach((l) => l.machine && set.add(l.machine));
    rawOutputs.forEach((o) => o.machine && set.add(o.machine));
    return Array.from(set);
  }, [rawConsumptionLines, rawOutputs]);

  const availableShifts = useMemo(() => {
    const set = new Set<string>();
    rawConsumptionLines.forEach((l) => l.shift && l.shift !== '—' && set.add(l.shift));
    rawOutputs.forEach((o) => o.shift && o.shift !== '—' && set.add(o.shift));
    return Array.from(set);
  }, [rawConsumptionLines, rawOutputs]);

  // Handlers de submit
  const handleSubmitConsumptionComplement = (e: React.FormEvent) => {
    e.preventDefault();
    const mat = materials.find((m) => m.id === consMatId);
    if (!mat) {
      setConsError('Selecione um material cadastrado.');
      return;
    }
    const qty = Number(String(consQty).replace(',', '.'));
    if (!Number.isFinite(qty) || qty === 0) {
      setConsError(`Informe a quantidade em ${normalizeUnit(mat.unit)} (positiva para adicionar, negativa para corrigir).`);
      return;
    }
    if (!consReason.trim()) {
      setConsError('Informe o motivo do complemento/correção.');
      return;
    }
    const now = new Date().toISOString();
    onAddConsumptionComplement({
      id: `conscomp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: consDate,
      machine: consMachine,
      shift: consShift,
      materialId: mat.id,
      materialCodeSnapshot: mat.code || '',
      materialNameSnapshot: mat.name,
      materialCategorySnapshot: mat.category,
      unitSnapshot: mat.unit || 'kg',
      lotId: consLotId || undefined,
      lotNumberSnapshot: consLotNum.trim() || undefined,
      quantityKg: Number(qty.toFixed(2)),
      reason: consReason.trim(),
      responsible: currentUserName,
      notes: consNotes.trim() || undefined,
      createdAt: now,
      createdBy: currentUserName,
    });
    setIsConsModalOpen(false);
  };

  const handleSubmitOutputComplement = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(String(outQty).replace(',', '.'));
    if (!Number.isFinite(qty) || qty === 0) {
      setOutError('Informe a quantidade em kg.');
      return;
    }
    if (!outReason.trim()) {
      setOutError('Informe o motivo do complemento.');
      return;
    }
    const now = new Date().toISOString();
    onAddOutputComplement({
      id: `outcomp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: outDate,
      machine: outMachine,
      shift: outShift,
      category: outCat,
      quantityKg: Number(qty.toFixed(2)),
      reason: outReason.trim(),
      responsible: currentUserName,
      createdAt: now,
      createdBy: currentUserName,
    });
    setIsOutModalOpen(false);
  };

  const handleSubmitEremaRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const fed = Number(String(eremaFedKg).replace(',', '.'));
    const manProd = Number(String(eremaManualProdKg).replace(',', '.')) || 0;
    if (!Number.isFinite(fed) || fed < 0) {
      setEremaError('Informe o EcoB alimentado/processado na EREMA (kg).');
      return;
    }
    if (fed === 0 && manProd === 0) {
      setEremaError('Informe EcoB alimentado ou complemento de produção EREMA.');
      return;
    }
    const now = new Date().toISOString();
    onSaveEremaRecord({
      id: `eremarec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: eremaDate,
      shift: eremaShift,
      ecoBFedKg: Number(fed.toFixed(2)),
      manualProducedKg: Number(Math.max(0, manProd).toFixed(2)),
      lotNumber: eremaLot.trim().toUpperCase() || undefined,
      responsible: currentUserName,
      notes: eremaNotes.trim() || undefined,
      createdAt: now,
      createdBy: currentUserName,
    });
    setIsEremaModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Barra de Filtros comum */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                {mode === 'consumo' && <Factory size={18} className="text-[#005A7D]" />}
                {mode === 'saidas' && <ArrowRightLeft size={18} className="text-[#005A7D]" />}
                {mode === 'erema' && <Recycle size={18} className="text-emerald-600" />}
                <span>
                  {mode === 'consumo' && 'Consumo das Máquinas (Integrado aos Apontamentos & Receitas)'}
                  {mode === 'saidas' && 'Saídas / Classificação do Produzido (Acabado · EcoA · EcoB)'}
                  {mode === 'erema' && 'EREMA — Alimentação de EcoB, Produção, Perda & Retorno ao Estoque'}
                </span>
              </h2>
              {mode === 'consumo' && (
                <StockInfoTooltip
                  title="Consumo das Máquinas"
                  description="Volume de resinas, aditivos e tubetes consumidos nas linhas a partir da leitura dos apontamentos existentes."
                  calculation="Consumo REAL apontado OU Consumo TEÓRICO (Produção Bruta × % Receita) + Complementos manuais autorizados."
                  source="Apontamentos operacionais de Extrusão e Corte de Fita."
                  interpretation="Representa a redução física no estoque de matéria-prima transformada em bobinas ou aparas."
                  align="left"
                />
              )}
              {mode === 'saidas' && (
                <StockInfoTooltip
                  title="Classificação de Saídas"
                  description="Destinação física do material transformado pelas máquinas, segregando saídas definitivas de retornos ao ciclo."
                  calculation="Produção Total = Acabado Líquido (bobinas conformes) + EcoA (Curitiba) + EcoB (EREMA)."
                  source="Apontamentos operacionais de Extrusão e Corte de Fita."
                  interpretation="Sem dupla contagem: apenas Acabado e EcoA deixam a fábrica em definitivo; EcoB segue para reprocessamento na EREMA."
                  align="left"
                />
              )}
              {mode === 'erema' && (
                <StockInfoTooltip
                  title="Processo EREMA & Retorno ao Estoque"
                  description="Balanço da recicladora interna EREMA, que processa aparas EcoB e as devolve como grãos reciclados utilizáveis."
                  calculation="EcoB Alimentado = Produzido EREMA + Perda EREMA (borra/degaseificação)."
                  source="Apontamentos do setor de reciclagem EREMA e pesagens operacionais."
                  interpretation="Rendimento típico entre 88% e 96%. O produzido retorna 100% ao estoque de Polietileno Reciclado Manaus."
                  align="left"
                />
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {mode === 'consumo' &&
                'Leitura automática dos apontamentos existentes sem duplicar nem alterar os lançamentos originais. Identifica consumo REAL vs TEÓRICO POR RECEITA.'}
              {mode === 'saidas' &&
                'Classifica o destino do material consumido pelas extrusoras: Acabado líquido (cliente), EcoA (Curitiba) e EcoB (EREMA) — sem subtrair duas vezes do estoque de resina.'}
              {mode === 'erema' &&
                'O produzido na EREMA entra automaticamente como retorno no estoque de EcoB reciclado EREMA (utilizável). Perda = EcoB alimentado − Produzido.'}
            </p>
          </div>

          {canCreate && (
            <div className="shrink-0">
              {mode === 'consumo' && (
                <button
                  type="button"
                  onClick={() => {
                    const firstActive = materials.find((m) => m.active && m.systemRole !== 'ecob_pendente');
                    setConsMatId(firstActive?.id || '');
                    setConsLotId('');
                    setConsLotNum('');
                    setConsQty('');
                    setConsReason('');
                    setConsNotes('');
                    setConsError('');
                    setIsConsModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Complementar / Corrigir Consumo</span>
                </button>
              )}
              {mode === 'saidas' && (
                <button
                  type="button"
                  onClick={() => {
                    setOutQty('');
                    setOutReason('');
                    setOutError('');
                    setIsOutModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Complementar Saída</span>
                </button>
              )}
              {mode === 'erema' && (
                <button
                  type="button"
                  onClick={() => {
                    setEremaDate(todayClamped);
                    setEremaFedKg('');
                    setEremaManualProdKg('0');
                    setEremaLot('');
                    setEremaNotes('');
                    setEremaError('');
                    setIsEremaModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Registrar EcoB Alimentado / EREMA</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">De</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Até</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
            />
          </div>
          {mode !== 'erema' && (
            <>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Máquina</label>
                <select
                  value={machineFilter}
                  onChange={(e) => setMachineFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
                >
                  <option value="ALL">Todas as máquinas</option>
                  {availableMachines.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Turno</label>
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 outline-none focus:border-[#005A7D]"
                >
                  <option value="ALL">Todos os turnos</option>
                  {availableShifts.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {mode === 'consumo' && (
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
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* ================== VISÃO 1: CONSUMO INTEGRADO ================== */}
      {mode === 'consumo' && (
        <>
          {/* Resumo por Material */}
          {consumptionByMaterial.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {consumptionByMaterial.map((item) => (
                <div
                  key={item.id}
                  className={`bg-white rounded-xl border p-3.5 shadow-2xs ${
                    item.hasTubeteBreakdown ? 'border-cyan-300 bg-cyan-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-800 truncate">{item.name}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.code && (
                        <span className="text-[10px] font-mono text-slate-400">{item.code}</span>
                      )}
                      <StockInfoTooltip
                        title={`Consumo: ${item.name}`}
                        description={
                          item.hasTubeteBreakdown
                            ? `Total de tubetes usados nos apontamentos de produção no período (${item.code || 'sem código'}), somando tubetes de volumes e tubetes Eco B.`
                            : `Massa total consumida deste material no período filtrado (${item.code || 'sem código'}).`
                        }
                        calculation={
                          item.hasTubeteBreakdown
                            ? 'Soma dos tubetes usados nos volumes produzidos + tubetes destinados ao Eco B nos apontamentos.'
                            : 'Soma de Consumo Real apontado + Teórico por receita de extrusão + Complementos manuais.'
                        }
                        source="Apontamentos operacionais de Extrusão e Corte."
                        interpretation={
                          item.hasTubeteBreakdown
                            ? 'Descontado automaticamente do estoque teórico de Tubete (em unidades, fora do total em kg).'
                            : 'Alimenta a coluna de Consumo no balanço de massa diário.'
                        }
                        align="right"
                      />
                    </div>
                  </div>
                  <div className="text-xl font-mono tabular-nums font-black text-[#003E58] mt-1">
                    {formatStockQty(item.total, item.unit)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                    {item.hasTubeteBreakdown ? (
                      <>
                        <span className="text-cyan-800 font-bold">
                          Volumes: {formatStockQty(item.tubeteVolumes, item.unit)} ({item.volumesCount.toLocaleString('pt-BR')} vol)
                        </span>
                        <span className="text-amber-700 font-bold">
                          Eco B: {formatStockQty(item.tubeteEcoB, item.unit)}
                        </span>
                      </>
                    ) : (
                      <>
                        {item.real > 0 && (
                          <span className="text-emerald-700 font-bold">Real: {formatStockQty(item.real, item.unit)}</span>
                        )}
                        {item.teorico > 0 && (
                          <span className="text-blue-700 font-bold">Receita: {formatStockQty(item.teorico, item.unit)}</span>
                        )}
                      </>
                    )}
                    {item.manual !== 0 && (
                      <span className="text-amber-700 font-bold">
                        Compl.: {item.manual > 0 ? '+' : ''}
                        {formatStockQty(item.manual, item.unit)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {entriesWithoutRecipe.length > 0 && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              <Info size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>{entriesWithoutRecipe.length}</strong> apontamento(s) de extrusão no período ainda não possuem receita (%) preenchida na ficha de produção. O consumo de resina desses registros não é inventado — preencha a receita no apontamento ou lance um complemento manual de consumo com motivo.
              </div>
            </div>
          )}

          {/* Tabela detalhada por dia/máquina/turno/material */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px] text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-3">Máquina / Turno</th>
                    <th className="py-3 px-4">Material</th>
                    <th className="py-3 px-3">Lote</th>
                    <th className="py-3 px-4">Origem do Cálculo</th>
                    <th className="py-3 px-4">Receita / Motivo</th>
                    <th className="py-3 px-4 text-right">Consumo (kg / un)</th>
                    <th className="py-3 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredConsumption.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        Nenhum consumo integrado encontrado no período filtrado.
                      </td>
                    </tr>
                  ) : (
                    filteredConsumption.map((line) => {
                      const lineUnit = normalizeUnit(line.unit || 'kg');
                      const isTubeteLine =
                        line.tubeteVolumesQty !== undefined || line.tubeteEcoBQty !== undefined;
                      return (
                      <tr key={line.id} className={`hover:bg-slate-50/70 ${isTubeteLine ? 'bg-cyan-50/20' : ''}`}>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {formatDateBR(line.date)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-900">{line.machine}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600">{line.shift}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-bold text-slate-900">{line.materialName}</div>
                          {line.materialCode && (
                            <div className="text-[10px] font-mono text-slate-500">{line.materialCode}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {line.lotNumber || '—'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {line.source === 'REAL' && isTubeteLine && (
                            <span className="inline-block px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-900 text-[10px] font-black uppercase">
                              REAL · TUBETE (APONT.)
                            </span>
                          )}
                          {line.source === 'REAL' && !isTubeteLine && (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black uppercase">
                              REAL
                            </span>
                          )}
                          {line.source === 'TEORICO_RECEITA' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-black uppercase">
                              TEÓRICO POR RECEITA {line.recipePct ? `(${line.recipePct}%)` : ''}
                            </span>
                          )}
                          {line.source === 'COMPLEMENTO_MANUAL' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-black uppercase">
                              COMPLEMENTO MANUAL
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          <div className="truncate max-w-xs" title={line.recipeLabel}>
                            {line.recipeLabel}
                          </div>
                          {isTubeteLine && (
                            <div className="text-[10px] font-mono text-cyan-800 font-semibold">
                              Volumes: {(line.tubeteVolumesQty || 0).toLocaleString('pt-BR')} un (
                              {(line.volumesCount || 0).toLocaleString('pt-BR')} vol) · Eco B:{' '}
                              {(line.tubeteEcoBQty || 0).toLocaleString('pt-BR')} un
                            </div>
                          )}
                          {line.totalProducedBasisKg !== undefined && (
                            <div className="text-[10px] font-mono text-slate-400">
                              Base apontada: {formatKg(line.totalProducedBasisKg)}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-black text-slate-900 whitespace-nowrap">
                          {formatStockQty(line.quantityKg, lineUnit)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {line.source === 'COMPLEMENTO_MANUAL' && canDelete ? (
                            <button
                              type="button"
                              onClick={() => {
                                const found = consumptionComplements.find((c) => c.id === line.originEntryId);
                                if (found) onDeleteConsumptionComplement(found);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Excluir complemento manual (não altera apontamento original)"
                            >
                              <Trash2 size={14} />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold">Integrado</span>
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
        </>
      )}

      {/* ================== VISÃO 2: SAÍDAS / CLASSIFICAÇÃO DO PRODUZIDO ================== */}
      {mode === 'saidas' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                  Acabado Líquido (Cliente)
                </span>
                <StockInfoTooltip
                  title="Acabado Líquido (Cliente)"
                  description="Volume de produto conforme produzido e pronto para faturamento/expedição ao cliente."
                  calculation="Soma da produção líquida acabada apontada pelas máquinas de Extrusão e Corte no período."
                  source="Apontamentos operacionais de produção das máquinas."
                  interpretation="Saída nobre definitiva que gera receita comercial para a fábrica."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-emerald-900 mt-1 block">
                {formatKg(outputTotals.acabado)}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-blue-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 block">
                  EcoA (Enviado a Curitiba)
                </span>
                <StockInfoTooltip
                  title="EcoA (Enviado a Curitiba)"
                  description="Aparas industriais limpas e de alta qualidade segregadas e enviadas à matriz de Curitiba."
                  calculation="Massa apontada de refugo/apara classe EcoA das extrusoras no período."
                  source="Apontamentos de perdas/aparas das linhas produtivas."
                  interpretation="Saída externa do estoque local com destinação nobre fora do ciclo EREMA."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-blue-900 mt-1 block">
                {formatKg(outputTotals.ecoA)}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-amber-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 block">
                  EcoB Gerado (Vai p/ EREMA)
                </span>
                <StockInfoTooltip
                  title="EcoB Gerado (Vai p/ EREMA)"
                  description="Aparas de partida, refil e perdas de processo que serão reprocessadas internamente na recicladora EREMA."
                  calculation="Massa apontada de apara/perda classe EcoB das extrusoras no período."
                  source="Apontamentos operacionais de Extrusão e Corte."
                  interpretation="Não sai da fábrica! Alimenta o estoque temporário 'EcoB Pendente EREMA'."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-amber-900 mt-1 block">
                {formatKg(outputTotals.ecoB)}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                  Total Saídas Classificadas
                </span>
                <StockInfoTooltip
                  title="Total Saídas Classificadas"
                  description="Soma total de todas as massas produzidas e classificadas pelas máquinas no período."
                  calculation="Acabado Líquido + EcoA Curitiba + EcoB Gerado EREMA."
                  source="Apontamentos consolidados de produção."
                  interpretation="Deve equilibrar com o consumo total de matéria-prima das máquinas."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-slate-900 mt-1 block">
                {formatKg(outputTotals.acabado + outputTotals.ecoA + outputTotals.ecoB)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px] text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-3">Máquina / Turno</th>
                    <th className="py-3 px-4">Operador / Origem</th>
                    <th className="py-3 px-4 text-right">Acabado (Cliente)</th>
                    <th className="py-3 px-4 text-right">EcoA (Curitiba)</th>
                    <th className="py-3 px-4 text-right">EcoB (EREMA)</th>
                    <th className="py-3 px-4 text-right">Total</th>
                    <th className="py-3 px-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOutputs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-500">
                        Nenhuma produção classificada encontrada no período filtrado.
                      </td>
                    </tr>
                  ) : (
                    filteredOutputs.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {formatDateBR(row.date)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-900">{row.machine}</span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600">{row.shift}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-800">{row.operator}</div>
                          <div className="text-[10px] text-slate-400">
                            {row.source === 'APONTAMENTO'
                              ? 'Apontamento de Produção'
                              : `Complemento Manual: ${row.notes || ''}`}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-800">
                          {formatKg(row.acabadoKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-blue-800">
                          {formatKg(row.ecoAKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-amber-800">
                          {formatKg(row.ecoBKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-black text-slate-900">
                          {formatKg(row.acabadoKg + row.ecoAKg + row.ecoBKg)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {row.source === 'COMPLEMENTO_MANUAL' && canDelete ? (
                            <button
                              type="button"
                              onClick={() => {
                                const compId = row.id.replace('out-comp-', '');
                                const found = outputComplements.find((c) => c.id === compId);
                                if (found) onDeleteOutputComplement(found);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold">Integrado</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ================== VISÃO 3: EREMA ================== */}
      {mode === 'erema' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-amber-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 block">
                  EcoB Alimentado / Processado
                </span>
                <StockInfoTooltip
                  title="EcoB Alimentado / Processado"
                  description="Massa total de aparas EcoB inserida no alimentador da recicladora EREMA."
                  calculation="Soma dos apontamentos de alimentação de EcoB no período."
                  source="Pesagem de fardos e gaiolas na alimentação da EREMA."
                  interpretation="Subtrai do estoque pendente de EcoB e alimenta a extrusora de reciclagem."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-amber-900 mt-1 block">
                {formatKg(eremaPeriodTotals.fed)}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">
                  Produzido EREMA (Retorno Estoque)
                </span>
                <StockInfoTooltip
                  title="Produzido EREMA (Retorno Estoque)"
                  description="Total de grãos plásticos reciclados produzidos que retornam diretamente como matéria-prima."
                  calculation="Soma da produção em kg apontada na EREMA (apontamentos do setor ou manuais)."
                  source="Apontamentos de produção da máquina EREMA."
                  interpretation="Ingressa 100% como novo saldo no material 'Polietileno Reciclado Manaus' para consumo das extrusoras."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-emerald-900 mt-1 block">
                {formatKg(eremaPeriodTotals.prod)}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-rose-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 block">
                  Perda EREMA (Alim. − Prod.)
                </span>
                <StockInfoTooltip
                  title="Perda EREMA (Alim. − Prod.)"
                  description="Massa perdida durante o processo de refusão, filtração e degaseificação da recicladora."
                  calculation="EcoB Alimentado − Produzido EREMA."
                  source="Balanço de massa do setor de reciclagem."
                  interpretation="Perda industrial normal do processo de reciclagem (troca de filtros/telas, umidade, voláteis)."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-rose-800 mt-1 block">
                {formatKg(eremaPeriodTotals.loss)}
              </span>
            </div>
            <div className="bg-white rounded-xl border border-[#005A7D]/30 p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#005A7D] block">
                  Rendimento EREMA (%)
                </span>
                <StockInfoTooltip
                  title="Rendimento EREMA (%)"
                  description="Percentual de eficiência na conversão de aparas EcoB em grãos reciclados."
                  calculation="(Produzido EREMA ÷ EcoB Alimentado) × 100."
                  source="Cálculo automático entre apontamento de produção e alimentação."
                  interpretation="Rendimento > 90%: excelente. 85% a 90%: aceitável. < 85%: requer verificação operacional de telas e umidade."
                  align="right"
                />
              </div>
              <span className="text-2xl font-mono tabular-nums font-black text-[#003E58] mt-1 block">
                {eremaPeriodTotals.yieldPct !== null
                  ? `${eremaPeriodTotals.yieldPct.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%`
                  : '—'}
              </span>
            </div>
          </div>

          {/* Consolidado diário EREMA */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                Consolidado Diário EREMA (Retorno Automático ao Estoque Reciclado)
              </span>
              <span className="text-[11px] text-slate-500">
                {eremaDailyRows.length} dia(s) com operação no período
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px] text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Data</th>
                    <th className="py-2.5 px-4 text-right">EcoB Alimentado</th>
                    <th className="py-2.5 px-4 text-right">Produzido (Apontamento)</th>
                    <th className="py-2.5 px-4 text-right">Produzido (Manual)</th>
                    <th className="py-2.5 px-4 text-right">Total Retorno Estoque</th>
                    <th className="py-2.5 px-4 text-right">Perda EREMA</th>
                    <th className="py-2.5 px-4 text-right">Rendimento %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {eremaDailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        Nenhuma operação da EREMA registrada neste período.
                      </td>
                    </tr>
                  ) : (
                    eremaDailyRows.map((row) => (
                      <tr key={row.date} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-800">
                          {formatDateBR(row.date)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-amber-800">
                          {formatKg(row.effectiveEcoBFedKg)}
                          {!row.hasExplicitFedRecord && (
                            <span className="block text-[9.5px] font-sans font-normal text-slate-400">
                              Estimado = produzido (não informado)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatKg(row.producedFromProductionEntriesKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatKg(row.manualProducedKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-black text-emerald-700">
                          +{formatKg(row.totalProducedEremaKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-rose-700">
                          {formatKg(row.lossKg)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-black text-[#003E58]">
                          {row.yieldPct !== null
                            ? `${row.yieldPct.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}%`
                            : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Lançamentos manuais de alimentação EREMA */}
          {eremaRecords.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
                <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                  Registros de EcoB Alimentado na EREMA (Lançados nesta aba)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black uppercase text-slate-500">
                      <th className="py-2.5 px-4">Data</th>
                      <th className="py-2.5 px-3">Turno</th>
                      <th className="py-2.5 px-4 text-right">EcoB Alimentado</th>
                      <th className="py-2.5 px-4 text-right">Compl. Produzido</th>
                      <th className="py-2.5 px-3">Lote</th>
                      <th className="py-2.5 px-4">Responsável / Obs.</th>
                      <th className="py-2.5 px-3 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eremaRecords
                      .filter((r) => r.date >= dateFrom && r.date <= dateTo)
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono font-bold text-slate-800">
                            {formatDateBR(rec.date)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{rec.shift}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-amber-800">
                            {formatKg(rec.ecoBFedKg)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                            {formatKg(rec.manualProducedKg)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">{rec.lotNumber || '—'}</td>
                          <td className="py-2.5 px-4 text-slate-600">
                            <span className="font-semibold">{rec.responsible}</span>
                            {rec.notes && <span className="block text-[11px] text-slate-400">{rec.notes}</span>}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onDeleteEremaRecord(rec)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL: COMPLEMENTO DE CONSUMO */}
      {isConsModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 bg-[#003E58] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">
                  Complementar / Corrigir Consumo de Máquina
                </h3>
                <p className="text-[11px] text-cyan-100 mt-0.5">
                  Lançamento isolado na Gestão de Estoque — nunca altera o apontamento original de produção.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsConsModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmitConsumptionComplement} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              {consError && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  <AlertTriangle size={14} /> {consError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={consDate}
                    onChange={(e) => setConsDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Máquina</label>
                  <input
                    type="text"
                    value={consMachine}
                    onChange={(e) => setConsMachine(e.target.value)}
                    placeholder="Cast 1 / Cast 2"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Turno</label>
                  <input
                    type="text"
                    value={consShift}
                    onChange={(e) => setConsShift(e.target.value)}
                    placeholder="1º Turno / 2º Turno"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>

              <MaterialLotSelector
                materials={materials.filter((m) => m.systemRole !== 'ecob_pendente')}
                selectedMaterialId={consMatId}
                selectedLotId={consLotId}
                manualLotNumber={consLotNum}
                onSelectMaterial={(mat) => {
                  setConsMatId(mat.id);
                  const lot = (mat.lots || []).find((l) => l.status === 'em_uso' || l.status === 'ativo');
                  setConsLotId(lot?.id || '');
                  setConsLotNum(lot?.lotNumber || '');
                }}
                onSelectLot={(lot: StockMaterialLot | null, num: string) => {
                  setConsLotId(lot?.id || '');
                  setConsLotNum(num);
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Quantidade ({normalizeUnit(materials.find((m) => m.id === consMatId)?.unit || 'kg')}) * (+ adiciona / − estorna)
                  </label>
                  <input
                    type="number"
                    required
                    step={isKgUnit(materials.find((m) => m.id === consMatId)?.unit || 'kg') ? '0.01' : '1'}
                    value={consQty}
                    onChange={(e) => setConsQty(e.target.value)}
                    placeholder="Ex: 450 ou -120"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-black"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Motivo Obrigatório *
                  </label>
                  <input
                    type="text"
                    required
                    value={consReason}
                    onChange={(e) => setConsReason(e.target.value)}
                    placeholder="Ex: Apontamento sem receita, consumo real pesado..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsConsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-white text-xs font-black uppercase cursor-pointer"
                >
                  <Save size={14} /> Gravar Complemento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COMPLEMENTO DE SAÍDA */}
      {isOutModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-[#003E58] text-white flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider">Complementar Saída Classificada</h3>
              <button
                type="button"
                onClick={() => setIsOutModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmitOutputComplement} className="p-5 space-y-3.5">
              {outError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {outError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={outDate}
                    onChange={(e) => setOutDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Máquina</label>
                  <input
                    type="text"
                    value={outMachine}
                    onChange={(e) => setOutMachine(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Turno</label>
                  <input
                    type="text"
                    value={outShift}
                    onChange={(e) => setOutShift(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Destino *</label>
                  <select
                    value={outCat}
                    onChange={(e) => setOutCat(e.target.value as StockOutputCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                  >
                    <option value="acabado">Acabado Líquido (Cliente)</option>
                    <option value="ecoA">EcoA (Enviado a Curitiba)</option>
                    <option value="ecoB">EcoB (Vai para EREMA)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Quantidade (kg) *</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    value={outQty}
                    onChange={(e) => setOutQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-black"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Motivo *</label>
                <input
                  type="text"
                  required
                  value={outReason}
                  onChange={(e) => setOutReason(e.target.value)}
                  placeholder="Motivo do complemento..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsOutModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#005A7D] text-white text-xs font-black uppercase cursor-pointer"
                >
                  <Save size={14} /> Gravar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REGISTRO EREMA */}
      {isEremaModalOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">
                  Registrar Processamento EREMA
                </h3>
                <p className="text-[11px] text-emerald-100 mt-0.5">
                  Informe o EcoB alimentado na EREMA para apurar perda e rendimento reais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsEremaModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSubmitEremaRecord} className="p-5 space-y-3.5">
              {eremaError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {eremaError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Data *</label>
                  <input
                    type="date"
                    required
                    value={eremaDate}
                    onChange={(e) => setEremaDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Turno</label>
                  <input
                    type="text"
                    value={eremaShift}
                    onChange={(e) => setEremaShift(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    EcoB Alimentado na EREMA (kg) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={eremaFedKg}
                    onChange={(e) => setEremaFedKg(e.target.value)}
                    placeholder="Ex: 1500"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-black"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Compl. Produzido EREMA (kg)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={eremaManualProdKg}
                    onChange={(e) => setEremaManualProdKg(e.target.value)}
                    placeholder="0 = usar apontamento"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Lote de Reciclado Gerado (opcional)
                </label>
                <input
                  type="text"
                  value={eremaLot}
                  onChange={(e) => setEremaLot(e.target.value.toUpperCase())}
                  placeholder="Ex: REC-2026-1226"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={eremaNotes}
                  onChange={(e) => setEremaNotes(e.target.value)}
                  placeholder="Umidade, contaminação, borra de troca de tela..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEremaModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer"
                >
                  <Save size={14} /> Salvar Registro EREMA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
