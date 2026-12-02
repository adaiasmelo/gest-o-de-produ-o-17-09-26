export interface LocalImprovedOption {
  style: string;
  text: string;
}

const WORD_CORRECTIONS: Record<string, string> = {
  // Erros comuns de digitação em chão de fábrica e acentuação PT-BR
  hou: 'houve',
  silindro: 'cilindro',
  silindros: 'cilindros',
  coretiva: 'corretiva',
  coretivo: 'corretivo',
  corecao: 'correção',
  corretivas: 'corretivas',
  solicuinado: 'solucionado',
  solicuinada: 'solucionada',
  solucinado: 'solucionado',
  solucinada: 'solucionada',
  soluciondo: 'solucionado',
  sistma: 'sistema',
  sitema: 'sistema',
  sistmas: 'sistemas',
  manutencao: 'manutenção',
  manutecao: 'manutenção',
  manutensao: 'manutenção',
  manuntecao: 'manutenção',
  manutencoes: 'manutenções',
  producao: 'produção',
  produsao: 'produção',
  producoes: 'produções',
  operacao: 'operação',
  operasao: 'operação',
  operacoes: 'operações',
  maquina: 'máquina',
  makina: 'máquina',
  maquinas: 'máquinas',
  extrusao: 'extrusão',
  espacador: 'espaçador',
  espacadores: 'espaçadores',
  lamina: 'lâmina',
  laminas: 'lâminas',
  peca: 'peça',
  pecas: 'peças',
  agua: 'água',
  oleo: 'óleo',
  enegia: 'energia',
  eletrica: 'elétrica',
  eletrico: 'elétrico',
  eletricas: 'elétricas',
  eletricos: 'elétricos',
  eletrisista: 'eletricista',
  mecanica: 'mecânica',
  mecanico: 'mecânico',
  mecanicas: 'mecânicas',
  mecanicos: 'mecânicos',
  pneumatica: 'pneumática',
  pneumatico: 'pneumático',
  pneumaticas: 'pneumáticas',
  pneumaticos: 'pneumáticos',
  hidraulica: 'hidráulica',
  hidraulico: 'hidráulico',
  hidraulicas: 'hidráulicas',
  hidraulicos: 'hidráulicos',
  automatica: 'automática',
  automatico: 'automático',
  automacao: 'automação',
  emergencia: 'emergência',
  periodo: 'período',
  periodos: 'períodos',
  periodica: 'periódica',
  periodico: 'periódico',
  tecnica: 'técnica',
  tecnico: 'técnico',
  tecnicas: 'técnicas',
  tecnicos: 'técnicos',
  horario: 'horário',
  horarios: 'horários',
  relatorio: 'relatório',
  relatorios: 'relatórios',
  diario: 'diário',
  diaria: 'diária',
  necessario: 'necessário',
  necessaria: 'necessária',
  necessarios: 'necessários',
  necessarias: 'necessárias',
  possivel: 'possível',
  impossivel: 'impossível',
  disponivel: 'disponível',
  indisponivel: 'indisponível',
  estavel: 'estável',
  instavel: 'instável',
  responsavel: 'responsável',
  responsaveis: 'responsáveis',
  variavel: 'variável',
  variaveis: 'variáveis',
  nivel: 'nível',
  niveis: 'níveis',
  numero: 'número',
  numeros: 'números',
  codigo: 'código',
  codigos: 'códigos',
  inicio: 'início',
  termino: 'término',
  proximo: 'próximo',
  proxima: 'próxima',
  proximos: 'próximos',
  proximas: 'próximas',
  ultimo: 'último',
  ultima: 'última',
  ultimos: 'últimos',
  ultimas: 'últimas',
  unico: 'único',
  unica: 'única',
  minimo: 'mínimo',
  minima: 'mínima',
  maximo: 'máximo',
  maxima: 'máxima',
  rapido: 'rápido',
  rapida: 'rápida',
  medio: 'médio',
  media: 'média',
  basico: 'básico',
  basica: 'básica',
  critico: 'crítico',
  critica: 'crítica',
  plastico: 'plástico',
  plastica: 'plástica',
  plasticos: 'plásticos',
  termico: 'térmico',
  termica: 'térmica',
  termicos: 'térmicos',
  termicas: 'térmicas',
  magnetico: 'magnético',
  magnetica: 'magnética',
  optico: 'óptico',
  optica: 'óptica',
  modulo: 'módulo',
  modulos: 'módulos',
  angulo: 'ângulo',
  diametro: 'diâmetro',
  parametro: 'parâmetro',
  parametros: 'parâmetros',
  manometro: 'manômetro',
  termometro: 'termômetro',
  valvula: 'válvula',
  valvulas: 'válvulas',
  helice: 'hélice',
  cabecote: 'cabeçote',
  canhao: 'canhão',
  balao: 'balão',
  tensao: 'tensão',
  pressao: 'pressão',
  vazao: 'vazão',
  fusao: 'fusão',
  oscilacao: 'oscilação',
  oscilacoes: 'oscilações',
  regualgem: 'regulagem',
  calibracao: 'calibração',
  lubrificacao: 'lubrificação',
  verificacao: 'verificação',
  inspecao: 'inspeção',
  intervencao: 'intervenção',
  intervencoes: 'intervenções',
  substituicao: 'substituição',
  reposicao: 'reposição',
  instalacao: 'instalação',
  configuracao: 'configuração',
  programacao: 'programação',
  preparacao: 'preparação',
  separacao: 'separação',
  fixacao: 'fixação',
  vedacao: 'vedação',
  refrigeracao: 'refrigeração',
  climatizacao: 'climatização',
  movimentacao: 'movimentação',
  alimentacao: 'alimentação',
  expedicao: 'expedição',
  liberacao: 'liberação',
  finalizacao: 'finalização',
  inicializacao: 'inicialização',
  estabilizacao: 'estabilização',
  descontaminacao: 'descontaminação',
  alteracao: 'alteração',
  alteracoes: 'alterações',
  variacao: 'variação',
  variacoes: 'variações',
  formulacao: 'formulação',
  transicao: 'transição',
  condicao: 'condição',
  condicoes: 'condições',
  situacao: 'situação',
  solucao: 'solução',
  solucoes: 'soluções',
  atencao: 'atenção',
  reuniao: 'reunião',
  informacao: 'informação',
  informacoes: 'informações',
  observacao: 'observação',
  observacoes: 'observações',
  justficativa: 'justificativa',
  refeicao: 'refeição',
  nao: 'não',
  tambem: 'também',
  tbm: 'também',
  tb: 'também',
  ja: 'já',
  ate: 'até',
  apos: 'após',
  atraves: 'através',
  alem: 'além',
  porem: 'porém',
  entao: 'então',
  estao: 'estão',
  sao: 'são',
  serao: 'serão',
  estara: 'estará',
  sera: 'será',
  havera: 'haverá',
  tera: 'terá',
  dara: 'dará',
  fara: 'fará',
  podera: 'poderá',
  devera: 'deverá',
  precisara: 'precisará',
  voltara: 'voltará',
  materia: 'matéria',
  materias: 'matérias',
  primaria: 'primária',
  secundaria: 'secundária',
  padrao: 'padrão',
  padroes: 'padrões',
  tolerancia: 'tolerância',
  eficiencia: 'eficiência',
  frequencia: 'frequência',
  sequencia: 'sequência',
  ocorrencia: 'ocorrência',
  ocorrencias: 'ocorrências',
  consequencia: 'consequência',
  assistencia: 'assistência',
  resistencia: 'resistência',
  potencia: 'potência',
  aderencia: 'aderência',
  divergencia: 'divergência',
  ausencia: 'ausência',
  presenca: 'presença',
  diferenca: 'diferença',
  experiencia: 'experiência',
  referencia: 'referência',
  transferencia: 'transferência',
  interferencia: 'interferência',
  fucionando: 'funcionando',
  fucionou: 'funcionou',
  fucionamento: 'funcionamento',
  poblema: 'problema',
  poblemas: 'problemas',
  dificudade: 'dificuldade',
  produtivdade: 'produtividade',
  qualide: 'qualidade',
  velocidde: 'velocidade',
  temperatra: 'temperatura',
  espessra: 'espessura',
  equipamnto: 'equipamento',
  concerto: 'conserto',
  concertado: 'consertado',
  concertada: 'consertada',
  concertar: 'consertar',
  escesso: 'excesso',
  exesso: 'excesso',
  acontcendo: 'acontecendo',
  aruela: 'arruela',
  aruelas: 'arruelas',
  rolamnto: 'rolamento',
  censor: 'sensor',
  censores: 'sensores',
  invesor: 'inversor',
  estera: 'esteira',
  celadora: 'seladora',
  celador: 'selador',
  bubina: 'bobina',
  bubinas: 'bobinas',
  desalinhamnto: 'desalinhamento',
  intupimento: 'entupimento',
  intupido: 'entupido',
  intupida: 'entupida',
  intupiu: 'entupiu',
  vasamento: 'vazamento',
  vasando: 'vazando',
  rompimnto: 'rompimento',
  aquecimnto: 'aquecimento',
  resfriamnto: 'resfriamento',
  desligamnto: 'desligamento',
  acionamnto: 'acionamento',
  travamnto: 'travamento',
  estiramnto: 'estiramento',
  alinhamnto: 'alinhamento',
  acabamnto: 'acabamento',
  abastecimnto: 'abastecimento',
  acompanhamnto: 'acompanhamento',
  tres: 'três',
  varios: 'vários',
  varias: 'várias',
  proprio: 'próprio',
  propria: 'própria',
  pq: 'porque',
  vc: 'você',
  qdo: 'quando',
  mto: 'muito',
  pra: 'para',
  tava: 'estava',
  tavam: 'estavam',
  previa: 'prévia',
  previo: 'prévio',
  fabrica: 'fábrica',
  fabricacao: 'fabricação',
  analise: 'análise',
  diagnostico: 'diagnóstico',
  historico: 'histórico',
  logistica: 'logística',
  inventario: 'inventário',
  auditoria: 'auditoria',
  area: 'área',
  areas: 'áreas',
  serie: 'série',
  forca: 'força',
  peculiar: 'peculiar',
  atraso: 'atraso',
  revisao: 'revisão',
  prevencao: 'prevenção',
  protecao: 'proteção',
  seguranca: 'segurança',
  mudanca: 'mudança',
  mudancas: 'mudanças',
  balanca: 'balança',
  alavanca: 'alavanca',
  tracao: 'tração',
  rotacao: 'rotação',
  vibracao: 'vibração',
  contaminacao: 'contaminação',
  deformacao: 'deformação',
  oxidacao: 'oxidação',
  corrosao: 'corrosão',
  obstrucao: 'obstrução',
  interrupcao: 'interrupção',
  reducao: 'redução',
  elevacao: 'elevação',
  compensacao: 'compensação',
  sincronizacao: 'sincronização',
  comunicacao: 'comunicação',
  sinalizacao: 'sinalização',
  iluminacao: 'iluminação',
  ventilacao: 'ventilação',
  exaustao: 'exaustão',
  succao: 'sucção',
  injecao: 'injeção',
  compactacao: 'compactação',
  embalagem: 'embalagem',
  paletizacao: 'paletização',
  identificacao: 'identificação',
  etiquetagem: 'etiquetagem',
  pesagem: 'pesagem',
  dosagem: 'dosagem',
  mistura: 'mistura',
  resina: 'resina',
  adesivo: 'adesivo',
  tubete: 'tubete',
  tubetes: 'tubetes',
  refile: 'refile',
  borda: 'borda',
  bordas: 'bordas',
};

