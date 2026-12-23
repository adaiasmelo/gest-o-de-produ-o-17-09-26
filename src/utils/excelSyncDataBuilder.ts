import * as XLSX from 'xlsx';
import type {
  Collaborator,
  Employee,
  MaintenanceIssue,
  OperatorPenalty,
  ProductionEntry,
  QualityOccurrence,
  RibbonCuttingEntry,
  StockEntry,
  Vacation,
} from '../types';
import {
  getDefaultIncidentPenaltyPercent,
  getRibbonEffectiveCategoryStops,
  isRibbonStopExcludedFromAbatement,
  isStopNoGoalAbatement,
} from './bonusRuleHelpers';
import { getRibbonMachineGoal, getRibbonTotalGoal } from './ribbonGoalsUtils';
import {
  DEFAULT_EREMA_STANDARD_GOAL,
  getRibbonShiftConfigForDate,
} from './ribbonStandardGoals';

const DEFAULT_EXTRUSION_MONTHLY_GOAL_KG = 600000;

export const EXCEL_SYNC_TABLE_KEYS = [
  'extrusao',
  'erema',
  'receitas',
  'paradas',
  'corte_fita',
  'pessoal',
  'colaboradores',
  'ferias',
  'bonus',
  'manutencao',
  'qualidade',
  'metas',
  'estoque',
] as const;

export type ExcelSyncTableKey = (typeof EXCEL_SYNC_TABLE_KEYS)[number];

export interface ExcelSyncTableMetadata {
  key: ExcelSyncTableKey;
  label: string;
  sheetName: string;
  description: string;
  headers: string[];
}

export const EXCEL_SYNC_TABLE_METADATA: Record<ExcelSyncTableKey, ExcelSyncTableMetadata> = {
  extrusao: {
    key: 'extrusao',
    label: 'Extrusão (Cast 1 e Cast 2)',
    sheetName: '01_Extrusao',
    description: 'Apontamentos de produção líquida, perdas, velocidade e paradas das linhas Cast 1 e Cast 2.',
    headers: [
      'ID', 'Data', 'Data_ISO', 'Ano', 'Mes', 'Maquina', 'Turno', 'Operador',
      'Peso_Bruto_Kg', 'Tara_Kg', 'Peso_Liquido_Kg', 'Volumes', 'Tubetes', 'Tubetes_EcoB',
      'EcoA_Kg', 'EcoBP_Kg', 'EcoBM_Kg', 'Borra_Kg', 'Total_Refugo_Proc_Kg',
      'Perda_Processo_Pct', 'Tolerancia_Pct', 'Velocidade_Kg_h',
      'Reciclado_Consumido_Kg', 'Reciclado_Bags',
      'Manutencao_Min', 'Processo_Min', 'Outros_Min', 'Sem_Trabalho_Min', 'Total_Parado_Min',
      'Materiais', 'Dia_Sem_Trabalho', 'Motivo_Sem_Trabalho',
      'Ocorrencia_Bonus', 'Penalidade_Bonus_Pct', 'Motivo_Bonus', 'Atualizado_Em',
    ],
  },
  erema: {
    key: 'erema',
    label: 'Erema (Reciclagem)',
    sheetName: '02_Erema',
    description: 'Apontamentos de reciclagem Erema, pesos por bag, meta diária e paradas.',
    headers: [
      'ID', 'Data', 'Data_ISO', 'Ano', 'Mes', 'Maquina', 'Turno', 'Operador',
      'Peso_Liquido_Kg', 'Bag_1_Kg', 'Bag_2_Kg', 'Bag_3_Kg', 'Bag_4_Kg', 'Qtd_Bags',
      'Meta_Base_Kg', 'Meta_Liquida_Kg', 'Abatimento_Parada_Kg',
      'EcoBM_Kg', 'Borra_Kg', 'Manutencao_Min', 'Processo_Min', 'Outros_Min',
      'Sem_Trabalho_Min', 'Total_Parado_Min', 'Dia_Sem_Trabalho', 'Motivo_Sem_Trabalho',
      'Ocorrencia_Bonus', 'Penalidade_Bonus_Pct', 'Motivo_Bonus', 'Atualizado_Em',
    ],
  },
  receitas: {
    key: 'receitas',
    label: 'Receitas com Lotes',
    sheetName: '03_Receitas_Lotes',
    description: 'Consumo de insumos por extrusora (Ext. A/B/C/D), lote e código do tubete.',
    headers: [
      'ID_Lancamento', 'Data', 'Data_ISO', 'Ano', 'Mes', 'Maquina', 'Turno', 'Operador',
      'Receita_Num', 'Receita_Nome', 'Codigo_Tubete', 'Insumo',
      'Ext_A_Pct', 'Ext_B_Pct', 'Ext_C_Pct', 'Ext_D_Pct', 'Lote',
    ],
  },
  paradas: {
    key: 'paradas',
    label: 'Paradas Detalhadas',
    sheetName: '04_Paradas',
    description: 'Registro individual de paradas de Extrusão, Erema e Corte de Fita com horários e motivos.',
    headers: [
      'ID_Lancamento', 'Setor', 'Data', 'Data_ISO', 'Ano', 'Mes', 'Maquina', 'Turno', 'Operador',
      'Categoria', 'Motivo_Palavra_Chave', 'Justificativa_Completa',
      'Horario_Inicio', 'Horario_Fim', 'Duracao_Min', 'Duracao_Horas', 'Isenta_Abatimento_Meta',
    ],
  },
  corte_fita: {
    key: 'corte_fita',
    label: 'Corte de Fita',
    sheetName: '05_Corte_Fita',
    description: 'Apontamentos de Ghezzi, Lintech e Wultec (m², não conforme, rendimento, rolos e metas).',
    headers: [
      'ID', 'Data', 'Data_ISO', 'Ano', 'Mes', 'Maquina', 'Turno', 'Escala_Jornada', 'Operador',
      'Ordem_Producao', 'Tipo_Jumbo', 'Jumbo_M2', 'Produzido_M2', 'Nao_Conforme_M2',
      'Rendimento_Pct', 'Rolos_Qtd', 'Lixo_Kg', 'Meta_Nominal_M2', 'Meta_Ajustada_M2',
      'Atingimento_Pct', 'Manutencao_Min', 'Processo_Min', 'Outros_Min', 'Sem_Trabalho_Min',
      'Total_Parado_Min', 'Observacoes_Gerais', 'Ocorrencia_Bonus', 'Penalidade_Bonus_Pct',
      'Motivo_Bonus', 'Atualizado_Em',
    ],
  },
  pessoal: {
    key: 'pessoal',
    label: 'Pessoal (Alocações)',
    sheetName: '06_Pessoal',
    description: 'Quadro operacional de colaboradores por setor, máquina, turno e status.',
    headers: [
      'ID', 'Matricula', 'Nome', 'Cargo', 'Setor', 'Maquina', 'Turno',
      'Status', 'Brigadista', 'Substituindo', 'Retorno_Previsto', 'Detalhes',
    ],
  },
  colaboradores: {
    key: 'colaboradores',
    label: 'Colaboradores (Cadastro)',
    sheetName: '07_Colaboradores',
    description: 'Cadastro base de colaboradores com matrícula, função e situação.',
    headers: [
      'Matricula', 'Nome', 'Cargo', 'Contato', 'Nascimento',
      'Brigadista', 'Silenciado', 'Motivo_Silenciamento',
    ],
  },
  ferias: {
    key: 'ferias',
    label: 'Férias',
    sheetName: '08_Ferias',
    description: 'Programação e histórico de férias dos colaboradores.',
    headers: [
      'ID', 'Matricula', 'Colaborador', 'Setor', 'Cargo', 'Maquina', 'Turno',
      'Ano', 'Mes', 'Dias', 'Inicio', 'Inicio_ISO', 'Fim', 'Fim_ISO',
    ],
  },
  bonus: {
    key: 'bonus',
    label: 'Bônus (Ocorrências e Penalidades)',
    sheetName: '09_Bonus',
    description: 'Ocorrências de bônus de produção, infrações disciplinares e descontos aplicados.',
    headers: [
      'ID', 'Origem', 'Data', 'Data_ISO', 'Ciclo', 'Operador', 'Matricula',
      'Setor', 'Maquina', 'Turno', 'Infracao', 'Tipo_Penalidade',
      'Percentual_Desconto', 'Valor_Desconto', 'Justificado', 'Motivo',
      'Documento', 'Registrado_Por',
    ],
  },
  manutencao: {
    key: 'manutencao',
    label: 'Manutenção',
    sheetName: '10_Manutencao',
    description: 'Solicitações, causas, prioridades, status e soluções de manutenção.',
    headers: [
      'ID', 'Data_Abertura', 'Data_ISO', 'Setor', 'Maquina', 'Prioridade',
      'Status', 'Causa', 'Solucao', 'Reportado_Por', 'Resolvido_Em',
    ],
  },
  qualidade: {
    key: 'qualidade',
    label: 'Qualidade',
    sheetName: '11_Qualidade',
    description: 'Ocorrências de qualidade, causa raiz, ações corretivas e prazos de resposta.',
    headers: [
      'ID', 'Data', 'Data_ISO', 'Mes', 'Ano', 'Solicitante', 'Ordem_Producao',
      'Produto', 'Codigo_Ocorrencia', 'Descricao_Ocorrencia', 'Resumo',
      'Qtde_Jumbos', 'Pallet', 'Fornecedor', 'Maquina', 'Analise_Qualidade',
      'Causa_Raiz', 'Acao_Corretiva', 'Status', 'Responsavel',
      'Prazo_Resposta', 'Data_Resposta',
    ],
  },
  metas: {
    key: 'metas',
    label: 'Metas Mensais',
    sheetName: '12_Metas',
    description: 'Metas mensais de Extrusão, Tolerância de Perda, Erema e Corte de Fita.',
    headers: [
      'Mes_Ref', 'Meta_Extrusao_Kg', 'Tolerancia_Perda_Pct', 'Meta_Erema_Kg',
      'Meta_Fita_Total_M2', 'Meta_Ghezzi_M2', 'Meta_Lintech_M2', 'Meta_Wultec_M2',
    ],
  },
  estoque: {
    key: 'estoque',
    label: 'Estoque Eco B',
    sheetName: '13_Estoque_EcoB',
    description: 'Inventário e lançamentos de estoque de Eco B por local e item.',
    headers: [
      'Data', 'Data_ISO', 'Codigo_Item', 'Descricao_Item', 'Local',
      'Quantidade_Kg', 'Total_Dia_Kg',
    ],
  },
};

