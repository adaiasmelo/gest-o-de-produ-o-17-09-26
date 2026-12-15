import { QualityOccurrenceStatus } from '../types';

export interface QualityOccurrenceCatalogItem {
  code: string;
  description: string;
}

// Tabela oficial da aba "Base" da planilha Acompanhamento de Ocorrências
export const QUALITY_OCCURRENCE_CATALOG: QualityOccurrenceCatalogItem[] = [
  { code: '1', description: 'Falta de Cola' },
  { code: '2', description: 'Muita Cola' },
  { code: '3', description: 'Variação de espessura' },
  { code: '4', description: 'Jumbo com tubo amassado' },
  { code: '5', description: 'Jumbo com tubo deslocado' },
  { code: '6', description: 'Jumbo com parede irregular' },
  { code: '7', description: 'Jumbo com excesso de massa' },
  { code: '8', description: 'Jumbo com o filme fofo' },
  { code: '9', description: 'Jumbo com sujeira' },
  { code: '10', description: 'Jumbo com buracos' },
  { code: '11', description: 'Jumbo com comprimentos entre 510mm e 490mm' },
  { code: '12', description: 'Jumbo amarelado' },
  { code: '13', description: 'Jumbo Fora do peso' },
];

// Lista oficial de validação de dados (Coluna W - Status)
export const QUALITY_STATUS_OPTIONS: QualityOccurrenceStatus[] = [
  'Em análise',
  'Aguardando informação',
  'Plano de ação',
  'Respondida',
  'Concluída',
  'Cancelada',
];

// Mapeamento oficial Coluna N (Número) -> Coluna O (Máquina Convertida)
export const QUALITY_MACHINE_NUMBER_MAP: Record<string, string> = {
  '10': 'LRF-0010 (HP)',
  '11': 'LRF-0011 (500 SAT) NOEL',
  '12': 'LRF-0012 (PRIMPLAST)',
  '51': 'LRF-0051 (JMK)',
  '53': 'LRF-0053 (MSR-600)',
  '54': 'LRF-0054 (REBOMIL)',
  'N/A': 'N/A',
};

export const QUALITY_MACHINE_OPTIONS: string[] = [
  'LRF-0010 (HP)',
  'LRF-0011 (500 SAT) NOEL',
  'LRF-0012 (PRIMPLAST)',
  'LRF-0051 (JMK)',
  'LRF-0053 (MSR-600)',
  'LRF-0054 (REBOMIL)',
  'N/A',
];

export const QUALITY_REQUESTER_SUGGESTIONS: string[] = [
  'Qualidade Curitiba',
  'Qualidade Manaus',
  'M N Comercio',
  'TECHMAX',
];

export const QUALITY_SUPPLIER_SUGGESTIONS: string[] = [
  'MANAUS',
  'ARGENTINA',
  'MDG',
  'MPA',
];

export const QUALITY_PRODUCT_SUGGESTIONS: string[] = [
  'STRETCH FIL. 3"500X17 MAQ ATX/50 LIQ - MANAUS',
  'STRETCH FIL. 3"500X17 MAQ LC3/50 LIQ - MANAUS',
  'STRETCH FIL. 3"500X19 MAQ ATX/50 - MANAUS',
  'STRETCH FIL. 3"500X19 MAQ ATX/50 LIQ - MANAUS',
  'STRETCH FIL. 3"500X19 MAQ LC3/50 LIQ - MANAUS',
  'STRETCH FIL. 3"500X23 MAQ LC2/50 MANAUS DCRE',
  'FITA PP AA 40 TR 144X1200 - M',
  'FITA AA40 TR',
  'ATX 15 MICRAS DA ARGENTINA',
  'ATX 17',
  'ATX 19',
  'ATX 25/ARGENTINA',
  'LC3 23',
];

// Orientações oficiais da aba "Orientação Qualidade"
export const QUALITY_FIELD_GUIDANCE = {
  analiseQualidade: 'Registrar a avaliação técnica e verificações realizadas.',
  causaRaiz: 'Informar a causa identificada ou o andamento da investigação.',
  acaoCorretivaPreventiva: 'Descrever as ações e medidas para evitar recorrência.',
  respostaCliente: 'Redigir o retorno formal, objetivo e baseado em evidências.',
  responsavelResposta: 'Nome do responsável pelo retorno.',
  prazoResposta: 'Prazo definido para envio do retorno.',
  dataResposta: 'Data do envio ao cliente.',
  status: 'Selecionar o status atual do tratamento da ocorrência.',
  evidenciaAnexo: 'Informar relatório, fotos, laudo ou e-mail de suporte (ex.: 02. FMQ-028).',
};

export const PT_BR_MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

export function deriveDateParts(dateStr: string): { mesNumero: string; mesNome: string; ano: string } {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { mesNumero: '', mesNome: '', ano: '' };
  }
  const [yearStr, monthStr] = dateStr.split('-');
  const monthIdx = Number(monthStr) - 1;
  if (monthIdx < 0 || monthIdx > 11) {
    return { mesNumero: '', mesNome: '', ano: yearStr || '' };
  }
  return {
    mesNumero: String(monthIdx + 1),
    mesNome: PT_BR_MONTH_NAMES[monthIdx],
    ano: yearStr,
  };
}

export function formatQualityDateBR(dateStr?: string): string {
  if (!dateStr) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

export function parseJumbosNumeric(raw: string): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  if (/^\d+(\s*\+\s*\d+)+$/.test(trimmed)) {
    return trimmed
      .split('+')
      .reduce((acc, part) => acc + (Number(part.trim()) || 0), 0);
  }
  const asNum = Number(trimmed.replace(',', '.'));
  return Number.isFinite(asNum) && asNum > 0 ? Math.round(asNum) : 0;
}