function preserveCase(original: string, replacement: string): string {
  if (!original) return replacement;
  if (original === original.toUpperCase() && original.length > 1) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function normalizeSpacingAndPunctuation(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])([^\s\d.,;:!?])/g, '$1 $2')
    .replace(/\.{2,}/g, '.')
    .replace(/,\s*,+/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function applyOrthographicAndPhraseFixes(rawText: string): string {
  let text = normalizeSpacingAndPunctuation(rawText);

  // Abreviações comuns antes da normalização de palavras
  text = text
    .replace(/\bc\/\s*/gi, 'com ')
    .replace(/\bs\/\s*/gi, 'sem ')
    .replace(/\bpro\b/gi, (m) => preserveCase(m, 'para o'))
    .replace(/\bpros\b/gi, (m) => preserveCase(m, 'para os'))
    .replace(/\bpras\b/gi, (m) => preserveCase(m, 'para as'))
    .replace(/\ba gnt\b/gi, (m) => preserveCase(m, 'a equipe'));

  // Substituição léxica segura preservando pontuação e caixa
  text = text.replace(/[\p{L}]+/gu, (word) => {
    const lower = word.toLowerCase();
    const corrected = WORD_CORRECTIONS[lower];
    return corrected ? preserveCase(word, corrected) : word;
  });

  // Correções contextuais de "esta" -> "está" quando seguido de verbo/preposição/estado
  text = text.replace(
    /\b(não\s+)?esta(\s+(?:com|sem|em|sendo|parado|parada|apresentando|funcionando|ocorrendo|rodando|aquecendo|vazando|travando|solto|solta|desalinhado|desalinhada|quebrado|quebrada|danificado|danificada|oscilando|fora|em\s+aberto|em\s+manutenção|aguardando|pronto|pronta|normalizado|normalizada))\b/gi,
    (_m, neg = '', rest) => `${neg}${preserveCase(_m.trim().startsWith('E') ? 'E' : 'e', 'está')}${rest}`
  );

  // Correções de pronomes reflexivos e construções frequentes de relatos de operadores
  text = text
    .replace(/\b(estava|estavam|ficou|ficaram|continua|continuam|está|estão)\s+e\s+(ajustando|encaixando|alinhando|soltando|rompendo|movimentando|deslocando|desprendendo|travando)\b/gi, '$1 se $2')
    .replace(/\bpraticamente\s+durante\s+todo\s+o\s+turno\b/gi, 'durante praticamente todo o turno')
    .replace(/,\s*isso\s+(comprometeu|afetou|gerou|causou|ocasionou|impediu|prejudicou|impactou|reduziu)\b/gi, ', o que $1')
    .replace(/\.\s*isso\s+(comprometeu|afetou|gerou|causou|ocasionou|impediu|prejudicou|impactou|reduziu)\b/gi, ', o que $1')
    .replace(/\b(selador|cilindro|enrolador|rebobinador|cabeçote|esteira|cortadeira|extrusora)\s+(os\s+rolos|as\s+fitas|as\s+bobinas|o\s+filme|o\s+material|a\s+máquina|a\s+linha)\b/gi, '$1; $2')
    .replace(/(?<!,\s)\b(por\s+serem\s+\p{L}+|por\s+ser\s+\p{L}+)\b(?!\s*,)/giu, ', $1,')
    .replace(/\b(para\s+o\s+\p{L}+|para\s+a\s+\p{L}+)\s+(amassando|danificando|rompendo|travando|gerando|causando|ocasionando|provocando|desalinhando|rasgando|queimando)\b/giu, '$1, $2')
    .replace(/(^|[.!?]\s+)manutenção\s+(acompanhou|atuou|realizou|fez|verificou|interveio|ajustou|trocou|corrigiu)\b/gi, '$1A equipe de manutenção $2')
    .replace(/\bmanutenção\s+fez\b/gi, 'equipe de manutenção realizou')
    .replace(/\bfoi\s+feito\s+(a\s+troca|a\s+limpeza|a\s+regulagem|a\s+manutenção|a\s+substituição|a\s+verificação)\b/gi, 'foi realizada $1')
    .replace(/\bfoi\s+feito\s+(o\s+ajuste|o\s+alinhamento|o\s+reparo|o\s+conserto|o\s+aperto|o\s+setup)\b/gi, 'foi realizado $1');

  // Limpa possíveis duplas vírgulas ou espaços extras gerados pelas regras
  text = normalizeSpacingAndPunctuation(text)
    .replace(/,\s*;/g, ';')
    .replace(/;\s*,/g, ';')
    .replace(/,\s*\./g, '.')
    .replace(/^\s*,\s*/, '');

  // Capitalização após início de frase / ponto final / exclamação / interrogação
  text = text.replace(/(^|[.!?]\s+)(\p{L})/gu, (_m, sep, ch) => `${sep}${ch.toUpperCase()}`);

  if (text && !/[.!?]$/.test(text)) {
    text += '.';
  }

  return text;
}

function lowerFirstIfNotAcronym(text: string): string {
  if (!text) return text;
  if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}\b/.test(text)) return text;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function buildDirectVersion(polished: string, seed: number): string {
  let concise = polished
    .replace(/^Durante\s+esse\s+período,?\s*/i, '')
    .replace(/^Durante\s+o\s+período,?\s*/i, '')
    .replace(/^No\s+dia\s+de\s+hoje,?\s*/i, '')
    .replace(/^Neste\s+turno,?\s*/i, '')
    .replace(/\bnesse\s+processo\b/gi, 'no processo')
    .replace(/\bdurante\s+praticamente\s+todo\s+o\s+turno\b/gi, 'ao longo do turno')
    .replace(/\bA\s+equipe\s+de\s+manutenção\s+acompanhou\b/gi, 'Manutenção acompanhou')
    .replace(/\bo\s+que\s+comprometeu\s+a\s+produtividade\s+do\s+dia\b/gi, 'impactando a produtividade do dia')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (concise) {
    concise = concise.charAt(0).toUpperCase() + concise.slice(1);
    if (!/[.!?]$/.test(concise)) concise += '.';
  }

  // Garante diferenciação clara em relação à opção 1
  if (concise.toLowerCase() === polished.toLowerCase()) {
    const prefixes = [
      'Ocorrência registrada: ',
      'Resumo operacional: ',
      'Registro objetivo: '
    ];
    const prefix = prefixes[seed % prefixes.length];
    return `${prefix}${lowerFirstIfNotAcronym(concise)}`;
  }

  if (seed % 2 === 1) {
    return `Resumo operacional: ${lowerFirstIfNotAcronym(concise)}`;
  }

  return concise;
}

