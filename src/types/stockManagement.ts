import { ExtruderInsumoKey } from '../types';

export type StockMaterialRole =
  | 'resina'
  | 'aditivo'
  | 'ecob_pendente'
  | 'reciclado_erema'
  | 'outro';

export type StockLotStatus = 'ativo' | 'em_uso' | 'esgotado' | 'bloqueado' | 'inativo';

export interface StockMaterialLot {
  id: string;
  lotNumber: string;
  supplier: string;
  entryDate: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD (opcional)
  quantityKg: number;
  status: StockLotStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockMaterial {
  id: string;
  /** Código editável pelo usuário — inicia em branco nos materiais padrão (nunca inventar códigos). */
  code: string;
  name: string;
  category: string; // Ex: Resina Virgem, Agente de Pega, Aditivo, Resíduo EcoB, Reciclado EREMA, Outros
  unit: string; // padrão 'kg'
  minStock: number;
  active: boolean;
  notes?: string;
  /** Papel no ciclo fechado de massa */
  systemRole: StockMaterialRole;
  /** Chave opcional de vínculo com a tabela de receitas das extrusoras (Cast 1 / Cast 2) */
  recipeKey?: ExtruderInsumoKey | 'ecob_pendente' | null;
  /** Destaque / favorito de acesso rápido (resinas e itens principais do ciclo) */
  isFavorite?: boolean;
  /** Lotes vinculados a este material */
  lots: StockMaterialLot[];
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export type StockEntryType = 'entrada_externa' | 'retorno_erema' | 'ajuste_autorizado';

export interface StockMovementEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: StockEntryType;
  materialId: string;
  /** Snapshots preservam o vínculo histórico mesmo se o cadastro do material for editado ou inativado */
  materialCodeSnapshot: string;
  materialNameSnapshot: string;
  materialCategorySnapshot: string;
  unitSnapshot: string;
  lotId?: string;
  lotNumberSnapshot?: string;
  quantityKg: number; // positivo em entradas/retorno; pode ser positivo ou negativo em ajuste_autorizado
  supplierOrOrigin: string;
  documentNF?: string;
  responsible: string;
  reason?: string; // obrigatório em ajuste_autorizado
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StockConsumptionComplement {
  id: string;
  date: string; // YYYY-MM-DD
  machine: string;
  shift: string;
  materialId: string;
  materialCodeSnapshot: string;
  materialNameSnapshot: string;
  materialCategorySnapshot: string;
  unitSnapshot: string;
  lotId?: string;
  lotNumberSnapshot?: string;
  /** Positivo aumenta consumo; negativo reduz/corrige consumo teórico */
  quantityKg: number;
  reason: string; // obrigatório
  responsible: string;
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type StockOutputCategory = 'acabado' | 'ecoA' | 'ecoB';

export interface StockOutputComplement {
  id: string;
  date: string; // YYYY-MM-DD
  machine: string;
  shift: string;
  category: StockOutputCategory;
  materialId?: string;
  materialNameSnapshot?: string;
  lotNumberSnapshot?: string;
  quantityKg: number;
  reason: string;
  responsible: string;
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StockEremaProcessRecord {
  id: string;
  date: string; // YYYY-MM-DD
  shift: string;
  /** Quantidade de EcoB efetivamente alimentado/processado na EREMA (kg) */
  ecoBFedKg: number;
  /** Complemento manual de produzido EREMA (kg) quando não constar no apontamento oficial; 0 usa o apontamento */
  manualProducedKg: number;
  lotNumber?: string;
  responsible: string;
  notes?: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type StockComplianceStatus = 'ok' | 'atencao' | 'critico';

export interface StockDailyClosingMaterialLine {
  materialId: string;
  materialCode: string;
  materialName: string;
  materialCategory: string;
  unit: string;
  systemRole: StockMaterialRole;
  lotId?: string;
  lotNumber?: string;
  initialKg: number;
  initialSource: 'fechamento_anterior' | 'zero_inicial' | 'saldo_inicial_oficial';
  externalEntriesKg: number;
  eremaReturnKg: number;
  authorizedAdjustmentsKg: number;
  /** Para resinas/reciclado = consumo máquinas; para EcoB pendente = EcoB gerado nas máquinas */
  machineFlowInKg: number;
  /** Para resinas/reciclado = consumo máquinas; para EcoB pendente = EcoB alimentado EREMA */
  machineFlowOutKg: number;
  theoreticalFinalKg: number;
  physicalCountKg: number | null;
  differenceKg: number | null;
  differencePct: number | null;
  status: StockComplianceStatus;
  alertMessage?: string;
}

export interface StockMassBalanceSummary {
  /** Lado Esquerdo: Entradas externas + Estoque total inicial (resinas + reciclado + EcoB pendente) */
  externalEntriesKg: number;
  initialTotalStockKg: number;
  authorizedAdjustmentsKg: number;
  leftSideTotalKg: number;

  /** Lado Direito: Acabado + EcoA + Perda EREMA + Estoque total físico final */
  acabadoKg: number;
  ecoAKg: number;
  ecoBGeneratedKg: number;
  ecoBFedEremaKg: number;
  eremaProducedKg: number;
  eremaLossKg: number;
  physicalFinalTotalStockKg: number;
  rightSideTotalKg: number;

  /** Divergência não explicada = Lado Direito − Lado Esquerdo */
  unexplainedDiffKg: number;
  unexplainedDiffPct: number | null;
  verdict: 'BATEU' | 'ATENCAO' | 'NAO_BATEU';
}

export interface StockClosingReopenEvent {
  reopenedAt: string;
  reopenedBy: string;
  reason: string;
}

export interface StockDailyClosing {
  id: string; // closing_YYYY-MM-DD
  date: string; // YYYY-MM-DD (data de referência dos apontamentos conferidos)
  status: 'fechado' | 'reaberto';
  lines: StockDailyClosingMaterialLine[];
  massBalance: StockMassBalanceSummary;
  notes?: string;
  closedAt: string;
  closedBy: string;
  reopenHistory: StockClosingReopenEvent[];
  version: number;
}

export interface StockAuditEntry {
  id: string;
  timestamp: string;
  user: string;
  action:
    | 'material_criado'
    | 'material_editado'
    | 'material_status'
    | 'lote_atualizado'
    | 'entrada_criada'
    | 'entrada_editada'
    | 'entrada_excluida'
    | 'consumo_complemento_criado'
    | 'consumo_complemento_excluido'
    | 'saida_complemento_criado'
    | 'saida_complemento_excluido'
    | 'erema_registro_salvo'
    | 'erema_registro_excluido'
    | 'fechamento_realizado'
    | 'fechamento_reaberto'
    | 'config_atualizada';
  targetId: string;
  targetLabel: string;
  details: string;
}

export interface StockComplianceConfig {
  warningThresholdPct: number; // padrão 0.5
  criticalThresholdPct: number; // padrão 1.0
  alertNegativeStock: boolean;
  alertUncountedDay: boolean;
  alertUnclosedDay: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StockManagementDataset {
  materials: StockMaterial[];
  entries: StockMovementEntry[];
  consumptionComplements: StockConsumptionComplement[];
  outputComplements: StockOutputComplement[];
  eremaRecords: StockEremaProcessRecord[];
  closings: StockDailyClosing[];
  auditLogs: StockAuditEntry[];
  config: StockComplianceConfig;
}

export interface IntegratedConsumptionLine {
  id: string;
  date: string;
  machine: string;
  shift: string;
  operator: string;
  recipeLabel: string;
  materialId: string;
  materialCode: string;
  materialName: string;
  lotNumber?: string;
  quantityKg: number;
  recipePct?: number;
  totalProducedBasisKg?: number;
  source: 'REAL' | 'TEORICO_RECEITA' | 'COMPLEMENTO_MANUAL';
  originEntryId?: string;
  reason?: string;
}

export interface IntegratedOutputLine {
  id: string;
  date: string;
  machine: string;
  shift: string;
  operator: string;
  acabadoKg: number;
  ecoAKg: number;
  ecoBKg: number;
  borraKg: number;
  source: 'APONTAMENTO' | 'COMPLEMENTO_MANUAL';
  notes?: string;
}

export interface StockAlertItem {
  id: string;
  severity: 'critico' | 'atencao' | 'info';
  category: 'divergencia' | 'estoque_negativo' | 'estoque_minimo' | 'contagem_pendente' | 'fechamento_pendente';
  title: string;
  description: string;
  date?: string;
  materialId?: string;
}
