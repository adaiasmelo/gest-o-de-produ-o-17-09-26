/**
 * Utilitários e regras para Gestão de Metas e Bônus de Produção
 * 
 * Regras Estritas:
 * 1. Perdas de Matéria-Prima (Extrusão):
 *    - ECOBM (Eco B de Manutenção) é perda de manutenção: NÃO desconta do refugo do operador e abate 100% da Meta Líquida Mínima.
 *    - Apenas perdas de produção (Eco A > 8%, Eco BP marcado e Borra Total) contam para a tolerância de refugo.
 * 
 * 2. Paradas de Máquina (Extrusão Cast - a partir de 01/11/2026):
 *    - Paradas de INTERVALO / DESCANSO / REFEIÇÃO (Almoço, Janta, etc.) já estão contabilizadas na meta
 *      e NÃO abatem a meta em nenhuma máquina ou setor.
 *    - TODAS as demais paradas não-limpeza (manutenção, queda de energia, aquecimento de água, raio, processo, outros)
 *      descontam 100% do tempo produtivo (12h) para recalcular a meta justa de produção do operador.
 *    - A ÚNICA parada que penaliza a meta e gera desconto no bônus é a LIMPEZA DE MÁQUINA / MATRIZ que ultrapassar 30 minutos:
 *      • Até 30 min por parada individual de limpeza: abate normalmente do tempo de produção (12h).
 *      • Passou de 30 min na limpeza: o tempo excedente NÃO abate da meta e gera DESCONTO NO BÔNUS.
 *
 * 3. Paradas de Máquina (Corte de Fita e Erema - a partir de 01/11/2026):
 *    - A regra dos 30 min de limpeza NÃO se aplica a Corte de Fita nem à Erema.
 *    - Paradas de INTERVALO / DESCANSO / REFEIÇÃO (Almoço, Janta, etc.) NÃO abatem a meta em nenhum setor.
 *    - Na Erema: TODAS as demais paradas registradas (Manutenção, Processo e Outros) descontam 100% da jornada de 12h.
 *    - No Corte de Fita: paradas de TROCA DE JUMBO e INTERVALO / DESCANSO / REFEIÇÃO já estão embutidas na meta
 *      diária padrão de 8,8h (528 min), portanto NÃO abatem a meta e contabilizam como máquina rodando.
 *      As demais paradas (Manutenção, Processo e Outros) descontam 100% do tempo produtivo de 8,8h.
 */

import {
  calculateProportionalRibbonGoals,
  getEremaStandardGoal,
  getRibbonShiftConfigForDate,
  DEFAULT_EREMA_STANDARD_GOAL,
} from './ribbonStandardGoals';

export const BONUS_RULES_EFFECTIVE_DATE = '2026-11-01';
export const BONUS_RULES_EFFECTIVE_MONTH = '2026-11';

/**
 * Retorna true quando o ciclo ('YYYY-MM') ou data ('YYYY-MM-DD') está na vigência
 * oficial das novas regras (a partir de 01/11/2026).
 */
export const isNewBonusRulesCycle = (cyclePeriod?: string): boolean => {
  if (!cyclePeriod || !/^\d{4}-\d{2}/.test(cyclePeriod)) return true;
  return cyclePeriod.substring(0, 7) >= BONUS_RULES_EFFECTIVE_MONTH;
};

export const isNewBonusRulesDate = (dateStr?: string, fallbackCycle?: string): boolean => {
  if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    return dateStr.substring(0, 10) >= BONUS_RULES_EFFECTIVE_DATE;
  }
  if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) {
    return dateStr.substring(0, 7) >= BONUS_RULES_EFFECTIVE_MONTH;
  }
  if (fallbackCycle) {
    return isNewBonusRulesCycle(fallbackCycle);
  }
  return true;
};

/**
 * Matriz Oficial dos 8 Critérios de Avaliação e Pesos Máximos (Soma = 100%)
 * Vigência: a partir de 01/11/2026 (Ciclo Novembro/2026 em diante)
 */
export type BonusCriterionKey =
  | 'rh'
  | 'ecoA'
  | 'ecoB'
  | 'paradas'
  | 'seguranca'
  | 'qualidade'
  | 'erroOperacional'
  | 'mauPreenchimento';

export interface BonusCriterionDefinition {
  key: BonusCriterionKey;
  label: string;
  shortLabel: string;
  maxWeightPercent: number;
  ruleSummary: string;
}

export const BONUS_CRITERIA_WEIGHTS: Record<BonusCriterionKey, number> = {
  rh: 10,
  ecoA: 10,
  ecoB: 10,
  paradas: 20,
  seguranca: 10,
  qualidade: 20,
  erroOperacional: 10,
  mauPreenchimento: 10,
};

export const BONUS_CRITERIA_DEFINITIONS: BonusCriterionDefinition[] = [
  {
    key: 'rh',
    label: 'RH',
    shortLabel: 'RH',
    maxWeightPercent: 10,
    ruleSummary: 'Atendimento aos processos administrativos e documentação (teto de 10%).',
  },
  {
    key: 'ecoA',
    label: 'Refugo Eco A',
    shortLabel: 'Eco A',
    maxWeightPercent: 10,
    ruleSummary: 'Isento até 8%. Entre 8% e 10% desconta proporcionalmente (0,5% por décimo); a partir de 10% trava no teto de 10%.',
  },
  {
    key: 'ecoB',
    label: 'Refugo Eco B',
    shortLabel: 'Eco B',
    maxWeightPercent: 10,
    ruleSummary: 'Eco BP + Borra (Eco BM isento). Isento até 8%; entre 8% e 10% desconta proporcionalmente; trava no teto de 10%.',
  },
  {
    key: 'paradas',
    label: 'Paradas de Máquina',
    shortLabel: 'Paradas',
    maxWeightPercent: 20,
    ruleSummary: 'Limpeza acima de 30 min: 0,5% por minuto excedente até o teto máximo de 20%.',
  },
  {
    key: 'seguranca',
    label: 'Segurança',
    shortLabel: 'Segurança',
    maxWeightPercent: 10,
    ruleSummary: 'Infrações de segurança e uso obrigatório de EPIs (1ª ocorrência até o teto de 10%; falta grave = 100%).',
  },
  {
    key: 'qualidade',
    label: 'Qualidade',
    shortLabel: 'Qualidade',
    maxWeightPercent: 20,
    ruleSummary: 'Não conformidades técnicas, reclamações internas, matéria-prima molhada e retrabalho (teto de 20%).',
  },
  {
    key: 'erroOperacional',
    label: 'Erro operacional',
    shortLabel: 'Erro Op.',
    maxWeightPercent: 10,
    ruleSummary: 'Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação.',
  },
  {
    key: 'mauPreenchimento',
    label: 'Mau Preenchimento',
    shortLabel: 'Apontamento',
    maxWeightPercent: 10,
    ruleSummary: 'Erros, omissões ou rasuras no apontamento diário de produção (teto de 10%).',
  },
];

/**
 * Calcula o percentual de desconto no bônus para Refugo Eco A ou Refugo Eco B:
 * - Até `exemptLimit` (padrão 8,0%): 0% de desconto (100% isento).
 * - Entre `exemptLimit` (8,0%) e `upperCapWastePct` (10,0%): escala linear proporcional
 *   até atingir `maxBonusPenaltyPct` (10,0% de desconto no bônus = 0,5% por décimo de refugo excedente).
 * - Acima de `upperCapWastePct` (10,0%): trava estritamente no teto de 10,0%.
 */
export const calculateProportionalWastePenalty = (
  wastePct: number,
  exemptLimit = 8.0,
  upperCapWastePct = exemptLimit + 2.0,
  maxBonusPenaltyPct = 10.0
): number => {
  const pct = Math.max(0, Number(wastePct) || 0);
  if (pct <= exemptLimit) return 0;
  const span = Math.max(0.1, upperCapWastePct - exemptLimit);
  const excessWithinWindow = Math.min(span, pct - exemptLimit);
  const penaltyPct = (excessWithinWindow / span) * maxBonusPenaltyPct;
  return Number(Math.min(maxBonusPenaltyPct, Math.max(0, penaltyPct)).toFixed(2));
};

/**
 * Calcula o desconto proporcional de Paradas de Máquina por excesso de limpeza (> 30 min):
 * - Até 30 min por parada: 0 min excedentes = 0%.
 * - A partir de 31 min: 0,5% de desconto por minuto excedente (1 min = 0,5%, 2 min = 1,0%, ..., 40 min+ = 20%),
 *   travando estritamente no teto máximo de 20%.
 */
export const calculateCleaningExcessPenaltyPct = (excessMinutes: number): number => {
  const exc = Math.max(0, Number(excessMinutes) || 0);
  if (exc <= 0) return 0;
  return Number(Math.min(20, exc * 0.5).toFixed(2));
};

/**
 * Retorna o percentual padrão de desconto conforme a vigência da regra:
 * - A partir de 01/11/2026: Matriz dos 8 Critérios (100%).
 * - Anterior a 01/11/2026: Regra histórica anterior a novembro/2026.
 */