function getDomainReportPrefix(category: string, context: string, seed: number): string {
  const combined = `${category} ${context}`.toLowerCase();

  if (combined.includes('manutencao') || combined.includes('ecobm')) {
    const list = [
      'Intervenção de manutenção registrada: ',
      'Relato técnico de manutenção: ',
      'Ocorrência de manutenção em linha: '
    ];
    return list[seed % list.length];
  }

  if (combined.includes('processo')) {
    const list = [
      'Ocorrência de processo produtivo: ',
      'Registro técnico de processo: ',
      'Desvio operacional de processo: '
    ];
    return list[seed % list.length];
  }

  if (combined.includes('ecoa') || combined.includes('ecob') || combined.includes('borra') || combined.includes('perda')) {
    const list = [
      'Justificativa de perda de material: ',
      'Registro técnico de refugo/perda: ',
      'Apontamento de perda operacional: '
    ];
    return list[seed % list.length];
  }

  if (combined.includes('fita')) {
    const list = [
      'Registro operacional no setor de Corte de Fita: ',
      'Ocorrência operacional registrada em linha: ',
      'Apontamento técnico de parada: '
    ];
    return list[seed % list.length];
  }

  const defaults = [
    'Registro de ocorrência operacional: ',
    'Relato técnico para acompanhamento gerencial: ',
    'Apontamento operacional consolidado: '
  ];
  return defaults[seed % defaults.length];
}