export interface BonusIncidentRecord {
  id?: string;
  employeeName?: string;
  registration?: string;
  sector?: string;
  machine?: string;
  targetMachine?: string;
  shift?: string;
  targetShift?: string;
  type?: string;
  date?: string;
  cyclePeriod?: string;
  description?: string;
  documentNumber?: string;
  isJustified?: boolean;
  penaltyRatePercent?: number;
  registeredBy?: string;
}

export interface ExcelSyncSourceInput {
  scope?: 'all' | 'year' | 'month';
  year?: string;
  month?: string; // YYYY-MM
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  employees: Employee[];
  collaborators: Collaborator[];
  vacations: Vacation[];
  operatorPenalties: OperatorPenalty[];
  bonusIncidents?: BonusIncidentRecord[];
  qualityOccurrences: QualityOccurrence[];
  stockEntries: StockEntry[];
  maintenanceIssues: MaintenanceIssue[];
  goals: Record<string, number>;
  eremaGoals: Record<string, number>;
  ribbonGoals: Record<string, any>;
  extrusionWasteLimit?: number;
  extrusionWasteLimits?: Record<string, number>;
  eremaDailyStandardGoal?: number;
}

export interface ExcelSyncDatasets {
  generatedAt: string;
  scopeLabel: string;
  tables: Record<ExcelSyncTableKey, Record<string, any>[]>;
  counts: Record<ExcelSyncTableKey, number>;
  totalRows: number;
}

const fmtDateBr = (iso?: string): string => {
  if (!iso) return '';
  const clean = String(iso).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return clean.split('-').reverse().join('/');
  }
  return String(iso);
};

const num = (v: any): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const round2 = (v: number): number => Math.round((v || 0) * 100) / 100;