export const getDefaultIncidentPenaltyPercent = (type?: string, dateOrCycle?: string): number => {
  const isNewRule = isNewBonusRulesDate(dateOrCycle);

  if (isNewRule) {
    if (type === 'meta_maquina_nao_atingida') return 30;
    if (
      type === 'parada_limpeza_nao_realizada' ||
      type === 'limpeza_excessiva' ||
      type === 'reclamacao_interna' ||
      type === 'materia_prima_molhada'
    ) return 20;
    if (type === 'partida_demorada') return 15;
    if (
      type === 'saida_mais_cedo' ||
      type === 'saida_nao_comunicada' ||
      type === 'devolucao_externa' ||
      type === 'fumar_trabalho' ||
      type === 'nao_uso_epi' ||
      type === 'mau_preenchimento'
    ) return 10;
    if (type === 'atraso_justificado') return 5;
    if (type === 'atraso_10min' || type === 'hora_extra_nao_autorizada') return 1;
    // Eliminatórios (-100%): falta, atestado, atraso_injustificado, advertencia_escrita, informacao_falsa, uso_celular (falta grave + advertência), etc.
    return 100;
  }

  // Regra histórica anterior a 01/11/2026
  if (type === 'parada_limpeza_nao_realizada') return 50;
  if (type === 'saida_nao_comunicada') return 35;
  if (type === 'meta_maquina_nao_atingida') return 30;
  if (
    type === 'atraso_injustificado' ||
    type === 'uso_celular' ||
    type === 'fumar_trabalho' ||
    type === 'nao_uso_epi' ||
    type === 'devolucao_externa' ||
    type === 'reclamacao_interna' ||
    type === 'materia_prima_molhada' ||
    type === 'limpeza_excessiva'
  ) return 20;
  if (type === 'partida_demorada') return 15;
  if (type === 'saida_mais_cedo' || type === 'mau_preenchimento') return 10;
  if (type === 'atraso_justificado') return 5;
  if (type === 'atraso_10min' || type === 'hora_extra_nao_autorizada') return 1;
  return 100;
};

export type BonusIncidentClassification =
  | { kind: 'disqualifying' }
  | { kind: 'criterion'; criterion: BonusCriterionKey }
  | { kind: 'other' };

/**
 * Classifica um tipo de ocorrência na matriz oficial de 8 critérios (total 100%)
 * ou nas infrações eliminatórias (perda de 100% do bônus).
 */
export const classifyBonusIncident = (
  type?: string,
  dateOrCycle?: string
): BonusIncidentClassification => {
  const isNewRule = isNewBonusRulesDate(dateOrCycle);

  switch (type) {
    // Eliminatórios (-100% do bônus — Aviso Vermelho Oficial)
    case 'atestado':
    case 'falta_injustificada':
    case 'falta_justificada':
    case 'advertencia_escrita':
    case 'informacao_falsa':
    case 'uso_celular_reincidente':
    case 'fumar_reincidente':
    case 'nao_uso_epi_reincidente':
      return { kind: 'disqualifying' };

    case 'atraso_injustificado':
      return isNewRule ? { kind: 'disqualifying' } : { kind: 'other' };

    // Uso de celular durante horário de trabalho: falta grave (-100% + advertência) na regra vigente
    case 'uso_celular':
      return isNewRule ? { kind: 'disqualifying' } : { kind: 'criterion', criterion: 'erroOperacional' };

    // 1. RH (Teto 10%)
    case 'atraso_justificado':
    case 'atraso_10min':
    case 'hora_extra_nao_autorizada':
    case 'saida_mais_cedo':
    case 'saida_nao_comunicada':
      return { kind: 'criterion', criterion: 'rh' };

    // 4. Paradas de Máquina (Teto 20%)
    case 'limpeza_excessiva':
    case 'parada_limpeza_nao_realizada':
    case 'partida_demorada':
      return { kind: 'criterion', criterion: 'paradas' };

    // 5. Segurança (Teto 10%)
    case 'nao_uso_epi':
    case 'fumar_trabalho':
      return { kind: 'criterion', criterion: 'seguranca' };

    // 6. Qualidade (Teto 20%)
    case 'reclamacao_interna':
    case 'materia_prima_molhada':
      return { kind: 'criterion', criterion: 'qualidade' };

    // 7. Erro Operacional (Teto 10%)
    case 'devolucao_externa':
      return { kind: 'criterion', criterion: 'erroOperacional' };

    // 8. Mau Preenchimento (Teto 10%)
    case 'mau_preenchimento':
      return { kind: 'criterion', criterion: 'mauPreenchimento' };

    default:
      return { kind: 'other' };
  }
};

export interface ParsedStop {
  id: string;
  motivo: string;
  rawCombinedText?: string;
  durationMinutes: number;
  de?: string;
  ate?: string;
  isAvulso?: boolean;
  noGoalAbatement?: boolean;
}

export const getDiffMinutesBetweenTimes = (startTimeStr: string, endTimeStr: string): number => {
  if (!startTimeStr || !endTimeStr) return 0;
  const [hStart, mStart] = startTimeStr.split(':').map(Number);
  const [hEnd, mEnd] = endTimeStr.split(':').map(Number);
  if (isNaN(hStart) || isNaN(mStart) || isNaN(hEnd) || isNaN(mEnd)) return 0;

  let startMin = hStart * 60 + mStart;
  let endMin = hEnd * 60 + mEnd;

  if (endMin < startMin) {
    endMin += 24 * 60;
  }
  return endMin - startMin;
};

/**
 * Identifica se a descrição da parada se refere à limpeza de máquina ou matriz.
 */
export const isCleaningStoppageReason = (text?: string): boolean => {
  if (!text) return false;
  const norm = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return (
    norm.includes('limpeza') ||
    norm.includes('limpar') ||
    norm.includes('matriz') ||
    norm.includes('cabecote') ||
    norm.includes('rosca') ||
    norm.includes('rolo') ||
    norm.includes('tela') ||
    norm.includes('bico')
  );
};

/**
 * Identifica se a parada se refere a INTERVALO / DESCANSO / REFEIÇÃO (Almoço, Janta, Lanche, Café).
 * Esses períodos já estão contabilizados na jornada padrão e NÃO descontam da meta em nenhuma máquina ou setor.
 */
export const isBreakOrMealStoppage = (text?: string): boolean => {
  if (!text) return false;
  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return false;

  return (
    norm.includes('intervalo') ||
    norm.includes('descanso') ||
    norm.includes('refeicao') ||
    norm.includes('almoco') ||
    norm.includes('janta') ||
    norm.includes('jantar') ||
    norm.includes('lanche') ||
    norm.includes('intrajornada') ||
    norm.includes('pausa regulamentar') ||
    norm.includes('pausa para descanso') ||
    norm.includes('pausa de descanso') ||
    norm.includes('pausa para refeicao') ||
    norm.includes('pausa de refeicao') ||
    norm.includes('pausa para cafe') ||
    norm.includes('pausa cafe') ||
    /\bcafe\b/.test(norm) ||
    /\bcafezinho\b/.test(norm)
  );
};

/**
 * Identifica se uma parada no setor de Corte de Fita se refere a TROCA DE JUMBO
 * ou INTERVALO / DESCANSO / REFEIÇÃO — eventos já embutidos no cálculo da meta diária
 * padrão (8,8h + setups previstos) e que, portanto, NÃO abatem a meta (contam como máquina rodando)
 * a partir de 01/11/2026.
 */
export const isRibbonIncludedInGoalStoppage = (text?: string): boolean => {
  if (!text) return false;
  if (isBreakOrMealStoppage(text)) return true;

  const norm = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return false;

  // 2. Troca / Setup / Abastecimento de Jumbo (já previsto na meta técnica de m² da máquina)
  const isJumboChange =
    norm.includes('troca de jumbo') ||
    norm.includes('troca do jumbo') ||
    norm.includes('troca jumbo') ||
    norm.includes('trocar jumbo') ||
    norm.includes('trocando jumbo') ||
    norm.includes('substituicao de jumbo') ||
    norm.includes('substituicao do jumbo') ||
    norm.includes('substituir jumbo') ||
    norm.includes('abastecimento de jumbo') ||
    norm.includes('abastecendo jumbo') ||
    norm.includes('carregamento de jumbo') ||
    norm.includes('carregando jumbo') ||
    norm.includes('colocacao de jumbo') ||
    norm.includes('passagem de jumbo') ||
    norm.includes('setup de jumbo') ||
    norm.includes('setup jumbo') ||
    norm.includes('troca de bobina mae') ||
    norm.includes('troca bobina mae') ||
    norm.includes('abastecimento de bobina mae') ||
    /^jumbos?$/.test(norm) ||
    (norm.includes('jumbo') &&
      (norm.includes('troca') ||
        norm.includes('setup') ||
        norm.includes('carreg') ||
        norm.includes('abastec') ||
        norm.includes('substit') ||
        norm.includes('coloc') ||
        norm.includes('repor') ||
        norm.includes('reposicao') ||
        norm.includes('virada')));

  return isJumboChange;
};

const getRawStopDurationMinutes = (item: any): number => {
  if (!item) return 0;
  const manual = Number(item.durationMinutes ?? item.minutos ?? item.minutes ?? 0);
  if (
    (item.de === '07:30' && item.ate === '16:54' && manual === 504) ||
    (item.de === '07:30' && item.ate === '17:18' && manual === 528)
  ) {
    return manual;
  }
  if (item.isAvulso || (!item.de && !item.ate)) {
    return isNaN(manual) ? 0 : Math.max(0, manual);
  }
  if (item.de && item.ate) {
    const diff = getDiffMinutesBetweenTimes(item.de, item.ate);
    if (diff > 0) return diff;
  }
  return isNaN(manual) ? 0 : Math.max(0, manual);
};