function buildManagerialVersion(polished: string, category: string, context: string, seed: number): string {
  const prefix = getDomainReportPrefix(category, context, seed);
  let body = polished
    .replace(/^Durante\s+esse\s+período,?\s*/i, 'no período apontado, ')
    .replace(/\bna\s+frente\s+do\b/gi, 'na região frontal do')
    .replace(/\bna\s+frente\s+da\b/gi, 'na região frontal da')
    .replace(/\bque\s+empurra\b/gi, 'responsável pelo avanço de')
    .replace(/\bresponsável\s+pelo\s+avanço\s+de\s+os\b/gi, 'responsável pelo avanço dos')
    .replace(/\bresponsável\s+pelo\s+avanço\s+de\s+as\b/gi, 'responsável pelo avanço das')
    .replace(/\bresponsável\s+pelo\s+avanço\s+de\s+o\b/gi, 'responsável pelo avanço do')
    .replace(/\bresponsável\s+pelo\s+avanço\s+de\s+a\b/gi, 'responsável pelo avanço da')
    .replace(/\bcomprometeu\s+a\s+produtividade\s+do\s+dia\b/gi, 'resultando em impacto direto na produtividade diária')
    .replace(/\s{2,}/g, ' ')
    .trim();

  body = lowerFirstIfNotAcronym(body);
  if (!/[.!?]$/.test(body)) {
    body += '.';
  }

  return `${prefix}${body}`;
}

