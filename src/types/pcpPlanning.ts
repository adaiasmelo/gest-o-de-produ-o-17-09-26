export type PcpSector = 'extrusao' | 'fita';

export type PcpMachineName =
  | 'Cast 1'
  | 'Cast 2'
  | 'Fita PP'
  | 'Ghezzi'
  | 'Lintech'
  | 'Wultec';

export type PcpExtrusionMaterialClass = 'ATX' | 'LC' | 'OUTRO';

export type PcpResinGroupKey = 'buteno' | 'hexeno' | 'metaloceno' | 'vistamaxx';

export interface PcpOrderItem {
  id: string;
  op: string;
  productCode: string;
  description: string;
  sector: PcpSector;
  machine: PcpMachineName;
  /** Classificação para extrusão: ATX, LC ou OUTRO. Null/undefined para Fita. */
  extrusionType?: PcpExtrusionMaterialClass | null;
  /** Espessura em micra extraída da descrição da OP (ex.: 500X25 -> 25) */
  thickness?: number;
  /** Quantidade programada em kg (extrusão) */
  qtyKg: number;
  /** Quantidade programada em unidades/rolos/caixas (fita) */
  qtyUnits: number;
  /** Quantidade programada em m² (fita) */
  qtyM2: number;
  /** Data programada / prontidão (YYYY-MM-DD), quando presente na planilha */
  scheduledDate?: string;
  /** Texto original da data caso não tenha sido possível converter em ISO */
  scheduledDateRaw?: string;
  /** Aba de origem no arquivo Excel */
  sheetName: string;
  /** Linha (1-indexed) na planilha original */
  rowIndex: number;
  /** Indica se m² foi estimado a partir de dimensões na descrição (ex.: 48X100) por ausência da coluna m² */
  m2EstimatedFromDescription?: boolean;
  /** Tipo de jumbo inferido da descrição da fita (ex.: AA40, AR9, HM40, HM45, AS50) */
  inferredJumboHint?: string;
}

export interface PcpRecipePercentages {
  hexeno: number;
  buteno: number;
  metaloceno: number;
  vistamaxx: number;
}

export interface PcpRecipeConfig {
  ATX: PcpRecipePercentages;
  LC: PcpRecipePercentages;
}

export interface PcpCapacityConfig {
  cast1KgPerDay: number;
  cast2KgPerDay: number;
  fitaM2PerDay: number;
  jumboAvgM2: number;
  /** Define se o saldo de jumbos vindo da Gestão de Estoque está em m² ou em unidades de jumbo */
  jumboStockUnitMode: 'm2' | 'jumbos';
  /** Define se a janela de Fita PP filtra por data programada (padrão quando há datas) ou por capacidade m²/dia */
  fitaHorizonMode: 'date' | 'capacity';
  /** Ativa o abatimento automático FIFO da produção registrada em Extrusão (Cast 1 / Cast 2) */
  autoDeductExtrusionFifo: boolean;
}

export interface PcpParseSummary {
  totalOrders: number;
  opsCast1: number;
  opsCast2: number;
  opsFita: number;
  opsATX?: number;
  opsLC?: number;
  totalKgCast1?: number;
  totalKgCast2?: number;
  totalKgATX: number;
  totalKgLC: number;
  totalKgOutro: number;
  totalKgExtrusion: number;
  totalM2Fita: number;
  totalUnitsFita: number;
  detectedSheets: Array<{
    sheetName: string;
    role: 'Cast 1' | 'Cast 2' | 'Fita PP' | 'Espelho Fita';
    rowCount: number;
    usedCount: number;
    headerRowNumber?: number;
  }>;
  allWorkbookSheets?: string[];
  stretchMissing?: boolean;
  warnings: string[];
  earliestDate?: string;
  latestDate?: string;
}

export interface PcpExcelParsePreview {
  fileName: string;
  fileDate: string; // YYYY-MM-DD
  orders: PcpOrderItem[];
  summary: PcpParseSummary;
}

export interface PcpLoadRecord {
  id: string;
  fileName: string;
  fileDate: string; // YYYY-MM-DD (data do arquivo / programação)
  loadedAt: string; // ISO timestamp
  loadedBy: string;
  summary: PcpParseSummary;
}