const getRawStopCombinedText = (item: any): string => {
  if (!item) return '';
  return [
    item.explicacao,
    item.justification,
    item.observacao,
    item.observacoes,
    item.descricao,
    item.motivo,
    item.keyword,
    item.defect,
    item.component,
    item.category,
  ]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .trim();
};

export const isStopNoGoalAbatement = (item: any): boolean => {
  return Boolean(item?.noGoalAbatement || item?.excludeFromGoalAbatement);
};

export interface RibbonStopBreakdownResult {
  totalStopsMin: number;
  deductibleStopsMin: number;
  includedInGoalStopsMin: number;
  noAbatementFaultStopsMin: number;
}

/**
 * Calcula separadamente os minutos de paradas que abatem a meta, os minutos
 * de Troca de Jumbo / Intervalo / Descanso (já incluídos na meta — contam como máquina rodando)
 * e os minutos marcados como "Não abater na meta (Falha/Vacilo da Produção)"
 * a partir dos arrays de paradas usados no formulário de Corte de Fita.
 */
export const calculateRibbonStopBreakdownFromArrays = (
  manutencaoStops: any[] = [],
  processoStops: any[] = [],
  outrosStops: any[] = [],
  dateStr?: string
): RibbonStopBreakdownResult => {
  const isFromNov2026 = !dateStr || dateStr >= BONUS_RULES_EFFECTIVE_DATE;

  let totalStopsMin = 0;
  let deductibleStopsMin = 0;
  let includedInGoalStopsMin = 0;
  let noAbatementFaultStopsMin = 0;

  const classifyArray = (arr: any[], deductBeforeNov: boolean) => {
    (Array.isArray(arr) ? arr : []).forEach((item) => {
      const dur = getRawStopDurationMinutes(item);
      if (dur <= 0) return;
      totalStopsMin += dur;
      if (isStopNoGoalAbatement(item)) {
        noAbatementFaultStopsMin += dur;
        return;
      }
      const text = getRawStopCombinedText(item);
      const isBreak = isBreakOrMealStoppage(text);
      const isIncluded = isBreak || (isFromNov2026 && isRibbonIncludedInGoalStoppage(text));
      if (isIncluded) {
        includedInGoalStopsMin += dur;
      } else if (isFromNov2026 || deductBeforeNov) {
        deductibleStopsMin += dur;
      }
    });
  };

  classifyArray(manutencaoStops, true);
  classifyArray(processoStops, false);
  classifyArray(outrosStops, true);

  return {
    totalStopsMin,
    deductibleStopsMin,
    includedInGoalStopsMin,
    noAbatementFaultStopsMin,
  };
};

/**
 * Converte o motivo armazenado (JSON ou texto puro) em lista de paradas com duração calculada.
 */
export const parseStopsFromField = (motivo: string | undefined, totalMin: number): ParsedStop[] => {
  if (!motivo) {
    if (totalMin > 0) {
      return [{
        id: `stop-legacy-${Date.now()}`,
        motivo: 'Parada sem especificação',
        durationMinutes: totalMin,
        isAvulso: true
      }];
    }
    return [];
  }

  try {
    if (motivo.startsWith('[') && motivo.endsWith(']')) {
      const parsed = JSON.parse(motivo);
      if (Array.isArray(parsed)) {
        return parsed.map((item, idx) => {
          const written = (
            item.explicacao ||
            item.justification ||
            item.observacao ||
            item.observacoes ||
            item.descricao ||
            item.motivo ||
            item.keyword ||
            ''
          ).trim();
          const combinedText = [
            item.explicacao,
            item.justification,
            item.observacao,
            item.observacoes,
            item.descricao,
            item.motivo,
            item.keyword,
            item.defect,
            item.component,
            item.category
          ]
            .filter((v) => typeof v === 'string' && v.trim().length > 0)
            .join(' ')
            .trim();
          const manual = Number(item.durationMinutes || item.minutos || item.minutes || 0);
          let duration = manual;
          if (!item.isAvulso && item.de && item.ate) {
            const diff = getDiffMinutesBetweenTimes(item.de, item.ate);
            if (diff > 0) duration = diff;
          }
          if (duration <= 0 && totalMin > 0 && !item.de && !item.ate) {
            duration = totalMin;
          }
          return {
            id: item.id || `stop-${idx}`,
            motivo: written || combinedText || 'Parada',
            rawCombinedText: combinedText || written || 'Parada',
            durationMinutes: duration,
            de: item.de || '',
            ate: item.ate || '',
            isAvulso: Boolean(item.isAvulso || (!item.de && !item.ate)),
            noGoalAbatement: isStopNoGoalAbatement(item),
          };
        });
      }
    }
  } catch (e) {
    // fallback
  }

  return [{
    id: `stop-text-${Date.now()}`,
    motivo: motivo,
    rawCombinedText: motivo,
    durationMinutes: totalMin,
    isAvulso: true
  }];
};

export interface CleaningStopsEvaluation {
  cleaningStops: ParsedStop[];
  cleaningStopsOver30: ParsedStop[];
  hasCleaningOver30: boolean;
  maxCleaningRecorded: number;
  totalCleaningMinutes: number;
  statusText: string;
  details: string;
}

/**
 * Avalia as paradas de Extrusão segundo a regra:
 * - Apenas paradas de limpeza de matriz/máquina contam para perda de meta de parada.
 * - Cada parada individual não pode exceder 30 minutos (não é a soma!).
 */
export const evaluateCleaningStoppages = (allStops: ParsedStop[]): CleaningStopsEvaluation => {
  const cleaningStops = allStops.filter((s) => {
    const text = s.rawCombinedText || s.motivo;
    return !isBreakOrMealStoppage(text) && isCleaningStoppageReason(text);
  });
  const cleaningStopsOver30 = cleaningStops.filter(s => s.durationMinutes > 30);
  const hasCleaningOver30 = cleaningStopsOver30.length > 0;

  const maxCleaningRecorded = cleaningStops.length > 0
    ? Math.max(...cleaningStops.map(s => s.durationMinutes))
    : 0;

  const totalCleaningMinutes = cleaningStops.reduce((sum, s) => sum + s.durationMinutes, 0);

  let statusText = 'Sem paradas de limpeza';
  let details = 'Nenhuma parada de limpeza de matriz/máquina registrada.';

  if (cleaningStops.length > 0) {
    if (hasCleaningOver30) {
      const excesses = cleaningStopsOver30.map(s => `${s.durationMinutes} min (+${s.durationMinutes - 30}m)`).join(', ');
      statusText = `Excedeu 30 min por parada ⚠️ (${excesses}) [Desconto no Bônus]`;
      details = `${cleaningStopsOver30.length} parada(s) de limpeza de máquina/matriz excederam o limite individual de 30 minutos: ${excesses}. O tempo excedente não abate a meta de produção e gera desconto no bônus.`;
    } else {
      statusText = `OK ≤ 30 min (${cleaningStops.length}x, máx ${maxCleaningRecorded}m) ✅`;
      details = `Todas as ${cleaningStops.length} parada(s) de limpeza de máquina/matriz foram realizadas dentro do limite de até 30 minutos por parada.`;
    }
  }

  return {
    cleaningStops,
    cleaningStopsOver30,
    hasCleaningOver30,
    maxCleaningRecorded,
    totalCleaningMinutes,
    statusText,
    details
  };
};

export interface ExtrusionStoppageAbatementResult {
  totalStopMinutes: number;
  breakMinutes: number;
  nonCleaningMinutes: number;
  nonAbatedFaultMinutes: number;
  cleaningTotalMinutes: number;
  allowedCleaningMinutes: number;
  excessCleaningMinutes: number;
  totalAbatedMinutes: number;
  effectiveOperatingHours: number;
  cleaningEval: CleaningStopsEvaluation;
}

/**
 * Calcula o tempo útil de produção (sobre jornada de 12h = 720 min) e a avaliação de limpeza:
 * - Paradas marcadas com `noGoalAbatement` ("Não abater na meta / Falha da Produção") NÃO descontam da jornada de 12h,
 *   mantendo o tempo normal e a meta integral para identificar quando a meta não foi atingida.
 * - Paradas de INTERVALO / DESCANSO / REFEIÇÃO já estão incluídas na meta e NÃO descontam da jornada de 12h.
 * - Todas as demais paradas que NÃO são de limpeza (Manutenção, Processo, Outros — queda de energia, aquecimento de água, raio, etc.)
 *   descontam 100% dos minutos da jornada de 12h.
 * - Paradas de limpeza (matriz, cabeçote, rosca, rolo, tela, bico):
 *   • Até 30 min por evento individual descontam do tempo de produção (exceto se marcadas com `noGoalAbatement`).
 *   • O tempo que exceder 30 min em cada limpeza NÃO desconta da meta e aciona desconto no bônus.
 */
