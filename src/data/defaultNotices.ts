import { CompanyNotice } from '../types';
import cafeteriaTreeImg from '../assets/christmas/cafeteria-tree.png';

export const CHRISTMAS_RH_NOTICE_ID = 'rh_natal_manupackaging_2026';

export const CHRISTMAS_RH_NOTICE: CompanyNotice = {
  id: CHRISTMAS_RH_NOTICE_ID,
  category: 'rh',
  theme: 'christmas',
  title: 'Feliz Natal e Boas Festas!',
  subtitle: 'Manupackaging Fitasa & Amazônia',
  badgeText: 'MENSAGEM DE NATAL · RH',
  priority: 'info',
  date: 'Natal 2026',
  description:
    'Agradecemos a cada colaborador pelo empenho, dedicação e trabalho em equipe ao longo de todo este ano.\n\nAssim como nossa árvore montada com o fruto do nosso próprio trabalho, cada conquista reflete a força da nossa união. Desejamos a você e à sua família um Natal iluminado e um Ano Novo repleto de saúde, paz e sucesso!',
  imageUrl: cafeteriaTreeImg,
  imageCaption: 'Árvore de Natal Manupackaging · Boas Festas',
};

export const DEFAULT_COMPANY_NOTICES: CompanyNotice[] = [
  CHRISTMAS_RH_NOTICE,
  {
    id: 'rh_default_1',
    category: 'rh',
    title: 'Comunicado RH: Banco de Horas e Holerites do Mês',
    subtitle: 'Gestão de Pessoas & Benefícios',
    badgeText: 'COMUNICADO DE RH',
    priority: 'high',
    date: 'Julho/2026',
    description: 'Os comprovantes de ponto e demonstrativos de pagamento do mês já estão disponíveis no portal do colaborador e na recepção do RH. Dúvidas sobre escalas de plantão ou banco de horas devem ser alinhadas com a supervisão de turno.',
    imageUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Reunião semanal de alinhamento com a equipe industrial',
  },
  {
    id: 'rh_default_2',
    category: 'rh',
    title: 'Programa de Treinamento e Capacitação Operacional',
    subtitle: 'Desenvolvimento Profissional Contínuo',
    badgeText: 'QUALIFICAÇÃO',
    priority: 'info',
    date: 'Agosto/2026',
    description: 'Abertas as inscrições para o novo módulo de aperfeiçoamento técnico em Troca Rápida de Matriz e Ajuste de Tensão no Corte de Fita. Procure o setor de Recursos Humanos para efetuar a sua inscrição.',
    imageUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Capacitação prática no chão de fábrica',
  },
  {
    id: 'safety_default_1',
    category: 'safety',
    title: 'Campanha CIPA: Uso Obrigatório de EPIs no Chão de Fábrica',
    subtitle: 'Segurança em Primeiro Lugar',
    badgeText: 'EPI OBRIGATÓRIO • CIPA',
    priority: 'high',
    date: 'Permanente',
    description: 'Protetor auricular, óculos de proteção, calçado com biqueira de aço e luvas anticorte são OBRIGATÓRIOS em todas as áreas da Extrusão e do Corte de Fita. Mantenha os equipamentos ajustados e limpos durante todo o turno.',
    imageUrl: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Equipamentos de Proteção Individual em conformidade com as NRs',
  },
  {
    id: 'safety_default_2',
    category: 'safety',
    title: 'Meta Zero Acidentes: 180 Dias Sem Acidentes com Afastamento',
    subtitle: 'Conquista Coletiva da Fábrica',
    badgeText: 'META ZERO ACIDENTES',
    priority: 'info',
    date: 'Julho/2026',
    description: 'Parabéns a toda a equipe pelo empenho e atenção diária na organização dos postos de trabalho (5S) e identificação preventiva de riscos no processo.',
    imageUrl: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=80',
    imageCaption: 'Compromisso diário com a prevenção de riscos e inspeção visual',
  },
];