export interface PcpRequisitionResinLine {
  groupKey: PcpResinGroupKey;
  groupLabel: string;
  /** Código de referência / origem preferencial ou resumo dos códigos */
  code: string;
  originNote: string;
  necessityKg: number;
  matrizStockKg: number;
  galpaoStockKg: number;
  orderKg: number;
  coverageDays: number | null;
  breakdownByOrigin: Array<{
    code: string;
    name: string;
    origin: 'Nacional' | 'Importado' | 'Padrão';
    matrizKg: number;
    galpaoKg: number;
  }>;
}

export interface PcpRequisitionFitaSummary {
  necessityM2: number;
  matrizStockM2: number;
  galpaoStockM2: number;
  orderM2: number;
  orderJumbos: number;
  jumboAvgM2: number;
  coverageDays: number | null;
  jumboItems: Array<{
    code: string;
    name: string;
    matrizM2: number;
    galpaoM2: number;
  }>;
}

export interface PcpRequisitionRecord {
  id: string;
  number: string; // Ex.: REQ-PCP-0001/2026
  sequence: number;
  year: number;
  createdAt: string;
  referenceDate: string; // YYYY-MM-DD
  coverageDays: number;
  requester: string;
  notes?: string;
  sourceFileName?: string;
  sourceFileDate?: string;
  extrusionTotals: {
    opsCount: number;
    atxRemainingKg: number;
    lcRemainingKg: number;
    otherRemainingKg: number;
    totalRemainingKg: number;
  };
  resinLines: PcpRequisitionResinLine[];
  fitaSummary: PcpRequisitionFitaSummary;
}

export interface PcpDataset {
  activeOrders: PcpOrderItem[];
  activeLoadId: string | null;
  activeFileName: string | null;
  activeFileDate: string | null;
  /** Data base a partir da qual o já produzido de extrusão/fita é abatido */
  deductionBaseDate: string;
  /** Ajustes manuais de "Já produzido" por ID de OP (kg na extrusão, m² na fita) */
  manualProducedOverrides: Record<string, number>;
  recipes: PcpRecipeConfig;
  capacities: PcpCapacityConfig;
  loadHistory: PcpLoadRecord[];
  requisitionHistory: PcpRequisitionRecord[];
  updatedAt: string;
}

export interface PcpLinkedProductionAllocation {
  entryId: string;
  date: string;
  shift: string;
  operator: string;
  machine: 'Cast 1' | 'Cast 2';
  materialType: string;
  materialFamily: 'ATX' | 'LC' | null;
  thickness?: number;
  /** Peso líquido (kg) atribuído a esta OP */
  allocatedKg: number;
  /** Volumes/pallets proporcionais atribuídos a esta OP */
  allocatedVolumes: number;
  /** Peso líquido total do lançamento original (kg) */
  entryTotalNetKg: number;
  /** Volumes/pallets totais do lançamento original */
  entryTotalVolumes: number;
  /** Verdadeiro quando o lançamento foi fracionado entre mais de uma OP (excedente FIFO) */
  isSplitAllocation: boolean;
  matchType: 'op_match' | 'fifo_machine_material_thickness';
  explicitOpRef?: string;
}

export interface PcpUnlinkedProductionEntry {
  entryId: string;
  date: string;
  shift: string;
  operator: string;
  machine: 'Cast 1' | 'Cast 2';
  materialType: string;
  materialFamily: 'ATX' | 'LC' | null;
  thickness?: number;
  /** Peso líquido que não casou com nenhuma OP (kg) */
  unlinkedKg: number;
  /** Volumes/pallets correspondentes à parcela sem vínculo */
  unlinkedVolumes: number;
  /** Peso líquido total do lançamento original */
  entryTotalNetKg: number;
  /** Quanto do lançamento chegou a ser vinculado antes do excedente (0 quando 100% sem vínculo) */
  partiallyLinkedKg: number;
  explicitOpRef?: string;
  reason: string;
}