export const evaluateExtrusionStoppageAbatement = (
  allStops: ParsedStop[],
  shiftHours = 12
): ExtrusionStoppageAbatementResult => {
  const cleaningEval = evaluateCleaningStoppages(allStops);
  let totalStopMinutes = 0;
  let breakMinutes = 0;
  let nonCleaningMinutes = 0;
  let nonAbatedFaultMinutes = 0;
  let cleaningTotalMinutes = 0;
  let allowedCleaningMinutes = 0;
  let excessCleaningMinutes = 0;

  allStops.forEach((s) => {
    const dur = Math.max(0, Number(s.durationMinutes) || 0);
    if (dur <= 0) return;
    totalStopMinutes += dur;
    const stopText = s.rawCombinedText || s.motivo;
    if (isBreakOrMealStoppage(stopText)) {
      breakMinutes += dur;
    } else if (isCleaningStoppageReason(stopText)) {
      cleaningTotalMinutes += dur;
      excessCleaningMinutes += Math.max(0, dur - 30);
      if (s.noGoalAbatement) {
        nonAbatedFaultMinutes += dur;
      } else {
        allowedCleaningMinutes += Math.min(30, dur);
      }
    } else if (s.noGoalAbatement) {
      nonAbatedFaultMinutes += dur;
    } else {
      nonCleaningMinutes += dur;
    }
  });

  const totalAbatedMinutes = nonCleaningMinutes + allowedCleaningMinutes;
  const effectiveOperatingHours = Math.max(0, shiftHours - totalAbatedMinutes / 60);

  return {
    totalStopMinutes,
    breakMinutes,
    nonCleaningMinutes,
    nonAbatedFaultMinutes,
    cleaningTotalMinutes,
    allowedCleaningMinutes,
    excessCleaningMinutes,
    totalAbatedMinutes,
    effectiveOperatingHours,
    cleaningEval,
  };
};

/**
 * Avalia as perdas de refugo da Extrusão:
 * - Apenas perdas de produção (Eco A, Eco BP, Borra Total) contam para a meta.
 * - ECOBM (Manutenção) é expressamente isento da meta do operador.
 */
export const evaluateExtrusionLosses = (entry: {
  ecoA?: number;
  ecoBP?: number;
  ecoBM?: number;
  borraTotal?: number;
  ecoACountForBonusDiscount?: boolean;
}) => {
  const ecoA = Number(entry.ecoA) || 0;
  const ecoA1Count = entry?.ecoACountForBonusDiscount !== false;
  const evaluatedEcoA = ecoA1Count ? ecoA : 0;
  const ecoBP = Number(entry.ecoBP) || 0;
  const borraTotal = Number(entry.borraTotal) || 0;
  const ecoBM = Number(entry.ecoBM) || 0;

  const evaluatedLossesKg = evaluatedEcoA + ecoBP + borraTotal;

  return {
    evaluatedLossesKg,
    ecoBMKg: ecoBM,
    ecoAKg: ecoA,
    ecoBPKg: ecoBP,
    borraKg: borraTotal,
    hasEcoBM: ecoBM > 0
  };
};

export interface EcoABonusEvaluation {
  rawEcoAKg: number;
  dayBaseVolumeKg: number;
  effectiveBaseKg: number;
  tolerancePercent: number;
  ecoAPct: number;
  ecoACountsForDiscount: boolean;
  isFullLossNoExemption: boolean;
  isZeroGoodProductionWithEcoA: boolean;
  isEcoAExempt: boolean;
  evaluatedEcoAKg: number;
}

/**
 * Avalia a perda de Eco A (Sede) para desconto no bônus e na tolerância de refugo:
 * - Se `ecoACountForBonusDiscount === false`: 100% isento (0 kg).
 * - Se `ecoAFullLossNoExemption === true`: desconta 100% do Eco A sem isenção de 8% (ex.: produção reprovada que virou Eco A).
 * - Se não houve produção boa (`grossWeight` e `netWeight` zerados) e há Eco A > 0:
 *   toda a produção do turno foi convertida em Eco A (`ecoAPct = 100%`, nunca 0% isento),
 *   usando o próprio Eco A como base ou aplicando 100% integral se marcado.
 */
export const evaluateEcoAForBonus = (entry: {
  date?: string;
  ecoA?: number;
  grossWeight?: number;
  netWeight?: number;
  tara?: number;
  lossTolerancePercent?: number;
  ecoACountForBonusDiscount?: boolean;
  ecoAFullLossNoExemption?: boolean;
}): EcoABonusEvaluation => {
  const entryDate = entry?.date || '';
  const isFromNov2026 = !entryDate || entryDate >= BONUS_RULES_EFFECTIVE_DATE;
  const rawEcoAKg = Math.max(0, Number(entry?.ecoA) || 0);
  const netKg = Math.max(0, Number(entry?.netWeight) || 0);
  const taraKg = Math.max(0, Number(entry?.tara) || 0);
  const grossKg = Math.max(0, Number(entry?.grossWeight) || 0) || (netKg > 0 ? netKg + taraKg : 0);
  const dayBaseVolumeKg = grossKg > 0 ? grossKg : netKg;
  const tolerancePercent = Number(entry?.lossTolerancePercent) > 0 ? Number(entry.lossTolerancePercent) : 8;
  const ecoACountsForDiscount = entry?.ecoACountForBonusDiscount !== false;
  const isFullLossNoExemption = Boolean(entry?.ecoAFullLossNoExemption);
  const isZeroGoodProductionWithEcoA = rawEcoAKg > 0 && dayBaseVolumeKg <= 0;

  if (rawEcoAKg <= 0) {
    return {
      rawEcoAKg: 0,
      dayBaseVolumeKg,
      effectiveBaseKg: dayBaseVolumeKg,
      tolerancePercent,
      ecoAPct: 0,
      ecoACountsForDiscount,
      isFullLossNoExemption,
      isZeroGoodProductionWithEcoA: false,
      isEcoAExempt: true,
      evaluatedEcoAKg: 0,
    };
  }

  const effectiveBaseKg = dayBaseVolumeKg > 0 ? dayBaseVolumeKg : rawEcoAKg;
  const ecoAPct = effectiveBaseKg > 0 ? (rawEcoAKg / effectiveBaseKg) * 100 : 100;

  if (!ecoACountsForDiscount) {
    return {
      rawEcoAKg,
      dayBaseVolumeKg,
      effectiveBaseKg,
      tolerancePercent,
      ecoAPct,
      ecoACountsForDiscount: false,
      isFullLossNoExemption,
      isZeroGoodProductionWithEcoA,
      isEcoAExempt: true,
      evaluatedEcoAKg: 0,
    };
  }

  if (!isFromNov2026 || isFullLossNoExemption) {
    return {
      rawEcoAKg,
      dayBaseVolumeKg,
      effectiveBaseKg,
      tolerancePercent,
      ecoAPct,
      ecoACountsForDiscount: true,
      isFullLossNoExemption,
      isZeroGoodProductionWithEcoA,
      isEcoAExempt: false,
      evaluatedEcoAKg: rawEcoAKg,
    };
  }

  const isEcoAExempt = ecoAPct <= tolerancePercent;
  const evaluatedEcoAKg = isEcoAExempt
    ? 0
    : Math.max(0, rawEcoAKg - (effectiveBaseKg * (tolerancePercent / 100)));

  return {
    rawEcoAKg,
    dayBaseVolumeKg,
    effectiveBaseKg,
    tolerancePercent,
    ecoAPct,
    ecoACountsForDiscount: true,
    isFullLossNoExemption: false,
    isZeroGoodProductionWithEcoA,
    isEcoAExempt,
    evaluatedEcoAKg,
  };
};

/**
 * Converte peso de refugo/lixo de fita (kg) em m² com base no tipo de jumbo/micras.
 */
export const calculateTapeLostM2 = (weightKg: number, jumboType?: string): number => {
  if (!weightKg || weightKg <= 0) return 0;
  const clean = (jumboType || '').toUpperCase().replace(/\s+/g, '').trim();
  let micras = 40; // padrão médio de fita
  if (clean.includes('AR9')) micras = 45;
  else if (clean.includes('AA38') || clean.includes('AA40')) micras = 38;
  else if (clean.includes('AS50')) micras = 50;
  else if (clean.includes('HOTMALT') || clean.includes('HOTMAILT')) micras = 38;

  const gr = micras * 0.92;
  return (weightKg * 1000) / gr;
};

export interface RecalculatedRibbonTargetResult {
  nominalBaseTargetM2: number;
  targetDailyM2: number;
  deductedStoppageTargetM2: number;
  netWorkingHours: number;
  availabilityFactor: number;
  totalStopsMin: number;
  deductibleStopsMin: number;
  includedInGoalStopsMin: number;
  noAbatementFaultStopsMin: number;
  generalObservationMinutes: number;
  generalObservationDeductedMin: number;
  wasRecalculated: boolean;
}

export const calcGeneralObsTimeDiffMinutes = (de?: string, ate?: string): number => {
  if (!de || !ate) return 0;
  const [hs, ms] = de.split(':').map(Number);
  const [he, me] = ate.split(':').map(Number);
  if ([hs, ms, he, me].some(n => Number.isNaN(n))) return 0;
  const start = hs * 60 + ms;
  const end = he * 60 + me;
  if (end >= start) return end - start;
  if (start >= 18 * 60 && end <= 7 * 60) {
    return (end + 24 * 60) - start;
  }
  return start - end;
};

/**
 * Recalcula automaticamente a meta justa do setor de Corte de Fita para apontamentos a partir de 01/11/2026:
 * - Paradas de TROCA DE JUMBO e INTERVALO / DESCANSO / REFEIÇÃO já estão incluídas na meta padrão (8,8h)
 *   e portanto NÃO abatem a meta (contabilizam como máquina rodando).
 * - Todas as demais paradas (Manutenção, Processo e Outros) descontam 100% do tempo produtivo de 8,8h.
 * - Observações Gerais (ex: operador trabalhando sozinho/sem auxiliar): quando a opção de desconto estiver marcada,
 *   desconta exatamente a metade (50%) do tempo informado da meta produtiva.
 */