export function extractStopKeywordPure(motivo: string, exp: string, category: string): string {
  const combined = `${motivo || ''} ${exp || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (combined.includes('limpeza')) return 'Limpeza';
  if (combined.includes('desarme') || combined.includes('disjuntor')) return 'Desarme Geral';
  if (
    combined.includes('intervalo') ||
    combined.includes('almoco') ||
    combined.includes('refeicao') ||
    combined.includes('janta') ||
    combined.includes('lanche')
  ) {
    return 'Intervalo / Refeição';
  }
  if (combined.includes('troca de tela') || combined.includes('filtro') || combined.includes('tela') || combined.includes('peneira')) {
    return 'Troca de Filtro / Tela';
  }
  if (combined.includes('troca de faca') || combined.includes('faca') || combined.includes('facas') || combined.includes('refile') || combined.includes('serrilha')) {
    return 'Facas / Refile';
  }
  if (combined.includes('chiller') || combined.includes('refrigeracao') || combined.includes('agua gelada')) return 'Chiller / Refrigeração';
  if (combined.includes('vazamento') || combined.includes('mangueira')) return 'Vazamento';
  if (combined.includes('painel') || combined.includes('contator') || combined.includes('rele') || combined.includes('fusivel')) return 'Painel Elétrico';
  if (combined.includes('inversor') || combined.includes('servo') || combined.includes('motor')) return 'Inversor / Motor';
  if (combined.includes('resistencia') || combined.includes('termopar') || combined.includes('aquecimento')) return 'Resistência / Aquecimento';
  if (combined.includes('sensor') || combined.includes('fotocelula') || combined.includes('encoder') || combined.includes('clp') || combined.includes('ihm')) {
    return 'Sensores / IHM / CLP';
  }
  if (combined.includes('preventiva')) return 'Manutenção Preventiva';
  if (combined.includes('rosca') || combined.includes('canhao') || combined.includes('cilindro')) return 'Roscas / Canhão';
  if (combined.includes('rolamento') || combined.includes('mancal') || combined.includes('biela') || combined.includes('cambio')) return 'Rolamentos / Mecânica';
  if (combined.includes('energia') || combined.includes('queda') || combined.includes('pico') || combined.includes('apagao')) return 'Queda / Falta de Energia';
  if (combined.includes('rompimento') || combined.includes('estouro') || combined.includes('rasgou') || combined.includes('rasgando')) return 'Rompimento de Filme';
  if (combined.includes('tubete') || combined.includes('desalinhamento')) return 'Tubetes / Alinhamento';
  if (combined.includes('resina') || combined.includes('silo') || combined.includes('materia')) return 'Falta de Matéria-Prima / Silo';
  if (combined.includes('espessura') || combined.includes('perfil') || combined.includes('micras') || combined.includes('micron')) return 'Regulagem de Espessura';
  if (combined.includes('borra') || combined.includes('purga')) return 'Borra / Purga';
  if (combined.includes('treinamento') || combined.includes('ddp') || combined.includes('dds') || combined.includes('reuniao')) return 'Treinamento / Reunião';
  if (combined.includes('emergencia')) return 'Botão de Emergência';
  if (combined.includes('setup') || combined.includes('troca de medida') || combined.includes('troca de formato') || combined.includes('troca de formulacao')) {
    return 'Setup / Troca de Formato';
  }
  if (combined.includes('sem programacao') || combined.includes('sem pedido') || combined.includes('feriado') || combined.includes('sem trabalho')) {
    return 'Sem Programação / Feriado';
  }

  if (motivo && motivo.trim().length > 0) {
    const clean = motivo.trim();
    return clean.length <= 40 ? clean : `${clean.substring(0, 37)}...`;
  }
  if (exp && exp.trim().length > 0) {
    const clean = exp.trim();
    return clean.length <= 35 ? clean : `${clean.substring(0, 32)}...`;
  }
  return `${category} Não Especificada`;
}

function parseStopItemsDetailed(
  rawMotive: string | undefined,
  fallbackMin: number,
  category: 'Manutenção' | 'Processo' | 'Outros' | 'Sem Trabalho'
): Array<{
  keyword: string;
  justification: string;
  de: string;
  ate: string;
  durationMin: number;
  noGoalAbatement: boolean;
  rawText: string;
}> {
  const results: Array<{
    keyword: string;
    justification: string;
    de: string;
    ate: string;
    durationMin: number;
    noGoalAbatement: boolean;
    rawText: string;
  }> = [];

  if (!rawMotive && fallbackMin <= 0) return results;

  const getDiffMin = (de: string, ate: string) => {
    if (!de || !ate) return 0;
    try {
      const [h1, m1] = de.split(':').map(Number);
      const [h2, m2] = ate.split(':').map(Number);
      if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
      let diff = h2 * 60 + m2 - (h1 * 60 + m1);
      if (diff < 0) diff += 1440;
      return diff;
    } catch {
      return 0;
    }
  };

  const trimmed = (rawMotive || '').trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr) && arr.length > 0) {
        arr.forEach((it: any) => {
          const de = String(it?.de || '').trim();
          const ate = String(it?.ate || '').trim();
          const mot = String(it?.motivo || it?.keyword || '').trim();
          const exp = String(it?.explicacao || it?.justification || it?.observacao || it?.descricao || '').trim();
          const mins =
            Number(it?.durationMinutes || it?.minutos || it?.minutes || 0) ||
            (de && ate ? getDiffMin(de, ate) : 0) ||
            (fallbackMin > 0 ? Math.round(fallbackMin / arr.length) : 0);
          results.push({
            keyword: extractStopKeywordPure(mot, exp, category),
            justification: exp || mot || category,
            de,
            ate,
            durationMin: mins,
            noGoalAbatement: isStopNoGoalAbatement(it),
            rawText: `${mot} ${exp}`.trim(),
          });
        });
        return results;
      }
    } catch {
      // Fallback para texto puro
    }
  }

  results.push({
    keyword: extractStopKeywordPure(trimmed, '', category),
    justification: trimmed || `${category} não especificada`,
    de: '',
    ate: '',
    durationMin: fallbackMin,
    noGoalAbatement: false,
    rawText: trimmed,
  });
  return results;
}

function getRibbonNetM2(e: RibbonCuttingEntry): number {
  const direct = num(e.producedM2);
  if (direct > 0) return direct;
  if (Array.isArray(e.jumboItems) && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc, it) => acc + num(it.producedM2), 0);
  }
  return 0;
}

function getRibbonRejM2(e: RibbonCuttingEntry): number {
  const direct = num(e.rejectedM2);
  if (direct > 0) return direct;
  if (Array.isArray(e.jumboItems) && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc, it) => acc + num(it.rejectedM2), 0);
  }
  return 0;
}

function getRibbonRolls(e: RibbonCuttingEntry): number {
  const direct = num(e.rollsCount);
  if (direct > 0) return direct;
  if (Array.isArray(e.jumboItems) && e.jumboItems.length > 0) {
    return e.jumboItems.reduce((acc, it) => acc + num(it.rollsCount), 0);
  }
  return 0;
}

export function buildExcelSyncDatasets(input: ExcelSyncSourceInput): ExcelSyncDatasets {
  const scope = input.scope || 'all';
  const year = input.year;
  const month = input.month;
  const extrusionWasteLimit = num(input.extrusionWasteLimit) || 8.0;
  const extrusionWasteLimits = input.extrusionWasteLimits || {};
  const eremaDailyStd = num(input.eremaDailyStandardGoal) || DEFAULT_EREMA_STANDARD_GOAL;

  const matchDate = (dateStr?: string): boolean => {
    if (scope === 'all') return true;
    if (!dateStr) return false;
    const s = String(dateStr);
    if (scope === 'year' && year) return s.startsWith(`${year}-`);
    if (scope === 'month' && month) return s.startsWith(`${month}`);
    return true;
  };

  const prodFiltered = (input.productionData || [])
    .filter((e) => e && matchDate(e.date))
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

  const ribFiltered = (input.ribbonEntries || [])
    .filter((e) => e && matchDate(e.date))
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

  const extrusaoRows: Record<string, any>[] = [];
  const eremaRows: Record<string, any>[] = [];
  const recipeRows: Record<string, any>[] = [];
  const stopsRows: Record<string, any>[] = [];
  const inlineBonusRows: Record<string, any>[] = [];

  for (const e of prodFiltered) {
    const isErema = String(e.machine || '').toLowerCase().includes('erema');
    const net = num(e.netWeight);
    const gross = num(e.grossWeight);
    const tara = num(e.tara);
    const ecoA = num(e.ecoA);
    const ecoBP = num(e.ecoBP);
    const ecoBM = num(e.ecoBM);
    const borra = num(e.borraTotal);
    const refuse = ecoBP + ecoBM + borra;
    const lossPct = net + refuse > 0 ? round2((refuse / (net + refuse)) * 100) : 0;
    const mKey = String(e.date || '').slice(0, 7);
    const tol = num(e.lossTolerancePercent) || num(extrusionWasteLimits[mKey]) || extrusionWasteLimit || 8.0;

    const mMin = num(e.manutencaoMin);
    const pMin = num(e.processoMin);
    let oMin = num(e.outrosMin);
    let nwMin = 0;
    if (e.isNoWorkDay) {
      nwMin = oMin > 0 ? oMin : 720;
      oMin = 0;
    }

    const sectorLbl = isErema ? 'Reciclagem (Erema)' : 'Extrusão';

    // Paradas individuais
    if (e.isNoWorkDay) {
      stopsRows.push({
        ID_Lancamento: e.id,
        Setor: sectorLbl,
        Data: fmtDateBr(e.date),
        Data_ISO: e.date || '',
        Ano: String(e.date || '').slice(0, 4),
        Mes: mKey,
        Maquina: e.machine || '',
        Turno: e.shift || '',
        Operador: e.operator || '',
        Categoria: 'Sem Trabalho',
        Motivo_Palavra_Chave: extractStopKeywordPure(e.noWorkReason || '', '', 'Sem Trabalho'),
        Justificativa_Completa: e.noWorkReason || 'Dia sem trabalho / máquina parada',
        Horario_Inicio: '',
        Horario_Fim: '',
        Duracao_Min: nwMin,
        Duracao_Horas: round2(nwMin / 60),
        Isenta_Abatimento_Meta: 'Sim',
      });
    } else {
      parseStopItemsDetailed(e.manutencaoMotivo, mMin, 'Manutenção').forEach((sp) => {
        stopsRows.push({
          ID_Lancamento: e.id,
          Setor: sectorLbl,
          Data: fmtDateBr(e.date),
          Data_ISO: e.date || '',
          Ano: String(e.date || '').slice(0, 4),
          Mes: mKey,
          Maquina: e.machine || '',
          Turno: e.shift || '',
          Operador: e.operator || '',
          Categoria: 'Manutenção',
          Motivo_Palavra_Chave: sp.keyword,
          Justificativa_Completa: sp.justification,
          Horario_Inicio: sp.de,
          Horario_Fim: sp.ate,
          Duracao_Min: sp.durationMin,
          Duracao_Horas: round2(sp.durationMin / 60),
          Isenta_Abatimento_Meta: sp.noGoalAbatement ? 'Sim' : 'Não',
        });
      });
      parseStopItemsDetailed(e.processoMotivo, pMin, 'Processo').forEach((sp) => {
        stopsRows.push({
          ID_Lancamento: e.id,
          Setor: sectorLbl,
          Data: fmtDateBr(e.date),
          Data_ISO: e.date || '',
          Ano: String(e.date || '').slice(0, 4),
          Mes: mKey,
          Maquina: e.machine || '',
          Turno: e.shift || '',
          Operador: e.operator || '',
          Categoria: 'Processo',
          Motivo_Palavra_Chave: sp.keyword,
          Justificativa_Completa: sp.justification,
          Horario_Inicio: sp.de,
          Horario_Fim: sp.ate,
          Duracao_Min: sp.durationMin,
          Duracao_Horas: round2(sp.durationMin / 60),
          Isenta_Abatimento_Meta: sp.noGoalAbatement ? 'Sim' : 'Não',
        });
      });
      parseStopItemsDetailed(e.outrosMotivo, oMin, 'Outros').forEach((sp) => {
        stopsRows.push({
          ID_Lancamento: e.id,
          Setor: sectorLbl,
          Data: fmtDateBr(e.date),
          Data_ISO: e.date || '',
          Ano: String(e.date || '').slice(0, 4),
          Mes: mKey,
          Maquina: e.machine || '',
          Turno: e.shift || '',
          Operador: e.operator || '',
          Categoria: 'Outros',
          Motivo_Palavra_Chave: sp.keyword,
          Justificativa_Completa: sp.justification,
          Horario_Inicio: sp.de,
          Horario_Fim: sp.ate,
          Duracao_Min: sp.durationMin,
          Duracao_Horas: round2(sp.durationMin / 60),
          Isenta_Abatimento_Meta: sp.noGoalAbatement ? 'Sim' : 'Não',
        });
      });
    }

    // Ocorrência de Bônus inline no apontamento
    if (e.bonusOccurrence?.enabled) {
      inlineBonusRows.push({
        ID: `prod_${e.id}`,
        Origem: isErema ? 'Apontamento Erema' : 'Apontamento Extrusão',
        Data: fmtDateBr(e.date),
        Data_ISO: e.date || '',
        Ciclo: mKey,
        Operador: e.operator || '',
        Matricula: '',
        Setor: sectorLbl,
        Maquina: e.machine || '',
        Turno: e.shift || '',
        Infracao: e.bonusOccurrence.type || '',
        Tipo_Penalidade: 'deduction_percent',
        Percentual_Desconto:
          num(e.bonusOccurrence.penaltyRatePercent) ||
          getDefaultIncidentPenaltyPercent(e.bonusOccurrence.type, e.date),
        Valor_Desconto: 0,
        Justificado: 'Não',
        Motivo: e.bonusOccurrence.reason || e.bonusOccurrence.description || '',
        Documento: '',
        Registrado_Por: e.userId || '',
      });
    }

    if (isErema) {
      const qtyBags = round2(num(e.recycledBags) || (net > 0 ? net / 1100 : 0));
      eremaRows.push({
        ID: e.id,
        Data: fmtDateBr(e.date),
        Data_ISO: e.date || '',
        Ano: String(e.date || '').slice(0, 4),
        Mes: mKey,
        Maquina: e.machine || 'Erema',
        Turno: e.shift || '',
        Operador: e.isNoWorkDay ? '(SEM TRABALHO)' : e.operator || '',
        Peso_Liquido_Kg: net,
        Bag_1_Kg: num(e.eremaWeight1),
        Bag_2_Kg: num(e.eremaWeight2),
        Bag_3_Kg: num(e.eremaWeight3),
        Bag_4_Kg: num(e.eremaWeight4),
        Qtd_Bags: qtyBags,
        Meta_Base_Kg: num(e.eremaDailyGoal) || eremaDailyStd,
        Meta_Liquida_Kg: num(e.eremaNetTargetKg) || num(e.eremaDailyGoal) || eremaDailyStd,
        Abatimento_Parada_Kg: num(e.eremaDeductedStoppageKg),
        EcoBM_Kg: ecoBM,
        Borra_Kg: borra,
        Manutencao_Min: mMin,
        Processo_Min: pMin,
        Outros_Min: oMin,
        Sem_Trabalho_Min: nwMin,
        Total_Parado_Min: mMin + pMin + oMin + nwMin,
        Dia_Sem_Trabalho: e.isNoWorkDay ? 'Sim' : 'Não',
        Motivo_Sem_Trabalho: e.noWorkReason || '',
        Ocorrencia_Bonus: e.bonusOccurrence?.enabled ? 'Sim' : 'Não',
        Penalidade_Bonus_Pct: e.bonusOccurrence?.enabled ? num(e.bonusOccurrence.penaltyRatePercent) : 0,
        Motivo_Bonus: e.bonusOccurrence?.enabled ? e.bonusOccurrence.reason || '' : '',
        Atualizado_Em: e.updatedAt || '',
      });
    } else {
      // Receitas A/B/C/D com lotes
      if (Array.isArray(e.extruderRecipes)) {
        e.extruderRecipes.forEach((rec, rIdx) => {
          if (!Array.isArray(rec?.rows)) return;
          rec.rows.forEach((row) => {
            const hasAny =
              (row.extA && String(row.extA).trim()) ||
              (row.extB && String(row.extB).trim()) ||
              (row.extC && String(row.extC).trim()) ||
              (row.extD && String(row.extD).trim()) ||
              (row.lote && String(row.lote).trim());
            if (!hasAny) return;
            recipeRows.push({
              ID_Lancamento: e.id,
              Data: fmtDateBr(e.date),
              Data_ISO: e.date || '',
              Ano: String(e.date || '').slice(0, 4),
              Mes: mKey,
              Maquina: e.machine || '',
              Turno: e.shift || '',
              Operador: e.operator || '',
              Receita_Num: rIdx + 1,
              Receita_Nome: rec.label || `Receita ${rIdx + 1}`,
              Codigo_Tubete: rec.tubeteCode || '',
              Insumo: row.tipo === 'octeno' ? 'DOSADORES' : row.label || row.tipo || '',
              Ext_A_Pct: row.extA || '',
              Ext_B_Pct: row.extB || '',
              Ext_C_Pct: row.extC || '',
              Ext_D_Pct: row.extD || '',
              Lote: row.lote || '',
            });
          });
        });
      }

      const mainMat =
        Array.isArray(e.materials) && e.materials.length > 0
          ? e.materials.map((m) => `${m.materialType} (${num(m.volumes)})`).join(' | ')
          : e.materialType || '';

      extrusaoRows.push({
        ID: e.id,
        Data: fmtDateBr(e.date),
        Data_ISO: e.date || '',
        Ano: String(e.date || '').slice(0, 4),
        Mes: mKey,
        Maquina: e.machine || '',
        Turno: e.shift || '',
        Operador: e.isNoWorkDay ? '(SEM TRABALHO)' : e.operator || '',
        Peso_Bruto_Kg: gross,
        Tara_Kg: tara,
        Peso_Liquido_Kg: net,
        Volumes: num(e.volumes),
        Tubetes: num(e.tubetes),
        Tubetes_EcoB: num(e.tubetesEcoB),
        EcoA_Kg: ecoA,
        EcoBP_Kg: ecoBP,
        EcoBM_Kg: ecoBM,
        Borra_Kg: borra,
        Total_Refugo_Proc_Kg: refuse,
        Perda_Processo_Pct: lossPct,
        Tolerancia_Pct: tol,
        Velocidade_Kg_h: num(e.kgPerHour),
        Reciclado_Consumido_Kg: num(e.recycledUsed),
        Reciclado_Bags: round2(num(e.recycledBags)),
        Manutencao_Min: mMin,
        Processo_Min: pMin,
        Outros_Min: oMin,
        Sem_Trabalho_Min: nwMin,
        Total_Parado_Min: mMin + pMin + oMin + nwMin,
        Materiais: mainMat,
        Dia_Sem_Trabalho: e.isNoWorkDay ? 'Sim' : 'Não',
        Motivo_Sem_Trabalho: e.noWorkReason || '',
        Ocorrencia_Bonus: e.bonusOccurrence?.enabled ? 'Sim' : 'Não',
        Penalidade_Bonus_Pct: e.bonusOccurrence?.enabled ? num(e.bonusOccurrence.penaltyRatePercent) : 0,
        Motivo_Bonus: e.bonusOccurrence?.enabled ? e.bonusOccurrence.reason || '' : '',
        Atualizado_Em: e.updatedAt || '',
      });
    }
  }

  // Corte de Fita
  const ribRows = ribFiltered.map((e) => {
    const netM2 = getRibbonNetM2(e);
    const rejM2 = getRibbonRejM2(e);
    const rolls = getRibbonRolls(e);
    const yieldPct = netM2 + rejM2 > 0 ? round2((netM2 / (netM2 + rejM2)) * 100) : 100;
    const eff = getRibbonEffectiveCategoryStops(e);
    const shiftCfg = getRibbonShiftConfigForDate(e.date);
    const mKey = String(e.date || '').slice(0, 7);

    let nwMin = 0;
    let oMin = eff.outrosMin;
    if (e.isNoWorkDay) {
      nwMin = eff.totalDeductibleMin > 0 ? eff.totalDeductibleMin : shiftCfg.usefulMinutes;
      oMin = 0;
    }

    if (e.isNoWorkDay) {
      stopsRows.push({
        ID_Lancamento: e.id,
        Setor: 'Corte de Fita',
        Data: fmtDateBr(e.date),
        Data_ISO: e.date || '',
        Ano: String(e.date || '').slice(0, 4),
        Mes: mKey,
        Maquina: e.machine || '',
        Turno: e.shift || '',
        Operador: e.operator || '',
        Categoria: 'Sem Trabalho',
        Motivo_Palavra_Chave: extractStopKeywordPure(e.noWorkReason || '', '', 'Sem Trabalho'),
        Justificativa_Completa: e.noWorkReason || e.stoppedReason || 'Máquina Parada',
        Horario_Inicio: '',
        Horario_Fim: '',
        Duracao_Min: nwMin,
        Duracao_Horas: round2(nwMin / 60),
        Isenta_Abatimento_Meta: 'Sim',
      });
    } else {
      parseStopItemsDetailed(e.manutencaoMotivo, eff.manutMin, 'Manutenção').forEach((sp) => {
        const excluded = sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date);
        stopsRows.push({
          ID_Lancamento: e.id,
          Setor: 'Corte de Fita',
          Data: fmtDateBr(e.date),
          Data_ISO: e.date || '',
          Ano: String(e.date || '').slice(0, 4),
          Mes: mKey,
          Maquina: e.machine || '',
          Turno: e.shift || '',
          Operador: e.operator || '',
          Categoria: 'Manutenção',
          Motivo_Palavra_Chave: sp.keyword,
          Justificativa_Completa: sp.justification,
          Horario_Inicio: sp.de,
          Horario_Fim: sp.ate,
          Duracao_Min: sp.durationMin,
          Duracao_Horas: round2(sp.durationMin / 60),
          Isenta_Abatimento_Meta: excluded ? 'Sim' : 'Não',
        });
      });
      parseStopItemsDetailed(e.processoMotivo, eff.procMin, 'Processo').forEach((sp) => {
        const excluded = sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date);
        stopsRows.push({
          ID_Lancamento: e.id,
          Setor: 'Corte de Fita',
          Data: fmtDateBr(e.date),
          Data_ISO: e.date || '',
          Ano: String(e.date || '').slice(0, 4),
          Mes: mKey,
          Maquina: e.machine || '',
          Turno: e.shift || '',
          Operador: e.operator || '',
          Categoria: 'Processo',
          Motivo_Palavra_Chave: sp.keyword,
          Justificativa_Completa: sp.justification,
          Horario_Inicio: sp.de,
          Horario_Fim: sp.ate,
          Duracao_Min: sp.durationMin,
          Duracao_Horas: round2(sp.durationMin / 60),
          Isenta_Abatimento_Meta: excluded ? 'Sim' : 'Não',
        });
      });
      parseStopItemsDetailed(e.outrosMotivo || e.stoppedReason, oMin, 'Outros').forEach((sp) => {
        const excluded = sp.noGoalAbatement || isRibbonStopExcludedFromAbatement(sp.rawText || sp.keyword, e.date);
        stopsRows.push({
          ID_Lancamento: e.id,
          Setor: 'Corte de Fita',
          Data: fmtDateBr(e.date),
          Data_ISO: e.date || '',
          Ano: String(e.date || '').slice(0, 4),
          Mes: mKey,
          Maquina: e.machine || '',
          Turno: e.shift || '',
          Operador: e.operator || '',
          Categoria: 'Outros',
          Motivo_Palavra_Chave: sp.keyword,
          Justificativa_Completa: sp.justification,
          Horario_Inicio: sp.de,
          Horario_Fim: sp.ate,
          Duracao_Min: sp.durationMin,
          Duracao_Horas: round2(sp.durationMin / 60),
          Isenta_Abatimento_Meta: excluded ? 'Sim' : 'Não',
        });
      });
    }

    if (e.bonusOccurrence?.enabled) {
      inlineBonusRows.push({
        ID: `rib_${e.id}`,
        Origem: 'Apontamento Corte de Fita',
        Data: fmtDateBr(e.date),
        Data_ISO: e.date || '',
        Ciclo: mKey,
        Operador: e.operator || '',
        Matricula: '',
        Setor: 'Corte de Fita',
        Maquina: e.machine || '',
        Turno: e.shift || '',
        Infracao: e.bonusOccurrence.type || '',
        Tipo_Penalidade: 'deduction_percent',
        Percentual_Desconto:
          num(e.bonusOccurrence.penaltyRatePercent) ||
          getDefaultIncidentPenaltyPercent(e.bonusOccurrence.type, e.date),
        Valor_Desconto: 0,
        Justificado: 'Não',
        Motivo: e.bonusOccurrence.reason || e.bonusOccurrence.description || '',
        Documento: '',
        Registrado_Por: e.userId || '',
      });
    }

    const adjTarget = num(e.targetDailyM2);
    const nomTarget = num(e.nominalBaseTargetM2) || adjTarget;
    const achPct = adjTarget > 0 ? round2((netM2 / adjTarget) * 100) : 0;

    return {
      ID: e.id,
      Data: fmtDateBr(e.date),
      Data_ISO: e.date || '',
      Ano: String(e.date || '').slice(0, 4),
      Mes: mKey,
      Maquina: e.machine || '',
      Turno: e.shift || '',
      Escala_Jornada: shiftCfg.scheduleName,
      Operador: e.isNoWorkDay ? '(MÁQUINA PARADA)' : e.operator || '',
      Ordem_Producao: e.orderNumber || '',
      Tipo_Jumbo: e.jumboType || '',
      Jumbo_M2: num(e.jumboM2),
      Produzido_M2: netM2,
      Nao_Conforme_M2: rejM2,
      Rendimento_Pct: yieldPct,
      Rolos_Qtd: rolls,
      Lixo_Kg: num(e.wasteWeight),
      Meta_Nominal_M2: nomTarget,
      Meta_Ajustada_M2: adjTarget,
      Atingimento_Pct: achPct,
      Manutencao_Min: eff.manutMin,
      Processo_Min: eff.procMin,
      Outros_Min: oMin,
      Sem_Trabalho_Min: nwMin,
      Total_Parado_Min: eff.manutMin + eff.procMin + oMin + nwMin,
      Observacoes_Gerais: e.generalObservation || '',
      Ocorrencia_Bonus: e.hasBonusOccurrence || e.bonusOccurrence?.enabled ? 'Sim' : 'Não',
      Penalidade_Bonus_Pct: e.bonusOccurrence?.enabled ? num(e.bonusOccurrence.penaltyRatePercent) : 0,
      Motivo_Bonus: e.bonusOccurrence?.enabled ? e.bonusOccurrence.reason || '' : '',
      Atualizado_Em: e.updatedAt || '',
    };
  });

  // Pessoal & Colaboradores
  const pessoalRows = (input.employees || []).map((emp) => ({
    ID: emp.id || '',
    Matricula: emp.registration || '',
    Nome: emp.name || '',
    Cargo: emp.role || '',
    Setor: emp.sector || '',
    Maquina: emp.machine || '',
    Turno: emp.shift || '',
    Status: emp.status || '',
    Brigadista: emp.isBrigadista ? 'Sim' : 'Não',
    Substituindo: emp.substituteForName || '',
    Retorno_Previsto: fmtDateBr(emp.returnDate || emp.substituteReturnDate),
    Detalhes: emp.statusDetails || '',
  }));

  const collabRows = (input.collaborators || []).map((c) => ({
    Matricula: c.registration || '',
    Nome: c.name || '',
    Cargo: c.role || '',
    Contato: c.contact || '',
    Nascimento: fmtDateBr(c.birthDate),
    Brigadista: c.isBrigadista ? 'Sim' : 'Não',
    Silenciado: c.isSilenced ? 'Sim' : 'Não',
    Motivo_Silenciamento: c.silenceReason || '',
  }));

  // Férias
  const vacRows = (input.vacations || [])
    .filter((v) => {
      if (!v) return false;
      if (scope === 'year' && year) return String(v.year) === year || String(v.startDate || '').startsWith(`${year}-`);
      if (scope === 'month' && month) {
        const ym = `${v.year}-${String(v.month || '').padStart(2, '0')}`;
        return ym === month || String(v.startDate || '').startsWith(month);
      }
      return true;
    })
    .map((v) => ({
      ID: v.id || '',
      Matricula: v.registration || '',
      Colaborador: v.employeeName || '',
      Setor: v.sector || '',
      Cargo: v.role || '',
      Maquina: v.machine || '',
      Turno: v.shift || '',
      Ano: num(v.year),
      Mes: num(v.month),
      Dias: num(v.durationDays),
      Inicio: fmtDateBr(v.startDate),
      Inicio_ISO: v.startDate || '',
      Fim: fmtDateBr(v.endDate),
      Fim_ISO: v.endDate || '',
    }));

  // Bônus consolidado (kv_bonus_incidents + operator_penalties + apontamentos)
  const bonusRows: Record<string, any>[] = [];

  (input.bonusIncidents || [])
    .filter((inc) => inc && matchDate(inc.date || inc.cyclePeriod))
    .forEach((inc) => {
      const pct =
        inc.penaltyRatePercent !== undefined && inc.penaltyRatePercent !== null
          ? num(inc.penaltyRatePercent)
          : getDefaultIncidentPenaltyPercent(inc.type, inc.date || inc.cyclePeriod);
      bonusRows.push({
        ID: inc.id || '',
        Origem: 'Gestão de Bônus',
        Data: fmtDateBr(inc.date),
        Data_ISO: inc.date || '',
        Ciclo: inc.cyclePeriod || String(inc.date || '').slice(0, 7),
        Operador: inc.employeeName || '',
        Matricula: inc.registration || '',
        Setor: inc.sector || '',
        Maquina: inc.targetMachine || inc.machine || '',
        Turno: inc.targetShift || inc.shift || '',
        Infracao: inc.type || '',
        Tipo_Penalidade: pct >= 100 ? 'disqualify' : 'deduction_percent',
        Percentual_Desconto: pct,
        Valor_Desconto: 0,
        Justificado: inc.isJustified ? 'Sim' : 'Não',
        Motivo: inc.description || '',
        Documento: inc.documentNumber || '',
        Registrado_Por: inc.registeredBy || '',
      });
    });

  (input.operatorPenalties || [])
    .filter((p) => p && matchDate(p.date))
    .forEach((p) => {
      bonusRows.push({
        ID: p.id || '',
        Origem: 'Penalidade Operador',
        Data: fmtDateBr(p.date),
        Data_ISO: p.date || '',
        Ciclo: String(p.date || '').slice(0, 7),
        Operador: p.operator || '',
        Matricula: '',
        Setor: '',
        Maquina: '',
        Turno: '',
        Infracao: p.infractionType || '',
        Tipo_Penalidade: p.penaltyType || '',
        Percentual_Desconto:
          p.penaltyType === 'disqualify'
            ? 100
            : p.penaltyType === 'deduction_percent'
              ? num(p.deductionValue)
              : 0,
        Valor_Desconto: num(p.deductionValue),
        Justificado: 'Não',
        Motivo: p.reason || '',
        Documento: '',
        Registrado_Por: p.registeredBy || '',
      });
    });

  inlineBonusRows.forEach((r) => bonusRows.push(r));
  bonusRows.sort((a, b) => String(b.Data_ISO || '').localeCompare(String(a.Data_ISO || '')));

  // Manutenção
  const maintRows = (input.maintenanceIssues || [])
    .filter((m) => m && matchDate(m.createdAt))
    .map((m) => ({
      ID: m.id || '',
      Data_Abertura: fmtDateBr(m.createdAt),
      Data_ISO: String(m.createdAt || '').slice(0, 10),
      Setor: m.sector || '',
      Maquina: m.machine || '',
      Prioridade: m.priority || '',
      Status: m.status || '',
      Causa: m.cause || '',
      Solucao: m.solution || '',
      Reportado_Por: m.reporter || '',
      Resolvido_Em: fmtDateBr(m.resolvedAt),
    }));

  // Qualidade
  const qualRows = (input.qualityOccurrences || [])
    .filter((q) => q && matchDate(q.data))
    .map((q) => ({
      ID: q.id || '',
      Data: fmtDateBr(q.data),
      Data_ISO: q.data || '',
      Mes: q.mesNome || q.mesNumero || '',
      Ano: q.ano || String(q.data || '').slice(0, 4),
      Solicitante: q.solicitante || '',
      Ordem_Producao: q.ordemProducao || '',
      Produto: q.descricaoProduto || '',
      Codigo_Ocorrencia: q.ocorrenciaCodigo || '',
      Descricao_Ocorrencia: q.descricaoOcorrencia || '',
      Resumo: q.resumoOcorrencia || '',
      Qtde_Jumbos: q.qtdeJumbos || '',
      Pallet: q.numeroPallet || '',
      Fornecedor: q.fornecedor || '',
      Maquina: q.maquinaConvertida || q.numeroMaquina || '',
      Analise_Qualidade: q.analiseQualidade || '',
      Causa_Raiz: q.causaRaiz || '',
      Acao_Corretiva: q.acaoCorretivaPreventiva || '',
      Status: q.status || '',
      Responsavel: q.responsavelResposta || '',
      Prazo_Resposta: fmtDateBr(q.prazoResposta),
      Data_Resposta: fmtDateBr(q.dataResposta),
    }));

  // Metas Mensais
  const allMonthKeys = new Set<string>();
  Object.keys(input.goals || {}).forEach((k) => /^\d{4}-\d{2}$/.test(k) && allMonthKeys.add(k));
  Object.keys(input.eremaGoals || {}).forEach((k) => /^\d{4}-\d{2}$/.test(k) && allMonthKeys.add(k));
  Object.keys(input.ribbonGoals || {}).forEach((k) => /^\d{4}-\d{2}$/.test(k) && allMonthKeys.add(k));
  prodFiltered.forEach((e) => e.date && allMonthKeys.add(String(e.date).slice(0, 7)));
  ribFiltered.forEach((e) => e.date && allMonthKeys.add(String(e.date).slice(0, 7)));

  const metasRows = Array.from(allMonthKeys)
    .filter((mk) =>
      scope === 'year' && year ? mk.startsWith(`${year}-`) : scope === 'month' && month ? mk === month : true
    )
    .sort()
    .map((mk) => ({
      Mes_Ref: mk,
      Meta_Extrusao_Kg: num(input.goals?.[mk]) || DEFAULT_EXTRUSION_MONTHLY_GOAL_KG,
      Tolerancia_Perda_Pct: num(extrusionWasteLimits[mk]) || extrusionWasteLimit || 8.0,
      Meta_Erema_Kg: num(input.eremaGoals?.[mk]) || eremaDailyStd * 26 * 2,
      Meta_Fita_Total_M2: getRibbonTotalGoal(input.ribbonGoals, mk),
      Meta_Ghezzi_M2: getRibbonMachineGoal(input.ribbonGoals, mk, 'ghezzi'),
      Meta_Lintech_M2: getRibbonMachineGoal(input.ribbonGoals, mk, 'lintech'),
      Meta_Wultec_M2: getRibbonMachineGoal(input.ribbonGoals, mk, 'wultec'),
    }));

  // Estoque Eco B
  const stockRows: Record<string, any>[] = [];
  (input.stockEntries || [])
    .filter((st) => st && matchDate(st.date))
    .forEach((st) => {
      if (Array.isArray(st.items) && st.items.length > 0) {
        st.items.forEach((it) => {
          stockRows.push({
            Data: fmtDateBr(st.date),
            Data_ISO: st.date || '',
            Codigo_Item: it.code || '',
            Descricao_Item: it.name || '',
            Local: it.location || '',
            Quantidade_Kg: num(it.quantity),
            Total_Dia_Kg: num(st.totalWeight),
          });
        });
      }
    });

  const tables: Record<ExcelSyncTableKey, Record<string, any>[]> = {
    extrusao: extrusaoRows,
    erema: eremaRows,
    receitas: recipeRows,
    paradas: stopsRows,
    corte_fita: ribRows,
    pessoal: pessoalRows,
    colaboradores: collabRows,
    ferias: vacRows,
    bonus: bonusRows,
    manutencao: maintRows,
    qualidade: qualRows,
    metas: metasRows,
    estoque: stockRows,
  };

  const counts = EXCEL_SYNC_TABLE_KEYS.reduce((acc, key) => {
    acc[key] = tables[key].length;
    return acc;
  }, {} as Record<ExcelSyncTableKey, number>);

  const totalRows = EXCEL_SYNC_TABLE_KEYS.reduce((sum, key) => sum + counts[key], 0);
  const scopeLabel =
    scope === 'month' && month
      ? `Mês ${month}`
      : scope === 'year' && year
        ? `Ano ${year}`
        : 'Base Histórica Completa';

  return {
    generatedAt: new Date().toISOString(),
    scopeLabel,
    tables,
    counts,
    totalRows,
  };
}

function appendStructuredSheet(
  wb: XLSX.WorkBook,
  sheetName: string,
  rows: Record<string, any>[],
  headers: string[]
) {
  const data =
    rows.length > 0
      ? rows
      : [
          headers.reduce<Record<string, any>>((acc, h) => {
            acc[h] = '';
            return acc;
          }, {}),
        ];

  const ws = XLSX.utils.json_to_sheet(data, { header: headers });
  ws['!cols'] = headers.map((key) => {
    let maxLen = key.length + 2;
    for (let i = 0; i < Math.min(data.length, 150); i++) {
      const val = data[i][key];
      const str = val === null || val === undefined ? '' : String(val);
      if (str.length + 2 > maxLen) maxLen = str.length + 2;
    }
    return { wch: Math.min(46, Math.max(11, maxLen)) };
  });

  if (headers.length > 0) {
    const endCol = XLSX.utils.encode_col(headers.length - 1);
    const endRow = data.length + 1;
    ws['!autofilter'] = { ref: `A1:${endCol}${endRow}` };
  }

  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
}

export function buildExcelWorkbook(datasets: ExcelSyncDatasets): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  const todayIso = datasets.generatedAt.slice(0, 10);

  const totalCastNetKg = datasets.tables.extrusao.reduce((a, b) => a + num(b.Peso_Liquido_Kg), 0);
  const totalRefuseKg = datasets.tables.extrusao.reduce((a, b) => a + num(b.Total_Refugo_Proc_Kg), 0);
  const totalEremaNetKg = datasets.tables.erema.reduce((a, b) => a + num(b.Peso_Liquido_Kg), 0);
  const totalRibNetM2 = datasets.tables.corte_fita.reduce((a, b) => a + num(b.Produzido_M2), 0);
  const totalStopsHrs = datasets.tables.paradas.reduce((a, b) => a + num(b.Duracao_Horas), 0);

  const summarySheetData = [
    ['MANUPACKAGING — GESTÃO DE PRODUÇÃO | BASE OFICIAL SINCRONIZADA EXCEL'],
    ['Gerado em:', fmtDateBr(todayIso), 'Período:', datasets.scopeLabel],
    [],
    ['BASE / INDICADOR', 'QUANTIDADE', 'ABA / DETALHE'],
    ['Extrusão (Cast 1 + Cast 2)', datasets.counts.extrusao, `${Math.round(totalCastNetKg)} Kg líq. | ${Math.round(totalRefuseKg)} Kg refugo (aba 01_Extrusao)`],
    ['Reciclagem Erema', datasets.counts.erema, `${Math.round(totalEremaNetKg)} Kg produzidos (aba 02_Erema)`],
    ['Receitas com Lotes', datasets.counts.receitas, 'linhas na aba 03_Receitas_Lotes'],
    ['Paradas Detalhadas', datasets.counts.paradas, `${round2(totalStopsHrs)} horas totais (aba 04_Paradas)`],
    ['Corte de Fita', datasets.counts.corte_fita, `${Math.round(totalRibNetM2)} m² líquidos (aba 05_Corte_Fita)`],
    ['Pessoal (Alocações)', datasets.counts.pessoal, 'registros na aba 06_Pessoal'],
    ['Colaboradores (Cadastro)', datasets.counts.colaboradores, 'registros na aba 07_Colaboradores'],
    ['Férias', datasets.counts.ferias, 'registros na aba 08_Ferias'],
    ['Bônus (Ocorrências/Penalidades)', datasets.counts.bonus, 'registros na aba 09_Bonus'],
    ['Manutenção', datasets.counts.manutencao, 'registros na aba 10_Manutencao'],
    ['Qualidade', datasets.counts.qualidade, 'registros na aba 11_Qualidade'],
    ['Metas Mensais', datasets.counts.metas, 'registros na aba 12_Metas'],
    ['Estoque Eco B', datasets.counts.estoque, 'registros na aba 13_Estoque_EcoB'],
    [],
    ['SINCRONIZAÇÃO AUTOMÁTICA NO EXCEL (POWER QUERY — SEM BAIXAR TODO DIA)'],
    ['1.', 'No Excel, acesse: Dados -> Obter Dados -> Da Web.'],
    ['2.', 'Escolha o modo Avançado, cole a URL /api/excel-sync/workbook.xlsx e adicione o cabeçalho HTTP X-Excel-Token com sua chave de acesso.'],
    ['3.', 'No Navegador do Power Query, marque as abas desejadas (01_Extrusao, 02_Erema, 03_Receitas_Lotes, etc.) e clique em Carregar.'],
    ['4.', 'Sempre que um novo lançamento for salvo no sistema, clique em Dados -> Atualizar Tudo no Excel para receber os dados em tempo real.'],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 18 }, { wch: 76 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, '00_Resumo_Executivo');

  for (const key of EXCEL_SYNC_TABLE_KEYS) {
    const meta = EXCEL_SYNC_TABLE_METADATA[key];
    appendStructuredSheet(wb, meta.sheetName, datasets.tables[key], meta.headers);
  }

  return wb;
}

export function buildExcelWorkbookUint8Array(datasets: ExcelSyncDatasets): Uint8Array {
  const wb = buildExcelWorkbook(datasets);
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Uint8Array(out);
}

/**
 * Converte linhas tabulares para CSV UTF-8 (delimitado por `;` para Excel PT-BR)
 * com neutralização contra injeção de fórmulas em planilhas.
 */
export function rowsToExcelSafeCsv(rows: Record<string, any>[], headers: string[]): string {
  const escapeCell = (raw: any): string => {
    if (raw === null || raw === undefined) return '';
    let str = String(raw);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[;"\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [headers.map(escapeCell).join(';')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row[h])).join(';'));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}