export interface PcpEvaluatedOrder {
  order: PcpOrderItem;
  programmedQty: number; // kg (extrusão) ou m² (fita)
  alreadyProducedQty: number; // kg ou m²
  /** Volumes/pallets já produzidos vinculados a esta OP (extrusão) */
  alreadyProducedVolumes: number;
  remainingQty: number; // kg ou m²
  /** Espessura resolvida da OP em micra (extraída da descrição) */
  resolvedThickness?: number;
  /** OP com saldo zero (concluída, sai da necessidade de material) */
  isCompleted: boolean;
  deductionSource:
    | 'manual'
    | 'op_match'
    | 'fifo_machine'
    | 'fifo_machine_material_thickness'
    | 'none';
  /** Detalhamento dos apontamentos vinculados que compõem o "já produzido" */
  linkedEntries: PcpLinkedProductionAllocation[];
  includedInPeriod: boolean;
  isPartialInPeriod: boolean;
  /** Parcela da OP que entra efetivamente no horizonte de N dias */
  includedQtyInPeriod: number;
  cumulativeMachineQty: number;
}

export interface PcpResinOriginBalance {
  materialId: string;
  code: string;
  name: string;
  origin: 'Nacional' | 'Importado' | 'Padrão';
  matrizKg: number;
  galpaoKg: number;
  totalKg: number;
  sourceLabel: string;
}

export interface PcpResinRequirementRow {
  groupKey: PcpResinGroupKey;
  groupLabel: string;
  atxPercent: number;
  lcPercent: number;
  necessityFromATXKg: number;
  necessityFromLCKg: number;
  totalNecessityKg: number;
  dailyConsumptionEstimateKg: number;
  origins: PcpResinOriginBalance[];
  matrizTotalKg: number;
  galpaoTotalKg: number;
  combinedTotalKg: number;
  orderKg: number;
  coveredByMatriz: boolean;
  matrizCoverageDays: number | null;
}

export interface PcpJumboStockItem {
  materialId: string;
  code: string;
  name: string;
  rawMatrizQty: number;
  rawGalpaoQty: number;
  matrizM2: number;
  galpaoM2: number;
  totalM2: number;
  unit: string;
  sourceLabel: string;
}

export interface PcpFitaRequirementSummary {
  ordersCountInPeriod: number;
  totalProgrammedM2: number;
  totalAlreadyProducedM2: number;
  totalRemainingM2InPeriod: number;
  totalUnitsInPeriod: number;
  dailyConsumptionEstimateM2: number;
  jumboItems: PcpJumboStockItem[];
  matrizTotalM2: number;
  galpaoTotalM2: number;
  orderM2: number;
  orderJumbos: number;
  coveredByMatriz: boolean;
  matrizCoverageDays: number | null;
  horizonEndDate?: string;
}

export interface PcpPlanningComputation {
  coverageDays: number;
  cast1CapacityWindowKg: number;
  cast2CapacityWindowKg: number;
  evaluatedExtrusionOrders: PcpEvaluatedOrder[];
  evaluatedFitaOrders: PcpEvaluatedOrder[];
  /** Lançamentos de extrusão (ou excedentes) que não casaram com nenhuma OP da programação */
  unlinkedExtrusionEntries: PcpUnlinkedProductionEntry[];
  periodTotals: {
    extrusionOpsCount: number;
    completedExtrusionOpsCount: number;
    cast1RemainingKg: number;
    cast2RemainingKg: number;
    atxRemainingKg: number;
    lcRemainingKg: number;
    otherRemainingKg: number;
    totalExtrusionRemainingKg: number;
    totalExtrusionAlreadyProducedKg: number;
    totalExtrusionAlreadyProducedVolumes: number;
    cast1MatchedProductionKg: number;
    cast2MatchedProductionKg: number;
    unlinkedExtrusionKg: number;
    unlinkedExtrusionEntriesCount: number;
    fitaOpsCount: number;
    fitaRemainingM2: number;
    fitaAlreadyProducedM2: number;
  };
  resinRows: PcpResinRequirementRow[];
  fitaSummary: PcpFitaRequirementSummary;
  stockSnapshotDate?: string;
}