export const recalculateNov2026RibbonTargets = (entry: {
  date?: string;
  machine?: string;
  targetDailyM2?: number;
  nominalBaseTargetM2?: number;
  deductedStoppageTargetM2?: number;
  netWorkingHours?: number;
  availabilityFactor?: number;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
  stoppedMinutes?: number;
  stoppedReason?: string;
  generalObservation?: string;
  generalObservationDe?: string;
  generalObservationAte?: string;
  generalObservationMinutes?: number;
  generalObservationDiscountEnabled?: boolean;
  generalObservationDeductedMinutes?: number;
  jumboItems?: any[];
  isProportionalGoal?: boolean;
  isNoWorkDay?: boolean;
  isMaintenanceEntry?: boolean;
}): RecalculatedRibbonTargetResult => {
  const mach = (entry.machine || '').toLowerCase();
  const defaultMachineTarget = mach.includes('lintech') ? 50000 : mach.includes('wutec') || mach.includes('wultec') ? 40000 : 60000;

  const entryDate = entry.date || '';
  const isFromNov2026 = !entryDate || entryDate >= BONUS_RULES_EFFECTIVE_DATE;

  const classifyCategoryStops = (motivo: string | undefined, storedMinVal: number | undefined) => {
    const storedMin = Math.max(0, Number(storedMinVal) || 0);
    const parsed = parseStopsFromField(motivo, storedMin);
    let total = 0;
    let deductible = 0;
    let included = 0;
    let faultNoAbate = 0;

    if (parsed.length > 0) {
      parsed.forEach((p) => {
        const dur = Math.max(0, Number(p.durationMinutes) || 0);
        if (dur <= 0) return;
        total += dur;
        if (p.noGoalAbatement) {
          faultNoAbate += dur;
        } else if (isFromNov2026 && isRibbonIncludedInGoalStoppage(p.rawCombinedText || p.motivo)) {
          included += dur;
        } else {
          deductible += dur;
        }
      });

      // Se houver minutos numéricos extras além da soma dos itens detalhados
      if (storedMin > total) {
        const extra = storedMin - total;
        total = storedMin;
        const isWholeMotivoIncluded =
          isFromNov2026 &&
          typeof motivo === 'string' &&
          !motivo.trim().startsWith('[') &&
          isRibbonIncludedInGoalStoppage(motivo);
        if (isWholeMotivoIncluded) {
          included += extra;
        } else {
          deductible += extra;
        }
      }
    } else if (storedMin > 0) {
      total = storedMin;
      deductible = storedMin;
    }

    return { total, deductible, included, faultNoAbate };
  };

  const mCat = classifyCategoryStops(entry.manutencaoMotivo, entry.manutencaoMin);
  const pCat = classifyCategoryStops(entry.processoMotivo, entry.processoMin);
  const oCat = classifyCategoryStops(entry.outrosMotivo, entry.outrosMin);

  const categorizedSum = mCat.total + pCat.total + oCat.total;
  let totalStopsMin = categorizedSum;
  let deductibleStopsMin = mCat.deductible + pCat.deductible + oCat.deductible;
  let includedInGoalStopsMin = mCat.included + pCat.included + oCat.included;
  const noAbatementFaultStopsMin = mCat.faultNoAbate + pCat.faultNoAbate + oCat.faultNoAbate;

  if (categorizedSum === 0 && (Number(entry.stoppedMinutes) || 0) > 0) {
    const legacyMin = Number(entry.stoppedMinutes) || 0;
    totalStopsMin = legacyMin;
    if (isFromNov2026 && isRibbonIncludedInGoalStoppage(entry.stoppedReason)) {
      deductibleStopsMin = 0;
      includedInGoalStopsMin = legacyMin;
    } else {
      deductibleStopsMin = legacyMin;
      includedInGoalStopsMin = 0;
    }
  }

  const storedTarget = Number(entry.targetDailyM2) || 0;
  let nominalBase = Number(entry.nominalBaseTargetM2) || 0;
  if (nominalBase <= 0) {
    if (storedTarget > 0) {
      if (Number(entry.deductedStoppageTargetM2) > 0) {
        nominalBase = storedTarget + Number(entry.deductedStoppageTargetM2);
      } else if (entry.availabilityFactor && entry.availabilityFactor > 0 && entry.availabilityFactor < 1) {
        nominalBase = Math.round(storedTarget / entry.availabilityFactor);
      } else {
        nominalBase = storedTarget;
      }
    } else {
      nominalBase = defaultMachineTarget;
    }
  }

  const rawObsMinutesFromTimes = calcGeneralObsTimeDiffMinutes(entry.generalObservationDe, entry.generalObservationAte);
  const rawObsMinutes = Math.max(
    0,
    rawObsMinutesFromTimes > 0
      ? rawObsMinutesFromTimes
      : (Number(entry.generalObservationMinutes) || 0)
  );
  const generalObservationDeductedMin = entry.generalObservationDiscountEnabled
    ? (rawObsMinutes > 0
        ? Number((rawObsMinutes / 2).toFixed(1))
        : Math.max(0, Number(entry.generalObservationDeductedMinutes) || 0))
    : 0;
  const effectiveStoppedMinForGoal = deductibleStopsMin + generalObservationDeductedMin;

  const shiftCfg = getRibbonShiftConfigForDate(entryDate);
  const grossShiftHours = shiftCfg.usefulHours;

  if (!isFromNov2026 || entry.isNoWorkDay || entry.isMaintenanceEntry) {
    const legacyDeductible = Math.max(0, totalStopsMin - noAbatementFaultStopsMin);
    const netH = Number(entry.netWorkingHours) || Math.max(0, Number((grossShiftHours - legacyDeductible / 60).toFixed(2)));
    const avail = Number(entry.availabilityFactor) || (grossShiftHours > 0 ? Math.min(1, Math.max(0, netH / grossShiftHours)) : 1);
    const effective = storedTarget || nominalBase;
    return {
      nominalBaseTargetM2: nominalBase,
      targetDailyM2: effective,
      deductedStoppageTargetM2: Math.max(0, nominalBase - effective),
      netWorkingHours: netH,
      availabilityFactor: avail,
      totalStopsMin,
      deductibleStopsMin: legacyDeductible,
      includedInGoalStopsMin: 0,
      noAbatementFaultStopsMin,
      generalObservationMinutes: rawObsMinutes,
      generalObservationDeductedMin: 0,
      wasRecalculated: false,
    };
  }

  if (entry.isProportionalGoal && Array.isArray(entry.jumboItems) && entry.jumboItems.length > 0) {
    const prop = calculateProportionalRibbonGoals({
      machine: entry.machine,
      items: entry.jumboItems,
      stoppedMinutes: effectiveStoppedMinForGoal,
      fallbackTargetM2: nominalBase,
      defaultShiftHours: grossShiftHours,
      date: entryDate,
    });
    return {
      nominalBaseTargetM2: prop.nominalBaseTargetM2 || nominalBase,
      targetDailyM2: prop.totalCompositeTargetM2,
      deductedStoppageTargetM2: prop.deductedStoppageTargetM2,
      netWorkingHours: prop.netWorkingHours,
      availabilityFactor: prop.availabilityFactor,
      totalStopsMin,
      deductibleStopsMin,
      includedInGoalStopsMin,
      noAbatementFaultStopsMin,
      generalObservationMinutes: rawObsMinutes,
      generalObservationDeductedMin,
      wasRecalculated: true,
    };
  }

  const stoppedHours = Number((effectiveStoppedMinForGoal / 60).toFixed(2));
  const netWorkingHours = Math.max(0, Number((grossShiftHours - stoppedHours).toFixed(2)));
  const availabilityFactor = grossShiftHours > 0 ? Math.min(1, Math.max(0, netWorkingHours / grossShiftHours)) : 1;
  const adjustedTarget = Math.round(nominalBase * availabilityFactor);
  const deducted = Math.max(0, nominalBase - adjustedTarget);

  return {
    nominalBaseTargetM2: nominalBase,
    targetDailyM2: adjustedTarget,
    deductedStoppageTargetM2: deducted,
    netWorkingHours,
    availabilityFactor: Number(availabilityFactor.toFixed(3)),
    totalStopsMin,
    deductibleStopsMin,
    includedInGoalStopsMin,
    noAbatementFaultStopsMin,
    generalObservationMinutes: rawObsMinutes,
    generalObservationDeductedMin,
    wasRecalculated: true,
  };
};

export interface EremaProductivityEvaluation {
  baseGoalKg: number;
  effectiveGoalKg: number;
  deductedStoppageKg: number;
  deductedEcoBMKg: number;
  netWeightKg: number;
  manutMin: number;
  procMin: number;
  outMin: number;
  deductibleManutMin: number;
  deductibleProcMin: number;
  deductibleOutMin: number;
  totalStopsMin: number;
  deductibleStopsMin: number;
  includedInGoalStopsMin: number;
  noAbatementFaultStopsMin: number;
  effectiveOperatingHours: number;
  attainmentPercent: number;
  isGoalMet: boolean;
}

/**
 * Avalia a meta e o abatimento de paradas da Erema (Reciclagem):
 * - Paradas de INTERVALO / DESCANSO / REFEIÇÃO já estão incluídas na meta diária padrão
 *   e NÃO abatem a meta em nenhuma data ou categoria.
 * - A partir de 01/11/2026: todas as demais paradas (Manutenção + Processo + Outros) descontam 100% da jornada de 12h
 *   e 100% do ECOBM (Eco B de Manutenção) é abatido da meta líquida ajustada.
 * - A regra dos 30 min de limpeza NÃO se aplica à Erema.
 */