function buildTechnicalVersion(polished: string, seed: number): string {
  if (seed === 0) {
    return polished;
  }

  // Variação sutil quando o usuário clica em "Gerar novas"
  let variant = polished
    .replace(/^Durante\s+esse\s+período,?\s*/i, 'No decorrer do período apontado, ')
    .replace(/\bhouve\s+manutenção\s+constante\b/gi, 'foram necessárias intervenções contínuas de manutenção')
    .replace(/\bnão\s+estavam\s+se\s+ajustando\s+perfeitamente\b/gi, 'apresentaram dificuldade de ajuste adequado')
    .replace(/\bcomprometeu\s+a\s+produtividade\s+do\s+dia\b/gi, 'afetou diretamente a produtividade do turno');

  if (variant.toLowerCase() === polished.toLowerCase()) {
    return `No período informado, ${lowerFirstIfNotAcronym(polished)}`;
  }

  return variant;
}

/**
 * Corretor e estruturador local em PT-BR para justificativas industriais.
 * Garante funcionamento imediato diretamente no sistema (3 opções distintas)
 * preservando rigorosamente todos os fatos, números e peças informados pelo operador.
 */
export function improveJustificationLocally(
  rawText: string,
  category = '',
  context = '',
  variationSeed = 0
): LocalImprovedOption[] {
  const cleanedBase = applyOrthographicAndPhraseFixes(rawText);
  const technical = buildTechnicalVersion(cleanedBase, variationSeed);
  const direct = buildDirectVersion(cleanedBase, variationSeed);
  const managerial = buildManagerialVersion(cleanedBase, category, context, variationSeed);

  return [
    { style: 'Técnica e Detalhada', text: technical },
    { style: 'Direta e Objetiva', text: direct },
    { style: 'Gerencial / Relatório', text: managerial },
  ];
}

/**
 * Aprimoramento local em PT-BR para descrições de causa/problema na aba de Manutenção.
 */
export function polishMaintenanceCauseLocally(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  return applyOrthographicAndPhraseFixes(trimmed);
}