export const evaluateEremaProductivityAndStops = (entry: {
  date?: string;
  eremaDailyGoal?: number;
  kgPerHour?: number;
  netWeight?: number;
  ecoBM?: number;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
}): EremaProductivityEvaluation => {
  const configuredDefault = getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL;
  const baseGoalKg =
    Number(entry.eremaDailyGoal) > 0
      ? Number(entry.eremaDailyGoal)
      : (Number(entry.kgPerHour) > 0 ? Number(entry.kgPerHour) * 12 : configuredDefault);

  const entryDate = entry.date || '';
  const isFromNov2026 = !entryDate || entryDate >= BONUS_RULES_EFFECTIVE_DATE;

  const isExcludedStop = (text?: string) =>
    isBreakOrMealStoppage(text) || (isFromNov2026 && isRibbonIncludedInGoalStoppage(text));

  const classifyEremaStops = (motivo: string | undefined, storedMinVal: number | undefined) => {
    const storedMin = Math.max(0, Number(storedMinVal) || 0);
    const parsed = parseStopsFromField(motivo, storedMin);
    let total = 0;
    let deductible = 0;
    let included = 0;
    let faultNoAbate = 0;

    if (parsed.length > 0) {
      parsed.forEach((p) => {
        const dur = Math.max(0, Number(p.durationMinutes) || 0);
        if (dur <= 0) return;
        total += dur;
        if (p.noGoalAbatement) {
          faultNoAbate += dur;
        } else if (isExcludedStop(p.rawCombinedText || p.motivo)) {
          included += dur;
        } else {
          deductible += dur;
        }
      });

      if (storedMin > total) {
        const extra = storedMin - total;
        total = storedMin;
        const isWholeMotivoIncluded =
          typeof motivo === 'string' &&
          !motivo.trim().startsWith('[') &&
          isExcludedStop(motivo);
        if (isWholeMotivoIncluded) {
          included += extra;
        } else {
          deductible += extra;
        }
      }
    } else if (storedMin > 0) {
      total = storedMin;
      if (isExcludedStop(motivo)) {
        included = storedMin;
        deductible = 0;
      } else {
        deductible = storedMin;
      }
    }

    return { total, deductible, included, faultNoAbate };
  };

  const mCat = classifyEremaStops(entry.manutencaoMotivo, entry.manutencaoMin);
  const pCat = classifyEremaStops(entry.processoMotivo, entry.processoMin);
  const oCat = classifyEremaStops(entry.outrosMotivo, entry.outrosMin);

  const manutMin = mCat.total;
  const procMin = pCat.total;
  const outMin = oCat.total;

  const deductibleManutMin = mCat.deductible;
  const deductibleProcMin = isFromNov2026 ? pCat.deductible : 0;
  const deductibleOutMin = oCat.deductible;

  const totalStopsMin = manutMin + procMin + outMin;
  const deductibleStopsMin = deductibleManutMin + deductibleProcMin + deductibleOutMin;
  const includedInGoalStopsMin = mCat.included + pCat.included + oCat.included;
  const noAbatementFaultStopsMin = mCat.faultNoAbate + pCat.faultNoAbate + oCat.faultNoAbate;

  const effectiveOperatingHours = Math.max(0, 12 - deductibleStopsMin / 60);
  const deductedStoppageKg = Math.round(baseGoalKg * (deductibleStopsMin / 720));
  const deductedEcoBMKg = isFromNov2026 ? Math.max(0, Number(entry.ecoBM) || 0) : 0;
  const effectiveGoalKg = Math.max(0, baseGoalKg - deductedStoppageKg - deductedEcoBMKg);

  const netWeightKg = Number(entry.netWeight) || 0;
  const attainmentPercent = effectiveGoalKg > 0 ? (netWeightKg / effectiveGoalKg) * 100 : (netWeightKg > 0 ? 100 : 0);
  const isGoalMet = (effectiveGoalKg === 0 && netWeightKg >= 0) || (netWeightKg >= effectiveGoalKg && netWeightKg > 0);

  return {
    baseGoalKg,
    effectiveGoalKg,
    deductedStoppageKg,
    deductedEcoBMKg,
    netWeightKg,
    manutMin,
    procMin,
    outMin,
    deductibleManutMin,
    deductibleProcMin,
    deductibleOutMin,
    totalStopsMin,
    deductibleStopsMin,
    includedInGoalStopsMin,
    noAbatementFaultStopsMin,
    effectiveOperatingHours,
    attainmentPercent,
    isGoalMet,
  };
};

export interface TapeProductivityEvaluation {
  targetDailyM2: number;
  nominalBaseTargetM2: number;
  deductedStoppageTargetM2: number;
  totalStopsMin: number;
  deductibleStopsMin: number;
  includedInGoalStopsMin: number;
  noAbatementFaultStopsMin: number;
  generalObservationMinutes: number;
  generalObservationDeductedMin: number;
  netWorkingHours: number;
  producedM2: number;
  lossTipo1M2: number;
  lossTipo2M2: number;
  lossWasteKg: number;
  lossWasteM2: number;
  totalLossM2: number;
  netProducedM2: number;
  isTargetMet: boolean;
  attainmentPercent: number;
  lossPercentOfTarget: number;
  statusBadge: string;
  summaryText: string;
}

/**
 * Avalia o cumprimento da meta diária de fita (em m²) com recálculo retroativo das paradas (>= 01/11/2026)
 * e o abatimento de perdas (Tipo 1, Tipo 2 e Lixo). Regra dos 30 min de limpeza NÃO se aplica.
 */
export const evaluateTapeProductivityAndLosses = (entry: {
  date?: string;
  targetDailyM2?: number;
  nominalBaseTargetM2?: number;
  deductedStoppageTargetM2?: number;
  netWorkingHours?: number;
  availabilityFactor?: number;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
  stoppedMinutes?: number;
  stoppedReason?: string;
  generalObservation?: string;
  generalObservationDe?: string;
  generalObservationAte?: string;
  generalObservationMinutes?: number;
  generalObservationDiscountEnabled?: boolean;
  generalObservationDeductedMinutes?: number;
  jumboItems?: any[];
  isProportionalGoal?: boolean;
  isNoWorkDay?: boolean;
  isMaintenanceEntry?: boolean;
  producedM2?: number;
  m2Tipo1?: number;
  m2Tipo2?: number;
  rollsTipo1?: number;
  rollsTipo2?: number;
  rollWidth?: number;
  rollLength?: number;
  rejectedM2?: number;
  wasteWeight?: number;
  jumboType?: string;
  machine?: string;
}): TapeProductivityEvaluation => {
  const recalc = recalculateNov2026RibbonTargets(entry);
  const target = recalc.targetDailyM2;

  const items = Array.isArray(entry.jumboItems) ? entry.jumboItems : [];
  const calcRollsM2 = (rolls: number, widthMm: number, lengthM: number) =>
    rolls > 0 && widthMm > 0 && lengthM > 0 ? (widthMm / 1000) * lengthM * rolls : 0;

  const directProduced = Number(entry.producedM2) || 0;
  const produced = directProduced > 0
    ? directProduced
    : items.reduce((s, it) => s + (Number(it?.producedM2) || 0), 0);

  let lossTipo1 = Number(entry.m2Tipo1) || calcRollsM2(Number(entry.rollsTipo1 || 0), Number(entry.rollWidth || 0), Number(entry.rollLength || 0));
  let lossTipo2 = Number(entry.m2Tipo2) || calcRollsM2(Number(entry.rollsTipo2 || 0), Number(entry.rollWidth || 0), Number(entry.rollLength || 0));
  if (lossTipo1 + lossTipo2 === 0 && items.length > 0) {
    items.forEach((it: any) => {
      const w = Number(it?.rollWidth ?? entry.rollWidth ?? 0);
      const l = Number(it?.rollLength ?? entry.rollLength ?? 0);
      lossTipo1 += Number(it?.m2Tipo1 || 0) || calcRollsM2(Number(it?.rollsTipo1 || 0), w, l);
      lossTipo2 += Number(it?.m2Tipo2 || 0) || calcRollsM2(Number(it?.rollsTipo2 || 0), w, l);
    });
  }

  const directWasteKg = Number(entry.wasteWeight) || 0;
  const lossWasteKg = directWasteKg > 0
    ? directWasteKg
    : items.reduce((s, it) => s + (Number(it?.wasteWeight) || 0), 0);

  const lossWasteM2 = calculateTapeLostM2(lossWasteKg, entry.jumboType || items[0]?.jumboType);
  const totalLoss = lossTipo1 + lossTipo2 + lossWasteM2;
  const netProduced = Math.max(0, produced - totalLoss);

  const isTargetMet = target <= 0 || produced >= target;
  const attainmentPercent = target > 0 ? (produced / target) * 100 : (produced > 0 ? 100 : 0);
  const lossPercentOfTarget = target > 0 ? (totalLoss / target) * 100 : 0;

  let statusBadge = isTargetMet ? `BATEU ✅ (${attainmentPercent.toFixed(0)}%)` : `NÃO BATEU ❌ (${attainmentPercent.toFixed(0)}%)`;
  if (target > 0 && totalLoss > (target * 0.05)) { // se perdas > 5% da meta
    statusBadge += ' [PERDA ELEVADA ⚠️]';
  }

  const summaryText = `Meta: ${target.toLocaleString('pt-BR')} m² | Prod: ${produced.toLocaleString('pt-BR')} m² | Perdas: ${totalLoss.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m² (T1: ${lossTipo1.toLocaleString('pt-BR')} m², T2: ${lossTipo2.toLocaleString('pt-BR')} m², Lixo: ${lossWasteM2.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m² / ${lossWasteKg.toFixed(1)}kg)`;

  return {
    targetDailyM2: target,
    nominalBaseTargetM2: recalc.nominalBaseTargetM2,
    deductedStoppageTargetM2: recalc.deductedStoppageTargetM2,
    totalStopsMin: recalc.totalStopsMin,
    deductibleStopsMin: recalc.deductibleStopsMin,
    includedInGoalStopsMin: recalc.includedInGoalStopsMin,
    noAbatementFaultStopsMin: recalc.noAbatementFaultStopsMin,
    generalObservationMinutes: recalc.generalObservationMinutes,
    generalObservationDeductedMin: recalc.generalObservationDeductedMin,
    netWorkingHours: recalc.netWorkingHours,
    producedM2: produced,
    lossTipo1M2: lossTipo1,
    lossTipo2M2: lossTipo2,
    lossWasteKg,
    lossWasteM2,
    totalLossM2: totalLoss,
    netProducedM2: netProduced,
    isTargetMet,
    attainmentPercent,
    lossPercentOfTarget,
    statusBadge,
    summaryText
  };
};

export interface DailyGoalAuditItem {
  id: string;
  date: string;
  machine: string;
  shift: string;
  sector: 'Extrusão' | 'Reciclagem' | 'Corte de Fita';
  unit: 'Kg' | 'm²';
  speedLabel: string;
  toleranceLabel: string;
  nominalTarget: number;
  adjustedTarget: number;
  produced: number;
  deficit: number;
  surplus: number;
  attainmentPercent: number;
  isGoalMet: boolean;
  hasCleaningOver30: boolean;
  isLossWithinTolerance: boolean;
  evaluatedLoss: number;
  lossLabel: string;
  stopsSummary: string;
  effectiveHoursLabel: string;
  statusBadge: string;
}

const formatAuditWeight = (kg: number): string => {
  const num = Number(kg) || 0;
  if (Math.abs(num) >= 1000) {
    return `${(num / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} T`;
  }
  return `${Math.round(num).toLocaleString('pt-BR')} Kg`;
};

const formatAuditM2 = (m2: number): string => {
  return `${Math.round(Number(m2) || 0).toLocaleString('pt-BR')} m²`;
};

/**
 * Avalia um lançamento diário (Extrusão Cast, Reciclagem Erema ou Corte de Fita)
 * retornando meta proporcional ajustada, produção, déficit (o que faltou) e status.
 */
export const evaluateEmployeeDailyGoalEntry = (entry: any): DailyGoalAuditItem => {
  const machStr = String(entry?.machine || '').toLowerCase();
  const isFita = Boolean(entry?.isTapeSector)
    || machStr.includes('ghez')
    || machStr.includes('linte')
    || machStr.includes('wutec')
    || machStr.includes('wultec')
    || machStr.includes('fita')
    || machStr.includes('rebobinad');
  const isErema = !isFita && machStr.includes('erema');

  const entryDate = String(entry?.date || '');
  const isFromNov2026 = !entryDate || entryDate >= BONUS_RULES_EFFECTIVE_DATE;

  const procStops = parseStopsFromField(entry?.processoMotivo, Number(entry?.processoMin) || 0);
  const outStops = parseStopsFromField(entry?.outrosMotivo, Number(entry?.outrosMin) || 0);
  const manStops = parseStopsFromField(entry?.manutencaoMotivo, Number(entry?.manutencaoMin) || 0);
  const allStops = [...procStops, ...outStops, ...manStops];

  if (isFita) {
    const tapeEval = evaluateTapeProductivityAndLosses(entry);
    const deficit = Math.max(0, tapeEval.targetDailyM2 - tapeEval.producedM2);
    const surplus = Math.max(0, tapeEval.producedM2 - tapeEval.targetDailyM2);
    const fitaSummaryParts: string[] = [];
    if (tapeEval.deductibleStopsMin > 0) {
      fitaSummaryParts.push(`Paradas: ${tapeEval.deductibleStopsMin}m (Abat.)`);
    }
    if (tapeEval.noAbatementFaultStopsMin > 0) {
      fitaSummaryParts.push(`Falha Prod.: ${tapeEval.noAbatementFaultStopsMin}m (s/ abat.)`);
    }
    if (tapeEval.includedInGoalStopsMin > 0) {
      fitaSummaryParts.push(`${tapeEval.includedInGoalStopsMin}m (Jumbo/Interv. s/ abat.)`);
    }
    if (tapeEval.generalObservationDeductedMin > 0) {
      fitaSummaryParts.push(`Obs. Gerais: -${tapeEval.generalObservationDeductedMin}m (50% de ${tapeEval.generalObservationMinutes}m)`);
    }
    const stopsSummary = fitaSummaryParts.join(' | ') || '0 min';

    return {
      id: String(entry?.id || `${entryDate}_${entry?.machine || 'Fita'}`),
      date: entryDate,
      machine: String(entry?.machine || 'Corte de Fita'),
      shift: String(entry?.shift || 'Comercial'),
      sector: 'Corte de Fita',
      unit: 'm²',
      speedLabel: `${tapeEval.nominalBaseTargetM2.toLocaleString('pt-BR')} m²/dia`,
      toleranceLabel: `Perdas: ${formatAuditM2(tapeEval.totalLossM2)} (T1+T2+Lixo)`,
      nominalTarget: tapeEval.nominalBaseTargetM2,
      adjustedTarget: tapeEval.targetDailyM2,
      produced: tapeEval.producedM2,
      deficit,
      surplus,
      attainmentPercent: tapeEval.attainmentPercent,
      isGoalMet: tapeEval.isTargetMet,
      hasCleaningOver30: false,
      isLossWithinTolerance: true,
      evaluatedLoss: tapeEval.totalLossM2,
      lossLabel: `${tapeEval.totalLossM2.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} m²`,
      stopsSummary,
      effectiveHoursLabel: `${tapeEval.netWorkingHours.toFixed(1)}h / ${getRibbonShiftConfigForDate(entryDate).shortHoursLabel}`,
      statusBadge: tapeEval.isTargetMet
        ? `META BATIDA ✅ (${tapeEval.attainmentPercent.toFixed(0)}%)`
        : `NÃO BATEU ❌ (Falta ${formatAuditM2(deficit)})`,
    };
  }

  // Extrusão / Erema losses
  const ecoAEval = evaluateEcoAForBonus(entry);
  const rawEcoA = ecoAEval.rawEcoAKg;
  const ecoA1Count = ecoAEval.ecoACountsForDiscount;
  const ecoAPct = ecoAEval.ecoAPct;
  const evaluatedEcoA = ecoAEval.evaluatedEcoAKg;

  const discountEcoBP = entry?.ecoBPDiscountKg !== undefined
    ? Number(entry.ecoBPDiscountKg)
    : (Array.isArray(entry?.ecoBItems) && entry.ecoBItems.length > 0
        ? entry.ecoBItems.filter((i: any) => i.type === 'producao' && i.countForBonusDiscount).reduce((s: number, i: any) => s + (Number(i.weightKg) || 0), 0)
        : Number(entry?.ecoBP) || 0);
  const evaluatedLosses = evaluatedEcoA + discountEcoBP + (Number(entry?.borraTotal) || 0);
  const ecoBM = Number(entry?.ecoBM) || 0;

  if (isErema) {
    const eremaEval = evaluateEremaProductivityAndStops(entry);
    const deficit = Math.max(0, eremaEval.effectiveGoalKg - eremaEval.netWeightKg);
    const surplus = Math.max(0, eremaEval.netWeightKg - eremaEval.effectiveGoalKg);
    const eStops = eremaEval.deductibleStopsMin;
    const eremaSummaryParts: string[] = [];
    if (eStops > 0) eremaSummaryParts.push(`Paradas: ${eStops}m (Abat.)`);
    if (eremaEval.noAbatementFaultStopsMin > 0) {
      eremaSummaryParts.push(`Falha Prod.: ${eremaEval.noAbatementFaultStopsMin}m (s/ abat.)`);
    }
    if (eremaEval.includedInGoalStopsMin > 0) {
      eremaSummaryParts.push(`Interv.: ${eremaEval.includedInGoalStopsMin}m (s/ abat.)`);
    }
    if (eremaEval.deductedEcoBMKg > 0) eremaSummaryParts.push(`EcoBM: -${formatAuditWeight(eremaEval.deductedEcoBMKg)} (Abat.)`);

    return {
      id: String(entry?.id || `${entryDate}_Erema`),
      date: entryDate,
      machine: String(entry?.machine || 'Erema 1'),
      shift: String(entry?.shift || '—'),
      sector: 'Reciclagem',
      unit: 'Kg',
      speedLabel: `${Math.round(eremaEval.baseGoalKg / 12)} kg/h`,
      toleranceLabel: 'Isento (Meta Ajustada)',
      nominalTarget: eremaEval.baseGoalKg,
      adjustedTarget: eremaEval.effectiveGoalKg,
      produced: eremaEval.netWeightKg,
      deficit,
      surplus,
      attainmentPercent: eremaEval.attainmentPercent,
      isGoalMet: eremaEval.isGoalMet,
      hasCleaningOver30: false,
      isLossWithinTolerance: true,
      evaluatedLoss: evaluatedLosses,
      lossLabel: formatAuditWeight(evaluatedLosses) + (ecoBM > 0 ? ` (+${formatAuditWeight(ecoBM)} EcoBM Abat.)` : ''),
      stopsSummary: eremaSummaryParts.length > 0 ? eremaSummaryParts.join(' | ') : '0 min',
      effectiveHoursLabel: `${eremaEval.effectiveOperatingHours.toFixed(1)}h / 12h`,
      statusBadge: eremaEval.isGoalMet
        ? `META BATIDA ✅ (${eremaEval.attainmentPercent.toFixed(0)}%)`
        : `NÃO BATEU ❌ (Falta ${formatAuditWeight(deficit)})`,
    };
  }

  // Extrusão Cast 1 / Cast 2
  const abatement = evaluateExtrusionStoppageAbatement(allStops, 12);
  const cleaningEval = abatement.cleaningEval;
  const kgH = Number(entry?.kgPerHour) || (machStr.includes('cast 2') || machStr.includes('k2') ? 850 : 1000);
  const totalAbatedMins = isFromNov2026 ? abatement.totalAbatedMinutes : 0;
  const effectiveOperatingHours = isFromNov2026 ? abatement.effectiveOperatingHours : 12;

  const nominalTheoretical = kgH * 12;
  const effectiveTheoretical = kgH * effectiveOperatingHours;
  const tolPct = Number(entry?.lossTolerancePercent) > 0 ? Number(entry.lossTolerancePercent) : 8.0;
  const maxAllowedLoss = effectiveTheoretical * (tolPct / 100);
  const nominalNetGoal = Math.max(0, nominalTheoretical * (1 - tolPct / 100));
  const deductedEcoBMKg = isFromNov2026 ? Math.max(0, ecoBM) : 0;
  const targetNetKg = Math.max(0, effectiveTheoretical - maxAllowedLoss - deductedEcoBMKg);
  const net = Number(entry?.netWeight) || 0;
  const deficit = Math.max(0, targetNetKg - net);
  const surplus = Math.max(0, net - targetNetKg);
  const isNetMet = targetNetKg <= 0 || net >= targetNetKg;
  const isLossOk = evaluatedLosses <= maxAllowedLoss;
  const hasCleaningOver30 = isFromNov2026 && cleaningEval.hasCleaningOver30;
  const netPct = targetNetKg > 0 ? (net / targetNetKg) * 100 : (net > 0 ? 100 : 0);

  const stopsParts: string[] = [];
  if (cleaningEval.cleaningStops.length > 0) {
    if (hasCleaningOver30) {
      const excessTxt = cleaningEval.cleaningStopsOver30.map(s => `${s.durationMinutes}m`).join(', ');
      stopsParts.push(`Limp: ${excessTxt} (>30m Desc.)`);
    } else {
      stopsParts.push(`Limp: ${cleaningEval.maxCleaningRecorded}m (OK)`);
    }
  }
  if (abatement.nonCleaningMinutes > 0) {
    stopsParts.push(`Paradas: ${abatement.nonCleaningMinutes}m (Abat.)`);
  }
  if (abatement.nonAbatedFaultMinutes > 0) {
    stopsParts.push(`Falha Prod.: ${abatement.nonAbatedFaultMinutes}m (s/ abat.)`);
  }
  if (abatement.breakMinutes > 0) {
    stopsParts.push(`Interv.: ${abatement.breakMinutes}m (s/ abat.)`);
  }
  if (deductedEcoBMKg > 0) {
    stopsParts.push(`EcoBM: -${formatAuditWeight(deductedEcoBMKg)} (Abat.)`);
  }

  let statusBadge = `META BATIDA ✅ (${netPct.toFixed(0)}%)`;
  if (!isNetMet) {
    statusBadge = `NÃO BATEU ❌ (Falta ${formatAuditWeight(deficit)})`;
  } else if (hasCleaningOver30) {
    statusBadge = `EXC. LIMPEZA ⚠️ (>30m / -Bônus)`;
  } else if (!isLossOk) {
    statusBadge = `EXC. PERDA ⚠️ (+${formatAuditWeight(evaluatedLosses - maxAllowedLoss)})`;
  }

  return {
    id: String(entry?.id || `${entryDate}_${entry?.machine || 'Cast'}`),
    date: entryDate,
    machine: String(entry?.machine || 'Cast 1'),
    shift: String(entry?.shift || '—'),
    sector: 'Extrusão',
    unit: 'Kg',
    speedLabel: `${kgH} kg/h`,
    toleranceLabel: `${tolPct}% (≤ ${formatAuditWeight(maxAllowedLoss)})`,
    nominalTarget: nominalNetGoal,
    adjustedTarget: targetNetKg,
    produced: net,
    deficit,
    surplus,
    attainmentPercent: netPct,
    isGoalMet: isNetMet,
    hasCleaningOver30,
    isLossWithinTolerance: isLossOk,
    evaluatedLoss: evaluatedLosses,
    lossLabel: formatAuditWeight(evaluatedLosses) +
      (rawEcoA > 0 && !ecoA1Count
        ? ' (EcoA Isento)'
        : rawEcoA > 0 && ecoAEval.isFullLossNoExemption
          ? ' (EcoA 100% s/ isenção)'
          : rawEcoA > 0 && ecoAEval.isEcoAExempt
            ? ` (EcoA ${ecoAPct.toFixed(1)}% ≤ ${ecoAEval.tolerancePercent}% Isento)`
            : rawEcoA > 0 && ecoAEval.isZeroGoodProductionWithEcoA
              ? ' (EcoA 100% s/ prod. boa)'
              : '') +
      (ecoBM > 0 ? ` (+${formatAuditWeight(ecoBM)} EcoBM Abat.)` : ''),
    stopsSummary: stopsParts.length > 0 ? stopsParts.join(' | ') : (totalAbatedMins > 0 ? `${totalAbatedMins}m` : '0 min'),
    effectiveHoursLabel: `${effectiveOperatingHours.toFixed(1)}h / 12h`,
    statusBadge,
  };
};

export interface RibbonEffectiveCategoryStopsResult {
  manutMin: number;
  procMin: number;
  outrosMin: number;
  totalDeductibleMin: number;
}

/**
 * Retorna true se a parada de Corte de Fita NÃO deve abater meta/disponibilidade
 * (Intervalo / Refeição em qualquer data, ou Troca de Jumbo a partir de 01/11/2026).
 */
export const isRibbonStopExcludedFromAbatement = (
  reasonText?: string,
  dateStr?: string
): boolean => {
  if (!reasonText) return false;
  if (isBreakOrMealStoppage(reasonText)) return true;
  const isFromNov2026 = !dateStr || dateStr >= BONUS_RULES_EFFECTIVE_DATE;
  if (isFromNov2026 && isRibbonIncludedInGoalStoppage(reasonText)) return true;
  return false;
};

/**
 * Calcula os minutos efetivos de parada do Corte de Fita separados por categoria
 * (Manutenção, Processo e Outros), já descontando Intervalo/Refeição, Troca de Jumbo
 * (>= 01/11/2026) e paradas marcadas como `noGoalAbatement`.
 */
export const getRibbonEffectiveCategoryStops = (entry: {
  date?: string;
  manutencaoMin?: number;
  processoMin?: number;
  outrosMin?: number;
  manutencaoMotivo?: string;
  processoMotivo?: string;
  outrosMotivo?: string;
  stoppedMinutes?: number;
  stoppedReason?: string;
}): RibbonEffectiveCategoryStopsResult => {
  const entryDate = entry?.date || '';

  const evalCat = (motivo: string | undefined, storedVal: number | undefined): number => {
    const storedMin = Math.max(0, Number(storedVal) || 0);
    const parsed = parseStopsFromField(motivo, storedMin);
    let parsedTotal = 0;
    let deductible = 0;

    if (parsed.length > 0) {
      parsed.forEach((p) => {
        const dur = Math.max(0, Number(p.durationMinutes) || 0);
        if (dur <= 0) return;
        parsedTotal += dur;
        if (p.noGoalAbatement) return;
        if (isRibbonStopExcludedFromAbatement(p.rawCombinedText || p.motivo, entryDate)) return;
        deductible += dur;
      });

      if (storedMin > parsedTotal) {
        const extra = storedMin - parsedTotal;
        const isWholeExcluded =
          typeof motivo === 'string' &&
          !motivo.trim().startsWith('[') &&
          isRibbonStopExcludedFromAbatement(motivo, entryDate);
        if (!isWholeExcluded) {
          deductible += extra;
        }
      }
      return Math.round(deductible);
    }

    if (storedMin > 0 && !isRibbonStopExcludedFromAbatement(motivo, entryDate)) {
      return Math.round(storedMin);
    }
    return 0;
  };

  const manutMin = evalCat(entry?.manutencaoMotivo, entry?.manutencaoMin);
  const procMin = evalCat(entry?.processoMotivo, entry?.processoMin);
  let outrosMin = evalCat(entry?.outrosMotivo, entry?.outrosMin);

  const rawCategorized =
    (Number(entry?.manutencaoMin) || 0) +
    (Number(entry?.processoMin) || 0) +
    (Number(entry?.outrosMin) || 0);
  const uncategorized = Math.max(0, (Number(entry?.stoppedMinutes) || 0) - rawCategorized);
  if (uncategorized > 0 && !isRibbonStopExcludedFromAbatement(entry?.stoppedReason, entryDate)) {
    outrosMin += Math.round(uncategorized);
  }

  return {
    manutMin,
    procMin,
    outrosMin,
    totalDeductibleMin: manutMin + procMin + outrosMin,
  };
};


