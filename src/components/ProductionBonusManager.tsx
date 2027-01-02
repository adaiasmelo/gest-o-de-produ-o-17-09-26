import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Award, AlertTriangle, CheckCircle2, XCircle, Clock, FileText, 
  Calendar, Filter, Search, Plus, Trash2, ArrowLeft,
  ShieldAlert, FileCheck, Users, Printer, ChevronDown, 
  X, Info, Layers, AlertOctagon, HelpCircle, FileSpreadsheet,
  SlidersHorizontal, HardHat, Briefcase, Palmtree, Download,
  ExternalLink, Check, DollarSign, Activity, Zap,
  Timer, Gauge, Scale, Sparkles, CheckSquare, Wrench, PlayCircle, LogOut, MonitorPlay, Pencil, BookOpen, Eye, Package
} from 'lucide-react';
import { Employee, PersonnelLog, RibbonCuttingEntry, Vacation } from '../types';
import { isOperatorOnVacation } from '../utils/vacationUtils';
import {
  fetchCollectionSmartFromSupabase,
  saveKvCollectionToSupabase
} from '../lib/supabase';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BiAnalyticsView } from './BiAnalyticsView';
import { BonusRulesPresentationModal } from './BonusRulesPresentationModal';
import { BonusTechnicalManualModal } from './BonusTechnicalManualModal';
import { downloadBonusTechnicalManualDocx } from '../utils/bonusManualDocx';
import { generateConsolidatedBonusReportPDF } from '../utils/consolidatedBonusReportPdf';
import { getRibbonShiftConfigForDate } from '../utils/ribbonStandardGoals';
import { formatEntryMaterialSummary, formatMaterialWithThickness } from '../utils/extrusionMaterialUtils';
import { 
  parseStopsFromField, 
  evaluateCleaningStoppages, 
  evaluateExtrusionStoppageAbatement,
  evaluateEremaProductivityAndStops,
  isCleaningStoppageReason,
  isBreakOrMealStoppage,
  isRibbonIncludedInGoalStoppage,
  calculateTapeLostM2,
  evaluateTapeProductivityAndLosses,
  DailyGoalAuditItem,
  evaluateEmployeeDailyGoalEntry,
  evaluateEcoAForBonus,
  BONUS_CRITERIA_WEIGHTS,
  BONUS_CRITERIA_DEFINITIONS,
  BonusCriterionKey,
  calculateProportionalWastePenalty,
  calculateCleaningExcessPenaltyPct,
  classifyBonusIncident,
  isNewBonusRulesCycle,
  isNewBonusRulesDate,
  getDefaultIncidentPenaltyPercent
} from '../utils/bonusRuleHelpers';

export type BonusIncidentType = 
  | 'atestado' 
  | 'falta_injustificada' 
  | 'falta_justificada' 
  | 'advertencia_escrita'
  | 'atraso_10min'
  | 'hora_extra_nao_autorizada'
  | 'atraso_injustificado' 
  | 'atraso_justificado' 
  | 'saida_mais_cedo'
  | 'saida_nao_comunicada'
  | 'uso_celular'
  | 'uso_celular_reincidente'
  | 'fumar_trabalho'
  | 'fumar_reincidente'
  | 'nao_uso_epi'
  | 'nao_uso_epi_reincidente'
  | 'devolucao_externa'
  | 'reclamacao_interna'
  | 'mau_preenchimento'
  | 'materia_prima_molhada'
  | 'parada_limpeza_nao_realizada'
  | 'limpeza_excessiva'
  | 'partida_demorada'
  | 'meta_maquina_nao_atingida'
  | 'informacao_falsa'
  | 'outra';

export interface BonusIncident {
  id: string;
  employeeId?: string; // Colaborador individual (se aplicável)
  employeeName: string;
  registration?: string;
  sector: string;
  machine?: string;
  shift?: string;
  type: BonusIncidentType;
  date: string; // YYYY-MM-DD
  cyclePeriod: string; // ex: "2026-10"
  description: string;
  documentNumber?: string; // Número do atestado, CID ou protocolo
  documentDetails?: string; // Nome da instituição, médico ou observação de documento
  isJustified: boolean;
  notifiedManager?: boolean; // Se comunicou o gestor direto ou saiu sem avisar
  targetMachine?: string; // Se a ocorrência foi por máquina (ex: 'Cast 1', 'Cast 2')
  targetShift?: string; // Se for para turno específico (ex: 'Diurno', 'Noturno' ou 'Todos')
  penaltyRatePercent?: number; // Desconto imposto (ex: 10% para saída comunicada, 35% sem avisar, 100% atestado)
  registeredBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MachineGoalConfig {
  id: string; // ex: "Cast 1_Diurno_2026-10" ou "Cast 1_2026-10"
  machine: string; // "Cast 1", "Cast 2", "Erema 1", "Ghezzi", "Lintech", "Wutec"
  shift: string; // "Todos", "Diurno", "Noturno", "Comercial"
  cyclePeriod: string;
  targetKgPerHour?: number; // Quilo-hora nominal configurado (ex: 1000 kg/h)
  shiftHours?: number; // Duração do turno de referência (padrão 12h)
  targetShiftNetKg?: number; // Meta calculada em 12 horas (ex: 1000 * 12 = 12.000 kg)
  materialType?: string; // Material em produção (ex: "LC3 (1000 kg/h)", "LC2 (900 kg/h)", "ATX (850 kg/h)")
  maxCleaningMin?: number; // Tolerância máxima de parada de limpeza (padrão 30 min)
  maxStartupMin?: number; // Tolerância máxima de partida de máquina (padrão 45 min)
  maxLossPercent?: number; // Tolerância máxima de perdas (padrão 3.5%)
  goalMet: boolean; // Se a meta de produção do turno foi cumprida
  abatementPercent: number; // Percentual a abater da equipe (padrão 30%)
  notes?: string;
  updatedAt?: string;
}

interface ProductionBonusManagerProps {
  employees: Employee[];
  productionData?: any[];
  ribbonEntries?: RibbonCuttingEntry[];
  goals?: Record<string, number>;
  onClose: () => void;
  canManage: boolean;
  isReadOnly?: boolean;
  onBlockedAction?: () => void;
  loggedUser?: { username?: string; name?: string; role?: string } | null;
  dashboardMonth?: string;
  onMonthChange?: (month: string) => void;
  wasteLimit?: number;
  vacations?: Vacation[];
  personnelLogs?: PersonnelLog[];
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

export const DEFAULT_MACHINES = ["Cast 1", "Cast 2", "Erema", "Erema 1", "Ghezzi", "Lintech", "Wutec"];
export const DEFAULT_SHIFTS = ["Todos", "Diurno", "Noturno", "Comercial"];

export const DEFAULT_MACHINE_TARGETS: Record<string, { 
  kgPerHour: number; 
  material: string; 
  shiftHours: number;
  maxCleaningMin: number; 
  maxStartupMin: number; 
  maxLossPercent: number;
  recommendedAbatement: number;
}> = {
  'Cast 1': { kgPerHour: 1000, material: 'Stretch LC3 (1.000 kg/h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 45, maxLossPercent: 8.0, recommendedAbatement: 30 },
  'Cast 2': { kgPerHour: 850, material: 'Stretch LC2 (850 kg/h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 45, maxLossPercent: 8.0, recommendedAbatement: 30 },
  'Erema': { kgPerHour: 216.67, material: 'Recuperado Erema (2.600 kg / 12h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 60, maxLossPercent: 8.0, recommendedAbatement: 25 },
  'Erema 1': { kgPerHour: 216.67, material: 'Recuperado Erema (2.600 kg / 12h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 60, maxLossPercent: 8.0, recommendedAbatement: 25 },
  'Ghezzi': { kgPerHour: 500, material: 'Fita Stretch Comercial (500 kg/h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 30, maxLossPercent: 8.0, recommendedAbatement: 30 },
  'Lintech': { kgPerHour: 450, material: 'Fita Lintech Comercial (450 kg/h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 30, maxLossPercent: 8.0, recommendedAbatement: 30 },
  'Wutec': { kgPerHour: 400, material: 'Fita Wutec Comercial (400 kg/h)', shiftHours: 12, maxCleaningMin: 30, maxStartupMin: 30, maxLossPercent: 8.0, recommendedAbatement: 30 }
};

export const MATERIAL_PRESETS = [
  { name: 'Stretch LC3 (Alta Velocidade)', defaultKgH: 1000, machine: 'Cast 1' },
  { name: 'Stretch LC2 (Padrão)', defaultKgH: 900, machine: 'Cast 1 / Cast 2' },
  { name: 'Stretch ATX (Especial)', defaultKgH: 850, machine: 'Cast 2' },
  { name: 'Stretch ATX Plus', defaultKgH: 800, machine: 'Cast 2' },
  { name: 'Recuperado Erema', defaultKgH: 350, machine: 'Erema 1' },
  { name: 'Corte de Fita Bobina Grossa', defaultKgH: 500, machine: 'Cortadeiras' },
  { name: 'Corte de Fita Manual', defaultKgH: 420, machine: 'Cortadeiras' }
];

// Helper formats identical to BiAnalyticsView
const formatWeight = (val: number | null | undefined) => {
  const num = Number(val);
  if (isNaN(num)) return '0 Kg';
  const absVal = Math.abs(num);
  if (absVal >= 1000) {
    return (num / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).replace(',', '.') + ' T';
  }
  return num.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' Kg';
};

const formatPercent = (val: number | null | undefined) => {
  const num = Number(val);
  if (isNaN(num)) return '0,00%';
  return `${num.toFixed(2).replace('.', ',')}%`;
};

const normalizePersonName = (name?: string | null): string => {
  if (!name) return '';
  return String(name)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

const normalizeRegistration = (reg?: string | null): string => {
  if (!reg) return '';
  const cleaned = String(reg).trim().toUpperCase().replace(/^0+(?=\d)/, '');
  if (!cleaned || ['-', '—', 'N/A', 'S/M', 'SEM MATRICULA', '0'].includes(cleaned)) return '';
  return cleaned;
};

const isPlaceholderEmployeeName = (normalizedName: string): boolean => {
  if (!normalizedName) return true;
  return (
    normalizedName.includes('vaga disponivel') ||
    normalizedName.includes('em contratacao') ||
    normalizedName.includes('vaga aberta') ||
    normalizedName.includes('vaga excluida') ||
    normalizedName.includes('sem operador') ||
    normalizedName === '-' ||
    normalizedName === '---'
  );
};

const normalizeTextSimple = (val?: string | null): string => {
  if (!val) return '';
  return String(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
};

const isLeadershipEmployee = (e?: Partial<Employee> | null): boolean => {
  if (!e) return false;
  const secNorm = normalizeTextSimple(e.sector);
  if (secNorm === 'lideranca' || secNorm.includes('lideran') || secNorm === 'gestao') {
    return true;
  }
  const roleNorm = normalizeTextSimple(e.role);
  if (
    roleNorm.includes('lider') ||
    roleNorm.includes('supervisor') ||
    roleNorm.includes('coordenador') ||
    roleNorm.includes('gerente')
  ) {
    return true;
  }
  return false;
};

const normalizeSectorCategory = (sector?: string | null, machine?: string | null): string => {
  const s = normalizeTextSimple(sector);
  const m = normalizeTextSimple(machine);
  if (s.includes('reciclag') || s.includes('erema') || m.includes('erema')) {
    return 'Reciclagem';
  }
  if (
    s.includes('fita') ||
    s.includes('corte') ||
    s.includes('ribbon') ||
    m.includes('ghez') ||
    m.includes('linte') ||
    m.includes('wultec') ||
    m.includes('wutec') ||
    m.includes('rebobinad')
  ) {
    return 'Corte de Fita';
  }
  if (s.includes('extrus') || s.includes('cast') || m.includes('cast')) {
    return 'Extrusão';
  }
  return sector?.trim() || '';
};

const normalizeShiftCategory = (shiftVal?: string | null): string => {
  const sRaw = normalizeTextSimple(shiftVal);
  if (!sRaw) return '';
  if (sRaw.includes('noturno') || sRaw.includes('noite') || sRaw === 'n1' || sRaw === 'n2') {
    return 'Noturno';
  }
  if (sRaw.includes('comercial')) {
    return 'Comercial';
  }
  if (sRaw.includes('diurno') || sRaw.includes('dia') || sRaw === 'd1' || sRaw === 'd2') {
    return 'Diurno';
  }
  return shiftVal?.trim() || '';
};

const getSectorSortRank = (sector?: string | null, machine?: string | null): number => {
  const canonical = normalizeSectorCategory(sector, machine);
  if (canonical === 'Extrusão') return 1;
  if (canonical === 'Reciclagem') return 2;
  if (canonical === 'Corte de Fita') return 3;
  return 4;
};

const getRoleSortRank = (role?: string | null): number => {
  const normRole = normalizeTextSimple(role);
  if (normRole.includes('operador')) return 1;
  if (normRole.includes('auxiliar')) return 2;
  return 3;
};

const comparePayrollRowsForReport = (
  a: { employee: { name?: string; role?: string; sector?: string; machine?: string } },
  b: { employee: { name?: string; role?: string; sector?: string; machine?: string } }
): number => {
  const empA = a.employee;
  const empB = b.employee;

  const secRankA = getSectorSortRank(empA.sector, empA.machine);
  const secRankB = getSectorSortRank(empB.sector, empB.machine);
  if (secRankA !== secRankB) return secRankA - secRankB;

  if (secRankA === 4) {
    const secCmp = normalizeTextSimple(empA.sector).localeCompare(normalizeTextSimple(empB.sector), 'pt-BR');
    if (secCmp !== 0) return secCmp;
  }

  const roleRankA = getRoleSortRank(empA.role);
  const roleRankB = getRoleSortRank(empB.role);
  if (roleRankA !== roleRankB) return roleRankA - roleRankB;

  return normalizeTextSimple(empA.name).localeCompare(normalizeTextSimple(empB.name), 'pt-BR');
};

const getIncidentTypeLabel = (type?: string, dateOrCycle?: string): string => {
  const isNewRule = isNewBonusRulesDate(dateOrCycle);
  switch (type) {
    case 'informacao_falsa': return '🚨 Informação Falsa (-100%)';
    case 'saida_mais_cedo': return isNewRule ? 'RH: Saída Comunicada (-10%)' : 'Saída Mais Cedo (Com Avisos)';
    case 'saida_nao_comunicada': return isNewRule ? 'RH: Saída Não Comunicada (-10%)' : 'Saída Não Comunicada (-35%)';
    case 'parada_limpeza_nao_realizada': return isNewRule ? 'Paradas: Limpeza Não Realizada (-20% Bônus)' : 'Parada Limpeza Não Realizada (-50%)';
    case 'limpeza_excessiva': return isNewRule ? 'Paradas: Limpeza > 30 min (0,5%/min até 20%)' : 'Limpeza > 30 min (-20%)';
    case 'partida_demorada': return isNewRule ? 'Paradas: Partida Demorada (-15%)' : 'Partida Demorada (-15%)';
    case 'atestado': return 'Atestado Médico (-100%)';
    case 'atraso_injustificado': return isNewRule ? 'Atraso Não Justificado (-100%)' : 'Atraso Sem Justificativa (-20%)';
    case 'atraso_justificado': return isNewRule ? 'RH: Atraso Justificado (-5%)' : 'Atraso Justificado (-5%)';
    case 'falta_injustificada': return 'Falta Injustificada (-100%)';
    case 'falta_justificada': return 'Falta Justificada (-100%)';
    case 'meta_maquina_nao_atingida': return 'Meta Máquina';
    case 'uso_celular': return isNewRule ? '📱 Falta Grave: Uso de Celular (-100% + Advertência)' : 'Uso de Celular (-20%)';
    case 'uso_celular_reincidente': return '📱 Falta Grave: Uso de Celular Reincidente (-100% + Advertência)';
    case 'fumar_trabalho': return isNewRule ? 'Segurança: Fumar no Trabalho (-10%)' : 'Fumar no Trabalho (-20%)';
    case 'fumar_reincidente': return 'Fumar Reincidente (-100%)';
    case 'nao_uso_epi': return isNewRule ? 'Segurança: Não Uso de EPIs (-10%)' : 'Não Uso de EPIs (-20%)';
    case 'nao_uso_epi_reincidente': return 'Não Uso de EPIs Reincidente (-100%)';
    case 'advertencia_escrita': return 'Medida Disciplinar / Advertência (-100%)';
    case 'atraso_10min': return isNewRule ? 'RH: Atraso (-1% / 10min)' : 'Atraso (-1% / 10min)';
    case 'hora_extra_nao_autorizada': return isNewRule ? 'RH: Hora Extra Não Autorizada (-1% / 10min)' : 'Hora Extra Não Autorizada (-1% / 10min)';
    case 'devolucao_externa': return isNewRule ? 'Erro operacional (-10%)' : 'Erro operacional (-20%)';
    case 'reclamacao_interna': return isNewRule ? 'Qualidade: Reclamação Interna (-20%)' : 'Reclamação Interna (-20%)';
    case 'materia_prima_molhada': return isNewRule ? 'Qualidade: Matéria-Prima Molhada (-20%)' : 'Matéria-Prima Molhada (-20%)';
    case 'mau_preenchimento': return 'Mau Preenchimento (-10%)';
    case 'outra': return 'Outra Ocorrência';
    default: return (type || 'Ocorrência').replace(/_/g, ' ');
  }
};

const getIncidentEffectivePenaltyPercent = (inc: BonusIncident, fallbackCycle?: string): number => {
  if (inc.penaltyRatePercent !== undefined && inc.penaltyRatePercent !== null) {
    return Number(inc.penaltyRatePercent) || 0;
  }
  return getDefaultIncidentPenaltyPercent(inc.type, inc.date || inc.cyclePeriod || fallbackCycle);
};

interface ConsolidatedEmployee extends Employee {
  mergedIds: string[];
  mergedRegistrations: string[];
  mergedNames: string[];
  mergedMachines: string[];
  mergedShifts: string[];
}

export const ProductionBonusManager: React.FC<ProductionBonusManagerProps> = ({
  employees = [],
  productionData = [],
  ribbonEntries = [],
  goals = {},
  onClose,
  canManage = true,
  isReadOnly = false,
  onBlockedAction,
  loggedUser,
  dashboardMonth,
  onMonthChange,
  wasteLimit,
  vacations = [],
  personnelLogs = []
}) => {
  const effectiveWasteLimit = wasteLimit !== undefined ? wasteLimit : 8.0;
  // Navigation tabs: 'overview' | 'teams_evolution' | 'payroll' | 'incidents'
  const [activeTab, setActiveTab] = useState<'overview' | 'teams_evolution' | 'payroll' | 'incidents'>('overview');

  // O Gestão de Bônus de Produção é diretamente vinculado ao Mês de Referência das Configurações Gerais
  const fallbackMonth = new Date().toISOString().substring(0, 7);
  const selectedCycle = dashboardMonth || fallbackMonth;
  const isNewRulesCycle = isNewBonusRulesCycle(selectedCycle);
  const [cycleYear, cycleMonth] = (selectedCycle || fallbackMonth).split('-').map(Number);

  // Base bonus configurations by role (Operadores = R$ 300,00 | Auxiliares = R$ 250,00)
  const [baseBonusValues] = useState<Record<string, number>>(() => {
    return {
      'Operador': 300,
      'Auxiliar': 250,
      'default': 250
    };
  });

  const getBaseBonus = (roleName: string): number => {
    const norm = normalizeTextSimple(roleName);
    if (norm.includes('operador')) return 300;
    if (norm.includes('auxiliar')) return 250;
    return baseBonusValues[roleName] || baseBonusValues['default'] || 250;
  };

  // State: Incidents and Machine Goals
  const [incidents, setIncidents] = useState<BonusIncident[]>(() => {
    try {
      const saved = localStorage.getItem('manupackaging_bonus_incidents');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [machineGoals, setMachineGoals] = useState<MachineGoalConfig[]>(() => {
    try {
      const saved = localStorage.getItem('manupackaging_bonus_machine_goals');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  // Filter states
  const [searchFilter, setSearchFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [shiftFilter, setShiftFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'full' | 'partial' | 'zero'>('all');

  // Modals
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [editingIncident, setEditingIncident] = useState<BonusIncident | null>(null);
  const [incidentToDelete, setIncidentToDelete] = useState<BonusIncident | null>(null);
  const [isDeletingIncident, setIsDeletingIncident] = useState(false);
  const [incidentFormError, setIncidentFormError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [selectedEmployeeDetail, setSelectedEmployeeDetail] = useState<Employee | null>(null);
  const [selectedEmployeeForIncidents, setSelectedEmployeeForIncidents] = useState<any | null>(null);
  const [selectedEmployeeStatement, setSelectedEmployeeStatement] = useState<any | null>(null);
  const [selectedDailySummary, setSelectedDailySummary] = useState<{
    audit: DailyGoalAuditItem;
    rawEntry: any;
    employeeItem: any;
  } | null>(null);
  const [isPresentationOpen, setIsPresentationOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isDocsMenuOpen, setIsDocsMenuOpen] = useState(false);
  const [docsMenuPos, setDocsMenuPos] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!actionFeedback) return;
    const timer = window.setTimeout(() => setActionFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [actionFeedback]);

  const openDocsDropdownMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isDocsMenuOpen) {
      setIsDocsMenuOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 325;
    const menuApproxHeight = 310;
    const left = Math.min(
      Math.max(12, rect.right - menuWidth),
      Math.max(12, window.innerWidth - menuWidth - 12)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= menuApproxHeight + 12
        ? rect.bottom + 8
        : Math.max(12, rect.top - menuApproxHeight - 8);
    setDocsMenuPos({ top, left });
    setIsDocsMenuOpen(true);
  };

  useEffect(() => {
    if (!isDocsMenuOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement;
      if (!target.closest('.bonus-docs-menu-trigger') && !target.closest('.bonus-docs-menu-popover')) {
        setIsDocsMenuOpen(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsDocsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isDocsMenuOpen]);

  // Form State for Incident
  const [formMode, setFormMode] = useState<'individual' | 'machine'>('individual');
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [incidentType, setIncidentType] = useState<BonusIncidentType>('atestado');
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [incidentDescription, setIncidentDescription] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [documentDetails, setDocumentDetails] = useState('');
  const [isJustified, setIsJustified] = useState(true);
  const [notifiedManager, setNotifiedManager] = useState<boolean>(true);
  const [targetMachine, setTargetMachine] = useState('Cast 1');
  const [targetShift, setTargetShift] = useState('Todos');
  const [customPenaltyPercent, setCustomPenaltyPercent] = useState<number>(100);

  // Interactive 12-Hour Shift Simulator State (kg/h, paradas e perdas)
  const [simMachine, setSimMachine] = useState<string>('Cast 1');
  const [simMaterial, setSimMaterial] = useState<string>('Stretch LC3 (1.000 kg/h)');
  const [simKgPerHour, setSimKgPerHour] = useState<number>(1000);
  const [simShiftHours, setSimShiftHours] = useState<number>(12);
  const [simActualNetKg, setSimActualNetKg] = useState<number>(11600);
  const [simLossKg, setSimLossKg] = useState<number>(340);
  const [simCleaningMin, setSimCleaningMin] = useState<number>(25);
  const [simStartupMin, setSimStartupMin] = useState<number>(35);
  const [simEarlyDeparture, setSimEarlyDeparture] = useState<'none' | 'communicated' | 'unnotified'>('none');

  // Supabase synchronization (100% Realtime)
  useEffect(() => {
    let mounted = true;
    const loadBonusData = async () => {
      try {
        const [incList, goalList] = await Promise.all([
          fetchCollectionSmartFromSupabase<BonusIncident>('bonus_incidents'),
          fetchCollectionSmartFromSupabase<MachineGoalConfig>('machine_goal_configs')
        ]);
        if (!mounted) return;
        if (incList.length > 0) {
          setIncidents(incList);
          try { localStorage.setItem('manupackaging_bonus_incidents', JSON.stringify(incList)); } catch {}
        }
        if (goalList.length > 0) {
          setMachineGoals(goalList);
          try { localStorage.setItem('manupackaging_bonus_machine_goals', JSON.stringify(goalList)); } catch {}
        }
      } catch {}
    };

    loadBonusData();

    return () => {
      mounted = false;
    };
  }, []);

  const persistIncidents = async (list: BonusIncident[]) => {
    setIncidents(list);
    try { localStorage.setItem('manupackaging_bonus_incidents', JSON.stringify(list)); } catch {}
    await saveKvCollectionToSupabase('bonus_incidents', list);
  };

  const persistMachineGoals = async (list: MachineGoalConfig[]) => {
    setMachineGoals(list);
    try { localStorage.setItem('manupackaging_bonus_machine_goals', JSON.stringify(list)); } catch {}
    await saveKvCollectionToSupabase('machine_goal_configs', list);
  };

  // Reference value for operator monthly bonus (single meta of R$ 250, editable)
  const [metaMensalBonus, setMetaMensalBonus] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('manupackaging_bonus_base_meta');
      if (saved) return Number(saved) || 250;
    } catch {}
    return 250;
  });

  const [operatorSearch, setOperatorSearch] = useState('');

  // 100% Consistent Filter replicating App.tsx / BiAnalyticsView logic for data validity
  const processedDataFiltered = useMemo(() => {
    if (!Array.isArray(productionData)) return [];
    return productionData.filter(e => {
      if (!e || !e.date) return false;
      const year = parseInt(e.date.split('-')[0], 10);
      if (isNaN(year) || year < 2026) return false;
      const isExcludedMonth = e.date.substring(5, 7) === '05' || e.date.substring(5, 7) === '06';
      const isExistingPastEntry = !e.updatedAt || e.updatedAt < '2026-06-12T17:44:00Z';
      if (isExcludedMonth && (e.machine || '').toLowerCase().includes('cast 2') && isExistingPastEntry) {
        return false;
      }
      return true;
    });
  }, [productionData]);

  // Shift production and stoppage audit per machine and shift for the selected cycle
  const shiftAudits = useMemo(() => {
    const map: Record<string, {
      machine: string;
      shift: string;
      entriesCount: number;
      totalNet: number;
      avgNetPerShift: number;
      effectiveKgPerHour: number;
      totalLoss: number;
      lossPercent: number;
      cleaningMin: number;
      cleaningOver30Count: number;
      maxCleaningRecorded: number;
      startupMin: number;
      startupOver45Count: number;
      otherStopsMin: number;
    }> = {};

    processedDataFiltered.forEach(e => {
      const m = e.date ? e.date.substring(0, 7) : '';
      if (m !== selectedCycle) return;
      if (!e.machine) return;

      const mach = e.machine;
      const sRaw = (e.shift || '').trim().toUpperCase();
      let shiftKey = 'Diurno';
      if (sRaw.includes('NOTURNO') || sRaw.includes('NOITE') || sRaw === 'N1' || sRaw === 'N2') {
        shiftKey = 'Noturno';
      } else if (sRaw.includes('COMERCIAL')) {
        shiftKey = 'Comercial';
      } else if (sRaw.includes('DIURNO') || sRaw.includes('DIA') || sRaw === 'D1' || sRaw === 'D2') {
        shiftKey = 'Diurno';
      } else {
        shiftKey = e.shift || 'Diurno';
      }

      const key = `${mach}_${shiftKey}`;
      if (!map[key]) {
        map[key] = {
          machine: mach,
          shift: shiftKey,
          entriesCount: 0,
          totalNet: 0,
          avgNetPerShift: 0,
          effectiveKgPerHour: 0,
          totalLoss: 0,
          lossPercent: 0,
          cleaningMin: 0,
          cleaningOver30Count: 0,
          maxCleaningRecorded: 0,
          startupMin: 0,
          startupOver45Count: 0,
          otherStopsMin: 0
        };
      }

      map[key].entriesCount += 1;
      map[key].totalNet += (e.netWeight || 0);
      // Regra ECOA: avaliado via evaluateEcoAForBonus (respeita isenção manual, modo 100% perda e produção zerada)
      const evaluatedEcoA = evaluateEcoAForBonus(e).evaluatedEcoAKg;

      // Regra: ECOBM (Manutenção) é isento e NÃO conta como refugo do operador na meta!
      // Regra: Apenas ECOBP com desconto ativado conta para perda do operador na meta!
      const discountEcoBP = e.ecoBPDiscountKg !== undefined
        ? Number(e.ecoBPDiscountKg)
        : (Array.isArray(e.ecoBItems) && e.ecoBItems.length > 0
            ? e.ecoBItems.filter(i => i.type === 'producao' && i.countForBonusDiscount).reduce((s, i) => s + (Number(i.weightKg) || 0), 0)
            : Number(e.ecoBP) || 0);

      const evaluatedLoss = (Number(e.borraTotal) || 0) + evaluatedEcoA + discountEcoBP;
      map[key].totalLoss += evaluatedLoss;

      // Avaliação de Paradas:
      // TODAS as paradas não-limpeza abatem o tempo da meta; apenas limpeza > 30 min por evento penaliza o bônus.
      const procStops = parseStopsFromField(e.processoMotivo, Number(e.processoMin) || 0);
      const outStops = parseStopsFromField(e.outrosMotivo, Number(e.outrosMin) || 0);
      const manStops = parseStopsFromField(e.manutencaoMotivo, Number(e.manutencaoMin) || 0);
      const allShiftStops = [...procStops, ...outStops, ...manStops];

      allShiftStops.forEach(stop => {
        const minutes = stop.durationMinutes;
        if (!minutes || minutes <= 0) return;
        const isCleaning = isCleaningStoppageReason(stop.motivo);
        const text = (stop.motivo || '').toLowerCase();
        const isStartup = text.includes('partida') || text.includes('start') || text.includes('aquec') || text.includes('inicializ');

        if (isCleaning) {
          map[key].cleaningMin += minutes;
          if (minutes > map[key].maxCleaningRecorded) {
            map[key].maxCleaningRecorded = minutes;
          }
          // Regra: Não pode exceder 30 minutos POR PARADA individual!
          if (minutes > 30) {
            map[key].cleaningOver30Count += 1;
          }
        } else if (isStartup) {
          map[key].startupMin += minutes;
          if (minutes > 45) {
            map[key].startupOver45Count += 1;
          }
        } else {
          map[key].otherStopsMin += minutes;
        }
      });
    });

    // Compute averages
    Object.keys(map).forEach(k => {
      const item = map[k];
      item.avgNetPerShift = item.entriesCount > 0 ? item.totalNet / item.entriesCount : 0;
      item.effectiveKgPerHour = item.entriesCount > 0 ? item.totalNet / (item.entriesCount * 12) : 0;
      const totalVolume = item.totalNet + item.totalLoss;
      item.lossPercent = totalVolume > 0 ? (item.totalLoss / totalVolume) * 100 : 0;
    });

    return map;
  }, [processedDataFiltered, selectedCycle]);

  // Deduplicated active production employees + excluded leadership lookup
  const { activeEmployees, leadershipExclusionLookup } = useMemo<{
    activeEmployees: ConsolidatedEmployee[];
    leadershipExclusionLookup: {
      ids: Set<string>;
      regs: Set<string>;
      names: Set<string>;
      rawNames: string[];
    };
  }>(() => {
    const scoreEmployee = (e: Employee): number => {
      let score = 0;
      if (normalizeRegistration(e.registration)) score += 10;
      if (e.collaboratorId && String(e.collaboratorId).trim()) score += 5;
      if (e.machine && e.machine.trim() && e.machine.trim() !== '-' && e.machine.trim() !== '—') score += 4;
      if (e.shift && e.shift.trim() && e.shift.trim() !== '-' && e.shift.trim() !== '—') score += 4;
      if (e.sector && e.sector.trim()) score += 3;
      if (e.role && e.role.trim()) score += 2;
      return score;
    };

    const validCandidates = (employees || [])
      .filter(e => {
        if (!e || e.isSilenced) return false;
        const statusNorm = normalizeTextSimple(e.status);
        const isAvailableBeforeOrAfterVacation =
          statusNorm.includes('feria') && !isOperatorOnVacation(e, undefined, vacations, personnelLogs);
        if (statusNorm !== 'ativo' && !isAvailableBeforeOrAfterVacation) return false;
        const normName = normalizePersonName(e.name);
        if (isPlaceholderEmployeeName(normName)) return false;
        return true;
      })
      .sort((a, b) => {
        const scoreDiff = scoreEmployee(b) - scoreEmployee(a);
        if (scoreDiff !== 0) return scoreDiff;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });

    type Group = {
      primary: Employee;
      latestRecord: Employee;
      regKeys: Set<string>;
      collabKeys: Set<string>;
      nameKeys: Set<string>;
      mergedIds: Set<string>;
      mergedRegistrations: Set<string>;
      mergedNames: Set<string>;
      mergedMachines: Set<string>;
      mergedShifts: Set<string>;
    };

    const groups: Group[] = [];

    const mergeRecordIntoGroup = (target: Group, emp: Employee) => {
      const empTs = String(emp.updatedAt || '');
      const latestTs = String(target.latestRecord.updatedAt || '');
      if (empTs > latestTs || (empTs === latestTs && isLeadershipEmployee(emp))) {
        target.latestRecord = emp;
      }

      if (emp.id) target.mergedIds.add(emp.id);
      const regKey = normalizeRegistration(emp.registration);
      if (regKey) {
        target.regKeys.add(regKey);
        target.mergedRegistrations.add(String(emp.registration).trim());
      }
      const collabKey = String(emp.collaboratorId || '').trim().toLowerCase();
      if (collabKey) target.collabKeys.add(collabKey);

      const cleanName = String(emp.name || '').replace(/\s+/g, ' ').trim();
      const nameKey = normalizePersonName(cleanName);
      if (nameKey) {
        target.nameKeys.add(nameKey);
        target.mergedNames.add(cleanName);
      }

      if (emp.machine && emp.machine.trim() && emp.machine.trim() !== '-' && emp.machine.trim() !== '—') {
        target.mergedMachines.add(emp.machine.trim());
      }
      if (emp.shift && emp.shift.trim() && emp.shift.trim() !== '-' && emp.shift.trim() !== '—') {
        target.mergedShifts.add(emp.shift.trim());
      }

      // Fill missing fields on primary without overwriting complete values
      if (!normalizeRegistration(target.primary.registration) && regKey) {
        target.primary = { ...target.primary, registration: String(emp.registration).trim() };
      }
      if (!target.primary.collaboratorId && emp.collaboratorId) {
        target.primary = { ...target.primary, collaboratorId: emp.collaboratorId };
      }
      if ((!target.primary.machine || target.primary.machine === '—') && emp.machine) {
        target.primary = { ...target.primary, machine: emp.machine };
      }
      if ((!target.primary.shift || target.primary.shift === '—') && emp.shift) {
        target.primary = { ...target.primary, shift: emp.shift };
      }
      if (!target.primary.sector && emp.sector) {
        target.primary = { ...target.primary, sector: emp.sector };
      }
      if (!target.primary.role && emp.role) {
        target.primary = { ...target.primary, role: emp.role };
      }
    };

    for (const emp of validCandidates) {
      const regKey = normalizeRegistration(emp.registration);
      const collabKey = String(emp.collaboratorId || '').trim().toLowerCase();
      const nameKey = normalizePersonName(emp.name);

      const matchingIndices: number[] = [];
      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        const matches =
          (emp.id && g.mergedIds.has(emp.id)) ||
          (regKey && g.regKeys.has(regKey)) ||
          (collabKey && g.collabKeys.has(collabKey)) ||
          (nameKey && g.nameKeys.has(nameKey));
        if (matches) matchingIndices.push(i);
      }

      if (matchingIndices.length === 0) {
        const cleanPrimary: Employee = {
          ...emp,
          name: String(emp.name || '').replace(/\s+/g, ' ').trim(),
          registration: String(emp.registration || '').trim()
        };
        const newGroup: Group = {
          primary: cleanPrimary,
          latestRecord: cleanPrimary,
          regKeys: new Set(),
          collabKeys: new Set(),
          nameKeys: new Set(),
          mergedIds: new Set(),
          mergedRegistrations: new Set(),
          mergedNames: new Set(),
          mergedMachines: new Set(),
          mergedShifts: new Set()
        };
        mergeRecordIntoGroup(newGroup, cleanPrimary);
        groups.push(newGroup);
      } else {
        const baseGroup = groups[matchingIndices[0]];
        mergeRecordIntoGroup(baseGroup, emp);

        // Merge any additional transitively-matched groups into baseGroup (from back to front)
        for (let m = matchingIndices.length - 1; m >= 1; m--) {
          const otherIdx = matchingIndices[m];
          const otherGroup = groups[otherIdx];
          otherGroup.regKeys.forEach(k => baseGroup.regKeys.add(k));
          otherGroup.collabKeys.forEach(k => baseGroup.collabKeys.add(k));
          otherGroup.nameKeys.forEach(k => baseGroup.nameKeys.add(k));
          otherGroup.mergedIds.forEach(k => baseGroup.mergedIds.add(k));
          otherGroup.mergedRegistrations.forEach(k => baseGroup.mergedRegistrations.add(k));
          otherGroup.mergedNames.forEach(k => baseGroup.mergedNames.add(k));
          otherGroup.mergedMachines.forEach(k => baseGroup.mergedMachines.add(k));
          otherGroup.mergedShifts.forEach(k => baseGroup.mergedShifts.add(k));
          mergeRecordIntoGroup(baseGroup, otherGroup.primary);
          mergeRecordIntoGroup(baseGroup, otherGroup.latestRecord);
          groups.splice(otherIdx, 1);
        }
      }
    }

    const excludedIds = new Set<string>();
    const excludedRegs = new Set<string>();
    const excludedNames = new Set<string>();
    const excludedRawNames = new Set<string>();

    const eligibleGroups: Group[] = [];
    groups.forEach(g => {
      const hasValidSector = Boolean(normalizeTextSimple(g.primary.sector));
      const isLead = isLeadershipEmployee(g.primary) || isLeadershipEmployee(g.latestRecord);
      if (isLead || !hasValidSector) {
        if (isLead) {
          g.mergedIds.forEach(id => excludedIds.add(id));
          g.regKeys.forEach(r => excludedRegs.add(r));
          g.nameKeys.forEach(n => excludedNames.add(n));
          g.mergedNames.forEach(rn => excludedRawNames.add(rn));
        }
        return;
      }
      eligibleGroups.push(g);
    });

    // Include any non-active/silenced leadership records in exclusion lookup as safeguard for historical incidents
    (employees || []).forEach(e => {
      if (!e || !isLeadershipEmployee(e)) return;
      if (e.id) excludedIds.add(e.id);
      const rk = normalizeRegistration(e.registration);
      if (rk) excludedRegs.add(rk);
      const nk = normalizePersonName(e.name);
      if (nk && !eligibleGroups.some(eg => eg.nameKeys.has(nk))) {
        excludedNames.add(nk);
        if (e.name) excludedRawNames.add(e.name);
      }
    });

    const activeList = eligibleGroups
      .map(g => ({
        ...g.primary,
        mergedIds: Array.from(g.mergedIds),
        mergedRegistrations: Array.from(g.mergedRegistrations),
        mergedNames: Array.from(g.mergedNames),
        mergedMachines: Array.from(g.mergedMachines),
        mergedShifts: Array.from(g.mergedShifts)
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));

    return {
      activeEmployees: activeList,
      leadershipExclusionLookup: {
        ids: excludedIds,
        regs: excludedRegs,
        names: excludedNames,
        rawNames: Array.from(excludedRawNames)
      }
    };
  }, [employees, vacations, personnelLogs]);

  // Operator Consistency database (grouped by accent/case/whitespace-normalized operator name)
  // Refugo Eco A e Refugo Eco B (Eco BP marcado + Borra; Eco BM isento) são acompanhados separadamente
  const operatorMetrics = useMemo(() => {
    const acc: Record<string, Record<string, {
      operator: string;
      month: string;
      netProd: number;
      waste: number;
      ecoA: number;
      rawEcoA: number;
      ecoB: number;
      borra: number;
      hasFullLossEcoA: boolean;
      logsCount: number;
    }>> = {};
    const displayNames: Record<string, string> = {};

    processedDataFiltered.forEach(e => {
      if (!e.operator || (e.machine || '').toLowerCase().includes('erema')) return;
      const m = e.date.substring(0, 7);
      if (m !== selectedCycle) return;
      const cleanName = String(e.operator).replace(/\s+/g, ' ').trim();
      const opKey = normalizePersonName(cleanName);
      if (!opKey || leadershipExclusionLookup.names.has(opKey)) return;
      if (!displayNames[opKey]) {
        displayNames[opKey] = cleanName;
      }
      if (!acc[opKey]) {
        acc[opKey] = {};
      }
      if (!acc[opKey][m]) {
        acc[opKey][m] = {
          operator: displayNames[opKey],
          month: m,
          netProd: 0,
          waste: 0,
          ecoA: 0,
          rawEcoA: 0,
          ecoB: 0,
          borra: 0,
          hasFullLossEcoA: false,
          logsCount: 0
        };
      }

      const netKg = Number(e.netWeight) || 0;
      const ecoAEval = evaluateEcoAForBonus(e);
      const evaluatedEntryEcoA = ecoAEval.evaluatedEcoAKg;
      const eligibleRawEcoA = ecoAEval.ecoACountsForDiscount ? ecoAEval.rawEcoAKg : 0;

      // Regra: ECOBM (Manutenção) é SEMPRE isento e NÃO conta como refugo do operador na meta!
      // Regra: Apenas ECOBP com desconto ativado + Borra contam para o critério Refugo Eco B!
      const entryDiscountEcoBP = e.ecoBPDiscountKg !== undefined
        ? Number(e.ecoBPDiscountKg)
        : (Array.isArray(e.ecoBItems) && e.ecoBItems.length > 0
            ? e.ecoBItems.filter(i => i.type === 'producao' && i.countForBonusDiscount).reduce((s, i) => s + (Number(i.weightKg) || 0), 0)
            : Number(e.ecoBP) || 0);
      const entryEcoB = entryDiscountEcoBP;
      const entryBorra = Number(e.borraTotal) || 0;

      acc[opKey][m].netProd += netKg;
      acc[opKey][m].waste += (evaluatedEntryEcoA + entryEcoB + entryBorra);
      acc[opKey][m].ecoA += evaluatedEntryEcoA;
      acc[opKey][m].rawEcoA += eligibleRawEcoA;
      acc[opKey][m].ecoB += entryEcoB;
      acc[opKey][m].borra += entryBorra;
      if (ecoAEval.isFullLossNoExemption || ecoAEval.isZeroGoodProductionWithEcoA) {
        acc[opKey][m].hasFullLossEcoA = true;
      }
      acc[opKey][m].logsCount += 1;
    });

    const list: any[] = [];
    Object.keys(acc).forEach(opKey => {
      const monthRecords = acc[opKey];
      const sortedMonths = Object.keys(monthRecords).sort();

      let totalProd = 0;
      let totalWaste = 0;
      let totalEcoA = 0;
      let totalRawEcoA = 0;
      let totalEcoB = 0;
      let totalBorra = 0;
      let hasFullLossEcoA = false;
      const history: any[] = [];

      sortedMonths.forEach(m => {
        const item = monthRecords[m];
        totalProd += item.netProd;
        totalWaste += item.waste;
        totalEcoA += item.ecoA;
        totalRawEcoA += item.rawEcoA;
        totalEcoB += item.ecoB;
        totalBorra += item.borra;
        if (item.hasFullLossEcoA) hasFullLossEcoA = true;
        const wasteIdx = item.netProd + item.waste === 0 ? 0 : (item.waste / (item.netProd + item.waste)) * 100;

        history.push({
          month: m,
          netProd: item.netProd,
          waste: item.waste,
          ecoA: item.ecoA,
          rawEcoA: item.rawEcoA,
          ecoB: item.ecoB,
          borra: item.borra,
          wasteIdx
        });
      });

      // Calculate MoM stability / volatility
      let sumDiffSq = 0;
      let count = 0;
      for (let i = 1; i < history.length; i++) {
        const prev = history[i - 1].netProd;
        const curr = history[i].netProd;
        const varPct = prev === 0 ? 0 : ((curr - prev) / prev) * 100;
        sumDiffSq += (varPct * varPct);
        count++;
      }
      const volatility = count > 0 ? Math.sqrt(sumDiffSq / count) : 0;

      const totalEcoBPlusBorra = totalEcoB + totalBorra;
      const ecoARatePct =
        totalRawEcoA <= 0
          ? 0
          : totalProd <= 0
            ? 100
            : (totalRawEcoA / (totalProd + totalRawEcoA)) * 100;
      const ecoBRatePct =
        totalEcoBPlusBorra <= 0
          ? 0
          : totalProd <= 0
            ? 100
            : (totalEcoBPlusBorra / (totalProd + totalEcoBPlusBorra)) * 100;

      list.push({
        operator: displayNames[opKey],
        operatorKey: opKey,
        history,
        totalProd,
        totalWaste,
        totalEcoA,
        totalRawEcoA,
        totalEcoB,
        totalBorra,
        totalEcoBPlusBorra,
        hasFullLossEcoA,
        ecoARatePct,
        ecoBRatePct,
        averageWasteIdx: totalProd + totalWaste === 0 ? 0 : (totalWaste / (totalProd + totalWaste)) * 100,
        volatility,
        monthsActive: sortedMonths.length
      });
    });

    return list.sort((a,b) => b.totalProd - a.totalProd);
  }, [processedDataFiltered, selectedCycle, leadershipExclusionLookup]);

  const filteredOperators = useMemo(() => {
    if (!operatorSearch.trim()) return operatorMetrics;
    const term = operatorSearch.toLowerCase();
    return operatorMetrics.filter(o => (o.operator || '').toLowerCase().includes(term));
  }, [operatorMetrics, operatorSearch]);

  const { minWaste, maxWaste, wasteRange } = useMemo(() => {
    const wasteIndexes = operatorMetrics.map(o => o.averageWasteIdx);
    const minW = wasteIndexes.length > 0 ? Math.min(...wasteIndexes) : 0;
    const maxW = wasteIndexes.length > 0 ? Math.max(...wasteIndexes) : 0;
    return {
      minWaste: minW,
      maxWaste: maxW,
      wasteRange: maxW - minW
    };
  }, [operatorMetrics]);

  // Helper to extract operator level and corresponding bonus reference
  const getOperatorDetails = (opName?: string) => {
    if (!opName) {
      return { level: 1, roleName: 'Operador 1', bonusRef: metaMensalBonus };
    }
    const listEmps = employees || [];
    const targetName = normalizePersonName(opName);
    const emp = listEmps.find(e => e && e.name && normalizePersonName(e.name) === targetName);
    if (!emp) {
      return { level: 1, roleName: 'Operador 1', bonusRef: metaMensalBonus };
    }
    const roleStr = String(emp.role || '').toLowerCase();
    let level = 1;
    let roleDisplay = emp.role || 'Operador 1';
    if (roleStr.includes('3') || roleStr.includes('iii') || roleStr.includes('operador 3')) {
      level = 3;
    } else if (roleStr.includes('2') || roleStr.includes('ii') || roleStr.includes('operador 2')) {
      level = 2;
    } else if (roleStr.includes('1') || roleStr.includes('i') || roleStr.includes('operador 1')) {
      level = 1;
    }
    return { level, roleName: roleDisplay, bonusRef: metaMensalBonus };
  };

  // Helper to match an employee with their operator metrics and compute cycle-versioned waste penalty
  // A partir de 01/11/2026: Eco A (8%->10%, teto 10%) e Eco B (8%->10%, teto 10%) separados.
  // Anterior a 01/11/2026: Regra linear histórica unificada (R$ 5,00 por décimo excedente acima de 8,0%).
  const findOperatorPerformance = (empName?: string, _reg?: string, extraNames?: string[]) => {
    if (!empName) return null;
    const candidateNames = new Set(
      [empName, ...(extraNames || [])].map(normalizePersonName).filter(Boolean)
    );
    if (candidateNames.size === 0) return null;

    const found = operatorMetrics.find(o => {
      const normOp = o.operatorKey || normalizePersonName(o.operator);
      return candidateNames.has(normOp);
    });

    if (!found) return null;

    const upperWasteCap = effectiveWasteLimit + 2.0;
    const ecoARatePct = Number(found.ecoARatePct) || 0;
    const ecoBRatePct = Number(found.ecoBRatePct) || 0;

    if (!isNewRulesCycle) {
      const targetIdx = Number(found.averageWasteIdx) || 0;
      let lossAmt = 0;
      let discountPct = 0;
      if (targetIdx > effectiveWasteLimit) {
        const tenths = Math.max(0, targetIdx - effectiveWasteLimit) / 0.1;
        lossAmt = Math.min(metaMensalBonus, tenths * 5.0);
        discountPct = metaMensalBonus > 0 ? Number(((lossAmt / metaMensalBonus) * 100).toFixed(2)) : 0;
      }
      const bonusAmt = Math.max(0, metaMensalBonus - lossAmt);
      return {
        ...found,
        ecoARatePct,
        ecoBRatePct,
        ecoADiscountPct: 0,
        ecoBDiscountPct: 0,
        discountPct,
        bonusAmt,
        lossAmt
      };
    }

    // Nova Regra (a partir de 01/11/2026 — 8% a 10%, trava no teto de 10% cada):
    // - Até 8,0%: 0% de desconto (100% isento).
    // - Entre 8,0% e 10,0%: desconto proporcional linear (0,5% por décimo excedente) até bater 10,0%.
    // - Passou de 10,0%: para de descontar no teto máximo de 10,0%.
    const ecoADiscountPct = calculateProportionalWastePenalty(
      ecoARatePct,
      effectiveWasteLimit,
      upperWasteCap,
      BONUS_CRITERIA_WEIGHTS.ecoA
    );
    const ecoBDiscountPct = calculateProportionalWastePenalty(
      ecoBRatePct,
      effectiveWasteLimit,
      upperWasteCap,
      BONUS_CRITERIA_WEIGHTS.ecoB
    );
    const discountPct = Number((ecoADiscountPct + ecoBDiscountPct).toFixed(2));
    const lossAmt = (metaMensalBonus * discountPct) / 100;
    const bonusAmt = Math.max(0, metaMensalBonus - lossAmt);

    return {
      ...found,
      ecoARatePct,
      ecoBRatePct,
      ecoADiscountPct,
      ecoBDiscountPct,
      discountPct,
      bonusAmt,
      lossAmt
    };
  };

  // Cycle incidents and machine goals (filtered strictly by selected reference month)
  const cycleIncidents = useMemo(() => {
    return incidents.filter(i => (i.cyclePeriod === selectedCycle) || (i.date && i.date.startsWith(selectedCycle)));
  }, [incidents, selectedCycle]);

  const cycleMachineGoals = useMemo(() => {
    return machineGoals.filter(g => g.cyclePeriod === selectedCycle);
  }, [machineGoals, selectedCycle]);

  // Format currency
  const formatBRL = (val: number | null | undefined) => {
    const num = Number(val) || 0;
    return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  // Ocorrências automáticas por parada de limpeza acima de 30 minutos na Extrusão (Cast, a partir de 01/11/2026; não se aplica a Erema nem Corte de Fita)
  const autoCleaningIncidents = useMemo(() => {
    const generated: (BonusIncident & { isAutomatic?: boolean })[] = [];

    processedDataFiltered.forEach((e: any) => {
      if (!e || !e.date || e.date < '2026-11-01' || !e.date.startsWith(selectedCycle)) return;
      if (e.isNoWorkDay || e.isStandaloneDowntime || e.isMaintenanceEntry) return;
      const machLower = (e.machine || '').toLowerCase();
      if (!e.machine || machLower.includes('erema') || machLower.includes('ghez') || machLower.includes('lintec') || machLower.includes('wutec') || machLower.includes('fita')) return;

      const procStops = parseStopsFromField(e.processoMotivo, Number(e.processoMin) || 0);
      const outStops = parseStopsFromField(e.outrosMotivo, Number(e.outrosMin) || 0);
      const manStops = parseStopsFromField(e.manutencaoMotivo, Number(e.manutencaoMin) || 0);
      const abatement = evaluateExtrusionStoppageAbatement([...procStops, ...outStops, ...manStops], 12);
      if (!abatement.cleaningEval.hasCleaningOver30) return;

      const opName = String(e.operator || '').replace(/\s+/g, ' ').trim();
      const opNorm = normalizePersonName(opName);
      const opReg = normalizeRegistration(e.operatorRegistration);

      if (
        (opReg && leadershipExclusionLookup.regs.has(opReg)) ||
        (opNorm && leadershipExclusionLookup.names.has(opNorm))
      ) {
        return;
      }

      const matchedEmp = activeEmployees.find(emp =>
        (opReg && emp.mergedRegistrations.some(r => normalizeRegistration(r) === opReg)) ||
        (opNorm && emp.mergedNames.some(n => normalizePersonName(n) === opNorm))
      );

      if (!matchedEmp && !opName) return;

      const alreadyLoggedManually = cycleIncidents.some(inc => {
        if (inc.type !== 'limpeza_excessiva') return false;
        const incNameMatch = inc.employeeId && matchedEmp?.mergedIds.includes(inc.employeeId)
          || (inc.registration && opReg && normalizeRegistration(inc.registration) === opReg)
          || (inc.employeeName && opNorm && normalizePersonName(inc.employeeName) === opNorm);
        return Boolean(incNameMatch && inc.date === e.date);
      });

      if (alreadyLoggedManually) return;

      const excessDetails = abatement.cleaningEval.cleaningStopsOver30
        .map(s => `${s.durationMinutes}m (+${s.durationMinutes - 30}m exc.)`)
        .join(', ');
      const cleaningPenaltyPct = calculateCleaningExcessPenaltyPct(abatement.excessCleaningMinutes);
      const excessRounded = Math.round(abatement.excessCleaningMinutes);

      const cleaningDurationsLabel = abatement.cleaningEval.cleaningStopsOver30
        .map(s => `${s.durationMinutes}m`)
        .join(', ');

      generated.push({
        id: `auto_clean_${e.id || `${e.date}_${matchedEmp?.id || opNorm}`}`,
        employeeId: matchedEmp?.id,
        employeeName: matchedEmp?.name || opName,
        registration: matchedEmp?.registration || e.operatorRegistration || '',
        sector: matchedEmp?.sector || 'Extrusão',
        machine: e.machine || matchedEmp?.machine || 'Cast',
        shift: e.shift || matchedEmp?.shift || '',
        type: 'limpeza_excessiva',
        date: e.date,
        cyclePeriod: selectedCycle,
        description: `Parada de limpeza acima de 30 min em ${e.machine || 'Extrusão'} (${excessDetails}). Excedente de ${excessRounded} min → -${cleaningPenaltyPct}% no bônus (0,5%/min, teto 20%).`,
        documentNumber: 'AUTO-LIMPEZA',
        documentDetails: `${abatement.cleaningEval.cleaningStopsOver30.length} parada(s) > 30 min (${cleaningDurationsLabel} • +${excessRounded}m exc.)`,
        isJustified: false,
        penaltyRatePercent: cleaningPenaltyPct,
        registeredBy: 'Automático (Paradas de Máquina > 30m)',
        isAutomatic: true,
        cleaningDurationSummary: cleaningDurationsLabel,
        createdAt: e.updatedAt || e.createdAt || new Date().toISOString()
      } as BonusIncident & { isAutomatic?: boolean; cleaningDurationSummary?: string });
    });

    return generated;
  }, [processedDataFiltered, activeEmployees, cycleIncidents, selectedCycle, leadershipExclusionLookup]);

  const normalizeMachineKeyForBonus = (machineName?: string | null): string => {
    const m = normalizeTextSimple(machineName);
    if (!m || m === '-' || m === 'todas' || m === 'todos' || m === 'geral') return '';
    if (m.includes('cast 1') || m.includes('k1') || m === 'cast1') return 'cast 1';
    if (m.includes('cast 2') || m.includes('k2') || m === 'cast2') return 'cast 2';
    if (m.includes('erema')) return 'erema';
    if (m.includes('ghez') || m.includes('gehl') || m.includes('giese') || m.includes('geze')) return 'ghezzi';
    if (m.includes('linte')) return 'lintech';
    if (m.includes('wut') || m.includes('wult') || m.includes('ultec') || m.includes('utec') || m.includes('rebobinad')) return 'wultec';
    return m;
  };

  const formatShortfallAmount = (val: number, unit: 'Kg' | 'm²'): string => {
    const num = Math.max(0, Number(val) || 0);
    if (unit === 'm²') {
      return `${Math.round(num).toLocaleString('pt-BR')} m²`;
    }
    return formatWeight(num);
  };

  // Calculation per employee with Performance Deductions & Proportional Machine Goal Deficit Interlinked
  const payrollData = useMemo(() => {
    const prodCycleEntries = (processedDataFiltered || [])
      .filter((p: any) => p && p.date && String(p.date).startsWith(selectedCycle) && !p.isNoWorkDay && !p.isMaintenanceEntry && !p.isStandaloneDowntime)
      .map((p: any) => ({ ...p, isTapeSector: false }));

    const ribbonCycleEntries = (ribbonEntries || [])
      .filter((r: any) => r && r.date && String(r.date).startsWith(selectedCycle) && !r.isNoWorkDay && !r.isMaintenanceEntry)
      .map((r: any) => ({ ...r, isTapeSector: true }));

    const allCycleEntries = [...prodCycleEntries, ...ribbonCycleEntries];

    return activeEmployees.map(emp => {
      const baseAmount = getBaseBonus(emp.role);

      // Find operator metric from historical performance (matches any merged name variant)
      const perf = findOperatorPerformance(emp.name, emp.registration, emp.mergedNames);

      const empIdsSet = new Set(emp.mergedIds);
      const empRegSet = new Set(emp.mergedRegistrations.map(normalizeRegistration).filter(Boolean));
      const empNameSet = new Set(emp.mergedNames.map(normalizePersonName).filter(Boolean));
      const empMachinesSet = new Set(emp.mergedMachines.length > 0 ? emp.mergedMachines : (emp.machine ? [emp.machine] : []));
      const empMachineKeysSet = new Set(Array.from(empMachinesSet).map(normalizeMachineKeyForBonus).filter(Boolean));
      const empShiftsList = emp.mergedShifts.length > 0 ? emp.mergedShifts : (emp.shift ? [emp.shift] : []);
      const empShiftNormsSet = new Set(empShiftsList.map(normalizeShiftCategory).filter(Boolean));

      // Evaluate daily goal entries for this employee (direct operator entries, or team machine/shift fallback for Auxiliares)
      const directProdEntries = allCycleEntries.filter(entry => empNameSet.has(normalizePersonName(entry.operator)));
      const isAuxRole = normalizeTextSimple(emp.role).includes('auxiliar');
      let isTeamFallback = false;
      let matchedProdEntries = directProdEntries;

      if (matchedProdEntries.length === 0 && isAuxRole && empMachineKeysSet.size > 0) {
        const teamEntries = allCycleEntries.filter(entry => {
          const mKey = normalizeMachineKeyForBonus(entry.machine);
          if (!mKey || !empMachineKeysSet.has(mKey)) return false;
          if (empShiftNormsSet.size > 0) {
            const entryShiftNorm = normalizeShiftCategory(entry.shift);
            if (entryShiftNorm && !empShiftNormsSet.has(entryShiftNorm)) return false;
          }
          return true;
        });
        if (teamEntries.length > 0) {
          matchedProdEntries = teamEntries;
          isTeamFallback = true;
        }
      }

      const dailyAuditDetails = matchedProdEntries
        .map(rawEntry => ({
          audit: evaluateEmployeeDailyGoalEntry(rawEntry),
          rawEntry,
        }))
        .sort((a, b) => a.audit.date.localeCompare(b.audit.date));
      const dailyAudits: DailyGoalAuditItem[] = dailyAuditDetails.map(d => d.audit);

      let goalPerf: {
        entriesCount: number;
        daysGoalMet: number;
        daysGoalMissed: number;
        unit: 'Kg' | 'm²';
        hasMixedUnits: boolean;
        totalTarget: number;
        totalProduced: number;
        totalDeficit: number;
        totalSurplus: number;
        attainmentPercent: number;
        deficitPercent: number;
        isGoalMet: boolean;
        isTeamFallback: boolean;
        kgTarget: number;
        kgProduced: number;
        kgDeficit: number;
        m2Target: number;
        m2Produced: number;
        m2Deficit: number;
      } | null = null;

      if (dailyAudits.length > 0) {
        const kgAudits = dailyAudits.filter(d => d.unit === 'Kg');
        const m2Audits = dailyAudits.filter(d => d.unit === 'm²');
        const kgTarget = kgAudits.reduce((s, d) => s + d.adjustedTarget, 0);
        const kgProduced = kgAudits.reduce((s, d) => s + d.produced, 0);
        const kgDeficit = Math.max(0, kgTarget - kgProduced);

        const m2Target = m2Audits.reduce((s, d) => s + d.adjustedTarget, 0);
        const m2Produced = m2Audits.reduce((s, d) => s + d.produced, 0);
        const m2Deficit = Math.max(0, m2Target - m2Produced);

        const hasMixedUnits = kgAudits.length > 0 && m2Audits.length > 0;
        const primaryUnit: 'Kg' | 'm²' = m2Audits.length > kgAudits.length ? 'm²' : 'Kg';

        let deficitRatio = 0;
        let attainmentRatio = 1;
        if (!hasMixedUnits) {
          const tgt = primaryUnit === 'm²' ? m2Target : kgTarget;
          const prod = primaryUnit === 'm²' ? m2Produced : kgProduced;
          const def = primaryUnit === 'm²' ? m2Deficit : kgDeficit;
          deficitRatio = tgt > 0 && def > 0 ? Math.min(1, def / tgt) : 0;
          attainmentRatio = tgt > 0 ? prod / tgt : (prod > 0 ? 1 : 0);
        } else {
          const kgDefRatio = kgTarget > 0 ? Math.min(1, kgDeficit / kgTarget) : 0;
          const m2DefRatio = m2Target > 0 ? Math.min(1, m2Deficit / m2Target) : 0;
          const totalDays = kgAudits.length + m2Audits.length;
          deficitRatio = ((kgDefRatio * kgAudits.length) + (m2DefRatio * m2Audits.length)) / totalDays;

          const kgAttRatio = kgTarget > 0 ? kgProduced / kgTarget : 1;
          const m2AttRatio = m2Target > 0 ? m2Produced / m2Target : 1;
          attainmentRatio = ((kgAttRatio * kgAudits.length) + (m2AttRatio * m2Audits.length)) / totalDays;
        }

        const totalTarget = primaryUnit === 'm²' ? m2Target : kgTarget;
        const totalProduced = primaryUnit === 'm²' ? m2Produced : kgProduced;
        const totalDeficit = primaryUnit === 'm²' ? m2Deficit : kgDeficit;
        const totalSurplus = Math.max(0, totalProduced - totalTarget);
        const deficitPercent = Number((deficitRatio * 100).toFixed(2));
        const attainmentPercent = Number((attainmentRatio * 100).toFixed(1));
        const daysGoalMet = dailyAudits.filter(d => d.isGoalMet).length;

        goalPerf = {
          entriesCount: dailyAudits.length,
          daysGoalMet,
          daysGoalMissed: dailyAudits.length - daysGoalMet,
          unit: primaryUnit,
          hasMixedUnits,
          totalTarget,
          totalProduced,
          totalDeficit,
          totalSurplus,
          attainmentPercent,
          deficitPercent,
          isGoalMet: deficitPercent <= 0,
          isTeamFallback,
          kgTarget,
          kgProduced,
          kgDeficit,
          m2Target,
          m2Produced,
          m2Deficit,
        };
      }

      const matchesEmployeeIncident = (i: BonusIncident) => {
        if (i.employeeId && empIdsSet.has(i.employeeId)) return true;
        const incReg = normalizeRegistration(i.registration);
        if (incReg && empRegSet.has(incReg)) return true;
        const incName = normalizePersonName(i.employeeName);
        if (incName && empNameSet.has(incName)) return true;
        return false;
      };

      // Direct personal incidents (manual + automatic cleaning > 30 min deductions)
      // A partir de 01/11/2026, metas de Corte de Fita são descontadas automaticamente de forma proporcional (igual à Extrusão),
      // evitando dupla penalidade caso exista algum lançamento legado manual (-30%) de meta_maquina_nao_atingida vindo de corte_fita.
      const isLegacyAutoReplacedRibbonGoalInc = (i: BonusIncident) =>
        i.type === 'meta_maquina_nao_atingida' &&
        (i as any).source === 'corte_fita' &&
        (!i.date || i.date >= '2026-11-01');

      const manualPersonalIncidents = cycleIncidents.filter(
        i => !isLegacyAutoReplacedRibbonGoalInc(i) && matchesEmployeeIncident(i)
      );
      const empAutoCleaningIncidents = autoCleaningIncidents.filter(matchesEmployeeIncident);
      const personalIncidents = [...manualPersonalIncidents, ...empAutoCleaningIncidents];

      const personalIncidentIds = new Set(personalIncidents.map(i => i.id));

      // Machine goal incidents / penalties affecting this employee's sector/machine/shift
      // Apenas ocorrências COLETIVAS de equipe/máquina (sem colaborador individual vinculado)
      const machineIncidents = cycleIncidents.filter(i => {
        if (i.type !== 'meta_maquina_nao_atingida') return false;
        if (isLegacyAutoReplacedRibbonGoalInc(i)) return false;
        if (personalIncidentIds.has(i.id)) return false;

        const hasIndividualBinding =
          Boolean(i.employeeId && i.employeeId.trim()) ||
          Boolean(normalizeRegistration(i.registration)) ||
          Boolean((i as any).productionEntryId) ||
          (Boolean(i.employeeName && i.employeeName.trim()) &&
            !normalizeTextSimple(i.employeeName).startsWith('equipe da maquina'));
        if (hasIndividualBinding) return false;

        if (!i.targetMachine || !i.targetMachine.trim()) return false;
        const targetMachineKey = normalizeMachineKeyForBonus(i.targetMachine);
        const matchesMachine = targetMachineKey
          ? empMachineKeysSet.has(targetMachineKey)
          : empMachinesSet.has(i.targetMachine);

        const targetShiftNorm = normalizeShiftCategory(i.targetShift);
        const matchesShift =
          !i.targetShift ||
          i.targetShift === 'Todos' ||
          empShiftsList.includes(i.targetShift) ||
          (targetShiftNorm ? empShiftNormsSet.has(targetShiftNorm) : false);
        return matchesMachine && matchesShift;
      });

      // Check machine goals config for the cycle
      const unfulfilledGoals = cycleMachineGoals.filter(g => {
        if (g.goalMet) return false;
        if (!g.machine || !g.machine.trim()) return false;
        const goalMachineKey = normalizeMachineKeyForBonus(g.machine);
        const matchesMachine = goalMachineKey
          ? empMachineKeysSet.has(goalMachineKey)
          : empMachinesSet.has(g.machine);

        const goalShiftNorm = normalizeShiftCategory(g.shift);
        const matchesShift =
          g.shift === 'Todos' ||
          empShiftsList.includes(g.shift) ||
          (goalShiftNorm ? empShiftNormsSet.has(goalShiftNorm) : false);
        return matchesMachine && matchesShift;
      });

      // Total deduction calculation:
      // - Ciclos >= 2026-11: Matriz oficial de 8 critérios (100%) com tetos + Regras Eliminatórias.
      // - Ciclos < 2026-11: Regra histórica (sem tetos por critério, refugo linear unificado).
      const rawCriteria: Record<BonusCriterionKey, number> = {
        rh: 0,
        ecoA: 0,
        ecoB: 0,
        paradas: 0,
        seguranca: 0,
        qualidade: 0,
        erroOperacional: 0,
        mauPreenchimento: 0,
      };
      let hasDisqualifier = false;
      let personalIncidentsPct = 0;
      let otherIncidentsPct = 0;
      let machineGoalManualPct = 0;
      const reasonsList: string[] = [];

      personalIncidents.forEach(inc => {
        const incRefDate = inc.date || inc.cyclePeriod || selectedCycle;
        const pct = getIncidentEffectivePenaltyPercent(inc, selectedCycle);
        const cls = classifyBonusIncident(inc.type, incRefDate);
        let label = getIncidentTypeLabel(inc.type, incRefDate).replace(/\s*\([^)]*\)\s*$/g, '').trim();

        if (inc.type === 'informacao_falsa') {
          label = 'INFORMAÇÃO FALSA / FRAUDE DE APONTAMENTO';
        } else if (inc.type === 'saida_mais_cedo') {
          label = 'SAÍDA ANTECIPADA COMUNICADA';
        } else if (inc.type === 'saida_nao_comunicada') {
          label = 'SAÍDA NÃO COMUNICADA';
        } else if (inc.type === 'parada_limpeza_nao_realizada') {
          label = 'LIMPEZA OBRIGATÓRIA NÃO REALIZADA (-50% RANKING)';
        } else if (inc.type === 'limpeza_excessiva') {
          label = `LIMPEZA > 30 MIN`;
        } else if (inc.type === 'partida_demorada') {
          label = 'PARTIDA DEMORADA';
        } else if (inc.type === 'uso_celular' && isNewBonusRulesDate(incRefDate)) {
          label = 'USO DE CELULAR NO HORÁRIO DE TRABALHO — FALTA GRAVE (+ ADVERTÊNCIA)';
        } else if (inc.type === 'uso_celular_reincidente') {
          label = 'USO DE CELULAR REINCIDENTE — FALTA GRAVE (+ ADVERTÊNCIA)';
        }

        if (cls.kind === 'disqualifying') {
          hasDisqualifier = true;
        } else if (isNewRulesCycle) {
          if (cls.kind === 'criterion') {
            rawCriteria[cls.criterion] += pct;
          } else {
            otherIncidentsPct += pct;
          }
        } else {
          personalIncidentsPct += pct;
        }

        const displayPct = cls.kind === 'disqualifying' ? 100 : pct;
        reasonsList.push(`${label} (-${displayPct}%)`);
      });

      const machineGoalItems: { label: string; pct: number }[] = [];

      machineIncidents.forEach(inc => {
        const pct = inc.penaltyRatePercent ?? 30;
        machineGoalManualPct += pct;
        const lbl = `Meta Máquina Não Atingida [${inc.targetMachine}]`;
        machineGoalItems.push({ label: lbl, pct });
        reasonsList.push(`${lbl} (-${pct}%)`);
      });

      unfulfilledGoals.forEach(g => {
        const pct = g.abatementPercent ?? 30;
        machineGoalManualPct += pct;
        const targetKgH = g.targetKgPerHour ? ` [${g.targetKgPerHour} kg/h]` : '';
        const lbl = `Meta Não Batida (${g.machine} - ${g.shift}${targetKgH})`;
        machineGoalItems.push({ label: lbl, pct });
        reasonsList.push(`${lbl} (-${pct}%)`);
      });

      // Proportional deficit deduction for unmet machine production goal
      let goalDiscountPct = 0;
      let goalLossAmount = 0;
      if (goalPerf && goalPerf.deficitPercent > 0) {
        goalDiscountPct = goalPerf.deficitPercent;
        goalLossAmount = (baseAmount * goalDiscountPct) / 100;
        const faltaStr = goalPerf.hasMixedUnits
          ? `${goalPerf.kgDeficit > 0 ? formatWeight(goalPerf.kgDeficit) : ''}${goalPerf.kgDeficit > 0 && goalPerf.m2Deficit > 0 ? ' + ' : ''}${goalPerf.m2Deficit > 0 ? formatShortfallAmount(goalPerf.m2Deficit, 'm²') : ''}`
          : formatShortfallAmount(goalPerf.totalDeficit, goalPerf.unit);
        reasonsList.push(`Desconto Proporcional Meta Não Atingida (Falta ${faltaStr} • Ating. ${goalPerf.attainmentPercent.toFixed(1)}% | -${goalDiscountPct.toFixed(1)}% / -${formatBRL(goalLossAmount)})`);
      }

      // Refugo Eco A & Refugo Eco B proportional discounts (Nov/2026+) or legacy linear combined waste (< Nov/2026)
      let ecoADiscountPct = 0;
      let ecoBDiscountPct = 0;
      let ecoALossAmount = 0;
      let ecoBLossAmount = 0;
      let legacyPerfDiscountPct = 0;
      let legacyPerfLossAmount = 0;
      if (perf) {
        if (isNewRulesCycle) {
          if (perf.ecoADiscountPct > 0) {
            ecoADiscountPct = perf.ecoADiscountPct;
            rawCriteria.ecoA += ecoADiscountPct;
            ecoALossAmount = (baseAmount * ecoADiscountPct) / 100;
            const capNote = perf.ecoARatePct >= (effectiveWasteLimit + 2.0) ? ' [Teto 10%]' : '';
            reasonsList.push(`Refugo Eco A (${perf.ecoARatePct.toFixed(2)}% > ${effectiveWasteLimit.toFixed(1).replace('.', ',')}%): -${ecoADiscountPct.toFixed(1)}%${capNote} (-${formatBRL(ecoALossAmount)})`);
          }
          if (perf.ecoBDiscountPct > 0) {
            ecoBDiscountPct = perf.ecoBDiscountPct;
            rawCriteria.ecoB += ecoBDiscountPct;
            ecoBLossAmount = (baseAmount * ecoBDiscountPct) / 100;
            const capNote = perf.ecoBRatePct >= (effectiveWasteLimit + 2.0) ? ' [Teto 10%]' : '';
            reasonsList.push(`Refugo Eco B (${perf.ecoBRatePct.toFixed(2)}% > ${effectiveWasteLimit.toFixed(1).replace('.', ',')}%): -${ecoBDiscountPct.toFixed(1)}%${capNote} (-${formatBRL(ecoBLossAmount)})`);
          }
        } else if (perf.discountPct > 0) {
          legacyPerfDiscountPct = perf.discountPct;
          legacyPerfLossAmount = (baseAmount * legacyPerfDiscountPct) / 100;
          reasonsList.push(`Desconto Linear Refugo (${perf.averageWasteIdx.toFixed(2)}% > ${effectiveWasteLimit.toFixed(1).replace('.', ',')}%): -${legacyPerfDiscountPct.toFixed(1)}% (-${formatBRL(legacyPerfLossAmount)})`);
        }
      }

      const criteriaBreakdown = isNewRulesCycle
        ? BONUS_CRITERIA_DEFINITIONS.map(def => {
            const rawPct = rawCriteria[def.key] || 0;
            const appliedPct = Math.min(def.maxWeightPercent, rawPct);
            return {
              key: def.key,
              label: def.label,
              shortLabel: def.shortLabel,
              maxWeightPercent: def.maxWeightPercent,
              rawPercent: Number(rawPct.toFixed(2)),
              appliedPercent: Number(appliedPct.toFixed(2)),
              lossAmount: (baseAmount * appliedPct) / 100,
              isCapped: rawPct > def.maxWeightPercent,
            };
          })
        : [];

      const criteriaTotalPct = criteriaBreakdown.reduce((sum, c) => sum + c.appliedPercent, 0);
      const perfDiscountPct = isNewRulesCycle
        ? Number((ecoADiscountPct + ecoBDiscountPct).toFixed(2))
        : legacyPerfDiscountPct;
      const perfLossAmount = isNewRulesCycle
        ? (baseAmount * perfDiscountPct) / 100
        : legacyPerfLossAmount;

      const totalDeductionPercent = hasDisqualifier
        ? 100
        : isNewRulesCycle
          ? Math.min(100, Math.max(0, criteriaTotalPct + otherIncidentsPct + machineGoalManualPct + goalDiscountPct))
          : Math.min(100, Math.max(0, personalIncidentsPct + machineGoalManualPct + goalDiscountPct + legacyPerfDiscountPct));
      const deductionAmount = (baseAmount * totalDeductionPercent) / 100;
      const finalAmount = Math.max(0, baseAmount - deductionAmount);
      const isEligible = finalAmount > 0;
      const status: 'full' | 'partial' | 'zero' = 
        totalDeductionPercent === 0 ? 'full' : totalDeductionPercent < 100 ? 'partial' : 'zero';

      return {
        employee: emp,
        baseAmount,
        totalDeductionPercent,
        deductionAmount,
        finalAmount,
        isEligible,
        status,
        hasDisqualifier,
        criteriaBreakdown,
        criteriaTotalPct,
        personalIncidents,
        perf,
        perfDiscountPct,
        perfLossAmount,
        ecoADiscountPct,
        ecoBDiscountPct,
        ecoALossAmount,
        ecoBLossAmount,
        goalPerf,
        goalDiscountPct,
        goalLossAmount,
        machineGoalItems,
        machineGoalManualPct,
        dailyAudits,
        dailyAuditDetails,
        reasonsText: reasonsList.join(' • ') || 'Sem ocorrências (100% da meta)'
      };
    });
  }, [activeEmployees, cycleIncidents, autoCleaningIncidents, cycleMachineGoals, baseBonusValues, operatorMetrics, processedDataFiltered, ribbonEntries, selectedCycle, isNewRulesCycle, wasteRange, minWaste, metaMensalBonus, effectiveWasteLimit]);

  // Automatically generate incident records for operators with Eco A/B or legacy waste deductions
  const autoPerformanceIncidents = useMemo(() => {
    return payrollData
      .filter(item => item.perf && item.perfDiscountPct > 0)
      .map(item => {
        if (!isNewRulesCycle) {
          return {
            id: `auto_perf_${item.employee.id}_${selectedCycle}`,
            employeeId: item.employee.id,
            employeeName: item.employee.name,
            registration: item.employee.registration,
            sector: item.employee.sector || 'Extrusão',
            machine: item.employee.machine || 'Cast',
            shift: item.employee.shift || 'Todos',
            type: 'meta_maquina_nao_atingida' as BonusIncidentType,
            date: `${selectedCycle}-01`,
            cyclePeriod: selectedCycle,
            description: `Desconto Linear de Refugo (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}% — regra pré-novembro/2026): Média ${item.perf!.averageWasteIdx.toFixed(2)}% → -${item.perfDiscountPct.toFixed(1)}% (-${formatBRL(item.perfLossAmount)}).`,
            documentNumber: 'BI-DESEMPENHO',
            documentDetails: `Produção: ${formatWeight(item.perf!.totalProd)} | Perdas Avaliadas: ${formatWeight(item.perf!.totalWaste)}`,
            isJustified: false,
            penaltyRatePercent: Number(item.perfDiscountPct.toFixed(1)),
            registeredBy: 'Automático (Desconto Linear BI)',
            isAutomatic: true,
            createdAt: new Date().toISOString()
          };
        }

        const parts: string[] = [];
        if (item.ecoADiscountPct > 0) {
          parts.push(`Eco A: ${item.perf!.ecoARatePct.toFixed(2)}% (-${item.ecoADiscountPct.toFixed(1)}% / teto 10%)`);
        }
        if (item.ecoBDiscountPct > 0) {
          parts.push(`Eco B: ${item.perf!.ecoBRatePct.toFixed(2)}% (-${item.ecoBDiscountPct.toFixed(1)}% / teto 10%)`);
        }
        return {
          id: `auto_perf_${item.employee.id}_${selectedCycle}`,
          employeeId: item.employee.id,
          employeeName: item.employee.name,
          registration: item.employee.registration,
          sector: item.employee.sector || 'Extrusão',
          machine: item.employee.machine || 'Cast',
          shift: item.employee.shift || 'Todos',
          type: 'meta_maquina_nao_atingida' as BonusIncidentType,
          date: `${selectedCycle}-01`,
          cyclePeriod: selectedCycle,
          description: `Desconto Proporcional de Refugo (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}% até ${(effectiveWasteLimit + 2).toFixed(1).replace('.', ',')}%): ${parts.join(' | ')} → Total -${item.perfDiscountPct.toFixed(1)}% (-${formatBRL(item.perfLossAmount)}).`,
          documentNumber: 'BI-DESEMPENHO',
          documentDetails: `Produção: ${formatWeight(item.perf!.totalProd)} | Eco A: ${formatWeight(item.perf!.totalRawEcoA)} | Eco B+Borra: ${formatWeight(item.perf!.totalEcoBPlusBorra)}`,
          isJustified: false,
          penaltyRatePercent: Number(item.perfDiscountPct.toFixed(1)),
          registeredBy: 'Automático (Refugo Eco A & Eco B)',
          isAutomatic: true,
          createdAt: new Date().toISOString()
        };
      });
  }, [payrollData, selectedCycle, isNewRulesCycle, effectiveWasteLimit]);

  // Automatically generate incident records for proportional unmet machine goals
  const autoGoalDeficitIncidents = useMemo(() => {
    return payrollData
      .filter(item => item.goalPerf && item.goalDiscountPct > 0)
      .map(item => {
        const gp = item.goalPerf!;
        const faltaTxt = gp.hasMixedUnits
          ? `${gp.kgDeficit > 0 ? formatWeight(gp.kgDeficit) : ''}${gp.kgDeficit > 0 && gp.m2Deficit > 0 ? ' + ' : ''}${gp.m2Deficit > 0 ? formatShortfallAmount(gp.m2Deficit, 'm²') : ''}`
          : formatShortfallAmount(gp.totalDeficit, gp.unit);
        const metaTxt = formatShortfallAmount(gp.totalTarget, gp.unit);
        const prodTxt = formatShortfallAmount(gp.totalProduced, gp.unit);
        return {
          id: `auto_goal_${item.employee.id}_${selectedCycle}`,
          employeeId: item.employee.id,
          employeeName: item.employee.name,
          registration: item.employee.registration,
          sector: item.employee.sector || 'Extrusão',
          machine: item.employee.machine || 'Cast',
          shift: item.employee.shift || 'Todos',
          type: 'meta_maquina_nao_atingida' as BonusIncidentType,
          date: `${selectedCycle}-01`,
          cyclePeriod: selectedCycle,
          description: `Desconto Proporcional por Meta Não Atingida (${gp.daysGoalMet}/${gp.entriesCount} dias na meta): Produzido ${prodTxt} de ${metaTxt} (Falta ${faltaTxt} / ${gp.attainmentPercent.toFixed(1)}%), gerando desconto proporcional de -${item.goalDiscountPct.toFixed(1)}% (-${formatBRL(item.goalLossAmount)}).`,
          documentNumber: 'META-PROPORCIONAL',
          documentDetails: `${gp.entriesCount} lançamentos avaliados`,
          isJustified: false,
          penaltyRatePercent: Number(item.goalDiscountPct.toFixed(1)),
          registeredBy: 'Automático (Meta Proporcional Diária)',
          isAutomatic: true,
          createdAt: new Date().toISOString()
        };
      });
  }, [payrollData, selectedCycle]);

  const combinedIncidents = useMemo(() => {
    const filteredCycleIncidents = cycleIncidents.filter(inc => {
      if (
        inc.type === 'meta_maquina_nao_atingida' &&
        (inc as any).source === 'corte_fita' &&
        (!inc.date || inc.date >= '2026-11-01')
      ) {
        return false;
      }
      if (isLeadershipEmployee({ sector: inc.sector })) return false;
      if (inc.employeeId && leadershipExclusionLookup.ids.has(inc.employeeId)) return false;
      const incReg = normalizeRegistration(inc.registration);
      if (incReg && leadershipExclusionLookup.regs.has(incReg)) return false;
      const incName = normalizePersonName(inc.employeeName);
      if (incName && leadershipExclusionLookup.names.has(incName)) return false;
      return true;
    });
    return [...filteredCycleIncidents, ...autoCleaningIncidents, ...autoGoalDeficitIncidents, ...autoPerformanceIncidents];
  }, [cycleIncidents, autoCleaningIncidents, autoGoalDeficitIncidents, autoPerformanceIncidents, leadershipExclusionLookup]);

  // Available distinct roles shown in the "Função" column
  const availableRoleOptions = useMemo(() => {
    const map = new Map<string, string>();
    payrollData.forEach(item => {
      const rawRole = String(item.employee.role || '').replace(/\s+/g, ' ').trim();
      if (!rawRole) return;
      const key = normalizeTextSimple(rawRole);
      if (!map.has(key)) {
        map.set(key, rawRole);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
  }, [payrollData]);

  // Filtered payroll rows
  const filteredPayroll = useMemo(() => {
    const normSearch = normalizePersonName(searchFilter);
    return payrollData.filter(item => {
      const emp = item.employee;
      const matchesSearch = !normSearch || 
        normalizePersonName(emp.name).includes(normSearch) ||
        normalizePersonName(emp.registration).includes(normSearch) ||
        normalizePersonName(emp.role).includes(normSearch);

      const canonicalSector = normalizeSectorCategory(emp.sector, emp.machine);
      const matchesSector = sectorFilter === 'all' || canonicalSector === sectorFilter;

      const empShiftsList = emp.mergedShifts.length > 0 ? emp.mergedShifts : (emp.shift ? [emp.shift] : []);
      const matchesShift =
        shiftFilter === 'all' ||
        normalizeShiftCategory(emp.shift) === shiftFilter ||
        empShiftsList.some(s => normalizeShiftCategory(s) === shiftFilter);

      const normRole = normalizeTextSimple(emp.role);
      let matchesRole = true;
      if (roleFilter === 'group_operadores_auxiliares') {
        matchesRole = normRole.includes('operador') || normRole.includes('auxiliar');
      } else if (roleFilter === 'group_operadores') {
        matchesRole = normRole.includes('operador');
      } else if (roleFilter === 'group_auxiliares') {
        matchesRole = normRole.includes('auxiliar');
      } else if (roleFilter !== 'all') {
        matchesRole = normRole === normalizeTextSimple(roleFilter);
      }

      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesSector && matchesShift && matchesRole && matchesStatus;
    });
  }, [payrollData, searchFilter, sectorFilter, shiftFilter, roleFilter, statusFilter]);

  // Overall statistics
  const stats = useMemo(() => {
    const totalCount = payrollData.length;
    const fullBonusCount = payrollData.filter(d => d.status === 'full').length;
    const partialCount = payrollData.filter(d => d.status === 'partial').length;
    const zeroCount = payrollData.filter(d => d.status === 'zero').length;

    const totalBaseBudget = payrollData.reduce((acc, d) => acc + d.baseAmount, 0);
    const totalDeductions = payrollData.reduce((acc, d) => acc + d.deductionAmount, 0);
    const totalFinalPayout = payrollData.reduce((acc, d) => acc + d.finalAmount, 0);

    const overallAttainment = totalBaseBudget > 0 ? (totalFinalPayout / totalBaseBudget) * 100 : 100;

    return {
      totalCount,
      fullBonusCount,
      partialCount,
      zeroCount,
      totalBaseBudget,
      totalDeductions,
      totalFinalPayout,
      overallAttainment
    };
  }, [payrollData]);


  // Open incident registration modal
  const handleOpenAddIncident = (emp?: Employee) => {
    if (isReadOnly && onBlockedAction) {
      onBlockedAction();
      return;
    }
    setIncidentFormError(null);
    setEditingIncident(null);
    if (emp) {
      setFormMode('individual');
      setTargetEmployeeId(emp.id);
      setTargetMachine(emp.machine || 'Cast 1');
      setTargetShift(emp.shift || 'Todos');
    } else {
      setFormMode('individual');
      setTargetEmployeeId(activeEmployees[0]?.id || '');
    }
    setIncidentType('atestado');
    const todayIso = new Date().toISOString().split('T')[0];
    setIncidentDate(todayIso.startsWith(selectedCycle) ? todayIso : `${selectedCycle}-01`);
    setIncidentDescription('');
    setDocumentNumber('');
    setDocumentDetails('');
    setIsJustified(true);
    setNotifiedManager(true);
    setCustomPenaltyPercent(100);
    setIsIncidentModalOpen(true);
  };

  // Open incident edit modal
  const handleOpenEditIncident = (inc: BonusIncident) => {
    if (isReadOnly && onBlockedAction) {
      onBlockedAction();
      return;
    }
    setIncidentFormError(null);
    setEditingIncident(inc);
    const isCollectiveMachineIncident =
      !inc.employeeId &&
      !normalizeRegistration(inc.registration) &&
      (Boolean(inc.targetMachine) ||
        (inc.type === 'meta_maquina_nao_atingida' &&
          (!inc.employeeName || normalizeTextSimple(inc.employeeName).startsWith('equipe da maquina'))));
    if (isCollectiveMachineIncident) {
      setFormMode('machine');
      setTargetMachine(inc.targetMachine || inc.machine || 'Cast 1');
      setTargetShift(inc.targetShift || inc.shift || 'Todos');
    } else {
      setFormMode('individual');
      const matchedActive = activeEmployees.find(e =>
        (inc.employeeId && (e.id === inc.employeeId || e.mergedIds.includes(inc.employeeId))) ||
        (normalizeRegistration(inc.registration) && e.mergedRegistrations.some(r => normalizeRegistration(r) === normalizeRegistration(inc.registration))) ||
        (normalizePersonName(inc.employeeName) && e.mergedNames.some(n => normalizePersonName(n) === normalizePersonName(inc.employeeName)))
      );
      setTargetEmployeeId(matchedActive?.id || inc.employeeId || '');
      setTargetMachine(inc.machine || 'Cast 1');
      setTargetShift(inc.shift || 'Todos');
    }
    setIncidentType(inc.type);
    setIncidentDate(inc.date || new Date().toISOString().split('T')[0]);
    setIncidentDescription(inc.description || '');
    setDocumentNumber(inc.documentNumber || '');
    setDocumentDetails(inc.documentDetails || '');
    setIsJustified(inc.isJustified ?? false);
    setNotifiedManager(inc.notifiedManager ?? true);
    setCustomPenaltyPercent(inc.penaltyRatePercent ?? 100);
    setIsIncidentModalOpen(true);
  };

  // Save Incident (Create or Update)
  const handleSaveIncident = async () => {
    if (isReadOnly && onBlockedAction) {
      onBlockedAction();
      return;
    }
    setIncidentFormError(null);

    if (formMode === 'individual') {
      const emp = activeEmployees.find(e => e.id === targetEmployeeId || e.mergedIds.includes(targetEmployeeId)) || employees.find(e => e.id === targetEmployeeId);
      if (!emp && !editingIncident) {
        setIncidentFormError('Selecione um colaborador válido antes de salvar.');
        return;
      }

      const newInc: BonusIncident = {
        id: editingIncident ? editingIncident.id : `inc_${Date.now()}`,
        employeeId: emp ? emp.id : (editingIncident?.employeeId || targetEmployeeId),
        employeeName: emp ? emp.name : (editingIncident?.employeeName || 'Colaborador'),
        registration: emp ? emp.registration : editingIncident?.registration,
        sector: emp ? emp.sector : (editingIncident?.sector || 'Extrusão'),
        machine: emp ? emp.machine : editingIncident?.machine,
        shift: emp ? emp.shift : editingIncident?.shift,
        type: incidentType,
        date: incidentDate,
        cyclePeriod: incidentDate && /^\d{4}-\d{2}/.test(incidentDate) ? incidentDate.substring(0, 7) : selectedCycle,
        description: incidentDescription || `Ocorrência de ${incidentType.replace(/_/g, ' ')}`,
        documentNumber: documentNumber || undefined,
        documentDetails: documentDetails || undefined,
        isJustified,
        notifiedManager,
        penaltyRatePercent: customPenaltyPercent,
        registeredBy: loggedUser?.name || 'Gestão de Produção',
        createdAt: editingIncident ? editingIncident.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (editingIncident) {
        await persistIncidents(incidents.map(i => i.id === newInc.id ? newInc : i));
      } else {
        await persistIncidents([newInc, ...incidents]);
      }
    } else {
      // Machine mode
      const newInc: BonusIncident = {
        id: editingIncident ? editingIncident.id : `inc_mach_${Date.now()}`,
        employeeName: `Equipe da Máquina: ${targetMachine}`,
        sector: 'Extrusão',
        machine: targetMachine,
        shift: targetShift,
        targetMachine,
        targetShift,
        type: 'meta_maquina_nao_atingida',
        date: incidentDate,
        cyclePeriod: selectedCycle,
        description: incidentDescription || `Meta de Produção Não Atingida - ${targetMachine} (${targetShift})`,
        isJustified: false,
        penaltyRatePercent: customPenaltyPercent || 30,
        registeredBy: loggedUser?.name || 'Gestão de Produção',
        createdAt: editingIncident ? editingIncident.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (editingIncident) {
        await persistIncidents(incidents.map(i => i.id === newInc.id ? newInc : i));
      } else {
        await persistIncidents([newInc, ...incidents]);
      }
    }

    setEditingIncident(null);
    setIsIncidentModalOpen(false);
  };

  // Request incident deletion (opens in-app confirmation modal)
  const handleRequestDeleteIncident = (inc: BonusIncident) => {
    if (isReadOnly && onBlockedAction) {
      onBlockedAction();
      return;
    }
    setIncidentToDelete(inc);
  };

  // Confirm incident deletion and restore deducted % to operator's bonus
  const handleConfirmDeleteIncident = async () => {
    if (!incidentToDelete || isDeletingIncident) return;
    setIsDeletingIncident(true);
    const target = incidentToDelete;
    const refundPct = getIncidentEffectivePenaltyPercent(target);
    const targetLabel = target.employeeName || target.targetMachine || 'colaborador';

    try {
      const updated = incidents.filter(i => i.id !== target.id);
      await persistIncidents(updated);
      setIncidentToDelete(null);
      setActionFeedback({
        type: 'success',
        message: refundPct > 0
          ? `Apontamento excluído com sucesso! +${refundPct}% devolvido ao bônus de ${targetLabel}.`
          : `Apontamento de ${targetLabel} excluído com sucesso.`
      });
    } catch (err) {
      console.error('Erro ao excluir apontamento:', err);
      setActionFeedback({
        type: 'error',
        message: 'Não foi possível concluir a exclusão no servidor. Tente novamente.'
      });
    } finally {
      setIsDeletingIncident(false);
    }
  };

  // Update machine goal configuration (kg/h, shift hours, tolerances, status)
  const handleUpdateMachineGoal = (machine: string, shift: string, updates: Partial<MachineGoalConfig>) => {
    if (isReadOnly && onBlockedAction) {
      onBlockedAction();
      return;
    }
    const goalId = `${machine}_${shift}_${selectedCycle}`;
    const existing = machineGoals.find(g => g.id === goalId);
    let updated: MachineGoalConfig[];

    const defaultKgH = DEFAULT_MACHINE_TARGETS[machine]?.kgPerHour || 1000;
    const defaultMat = DEFAULT_MACHINE_TARGETS[machine]?.material || 'Stretch Padrão';
    const defaultAbatement = DEFAULT_MACHINE_TARGETS[machine]?.recommendedAbatement || 30;

    if (existing) {
      updated = machineGoals.map(g => g.id === goalId ? { 
        ...g, 
        ...updates, 
        targetShiftNetKg: (updates.targetKgPerHour || g.targetKgPerHour || defaultKgH) * (updates.shiftHours || g.shiftHours || 12),
        updatedAt: new Date().toISOString() 
      } : g);
    } else {
      const targetKgPerHour = updates.targetKgPerHour !== undefined ? updates.targetKgPerHour : defaultKgH;
      const shiftHours = updates.shiftHours !== undefined ? updates.shiftHours : 12;
      const newGoal: MachineGoalConfig = {
        id: goalId,
        machine,
        shift,
        cyclePeriod: selectedCycle,
        targetKgPerHour,
        shiftHours,
        targetShiftNetKg: targetKgPerHour * shiftHours,
        materialType: updates.materialType || defaultMat,
        maxCleaningMin: 30,
        maxStartupMin: 45,
        maxLossPercent: 3.5,
        goalMet: updates.goalMet !== undefined ? updates.goalMet : true,
        abatementPercent: updates.abatementPercent !== undefined ? updates.abatementPercent : defaultAbatement,
        ...updates,
        updatedAt: new Date().toISOString()
      };
      updated = [...machineGoals, newGoal];
    }
    persistMachineGoals(updated);
  };

  // Toggle machine goal met status
  const handleToggleMachineGoal = (machine: string, shift: string) => {
    const goalId = `${machine}_${shift}_${selectedCycle}`;
    const existing = machineGoals.find(g => g.id === goalId);
    const currentlyMet = existing ? existing.goalMet : true;
    handleUpdateMachineGoal(machine, shift, { goalMet: !currentlyMet });
  };

  // PDF Generation for Individual Employee Statement with Daily kg/h Breakdown
  const generateEmployeeStatementPDF = (item: typeof payrollData[0]) => {
    const doc = new jsPDF();
    const emp = item.employee;

    // Header bar
    doc.setFillColor(30, 41, 59);
    doc.rect(0, 0, 210, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('EXTRATO INDIVIDUAL DE BONIFICAÇÃO E METAS', 14, 17);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Período de Referência: ${selectedCycle}`, 150, 17);

    // Employee Data Box
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('DADOS DO COLABORADOR', 14, 34);

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Nome: ${emp.name}`, 14, 41);
    doc.text(`Matrícula: ${emp.registration}`, 14, 46);
    doc.text(`Cargo / Função: ${emp.role}`, 14, 51);
    doc.text(`Setor: ${emp.sector}`, 120, 41);
    doc.text(`Máquina / Turno: ${emp.machine || '—'} / ${emp.shift || '—'}`, 120, 46);
    doc.text(`Base de Bonificação: ${formatBRL(item.baseAmount)}`, 120, 51);

    // 1. Daily Production Table (unified across Extrusão, Erema and Corte de Fita)
    const dailyAudits: DailyGoalAuditItem[] = item.dailyAudits || [];
    const dailyProductionRows = dailyAudits.map(d => [
      d.date,
      `${d.machine} (${d.shift})`,
      d.speedLabel,
      formatShortfallAmount(d.adjustedTarget, d.unit),
      formatShortfallAmount(d.produced, d.unit),
      d.deficit > 0 ? `Falta ${formatShortfallAmount(d.deficit, d.unit)}` : `+${formatShortfallAmount(d.surplus, d.unit)}`,
      d.lossLabel,
      d.stopsSummary,
      d.statusBadge
    ]);

    if (dailyProductionRows.length === 0) {
      dailyProductionRows.push(['—', 'Sem apontamentos', '—', '—', '0 Kg', '—', '0 Kg', '0 min', 'Sem registros no ciclo']);
    }

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text('1. ACOMPANHAMENTO DIÁRIO DE METAS PROPORCIONAIS, PERDAS E PARADAS', 14, 59);

    autoTable(doc, {
      startY: 62,
      head: [['Data', 'Máquina / Turno', 'Ritmo/Base', 'Meta Ajust.', 'Produzido', 'Falta / Saldo', 'Perdas (Refugo)', 'Paradas', 'Status Meta Diária']],
      body: dailyProductionRows,
      theme: 'grid',
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 6.8 },
      styles: { fontSize: 6.3, cellPadding: 1.2 }
    });

    // @ts-ignore
    const prodFinalY = (doc as any).lastAutoTable?.finalY || 110;

    // 2. Incidents & Deductions Table
    const incidentRows = item.personalIncidents.map(inc => {
      const incRef = inc.date || inc.cyclePeriod || selectedCycle;
      const incIsNewRule = isNewBonusRulesDate(incRef, selectedCycle);
      let typeLabel = inc.type.replace(/_/g, ' ').toUpperCase();
      if (inc.type === 'informacao_falsa') typeLabel = 'INFORMAÇÃO FALSA / FRAUDE (-100%)';
      if (inc.type === 'saida_mais_cedo') typeLabel = 'SAÍDA MAIS CEDO (COMUNICADA)';
      if (inc.type === 'saida_nao_comunicada') typeLabel = 'SAÍDA SEM AVISAR GESTOR';
      if (inc.type === 'parada_limpeza_nao_realizada') {
        typeLabel = incIsNewRule ? 'LIMPEZA NÃO REALIZADA (-50% RANKING / -20% BÔNUS)' : 'LIMPEZA NÃO REALIZADA (-50%)';
      }
      if (inc.type === 'limpeza_excessiva') {
        typeLabel = incIsNewRule
          ? `PARADAS: LIMPEZA > 30 MIN (-${inc.penaltyRatePercent ?? 20}%)`
          : `LIMPEZA > 30 MIN (-${inc.penaltyRatePercent ?? 20}%)`;
      }
      if (inc.type === 'partida_demorada') typeLabel = 'PARADAS: PARTIDA DEMORADA';
      return [
        inc.date,
        typeLabel,
        inc.description + (inc.documentNumber ? ` (Doc: ${inc.documentNumber})` : ''),
        `-${getIncidentEffectivePenaltyPercent(inc, selectedCycle)}%`
      ];
    });

    if (item.goalPerf && item.goalDiscountPct > 0) {
      const gp = item.goalPerf;
      const faltaTxt = formatShortfallAmount(gp.totalDeficit, gp.unit);
      incidentRows.push([
        `${selectedCycle}-01`,
        'META PROPORCIONAL NÃO ATINGIDA',
        `Produzido ${formatShortfallAmount(gp.totalProduced, gp.unit)} de ${formatShortfallAmount(gp.totalTarget, gp.unit)} (${gp.daysGoalMet}/${gp.entriesCount} dias batidos • Falta ${faltaTxt})`,
        `-${item.goalDiscountPct.toFixed(1)}% (- ${formatBRL(item.goalLossAmount)})`
      ]);
    }

    (item.machineGoalItems || []).forEach(mg => {
      incidentRows.push([
        `${selectedCycle}-01`,
        'META COLETIVA DE MÁQUINA',
        mg.label,
        `-${mg.pct}% (- ${formatBRL((item.baseAmount * mg.pct) / 100)})`
      ]);
    });

    if (isNewRulesCycle) {
      if (item.perf && item.ecoADiscountPct > 0) {
        incidentRows.push([
          `${selectedCycle}-01`,
          'REFUGO ECO A (8% A 10%, TETO 10%)',
          `Índice Eco A: ${item.perf.ecoARatePct.toFixed(2)}% | Descarte Eco A: ${formatWeight(item.perf.totalRawEcoA)}`,
          `-${item.ecoADiscountPct.toFixed(1)}% (- ${formatBRL(item.ecoALossAmount)})`
        ]);
      }

      if (item.perf && item.ecoBDiscountPct > 0) {
        incidentRows.push([
          `${selectedCycle}-01`,
          'REFUGO ECO B (8% A 10%, TETO 10%)',
          `Índice Eco B (Eco BP + Borra): ${item.perf.ecoBRatePct.toFixed(2)}% | Descarte: ${formatWeight(item.perf.totalEcoBPlusBorra)}`,
          `-${item.ecoBDiscountPct.toFixed(1)}% (- ${formatBRL(item.ecoBLossAmount)})`
        ]);
      }
    } else if (item.perf && item.perfDiscountPct > 0) {
      incidentRows.push([
        `${selectedCycle}-01`,
        'DESCONTO LINEAR DE REFUGO (PRÉ-NOV/2026)',
        `Índice Médio: ${item.perf.averageWasteIdx.toFixed(2)}% > ${effectiveWasteLimit.toFixed(1).replace('.', ',')}% | Perdas: ${formatWeight(item.perf.totalWaste)}`,
        `-${item.perfDiscountPct.toFixed(1)}% (- ${formatBRL(item.perfLossAmount)})`
      ]);
    }

    if (incidentRows.length === 0) {
      incidentRows.push(['—', 'REGULAR', 'Nenhuma ocorrência ou desconto registrado no período', '0%']);
    }

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text('2. OCORRÊNCIAS, METAS E ABATIMENTOS NO BÔNUS', 14, prodFinalY + 7);

    autoTable(doc, {
      startY: prodFinalY + 10,
      head: [['Data', 'Tipo de Ocorrência', 'Descrição / Documento', 'Desconto']],
      body: incidentRows,
      theme: 'striped',
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
      styles: { fontSize: 7, cellPadding: 1.5 }
    });

    // @ts-ignore
    const incFinalY = (doc as any).lastAutoTable?.finalY || 160;

    // Check if we need a new page for the summary and signatures
    if (incFinalY > 215) {
      doc.addPage();
    }
    const summaryStartY = incFinalY > 215 ? 20 : incFinalY + 7;

    // 3. Calculation summary box
    const summaryLines: string[] = [`Valor Base Estipulado: ${formatBRL(item.baseAmount)}`];
    if (item.goalPerf && item.goalDiscountPct > 0) {
      summaryLines.push(`Desconto Proporcional Meta Não Atingida: - ${formatBRL(item.goalLossAmount)} (${item.goalDiscountPct.toFixed(1)}% desc. | Falta ${formatShortfallAmount(item.goalPerf.totalDeficit, item.goalPerf.unit)})`);
    }
    if (isNewRulesCycle) {
      if (item.perf && item.ecoADiscountPct > 0) {
        summaryLines.push(`Refugo Eco A (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}%, Teto 10%): - ${formatBRL(item.ecoALossAmount)} (-${item.ecoADiscountPct.toFixed(1)}% | Índice: ${item.perf.ecoARatePct.toFixed(2)}%)`);
      }
      if (item.perf && item.ecoBDiscountPct > 0) {
        summaryLines.push(`Refugo Eco B (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}%, Teto 10%): - ${formatBRL(item.ecoBLossAmount)} (-${item.ecoBDiscountPct.toFixed(1)}% | Índice: ${item.perf.ecoBRatePct.toFixed(2)}%)`);
      }
    } else if (item.perf && item.perfDiscountPct > 0) {
      summaryLines.push(`Desconto Linear Refugo (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}% — pré-nov/2026): - ${formatBRL(item.perfLossAmount)} (-${item.perfDiscountPct.toFixed(1)}% | Índice: ${item.perf.averageWasteIdx.toFixed(2)}%)`);
    }
    if (item.hasDisqualifier) {
      summaryLines.push('REGRA ELIMINATÓRIA (-100%): Falta, atestado, atraso não justificado ou medida disciplinar.');
    }
    summaryLines.push(`Percentual de Desconto Total: ${item.totalDeductionPercent.toFixed(1)}% (- ${formatBRL(item.deductionAmount)})`);

    const boxHeight = 16 + summaryLines.length * 5 + 6;
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, summaryStartY, 182, boxHeight, 3, 3, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, summaryStartY, 182, boxHeight, 3, 3, 'D');

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text('RESUMO DO CÁLCULO DE FECHAMENTO', 20, summaryStartY + 7);

    doc.setFontSize(8.2);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    let lineY = summaryStartY + 14;
    summaryLines.forEach(line => {
      doc.text(line, 20, lineY);
      lineY += 5;
    });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`Valor Final a Receber: ${formatBRL(item.finalAmount)}`, 20, lineY + 1);

    // Signatures
    let sigY = summaryStartY + boxHeight + 14;
    if (sigY + 10 > 285) {
      doc.addPage();
      sigY = 30;
    }
    doc.line(20, sigY, 80, sigY);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Assinatura do Colaborador', 25, sigY + 5);

    doc.line(130, sigY, 190, sigY);
    doc.text('Gestão de Produção / RH', 135, sigY + 5);

    doc.save(`Extrato_Bonus_${emp.name.replace(/\s+/g, '_')}_${selectedCycle}.pdf`);
  };

  // Full Month Summary PDF (Layout Normativo Oficial Manupackaging — padrão Manual Técnico)
  const generateMonthSummaryPDF = async () => {
    const sortedRows = [...filteredPayroll].sort(comparePayrollRowsForReport);
    const activeFilters: string[] = [];
    if (sectorFilter !== 'all') activeFilters.push(`Setor: ${sectorFilter}`);
    if (shiftFilter !== 'all') activeFilters.push(`Turno: ${shiftFilter}`);
    if (roleFilter !== 'all') {
      const roleLabel =
        roleFilter === 'group_operadores_auxiliares'
          ? 'Operadores + Auxiliares'
          : roleFilter === 'group_operadores'
            ? 'Operadores'
            : roleFilter === 'group_auxiliares'
              ? 'Auxiliares'
              : roleFilter;
      activeFilters.push(`Cargo: ${roleLabel}`);
    }
    if (statusFilter !== 'all') {
      const statusLabel =
        statusFilter === 'full' ? 'Integral' : statusFilter === 'partial' ? 'Parcial' : 'Sem Bônus';
      activeFilters.push(`Situação: ${statusLabel}`);
    }
    if (searchFilter.trim()) activeFilters.push(`Busca: "${searchFilter.trim()}"`);

    const doc = await generateConsolidatedBonusReportPDF({
      rows: sortedRows,
      selectedCycle,
      effectiveWasteLimit,
      normalizeSector: normalizeSectorCategory,
      emitterName: loggedUser?.name || loggedUser?.username || 'Gestão Industrial / RH',
      activeFiltersSummary: activeFilters.length > 0 ? activeFilters.join(' · ') : undefined,
    });

    doc.save(`Fechamento_Geral_Bonus_${selectedCycle}.pdf`);
  };

  // Export CSV
  const handleExportCSV = () => {
    const sortedRows = [...filteredPayroll].sort(comparePayrollRowsForReport);
    const headers = ['Matrícula', 'Colaborador', 'Cargo', 'Setor', 'Máquina', 'Turno', 'Base R$', 'Desconto %', 'Desconto R$', 'Valor Final R$', 'Situação', 'Motivos'];
    const rows = sortedRows.map(d => [
      `"${d.employee.registration}"`,
      `"${d.employee.name}"`,
      `"${d.employee.role}"`,
      `"${normalizeSectorCategory(d.employee.sector, d.employee.machine) || d.employee.sector}"`,
      `"${d.employee.machine || ''}"`,
      `"${d.employee.shift || ''}"`,
      d.baseAmount.toFixed(2),
      d.totalDeductionPercent.toFixed(1),
      d.deductionAmount.toFixed(2),
      d.finalAmount.toFixed(2),
      d.status === 'full' ? 'Integral' : d.status === 'partial' ? 'Parcial' : 'Sem Bônus',
      `"${d.reasonsText.replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Fechamento_Bonus_${selectedCycle}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* ======================================================== */}
      {/* HEADER & TOP CONTROLS                                    */}
      {/* ======================================================== */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onClose}
            className="p-3 hover:bg-slate-100 rounded-2xl text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            title="Voltar ao Quadro Geral"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-700">
                RH & Operação
              </span>
              <span className="text-xs text-slate-400 font-semibold">• Módulo Integrado</span>
            </div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2 mt-0.5">
              <Award className="w-6 h-6 text-amber-500" />
              Gestão de Bônus de Produção
            </h2>
          </div>
        </div>

        {/* Cycle & Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Mês de Referência Vinculado Diretamente às Configurações Gerais */}
          <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-2xl px-3.5 py-2 shadow-2xs" title="Mês de Referência vinculado à Configuração Geral do Sistema">
            <Calendar className="w-4 h-4 text-amber-600" />
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mês:</span>
            <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
              {MONTH_NAMES[cycleMonth - 1] || 'Mês'} de {cycleYear}
            </span>
          </div>

          {/* New Incident Button */}
          {canManage && (
            <button
              onClick={() => handleOpenAddIncident()}
              className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-2xl font-black text-xs uppercase flex items-center gap-2 shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Lançar Ocorrência</span>
            </button>
          )}

          {/* Menu Unificado: Apresentação, Relatório, CSV e Manual Técnico */}
          <button
            type="button"
            onClick={openDocsDropdownMenu}
            className="bonus-docs-menu-trigger px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
            title="Abrir menu de Apresentação, Relatório PDF, CSV e Manual Técnico de Gestão de Bônus"
          >
            <BookOpen className="w-4 h-4 text-indigo-600" />
            <span>Relatórios &amp; Manuais</span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${isDocsMenuOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* NAVIGATION TABS BAR                                      */}
      {/* ======================================================== */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl max-w-fit shadow-xs">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Visão Geral & KPIs</span>
        </button>

        <button
          onClick={() => setActiveTab('teams_evolution')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'teams_evolution'
              ? 'bg-white text-blue-600 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4 text-blue-600" />
          <span>Evolução Histórica das Equipes</span>
        </button>

        <button
          onClick={() => setActiveTab('payroll')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'payroll'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Extrato de Colaboradores</span>
        </button>

        <button
          onClick={() => setActiveTab('incidents')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'incidents'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          <span>Apontamentos ({combinedIncidents.length})</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: OVERVIEW & KPIS                                   */}
      {/* ======================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Top 4 Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Avaliados</div>
              <div className="text-3xl font-black text-slate-800">{stats.totalCount}</div>
              <div className="text-xs text-slate-500 font-semibold">{stats.fullBonusCount} com 100% da meta</div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Orçamento Previsto</div>
              <div className="text-3xl font-black text-slate-800">{formatBRL(stats.totalBaseBudget)}</div>
              <div className="text-xs text-slate-500 font-semibold">Teto máximo sem descontos</div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-1">
              <div className="flex items-center justify-between">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-600">Total de Descontos</div>
                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-extrabold uppercase">
                  {new Date().toISOString().substring(0, 7) === selectedCycle ? 'Projeção Ativa' : 'Fechamento Mensal'}
                </span>
              </div>
              <div className="text-3xl font-black text-amber-600">{formatBRL(stats.totalDeductions)}</div>
              <div className="text-xs text-amber-600 font-semibold flex items-center justify-between pt-0.5">
                <span>{stats.partialCount + stats.zeroCount} colaboradores com abatimento</span>
                <span className="text-[9px] text-slate-400 font-normal" title="Acumulado proporcional compensado entre dias bons e dias ruins do ciclo">
                  (Saldo Líquido do Ciclo)
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs space-y-1">
              <div className="text-[10px] font-black uppercase tracking-wider text-emerald-600">Montante Final a Pagar</div>
              <div className="text-3xl font-black text-emerald-600">{formatBRL(stats.totalFinalPayout)}</div>
              <div className="text-xs text-slate-500 font-semibold">
                {stats.overallAttainment.toFixed(1)}% do orçamento atingido
              </div>
            </div>
          </div>

          {/* Banner Interativo: Apresentação das Regras (PowerPoint) */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/30 rounded-3xl p-6 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-amber-500 flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/20 text-slate-950 font-black">
                <MonitorPlay className="w-6 h-6 text-white" />
              </div>
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-300 text-[11px] font-bold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  Modo Apresentação Slide a Slide
                </div>
                <h3 className="text-lg font-black text-white tracking-tight">
                  Apresentação Completa das Regras de Bônus de Produção
                </h3>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  Apresente em tela cheia como um PowerPoint para os operadores e supervisores: todas as regras explicadas detalhadamente, cálculo por kg/h e m², tolerâncias de perda, isenção de ECOBM, paradas de limpeza e conduta.
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsPresentationOpen(true)}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-2.5 shadow-md shadow-amber-500/20 active:scale-95 transition-all shrink-0 cursor-pointer"
            >
              <MonitorPlay className="w-4 h-4 text-slate-950" />
              <span>Abrir Apresentação</span>
            </button>
          </div>

          {/* Breakdown Rows */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Status distribution */}
            <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs space-y-4">
              <h3 className="text-base font-black text-slate-800 tracking-tight flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                Distribuição de Elegibilidade
              </h3>

              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">Bonificação Integral (100%)</span>
                    <span className="text-emerald-600">{stats.fullBonusCount} ({stats.totalCount > 0 ? ((stats.fullBonusCount/stats.totalCount)*100).toFixed(0) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-emerald-500 rounded-full"
                      style={{ width: `${stats.totalCount > 0 ? (stats.fullBonusCount/stats.totalCount)*100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">Desconto Parcial (&gt; 0% e &lt; 100%)</span>
                    <span className="text-amber-600">{stats.partialCount} ({stats.totalCount > 0 ? ((stats.partialCount/stats.totalCount)*100).toFixed(0) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-amber-500 rounded-full"
                      style={{ width: `${stats.totalCount > 0 ? (stats.partialCount/stats.totalCount)*100 : 0}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-slate-700">Perda Total (100% de Desconto)</span>
                    <span className="text-rose-600">{stats.zeroCount} ({stats.totalCount > 0 ? ((stats.zeroCount/stats.totalCount)*100).toFixed(0) : 0}%)</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div 
                      className="h-full bg-rose-500 rounded-full"
                      style={{ width: `${stats.totalCount > 0 ? (stats.zeroCount/stats.totalCount)*100 : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Action & Information Box */}
            <div className="bg-gradient-to-br from-amber-50 via-white to-amber-50/30 border border-amber-200/60 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-amber-800 font-black text-sm">
                    <Info className="w-5 h-5 text-amber-600" />
                    {isNewRulesCycle
                      ? 'Matriz Oficial dos 8 Critérios (Soma Máxima = 100%)'
                      : 'Regras Históricas do Ciclo (Anterior a 01/11/2026)'}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                    {isNewRulesCycle ? 'Vigência: desde 01/11/2026' : 'Ciclo Pré-Novembro/2026'}
                  </span>
                </div>
                {isNewRulesCycle ? (
                  <>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Bases mensais: <strong>Operador R$ 300,00</strong> e <strong>Auxiliar R$ 250,00</strong> (vigente a partir de <strong>01/11/2026</strong>). A avaliação soma <strong>100% em 8 critérios com tetos fixos</strong>: <strong>RH (10%)</strong>, <strong>Eco A (10% — isento ≤8%, prop. 8%→10%)</strong>, <strong>Eco B (10% — isento ≤8%, prop. 8%→10%)</strong>, <strong>Paradas de Máquina (20% — 0,5%/min após 30m)</strong>, <strong>Segurança (10%)</strong>, <strong>Qualidade (20%)</strong>, <strong>Erro Operacional (10%)</strong> e <strong>Mau Preenchimento (10%)</strong>.
                    </p>
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-800">
                      ATENÇÃO: Faltas, atestados, atrasos não justificados, faltas graves de segurança ou medidas disciplinares perdem 100% do bônus.
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Ciclo anterior a <strong>01/11/2026</strong>: mantidas as regras históricas de apuração vigentes à época (<strong>Operador R$ 300,00</strong> / <strong>Auxiliar R$ 250,00</strong>, refugo unificado com desconto linear de <strong>R$ 5,00 por décimo</strong> acima de {effectiveWasteLimit.toFixed(1).replace('.', ',')}% e tabela anterior de ocorrências). A Matriz Oficial de 8 Critérios (100%) passa a valer a partir de <strong>1º de novembro de 2026</strong>.
                  </p>
                )}
              </div>

              <div className="pt-4 flex items-center gap-3">
                <button
                  onClick={() => setActiveTab('payroll')}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Ver Extrato Completo
                </button>
                <button
                  onClick={() => setActiveTab('incidents')}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Gerenciar Ocorrências
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB: EVOLUÇÃO HISTÓRICA DAS EQUIPES (EXATA DO BI)       */}
      {/* ======================================================== */}
      {activeTab === 'teams_evolution' && (
        <motion.div 
          key="teams_evolution" 
          initial={{ opacity: 0, y: 10 }} 
          animate={{ opacity: 1, y: 0 }} 
          exit={{ opacity: 0, y: -10 }} 
          className="space-y-6"
        >
          <BiAnalyticsView 
            productionData={productionData}
            goals={goals}
            employees={activeEmployees}
            standaloneSection="operators"
            dashboardMonth={selectedCycle}
            targetMonth={selectedCycle}
            isBonusManagerView={true}
            wasteLimit={effectiveWasteLimit}
            excludedOperatorNames={leadershipExclusionLookup.rawNames}
          />
        </motion.div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: PAYROLL & COLLABORATORS TABLE                     */}
      {/* ======================================================== */}
      {activeTab === 'payroll' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Filters Bar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[240px] relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Pesquisar por colaborador, matrícula ou função..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-bold text-slate-800 placeholder-slate-400 outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                aria-label="Filtrar por setor"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="all">Todos os Setores</option>
                <option value="Extrusão">Extrusão</option>
                <option value="Corte de Fita">Corte de Fita</option>
                <option value="Reciclagem">Reciclagem</option>
              </select>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filtrar por função"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none max-w-[230px]"
              >
                <option value="all">Todas as Funções</option>
                <optgroup label="Agrupamentos">
                  <option value="group_operadores_auxiliares">Operadores e Auxiliares</option>
                  <option value="group_operadores">Operadores (Todos)</option>
                  <option value="group_auxiliares">Auxiliares (Todos)</option>
                </optgroup>
                {availableRoleOptions.length > 0 && (
                  <optgroup label="Funções da Equipe">
                    {availableRoleOptions.map(role => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </optgroup>
                )}
              </select>

              <select
                value={shiftFilter}
                onChange={(e) => setShiftFilter(e.target.value)}
                aria-label="Filtrar por turno"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="all">Todos os Turnos</option>
                <option value="Diurno">Diurno</option>
                <option value="Noturno">Noturno</option>
                <option value="Comercial">Comercial</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                aria-label="Filtrar por situação"
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
              >
                <option value="all">Todas Situações</option>
                <option value="full">100% Integral</option>
                <option value="partial">Com Desconto</option>
                <option value="zero">Sem Bônus</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Colaborador</th>
                    <th className="py-3 px-4">Matrícula</th>
                    <th className="py-3 px-4">Função</th>
                    <th className="py-3 px-4">Alocação</th>
                    <th className="py-3 px-4 text-center">Meta Diária / Ciclo</th>
                    <th className="py-3 px-4 text-right">Meta Base</th>
                    <th className="py-3 px-4 text-center">Desconto</th>
                    <th className="py-3 px-4 text-right" title="Começa na Meta Base (R$ 300,00 ou R$ 250,00) e diminui diretamente conforme os abatimentos do ciclo">
                      Valor Final
                    </th>
                    <th className="py-3 px-4 text-center">Situação</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayroll.length > 0 ? (
                    filteredPayroll.map(item => {
                      const emp = item.employee;
                      const gp = item.goalPerf;
                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {emp.name}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-500">
                            {emp.registration}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {emp.role}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            <span className="font-semibold text-slate-700">{normalizeSectorCategory(emp.sector, emp.machine) || emp.sector}</span>
                            <span className="text-slate-400 text-[10px] block">{emp.machine || '—'} • {emp.shift || '—'}</span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {gp ? (
                              <button
                                type="button"
                                onClick={() => setSelectedEmployeeStatement(item)}
                                className="inline-flex flex-col items-center gap-0.5 group cursor-pointer"
                                title="Clique para ver o extrato diário de metas batidas e faltas"
                              >
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black transition-all group-hover:ring-1 ${
                                  gp.isGoalMet
                                    ? 'bg-emerald-100 text-emerald-800 group-hover:ring-emerald-400'
                                    : 'bg-rose-100 text-rose-800 group-hover:ring-rose-400'
                                }`}>
                                  {gp.isGoalMet
                                    ? `Batida ✅ (${gp.attainmentPercent.toFixed(1)}%)`
                                    : `Falta ${formatShortfallAmount(gp.totalDeficit, gp.unit)} (${gp.attainmentPercent.toFixed(1)}%)`}
                                </span>
                                <span className="text-[9.5px] font-bold text-slate-500 whitespace-nowrap">
                                  {gp.daysGoalMet}/{gp.entriesCount} dias na meta{gp.isTeamFallback ? ' • Equipe' : ''}
                                </span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-semibold">Sem lançamentos</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-slate-800">
                            {formatBRL(item.baseAmount)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {item.totalDeductionPercent > 0 ? (
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-700">
                                  -{item.totalDeductionPercent.toFixed(1)}% ({formatBRL(item.deductionAmount)})
                                </span>
                                {item.goalDiscountPct > 0 && item.goalPerf && (
                                  <span
                                    onClick={() => setSelectedEmployeeStatement(item)}
                                    className="text-[9px] bg-rose-50 text-rose-700 border border-rose-200 px-1.5 py-0.5 rounded font-bold mt-0.5 whitespace-nowrap cursor-pointer hover:bg-rose-100 transition-colors"
                                    title={`Produzido: ${formatShortfallAmount(item.goalPerf.totalProduced, item.goalPerf.unit)} vs Meta: ${formatShortfallAmount(item.goalPerf.totalTarget, item.goalPerf.unit)}`}
                                  >
                                    Meta ({item.goalPerf.daysGoalMet}/{item.goalPerf.entriesCount}d): -{formatBRL(item.goalLossAmount)} (-{item.goalDiscountPct.toFixed(1)}%)
                                  </span>
                                )}
                                {(item.machineGoalItems || []).map((mg, mgIdx) => (
                                  <span
                                    key={`mg_${mgIdx}`}
                                    className="text-[9px] bg-rose-50 text-rose-700 border border-rose-200 px-1.5 py-0.5 rounded font-bold mt-0.5 whitespace-nowrap"
                                  >
                                    {mg.label}: -{mg.pct}%
                                  </span>
                                ))}
                                {item.personalIncidents.map(inc => {
                                  const isAutoInc = Boolean((inc as any).isAutomatic);
                                  const cleanSummary = (inc as any).cleaningDurationSummary as string | undefined;
                                  return (
                                  <span 
                                    key={inc.id} 
                                    onClick={() => canManage && !isAutoInc && handleOpenEditIncident(inc)}
                                    title={isAutoInc ? (inc.description || 'Gerado automaticamente pelo apontamento de limpeza > 30 min') : (canManage ? "Clique para editar este apontamento" : undefined)}
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded mt-0.5 whitespace-nowrap inline-flex items-center gap-1 ${canManage && !isAutoInc ? 'cursor-pointer hover:ring-1 hover:ring-amber-400 hover:shadow-xs transition-all' : ''} ${
                                      inc.type === 'saida_nao_comunicada' 
                                        ? 'bg-rose-100 text-rose-800 border border-rose-200' 
                                        : inc.type === 'saida_mais_cedo' 
                                          ? 'bg-amber-100 text-amber-800' 
                                          : inc.type === 'parada_limpeza_nao_realizada'
                                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                            : inc.type === 'limpeza_excessiva'
                                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                              : 'bg-slate-100 text-slate-700'
                                    }`}
                                  >
                                    {canManage && !isAutoInc && <Pencil className="w-2.5 h-2.5 opacity-60" />}
                                    <span>
                                      {inc.type === 'limpeza_excessiva'
                                        ? `${cleanSummary ? `Paradas: Limpeza ${cleanSummary} (>30m)` : getIncidentTypeLabel(inc.type, inc.date || inc.cyclePeriod || selectedCycle)} (-${getIncidentEffectivePenaltyPercent(inc, selectedCycle)}%)`
                                        : getIncidentTypeLabel(inc.type, inc.date || inc.cyclePeriod || selectedCycle)}
                                    </span>
                                  </span>
                                  );
                                })}
                                {isNewRulesCycle ? (
                                  <>
                                    {item.ecoADiscountPct > 0 && (
                                      <span className="text-[9px] text-rose-600 font-bold mt-0.5 whitespace-nowrap" title={`Refugo Eco A: ${item.perf?.ecoARatePct.toFixed(2)}% | Teto 10%`}>
                                        Eco A: -{formatBRL(item.ecoALossAmount)} ({item.ecoADiscountPct.toFixed(1)}%)
                                      </span>
                                    )}
                                    {item.ecoBDiscountPct > 0 && (
                                      <span className="text-[9px] text-amber-700 font-bold mt-0.5 whitespace-nowrap" title={`Refugo Eco B (EcoBP + Borra): ${item.perf?.ecoBRatePct.toFixed(2)}% | Teto 10%`}>
                                        Eco B: -{formatBRL(item.ecoBLossAmount)} ({item.ecoBDiscountPct.toFixed(1)}%)
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  item.perfDiscountPct > 0 && (
                                    <span className="text-[9px] text-rose-600 font-bold mt-0.5 whitespace-nowrap" title={`Desconto Linear de Refugo (Pré-Nov/2026): ${item.perf?.averageWasteIdx.toFixed(2)}%`}>
                                      Refugo (Pré-Nov): -{formatBRL(item.perfLossAmount)} ({item.perfDiscountPct.toFixed(1)}%)
                                    </span>
                                  )
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 font-semibold">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-black text-sm text-slate-900 whitespace-nowrap">
                            {formatBRL(item.finalAmount)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {item.status === 'full' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700">
                                Integral
                              </span>
                            )}
                            {item.status === 'partial' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-700">
                                Parcial
                              </span>
                            )}
                            {item.status === 'zero' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700">
                                Zerado
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={() => setSelectedEmployeeStatement(item)}
                              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              title="Acompanhar Extrato Diário de Metas e Descontos"
                            >
                              Extrato
                            </button>
                            <button
                              onClick={() => generateEmployeeStatementPDF(item)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              title="Gerar Extrato Individual PDF"
                            >
                              PDF
                            </button>
                            {item.personalIncidents.length > 0 && canManage && (
                              <button
                                onClick={() => setSelectedEmployeeForIncidents(item)}
                                className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                                title="Gerenciar / Editar / Excluir Ocorrências deste Colaborador"
                              >
                                <Pencil className="w-3 h-3 text-amber-700" />
                                <span>Ocorrências ({item.personalIncidents.length})</span>
                              </button>
                            )}
                            {canManage && (
                              <button
                                onClick={() => handleOpenAddIncident(emp)}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                title="Lançar Ocorrência para este Colaborador"
                              >
                                + Ocorrência
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-xs text-slate-400 font-semibold">
                        Nenhum colaborador encontrado com os filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: INCIDENTS / OCORRÊNCIAS                           */}
      {/* ======================================================== */}
      {activeTab === 'incidents' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-slate-800 tracking-tight">
              Histórico de Apontamentos do Ciclo ({selectedCycle})
            </h3>
            {canManage && (
              <button
                onClick={() => handleOpenAddIncident()}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Apontamento</span>
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-3xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Data</th>
                    <th className="py-3 px-4">Alvo / Colaborador</th>
                    <th className="py-3 px-4">Tipo</th>
                    <th className="py-3 px-4">Descrição / Justificativa</th>
                    <th className="py-3 px-4">Doc / Atestado</th>
                    <th className="py-3 px-4 text-center">Desconto</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {combinedIncidents.length > 0 ? (
                    combinedIncidents.map(inc => {
                      const isAuto = (inc as any).isAutomatic;
                      return (
                        <tr key={inc.id} className={`hover:bg-slate-50/80 transition-colors ${isAuto ? 'bg-blue-50/20' : ''}`}>
                          <td className="py-3 px-4 font-semibold text-slate-600">
                            {inc.date}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-bold text-slate-800 block">{inc.employeeName}</span>
                            {inc.registration && (
                              <span className="text-[10px] text-slate-400 font-mono">Mat. {inc.registration}</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {isAuto ? (
                              inc.type === 'limpeza_excessiva' ? (
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-200">
                                  Limpeza &gt; 30 min (-{getIncidentEffectivePenaltyPercent(inc, selectedCycle)}%)
                                </span>
                              ) : inc.documentNumber === 'META-PROPORCIONAL' ? (
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-800 border border-rose-200">
                                  Meta Proporcional
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-blue-100 text-blue-800 border border-blue-200">
                                  {isNewRulesCycle ? 'Refugo Eco A & B' : 'Desconto Linear BI'}
                                </span>
                              )
                            ) : (
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                                inc.type === 'saida_nao_comunicada'
                                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                                  : inc.type === 'saida_mais_cedo'
                                    ? 'bg-amber-100 text-amber-800 border-amber-200'
                                    : inc.type === 'parada_limpeza_nao_realizada'
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : inc.type === 'limpeza_excessiva'
                                        ? 'bg-rose-100 text-rose-800 border-rose-200'
                                        : inc.type === 'atestado'
                                          ? 'bg-purple-100 text-purple-800 border-purple-200'
                                          : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}>
                                {getIncidentTypeLabel(inc.type, inc.date || inc.cyclePeriod || selectedCycle)}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {inc.description}
                          </td>
                          <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                            {isAuto ? (
                              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">Automático</span>
                            ) : (
                              inc.documentNumber ? `Nº ${inc.documentNumber}` : '—'
                            )}
                          </td>
                          <td className="py-3 px-4 text-center font-bold text-rose-600">
                            -{getIncidentEffectivePenaltyPercent(inc, selectedCycle)}%
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isAuto ? (
                              <span className="text-[10px] text-slate-400 font-bold italic">
                                {inc.type === 'limpeza_excessiva' ? 'Automático (Parada)' : 'Integrado BI'}
                              </span>
                            ) : (
                              canManage && (
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditIncident(inc)}
                                    className="p-1.5 text-slate-500 hover:text-amber-600 rounded-lg hover:bg-amber-50 transition-colors cursor-pointer"
                                    title="Editar Ocorrência / Apontamento"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestDeleteIncident(inc)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                                    title="Excluir Ocorrência e Devolver %"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-slate-400 font-semibold">
                        Nenhum apontamento registrado para o ciclo {selectedCycle}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: REGISTRAR OCORRÊNCIA / APONTAMENTO                 */}
      {/* ======================================================== */}
      {isIncidentModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-5 border border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-800 tracking-tight">
                  {editingIncident ? 'Editar Ocorrência / Apontamento' : 'Lançar Ocorrência / Apontamento'}
                </h3>
                <p className="text-xs text-slate-500 font-semibold">
                  {editingIncident 
                    ? `Editando apontamento de: ${editingIncident.employeeName || editingIncident.machine || 'Colaborador'}` 
                    : `Ciclo: ${selectedCycle}`}
                </p>
              </div>
              <button
                onClick={() => setIsIncidentModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Mode switch: individual vs machine */}
              <div>
                <label className="font-bold text-slate-700 block mb-1.5">Escopo da Ocorrência</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormMode('individual')}
                    className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      formMode === 'individual'
                        ? 'border-amber-500 bg-amber-50 text-amber-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Individual (Colaborador)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormMode('machine')}
                    className={`py-2 rounded-xl font-bold border transition-all cursor-pointer ${
                      formMode === 'machine'
                        ? 'border-amber-500 bg-amber-50 text-amber-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Por Máquina / Turno
                  </button>
                </div>
              </div>

              {formMode === 'individual' ? (
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Colaborador</label>
                  <select
                    value={targetEmployeeId}
                    onChange={(e) => setTargetEmployeeId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    {activeEmployees.map(emp => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} (Mat. {emp.registration}) • {emp.sector}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Máquina Alvo</label>
                    <select
                      value={targetMachine}
                      onChange={(e) => setTargetMachine(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold outline-none"
                    >
                      {DEFAULT_MACHINES.map(m => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Turno Alvo</label>
                    <select
                      value={targetShift}
                      onChange={(e) => setTargetShift(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold outline-none"
                    >
                      {DEFAULT_SHIFTS.map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Type */}
              {formMode === 'individual' && (
                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Tipo de Ocorrência</label>
                    <select
                      value={incidentType}
                      onChange={(e) => {
                        const t = e.target.value as BonusIncidentType;
                        setIncidentType(t);
                        if (
                          t === 'informacao_falsa' ||
                          t === 'atestado' ||
                          t === 'falta_injustificada' ||
                          t === 'falta_justificada' ||
                          t === 'advertencia_escrita' ||
                          t === 'uso_celular_reincidente' ||
                          t === 'fumar_reincidente' ||
                          t === 'nao_uso_epi_reincidente'
                        ) {
                          setCustomPenaltyPercent(100);
                          setIsJustified(false);
                        } else if (t === 'atraso_injustificado' || t === 'uso_celular') {
                          const isNewRule = isNewBonusRulesDate(incidentDate, selectedCycle);
                          setCustomPenaltyPercent(isNewRule ? 100 : 20);
                          if (isNewRule) setIsJustified(false);
                        } else {
                          const defPct = getDefaultIncidentPenaltyPercent(t, incidentDate || selectedCycle);
                          setCustomPenaltyPercent(defPct);
                          if (t === 'saida_mais_cedo') setNotifiedManager(true);
                          if (t === 'saida_nao_comunicada') setNotifiedManager(false);
                        }
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold outline-none"
                    >
                      {(() => {
                        const isNewModalRule = isNewBonusRulesDate(incidentDate, selectedCycle);
                        return isNewModalRule ? (
                          <>
                            <optgroup label="1. Qualidade (20%), Erro Operacional (10%) &amp; Apontamento (10%)">
                              <option value="reclamacao_interna">⚠️ Qualidade: Reclamação Interna (-20% | Teto 20%)</option>
                              <option value="materia_prima_molhada">💧 Qualidade: Matéria-Prima Molhada (-20% | Teto 20%)</option>
                              <option value="devolucao_externa">📦 Erro operacional — Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação. (-10% | Teto 10%)</option>
                              <option value="mau_preenchimento">📝 Mau Preenchimento de Apontamento (-10% | Teto 10%)</option>
                            </optgroup>
                            <optgroup label="2. RH (10%), Segurança (10%) &amp; Faltas Eliminatórias (-100%)">
                              <option value="uso_celular">📱 Falta Grave: Uso de Celular no Trabalho (-100% + Advertência)</option>
                              <option value="atestado">🏥 Atestado Médico (-100% — Perda Total)</option>
                              <option value="falta_injustificada">❌ Falta sem Justificativa (-100% — Perda Total)</option>
                              <option value="atraso_injustificado">⏰ Atraso Não Justificado (-100% — Perda Total)</option>
                              <option value="advertencia_escrita">⚠️ Medida Disciplinar / Advertência (-100% — Perda Total)</option>
                              <option value="atraso_10min">⏰ RH: Atraso (-1% / 10 min | Teto 10%)</option>
                              <option value="hora_extra_nao_autorizada">⏱️ RH: Hora Extra Não Autorizada (-1% / 10 min | Teto 10%)</option>
                              <option value="atraso_justificado">⚠️ RH: Atraso Justificado (-5% | Teto 10%)</option>
                              <option value="saida_mais_cedo">🚪 RH: Saída Comunicada ao Gestor (-10% | Teto 10%)</option>
                              <option value="saida_nao_comunicada">🚪 RH: Saída Não Comunicada (-10% | Teto 10%)</option>
                              <option value="fumar_trabalho">🚬 Segurança: Fumar no Trabalho (-10% | Teto 10%)</option>
                              <option value="fumar_reincidente">🚬 Falta Grave: Fumar Reincidente (-100%)</option>
                              <option value="nao_uso_epi">🦺 Segurança: Não Uso de EPIs (-10% | Teto 10%)</option>
                              <option value="nao_uso_epi_reincidente">🦺 Falta Grave: Não Uso de EPIs Reincidente (-100%)</option>
                              <option value="uso_celular_reincidente">📱 Falta Grave: Celular Reincidente (-100% + Advertência)</option>
                            </optgroup>
                            <optgroup label="3. Paradas de Máquina (Teto 20%) &amp; Operacional">
                              <option value="limpeza_excessiva">⏱️ Paradas: Limpeza Excedeu 30 Min (0,5%/min até -20% Teto)</option>
                              <option value="parada_limpeza_nao_realizada">🛑 Paradas: Limpeza Não Realizada (-20% Bônus / -50% Ranking)</option>
                              <option value="partida_demorada">⏳ Paradas: Partida Demorada (-15% | Teto 20%)</option>
                              <option value="informacao_falsa">🚨 Informação Falsa / Fraude (-100% — Perda Total)</option>
                              <option value="meta_maquina_nao_atingida">📉 Meta de Máquina/kg-h Não Atingida (-30%)</option>
                              <option value="outra">📝 Outra Ocorrência Personalizada...</option>
                            </optgroup>
                          </>
                        ) : (
                          <>
                            <optgroup label="1. Qualidade &amp; Apontamento (Regra Pré-Nov/2026)">
                              <option value="reclamacao_interna">⚠️ Reclamação Interna (-20%)</option>
                              <option value="materia_prima_molhada">💧 Matéria-Prima Molhada (-20%)</option>
                              <option value="devolucao_externa">📦 Erro operacional — Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação. (-20%)</option>
                              <option value="uso_celular">📱 Uso de Celular (-20%)</option>
                              <option value="mau_preenchimento">📝 Mau Preenchimento de Apontamento (-10%)</option>
                            </optgroup>
                            <optgroup label="2. RH, Segurança &amp; Faltas (Regra Pré-Nov/2026)">
                              <option value="atestado">🏥 Atestado Médico (-100%)</option>
                              <option value="falta_injustificada">❌ Falta sem Justificativa (-100%)</option>
                              <option value="atraso_injustificado">⏰ Atraso Sem Justificativa (-20%)</option>
                              <option value="advertencia_escrita">⚠️ Medida Disciplinar / Advertência (-100%)</option>
                              <option value="atraso_10min">⏰ Atraso (-1% / 10 min)</option>
                              <option value="hora_extra_nao_autorizada">⏱️ Hora Extra Não Autorizada (-1% / 10 min)</option>
                              <option value="atraso_justificado">⚠️ Atraso Justificado (-5%)</option>
                              <option value="saida_mais_cedo">🚪 Saída Comunicada ao Gestor (-10%)</option>
                              <option value="saida_nao_comunicada">🚪 Saída Não Comunicada (-35%)</option>
                              <option value="fumar_trabalho">🚬 Fumar no Trabalho (-20%)</option>
                              <option value="fumar_reincidente">🚬 Fumar Reincidente (-100%)</option>
                              <option value="nao_uso_epi">🦺 Não Uso de EPIs (-20%)</option>
                              <option value="nao_uso_epi_reincidente">🦺 Não Uso de EPIs Reincidente (-100%)</option>
                              <option value="uso_celular_reincidente">📱 Celular Reincidente (-100%)</option>
                            </optgroup>
                            <optgroup label="3. Paradas &amp; Operacional (Regra Pré-Nov/2026)">
                              <option value="limpeza_excessiva">⏱️ Limpeza &gt; 30 Min (-20%)</option>
                              <option value="parada_limpeza_nao_realizada">🛑 Parada Limpeza Não Realizada (-50%)</option>
                              <option value="partida_demorada">⏳ Partida Demorada (-15%)</option>
                              <option value="informacao_falsa">🚨 Informação Falsa / Fraude (-100%)</option>
                              <option value="meta_maquina_nao_atingida">📉 Meta de Máquina Não Atingida (-30%)</option>
                              <option value="outra">📝 Outra Ocorrência Personalizada...</option>
                            </optgroup>
                          </>
                        );
                      })()}
                    </select>
                  </div>

                  {incidentType === 'devolucao_externa' && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950 space-y-1">
                      <div className="font-black flex items-center gap-1.5 text-amber-900">
                        <Package className="w-4 h-4 text-amber-700 shrink-0" />
                        Erro operacional
                      </div>
                      <p className="text-[11px] text-amber-900 leading-snug">
                        Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação.
                      </p>
                    </div>
                  )}

                  {incidentType === 'informacao_falsa' && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-900 space-y-1">
                      <div className="font-black uppercase flex items-center gap-1.5 text-red-700">
                        <ShieldAlert className="w-4 h-4 text-red-600" />
                        Penalidade Gravíssima: Desconto de 100%
                      </div>
                      <p className="text-[11px] text-red-700 leading-snug">
                        Lançamento de informação falsa (ex: desvio de refugo de produção para manutenção, justificar quebra inverídica desmentida por câmeras, adulteração de dados) acarreta perda total (100%) da bonificação do período.
                      </p>
                    </div>
                  )}

                  {(incidentType === 'uso_celular' || incidentType === 'uso_celular_reincidente') && isNewBonusRulesDate(incidentDate, selectedCycle) && (
                    <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-xs text-red-950 space-y-1">
                      <div className="font-black uppercase flex items-center gap-1.5 text-red-700">
                        <ShieldAlert className="w-4 h-4 text-red-600" />
                        Falta Grave: Perda de 100% da Meta/Bônus + Advertência
                      </div>
                      <p className="text-[11px] text-red-800 leading-snug">
                        O uso de celular durante o horário de trabalho é classificado como <strong>falta grave</strong> e resulta na perda imediata de <strong>100% da meta/bonificação</strong> do ciclo, além da aplicação de <strong>advertência formal</strong>.
                      </p>
                    </div>
                  )}

                  {incidentType === 'parada_limpeza_nao_realizada' && (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl space-y-1.5 text-xs text-amber-950">
                      <div className="font-bold flex items-center gap-1.5 text-amber-900">
                        <ShieldAlert className="w-4 h-4 text-amber-700" />
                        {isNewBonusRulesDate(incidentDate, selectedCycle)
                          ? 'Penalidade Dupla: -50% no Ranking e -20% no Bônus de Produção'
                          : 'Penalidade Dupla: -50% no Ranking e -50% no Bônus de Produção (pré-nov/2026)'}
                      </div>
                      <p className="text-[11px] text-amber-900 leading-snug">
                        {isNewBonusRulesDate(incidentDate, selectedCycle) ? (
                          <>
                            Se for determinada uma quantidade de limpezas obrigatórias no turno (ex.: 2 paradas) e o operador realizar menos (ex.: apenas 1 parada), aplica-se <strong>50% de desconto no Ranking de Produtividade</strong> (para anular vantagem indevida de volume) e <strong>20% de desconto direto na bonificação mensal</strong> (teto do critério Paradas de Máquina).
                          </>
                        ) : (
                          <>
                            Regra vigente até 31/10/2026: aplica-se <strong>50% de desconto no Ranking de Produtividade</strong> e <strong>50% na bonificação</strong>. A partir de 01/11/2026, o critério Paradas de Máquina trava no teto de 20%.
                          </>
                        )}
                      </p>
                    </div>
                  )}

                  {/* Contextual warning / helper for exits */}
                  {(incidentType === 'saida_mais_cedo' || incidentType === 'saida_nao_comunicada') && (
                    <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                          <LogOut className="w-3.5 h-3.5 text-amber-600" />
                          Houve comunicação prévia ao gestor direto?
                        </span>
                        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              setNotifiedManager(true);
                              setIncidentType('saida_mais_cedo');
                              setCustomPenaltyPercent(getDefaultIncidentPenaltyPercent('saida_mais_cedo', incidentDate || selectedCycle));
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                              notifiedManager ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            Sim (Comunicou)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setNotifiedManager(false);
                              setIncidentType('saida_nao_comunicada');
                              setCustomPenaltyPercent(getDefaultIncidentPenaltyPercent('saida_nao_comunicada', incidentDate || selectedCycle));
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                              !notifiedManager ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            Não (Sem Avisar)
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-amber-700 leading-relaxed">
                        {isNewBonusRulesDate(incidentDate, selectedCycle)
                          ? (notifiedManager
                              ? 'Saída antecipada comunicada com antecedência entra no critério RH (teto máximo de 10%).'
                              : 'Saída sem aviso prévio entra no critério RH (teto máximo de 10%; casos graves com advertência perdem 100%).')
                          : (notifiedManager
                              ? 'Regra pré-nov/2026: saída antecipada comunicada aplica desconto de 10%.'
                              : 'Regra pré-nov/2026: saída sem aviso prévio aplica desconto de 35%.')}
                      </p>
                    </div>
                  )}

                  {/* Contextual helper for cleaning > 30 min */}
                  {incidentType === 'limpeza_excessiva' && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-950 space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-rose-800">
                        <Timer className="w-4 h-4 text-rose-600 shrink-0" />
                        Paradas de Máquina: Limpeza &gt; 30 Min (Proporcional 0,5%/min até 20%)
                      </div>
                      <p className="text-[11px] text-rose-900 leading-snug">
                        <strong>Regra de 30 minutos (desde 01/11/2026):</strong> Até 30 min por limpeza é 100% isento. A partir de 31 min, cada minuto excedente desconta <strong>0,5% proporcionalmente</strong> no bônus (ex.: +1m = -0,5%, +2m = -1%) até travar no <strong>teto máximo de 20%</strong> (70 min ou mais).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Date & Penalty % */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Data da Ocorrência</label>
                  <input
                    type="date"
                    value={incidentDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setIncidentDate(nextDate);
                      if (!editingIncident && formMode === 'individual' && incidentType !== 'outra') {
                        setCustomPenaltyPercent(getDefaultIncidentPenaltyPercent(incidentType, nextDate || selectedCycle));
                      }
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-semibold outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Desconto Aplicado (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={customPenaltyPercent}
                    onChange={(e) => setCustomPenaltyPercent(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-bold outline-none"
                  />
                </div>
              </div>

              {/* Document number / CID */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nº Doc / Protocolo / CID</label>
                  <input
                    type="text"
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="Ex: CID Z76.0 ou Nº 1042"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Instituição / Médico</label>
                  <input
                    type="text"
                    value={documentDetails}
                    onChange={(e) => setDocumentDetails(e.target.value)}
                    placeholder="Ex: Pronto Atendimento / Dr. Silva"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 outline-none"
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="font-bold text-slate-700 block mb-1">Observações / Motivo</label>
                <textarea
                  value={incidentDescription}
                  onChange={(e) => setIncidentDescription(e.target.value)}
                  placeholder="Descreva detalhes relevantes sobre este apontamento..."
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-800 outline-none"
                />
              </div>

              {incidentFormError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{incidentFormError}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsIncidentModalOpen(false)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveIncident}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer"
              >
                {editingIncident ? 'Salvar Alterações' : 'Salvar Lançamento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: GERENCIAR OCORRÊNCIAS DO COLABORADOR              */}
      {/* ======================================================== */}
      {selectedEmployeeForIncidents && (() => {
        const currentItem = payrollData.find(p => p.employee.id === selectedEmployeeForIncidents.employee.id) || selectedEmployeeForIncidents;
        const currentEmp = currentItem.employee;
        const currentIncidents: BonusIncident[] = currentItem.personalIncidents || [];

        return (
          <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 space-y-5 border border-slate-100 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 bg-amber-100 text-amber-800 rounded-lg">
                      <FileText className="w-4 h-4" />
                    </span>
                    <h3 className="text-lg font-black text-slate-800 tracking-tight">
                      Ocorrências de {currentEmp.name}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 font-semibold mt-1">
                    Matrícula: {currentEmp.registration} • Função: {currentEmp.role} • Setor: {currentEmp.sector} (Ciclo {selectedCycle})
                  </p>
                </div>
                <button
                  onClick={() => setSelectedEmployeeForIncidents(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* List of incidents */}
              <div className="space-y-3">
                {currentIncidents.length > 0 ? (
                  currentIncidents.map(inc => (
                    <div 
                      key={inc.id}
                      className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 hover:border-amber-300 transition-colors"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-700">Data: {inc.date}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                            inc.type === 'saida_nao_comunicada'
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : inc.type === 'saida_mais_cedo'
                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                : inc.type === 'parada_limpeza_nao_realizada'
                                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                                  : inc.type === 'limpeza_excessiva'
                                    ? 'bg-rose-100 text-rose-800 border-rose-200'
                                    : inc.type === 'atestado'
                                      ? 'bg-purple-100 text-purple-800 border-purple-200'
                                      : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {getIncidentTypeLabel(inc.type, inc.date || inc.cyclePeriod || selectedCycle).replace(/\s*\([^)]*\)\s*$/g, '').trim()}
                          </span>
                          <span className="font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full text-[10px]">
                            -{getIncidentEffectivePenaltyPercent(inc, selectedCycle)}% Desconto
                          </span>
                        </div>
                        {inc.description && (
                          <p className="text-slate-600 font-medium">{inc.description}</p>
                        )}
                        {(inc.documentNumber || inc.documentDetails) && (
                          <p className="text-slate-400 text-[11px] font-mono">
                            {inc.documentNumber ? `Doc: ${inc.documentNumber}` : ''}
                            {inc.documentNumber && inc.documentDetails ? ' • ' : ''}
                            {inc.documentDetails ? `Ref: ${inc.documentDetails}` : ''}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 self-end md:self-center">
                        {(inc as any).isAutomatic ? (
                          <span className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black uppercase">
                            Automático (Apontamento)
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                handleOpenEditIncident(inc);
                              }}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-xs"
                              title="Editar Ocorrência"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDeleteIncident(inc)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Excluir Ocorrência e Devolver %"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-slate-400 text-xs font-semibold">
                    Nenhuma ocorrência registrada para este colaborador no ciclo {selectedCycle}.
                  </div>
                )}
              </div>

              {/* Footer actions */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  onClick={() => handleOpenAddIncident(currentEmp)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4 text-slate-600" />
                  <span>Adicionar Mais Uma Ocorrência</span>
                </button>
                <button
                  onClick={() => setSelectedEmployeeForIncidents(null)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs transition-colors cursor-pointer"
                >
                  Concluir / Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* MODAL: EXTRATO DIÁRIO DE METAS E BÔNUS DO COLABORADOR    */}
      {/* ======================================================== */}
      {selectedEmployeeStatement && (() => {
        const currentItem = payrollData.find(p => p.employee.id === selectedEmployeeStatement.employee.id) || selectedEmployeeStatement;
        const currentEmp = currentItem.employee;
        const gp = currentItem.goalPerf;
        const audits: DailyGoalAuditItem[] = currentItem.dailyAudits || [];

        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl shadow-2xl max-w-5xl w-full p-5 sm:p-6 space-y-5 border border-slate-200 max-h-[92vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                      <Gauge className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-lg font-black text-slate-900 tracking-tight">
                        Extrato do Colaborador — {currentEmp.name}
                      </h3>
                      <p className="text-xs text-slate-500 font-semibold">
                        Matrícula: {currentEmp.registration} • {currentEmp.role} • {normalizeSectorCategory(currentEmp.sector, currentEmp.machine) || currentEmp.sector} ({currentEmp.machine || '—'} / {currentEmp.shift || '—'}) • Ciclo {selectedCycle}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => generateEmployeeStatementPDF(currentItem)}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar PDF</span>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedDailySummary(null);
                      setSelectedEmployeeStatement(null);
                    }}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Meta Proporcional do Ciclo</div>
                  <div className="text-xl font-black text-slate-800">
                    {gp ? formatShortfallAmount(gp.totalTarget, gp.unit) : '—'}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {gp ? `${gp.entriesCount} lançamentos${gp.isTeamFallback ? ' (Equipe da Máquina)' : ''}` : 'Sem apontamentos'}
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Produzido Realizado</div>
                  <div className="text-xl font-black text-indigo-700">
                    {gp ? formatShortfallAmount(gp.totalProduced, gp.unit) : '—'}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {gp ? `Atingimento: ${gp.attainmentPercent.toFixed(1)}%` : '—'}
                  </div>
                </div>

                <div className={`border rounded-2xl p-4 space-y-1 ${gp && !gp.isGoalMet ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
                  <div className={`text-[10px] font-black uppercase tracking-wider ${gp && !gp.isGoalMet ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {gp && !gp.isGoalMet ? 'Faltou para Atingir a Meta' : 'Status da Meta'}
                  </div>
                  <div className={`text-xl font-black ${gp && !gp.isGoalMet ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {gp
                      ? (!gp.isGoalMet
                          ? `Falta ${formatShortfallAmount(gp.totalDeficit, gp.unit)}`
                          : (gp.totalSurplus > 0 ? `+${formatShortfallAmount(gp.totalSurplus, gp.unit)}` : 'Meta Batida'))
                      : 'Regular'}
                  </div>
                  <div className={`text-[11px] font-bold ${gp && !gp.isGoalMet ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {gp ? `${gp.daysGoalMet} de ${gp.entriesCount} dias na meta` : 'Sem registros'}
                  </div>
                </div>

                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-1">
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-700">Valor Final</div>
                  <div className="text-xl font-black text-slate-900">{formatBRL(currentItem.finalAmount)}</div>
                  <div className="text-[11px] font-bold text-amber-800">
                    Base {formatBRL(currentItem.baseAmount)} • Desc. -{currentItem.totalDeductionPercent.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Financial Breakdown: Matriz 8 Critérios (desde 01/11/2026) ou Regra Histórica (< 01/11/2026) */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="font-black text-slate-800 uppercase tracking-wider text-[11px]">
                    {isNewRulesCycle
                      ? 'Composição dos Descontos — 8 Critérios (Total = 100% · Vigência 01/11/2026+)'
                      : 'Composição dos Descontos — Regra Pré-Novembro/2026'}
                  </div>
                  {currentItem.hasDisqualifier && (
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[10px] font-black uppercase">
                      Eliminatório (-100% do Bônus)
                    </span>
                  )}
                </div>

                {isNewRulesCycle && (currentItem.criteriaBreakdown || []).length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(currentItem.criteriaBreakdown || []).map((cb: any) => (
                      <div key={cb.key} className="bg-white border border-slate-200 rounded-xl p-2 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="font-bold text-slate-700">{cb.label}</span>
                          <span className="font-black text-slate-400">Máx {cb.maxWeightPercent}%</span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between">
                          <span className={`font-black text-xs ${cb.appliedPercent > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {cb.appliedPercent > 0 ? `-${cb.appliedPercent.toFixed(1)}%` : '0%'}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {cb.appliedPercent > 0 ? `-${formatBRL(cb.lossAmount)}` : 'R$ 0,00'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-600">Desconto Meta Diária:</span>
                    <span className={`font-black ${currentItem.goalDiscountPct > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {currentItem.goalDiscountPct > 0
                        ? `-${formatBRL(currentItem.goalLossAmount)} (-${currentItem.goalDiscountPct.toFixed(1)}%)`
                        : 'R$ 0,00 (0%)'}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-600">
                      {isNewRulesCycle
                        ? `Eco A / Eco B (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}%):`
                        : `Refugo Linear (>${effectiveWasteLimit.toFixed(1).replace('.', ',')}%):`}
                    </span>
                    <span className={`font-black ${currentItem.perfDiscountPct > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {currentItem.perfDiscountPct > 0
                        ? (isNewRulesCycle
                            ? `-${formatBRL(currentItem.perfLossAmount)} (A: -${currentItem.ecoADiscountPct.toFixed(1)}% | B: -${currentItem.ecoBDiscountPct.toFixed(1)}%)`
                            : `-${formatBRL(currentItem.perfLossAmount)} (-${currentItem.perfDiscountPct.toFixed(1)}%)`)
                        : 'R$ 0,00 (0%)'}
                    </span>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-600">Ocorrências / Paradas Limpeza:</span>
                    <span className="font-black text-slate-800">
                      {currentItem.personalIncidents.length + (currentItem.machineGoalItems?.length || 0)} ocorrência(s)
                    </span>
                  </div>
                </div>

                {(currentItem.machineGoalItems || []).length > 0 && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] text-rose-800 font-bold flex flex-wrap gap-2">
                    {(currentItem.machineGoalItems || []).map((mg: { label: string; pct: number }, i: number) => (
                      <span key={i}>• {mg.label} (-{mg.pct}%)</span>
                    ))}
                  </div>
                )}
              </div>

              {/* Daily Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
                      Acompanhamento Diário — Meta Diária Batida ou Não
                    </h4>
                    <p className="text-[11px] font-semibold text-slate-500">
                      Clique na data para abrir o resumo completo do apontamento (OP, horário, produção líquida, paradas e causas das perdas).
                    </p>
                  </div>
                  {gp?.isTeamFallback && (
                    <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                      Vinculado à equipe de {currentEmp.machine} ({currentEmp.shift || 'Todos'})
                    </span>
                  )}
                </div>

                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-800 text-white text-[10px] font-black uppercase tracking-wider">
                          <th className="py-2.5 px-3">Data</th>
                          <th className="py-2.5 px-3">Máquina / Turno</th>
                          <th className="py-2.5 px-3 text-right">Meta Ajustada</th>
                          <th className="py-2.5 px-3 text-right">Produzido</th>
                          <th className="py-2.5 px-3 text-right">Falta / Saldo</th>
                          <th className="py-2.5 px-3 text-center">Ating. (%)</th>
                          <th className="py-2.5 px-3">Perdas &amp; Paradas</th>
                          <th className="py-2.5 px-3 text-center">Meta Diária</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {audits.length > 0 ? (
                          audits.map((row, idx) => {
                            const matchedDetail = (currentItem.dailyAuditDetails || [])[idx];
                            const rawEntryForRow = matchedDetail?.rawEntry || null;
                            const formattedRowDate = /^\d{4}-\d{2}-\d{2}/.test(row.date)
                              ? row.date.substring(0, 10).split('-').reverse().join('/')
                              : row.date;
                            return (
                            <tr key={`${row.id}_${idx}`} className={row.isGoalMet ? 'hover:bg-emerald-50/30' : 'bg-rose-50/30 hover:bg-rose-50/60'}>
                              <td className="py-2.5 px-3 font-bold text-slate-700 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedDailySummary({
                                      audit: row,
                                      rawEntry: rawEntryForRow,
                                      employeeItem: currentItem,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 font-black transition-colors cursor-pointer group shadow-2xs"
                                  title="Clique para ver o resumo geral do apontamento deste dia"
                                >
                                  <Calendar className="w-3.5 h-3.5 text-indigo-500 group-hover:text-indigo-700 shrink-0" />
                                  <span>{formattedRowDate}</span>
                                  <Eye className="w-3 h-3 text-indigo-400 group-hover:text-indigo-700 shrink-0" />
                                </button>
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold text-slate-800">{row.machine}</span>
                                <span className="text-[10px] text-slate-500 block">{row.shift} • {row.effectiveHoursLabel}</span>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-700 whitespace-nowrap">
                                {formatShortfallAmount(row.adjustedTarget, row.unit)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-black text-slate-900 whitespace-nowrap">
                                {formatShortfallAmount(row.produced, row.unit)}
                              </td>
                              <td className={`py-2.5 px-3 text-right font-black whitespace-nowrap ${row.deficit > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                                {row.deficit > 0
                                  ? `Falta ${formatShortfallAmount(row.deficit, row.unit)}`
                                  : `+${formatShortfallAmount(row.surplus, row.unit)}`}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-slate-700">
                                {row.attainmentPercent.toFixed(1)}%
                              </td>
                              <td className="py-2.5 px-3 text-[11px] text-slate-600">
                                <div>{row.lossLabel}</div>
                                <div className="text-[10px] text-slate-400">{row.stopsSummary}</div>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black ${
                                  row.isGoalMet
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-rose-100 text-rose-800 border border-rose-200'
                                }`}>
                                  {row.isGoalMet ? 'Batida ✅' : 'Não Bateu ❌'}
                                </span>
                              </td>
                            </tr>
                          );
                          })
                        ) : (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-xs text-slate-400 font-semibold">
                              Nenhum apontamento de produção encontrado para este colaborador no ciclo {selectedCycle}.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================================================================== */}
      {/* MODAL: RESUMO GERAL DO APONTAMENTO DO DIA (SOMENTE LEITURA)          */}
      {/* ==================================================================== */}
      {selectedDailySummary && typeof document !== 'undefined' && createPortal(
        (() => {
          const { audit, rawEntry, employeeItem } = selectedDailySummary;
          const emp = employeeItem.employee as Employee & { mergedIds?: string[] };
          const isFita = audit.sector === 'Corte de Fita';
          const isErema = audit.sector === 'Reciclagem';
          const isFromNov2026 = !audit.date || audit.date >= '2026-11-01';

          const formatExactUnit = (val: number, unit: 'Kg' | 'm²') => {
            const rounded = Math.round(Number(val) || 0);
            if (unit === 'm²') return `${rounded.toLocaleString('pt-BR')} m²`;
            return `${rounded.toLocaleString('pt-BR')} Kg`;
          };

          const dateBr = /^\d{4}-\d{2}-\d{2}/.test(audit.date)
            ? audit.date.substring(0, 10).split('-').reverse().join('/')
            : audit.date;
          const weekdayLabel = /^\d{4}-\d{2}-\d{2}/.test(audit.date)
            ? new Date(`${audit.date.substring(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long' })
            : '';

          // 1. Paradas detalhadas (Manutenção, Processo, Outros + legado)
          interface DetailedStopRow {
            id: string;
            category: 'Manutenção' | 'Processo' | 'Outros';
            de: string;
            ate: string;
            isAvulso: boolean;
            durationMinutes: number;
            motivo: string;
            impactTag: 'fault' | 'excess_cleaning' | 'included' | 'abated';
            impactLabel: string;
            excessMin?: number;
          }

          const detailedStops: DetailedStopRow[] = [];
          const pushParsedCategory = (
            cat: 'Manutenção' | 'Processo' | 'Outros',
            motivoStr?: string,
            minVal?: number
          ) => {
            const parsed = parseStopsFromField(motivoStr, Number(minVal) || 0);
            parsed.forEach((p, i) => {
              const dur = Math.max(0, Number(p.durationMinutes) || 0);
              if (dur <= 0 && !p.motivo) return;
              const txt = p.rawCombinedText || p.motivo;
              let impactTag: DetailedStopRow['impactTag'] = 'abated';
              let impactLabel = 'Abateu da meta';
              let excessMin = 0;

              if (p.noGoalAbatement) {
                impactTag = 'fault';
                impactLabel = 'Não abateu na meta (Falha/Vacilo Prod.)';
              } else if (isFita) {
                if (isBreakOrMealStoppage(txt) || (isFromNov2026 && isRibbonIncludedInGoalStoppage(txt))) {
                  impactTag = 'included';
                  impactLabel = 'Já incluída na meta (Intervalo/Jumbo)';
                }
              } else if (isErema) {
                if (isBreakOrMealStoppage(txt) || (isFromNov2026 && isRibbonIncludedInGoalStoppage(txt))) {
                  impactTag = 'included';
                  impactLabel = 'Já incluída na meta (Intervalo)';
                }
              } else {
                // Extrusão Cast
                if (isBreakOrMealStoppage(txt)) {
                  impactTag = 'included';
                  impactLabel = 'Já incluída na meta (Intervalo)';
                } else if (isCleaningStoppageReason(txt) && isFromNov2026 && dur > 30) {
                  impactTag = 'excess_cleaning';
                  excessMin = dur - 30;
                  impactLabel = `Limpeza > 30m (Abateu 30m | +${excessMin}m exc. / -Bônus)`;
                }
              }

              detailedStops.push({
                id: `${cat}_${p.id}_${i}`,
                category: cat,
                de: p.de || '',
                ate: p.ate || '',
                isAvulso: Boolean(p.isAvulso || (!p.de && !p.ate)),
                durationMinutes: dur,
                motivo: p.motivo || 'Parada registrada',
                impactTag,
                impactLabel,
                excessMin,
              });
            });
          };

          if (rawEntry) {
            pushParsedCategory('Manutenção', rawEntry.manutencaoMotivo, rawEntry.manutencaoMin);
            pushParsedCategory('Processo', rawEntry.processoMotivo, rawEntry.processoMin);
            pushParsedCategory('Outros', rawEntry.outrosMotivo, rawEntry.outrosMin);
            if (detailedStops.length === 0 && Number(rawEntry.stoppedMinutes) > 0) {
              pushParsedCategory('Outros', rawEntry.stoppedReason || 'Parada registrada', rawEntry.stoppedMinutes);
            }
          }

          const totalStopMinutes = detailedStops.reduce((s, st) => s + st.durationMinutes, 0);
          const faultNoAbateMin = detailedStops.filter(s => s.impactTag === 'fault').reduce((s, st) => s + st.durationMinutes, 0);
          const includedStopMin = detailedStops.filter(s => s.impactTag === 'included').reduce((s, st) => s + st.durationMinutes, 0);
          const excessCleaningMin = detailedStops.reduce((acc, st) => acc + (st.excessMin || 0), 0);
          const abatedStopMin = detailedStops.reduce((acc, st) => {
            if (st.impactTag === 'abated') return acc + st.durationMinutes;
            if (st.impactTag === 'excess_cleaning') return acc + Math.min(30, st.durationMinutes);
            return acc;
          }, 0);

          // 2. OPs e Horários
          const jumboItems: any[] = isFita && Array.isArray(rawEntry?.jumboItems) ? rawEntry.jumboItems : [];
          const extrusionMaterials: any[] = !isFita && Array.isArray(rawEntry?.materials) ? rawEntry.materials : [];
          const tapeEval = isFita && rawEntry ? evaluateTapeProductivityAndLosses(rawEntry) : null;
          const eremaEval = isErema && rawEntry ? evaluateEremaProductivityAndStops(rawEntry) : null;
          const ecoAEval = !isFita && rawEntry ? evaluateEcoAForBonus(rawEntry) : null;

          const ribbonShiftCfgForAudit = getRibbonShiftConfigForDate(audit.date);
          const getDefaultShiftHoursText = (shiftName?: string) => {
            const s = (shiftName || '').toLowerCase();
            if (s.includes('diurn')) return '06:00 às 18:00 (12h)';
            if (s.includes('noturn')) return '18:00 às 06:00 (12h)';
            if (s.includes('comerc')) return isFita ? `${ribbonShiftCfgForAudit.startTime} às ${ribbonShiftCfgForAudit.endTime} (${ribbonShiftCfgForAudit.shortHoursLabel})` : '07:00 às 17:00';
            return shiftName || '—';
          };

          const timedOps = jumboItems.filter(it => it?.startTime && it?.endTime);
          const overallTimeLabel = rawEntry?.startTime && rawEntry?.endTime
            ? `${rawEntry.startTime} às ${rawEntry.endTime}`
            : timedOps.length > 0
              ? `${timedOps[0].startTime} às ${timedOps[timedOps.length - 1].endTime}`
              : getDefaultShiftHoursText(audit.shift);

          // 3. Perdas / Refugo detalhado
          const ecoBItems: any[] = !isFita && Array.isArray(rawEntry?.ecoBItems) ? rawEntry.ecoBItems : [];
          const ecoBPkg = Number(rawEntry?.ecoBP) || 0;
          const ecoBMkg = Number(rawEntry?.ecoBM) || 0;
          const borraKg = Number(rawEntry?.borraTotal) || 0;

          // 4. Ocorrências na data (pessoais + máquina + ocorrências automáticas + bonusOccurrence do apontamento)
          const dateStr = audit.date.substring(0, 10);
          const empNameNorm = normalizePersonName(emp.name);
          const empRegNorm = normalizeRegistration(emp.registration);
          const machineKey = normalizeMachineKeyForBonus(audit.machine);
          const shiftNorm = normalizeShiftCategory(audit.shift);

          const matchingIncidentsMap = new Map<string, any>();
          (employeeItem.personalIncidents || []).forEach((inc: any) => {
            if (String(inc.date || '').substring(0, 10) === dateStr) {
              matchingIncidentsMap.set(inc.id, inc);
            }
          });
          cycleIncidents.forEach((inc: any) => {
            if (String(inc.date || '').substring(0, 10) !== dateStr) return;
            const sameEmp =
              (inc.employeeId && emp.mergedIds?.includes(inc.employeeId)) ||
              (empRegNorm && normalizeRegistration(inc.registration) === empRegNorm) ||
              (empNameNorm && normalizePersonName(inc.employeeName) === empNameNorm);
            const sameMachine =
              inc.targetMachine &&
              machineKey &&
              normalizeMachineKeyForBonus(inc.targetMachine) === machineKey &&
              (!inc.targetShift || inc.targetShift === 'Todos' || normalizeShiftCategory(inc.targetShift) === shiftNorm);
            if (sameEmp || sameMachine) {
              matchingIncidentsMap.set(inc.id, inc);
            }
          });
          if (rawEntry?.bonusOccurrence?.enabled) {
            const boKey = `entry_bo_${audit.id}`;
            if (!Array.from(matchingIncidentsMap.values()).some(i => i.type === rawEntry.bonusOccurrence.type)) {
              matchingIncidentsMap.set(boKey, {
                id: boKey,
                type: rawEntry.bonusOccurrence.type || 'informacao_falsa',
                date: dateStr,
                description: rawEntry.bonusOccurrence.description || rawEntry.bonusOccurrence.reason || 'Ocorrência vinculada diretamente ao apontamento.',
                penaltyRatePercent: rawEntry.bonusOccurrence.penaltyRatePercent,
              });
            }
          }
          const incidentsOnDate = Array.from(matchingIncidentsMap.values());

          // 5. Diagnóstico objetivo do dia (Por que bateu/não bateu a meta + Causa das perdas)
          const diagnosticReasons: Array<{ tone: 'rose' | 'amber' | 'emerald' | 'indigo'; text: string }> = [];
          if (!audit.isGoalMet) {
            diagnosticReasons.push({
              tone: 'rose',
              text: `Faltou ${formatExactUnit(audit.deficit, audit.unit)} para atingir a meta ajustada de ${formatExactUnit(audit.adjustedTarget, audit.unit)} (produzido ${formatExactUnit(audit.produced, audit.unit)} — ${audit.attainmentPercent.toFixed(1)}%).`,
            });
          } else {
            diagnosticReasons.push({
              tone: 'emerald',
              text: `Meta diária atingida com ${audit.attainmentPercent.toFixed(1)}% (${formatExactUnit(audit.produced, audit.unit)} produzidos sobre meta de ${formatExactUnit(audit.adjustedTarget, audit.unit)}${audit.surplus > 0 ? ` — saldo de +${formatExactUnit(audit.surplus, audit.unit)}` : ''}).`,
            });
          }

          if (faultNoAbateMin > 0) {
            const estMissingPerMin = audit.nominalTarget > 0
              ? Math.round((audit.nominalTarget / (isFita ? ribbonShiftCfgForAudit.usefulMinutes : 720)) * faultNoAbateMin)
              : 0;
            diagnosticReasons.push({
              tone: 'rose',
              text: `${faultNoAbateMin} min de parada foram marcados como "Falha/Vacilo da Produção" e NÃO abateram a meta${estMissingPerMin > 0 ? ` (equivalente a ~${formatExactUnit(estMissingPerMin, audit.unit)} mantidos na meta)` : ''}.`,
            });
          }

          if (excessCleaningMin > 0) {
            const cleanPct = calculateCleaningExcessPenaltyPct(excessCleaningMin);
            diagnosticReasons.push({
              tone: 'amber',
              text: `Limpeza ultrapassou o limite de 30 min em +${excessCleaningMin} min: o excedente não abateu da meta e gerou desconto de -${cleanPct}% no bônus.`,
            });
          }

          if (abatedStopMin > 0) {
            const deductedAmt = Math.max(0, audit.nominalTarget - audit.adjustedTarget);
            diagnosticReasons.push({
              tone: 'indigo',
              text: `${abatedStopMin} min de paradas válidas foram descontados da jornada (tempo útil: ${audit.effectiveHoursLabel}), reduzindo a meta de ${formatExactUnit(audit.nominalTarget, audit.unit)} para ${formatExactUnit(audit.adjustedTarget, audit.unit)}${deductedAmt > 0 ? ` (-${formatExactUnit(deductedAmt, audit.unit)})` : ''}.`,
            });
          }

          if (includedStopMin > 0) {
            diagnosticReasons.push({
              tone: 'indigo',
              text: `${includedStopMin} min de ${isFita ? 'Troca de Jumbo / Intervalo' : 'Intervalo / Refeição'} já estão embutidos na meta padrão e contaram como máquina rodando.`,
            });
          }

          if (!isFita && rawEntry) {
            const totalDayScrap = (ecoAEval?.rawEcoAKg || 0) + ecoBPkg + borraKg;
            if (totalDayScrap > 0) {
              const parts: string[] = [];
              if ((ecoAEval?.rawEcoAKg || 0) > 0) {
                parts.push(`Eco A: ${ecoAEval!.rawEcoAKg.toLocaleString('pt-BR')} Kg (${ecoAEval!.ecoAPct.toFixed(1)}%${ecoAEval!.isEcoAExempt ? ' - isento' : ' - excedeu tolerância'})`);
              }
              if (ecoBPkg > 0) parts.push(`Eco B Prod.: ${ecoBPkg.toLocaleString('pt-BR')} Kg`);
              if (borraKg > 0) parts.push(`Borra: ${borraKg.toLocaleString('pt-BR')} Kg`);
              diagnosticReasons.push({
                tone: ecoAEval && !ecoAEval.isEcoAExempt ? 'rose' : 'amber',
                text: `Perdas de produção no dia: ${parts.join(' • ')}.`,
              });
            }
            if (ecoBMkg > 0) {
              diagnosticReasons.push({
                tone: 'indigo',
                text: `Eco B Manutenção (Eco BM): ${ecoBMkg.toLocaleString('pt-BR')} Kg registrados (isento de desconto ao colaborador e abatido da meta líquida).`,
              });
            }
          } else if (isFita && tapeEval && tapeEval.totalLossM2 > 0) {
            diagnosticReasons.push({
              tone: 'amber',
              text: `Perdas no dia: ${Math.round(tapeEval.totalLossM2).toLocaleString('pt-BR')} m² (Tipo 1: ${Math.round(tapeEval.lossTipo1M2).toLocaleString('pt-BR')} m² • Tipo 2: ${Math.round(tapeEval.lossTipo2M2).toLocaleString('pt-BR')} m² • Lixo: ${tapeEval.lossWasteKg.toFixed(1)} Kg / ${Math.round(tapeEval.lossWasteM2).toLocaleString('pt-BR')} m²).`,
            });
          }

          if (incidentsOnDate.length > 0) {
            diagnosticReasons.push({
              tone: 'rose',
              text: `${incidentsOnDate.length} ocorrência(s) registrada(s) nesta data impactando o bônus do colaborador.`,
            });
          }

          return (
            <div
              className="fixed inset-0 z-[75] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
              onClick={() => setSelectedDailySummary(null)}
            >
              <div
                className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full p-5 sm:p-6 space-y-5 border border-slate-200 max-h-[92vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="flex items-start gap-3">
                    <div className={`p-2.5 rounded-2xl shrink-0 ${audit.isGoalMet ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      <Calendar className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-black text-slate-900 tracking-tight">
                          Resumo do Dia — {dateBr}
                        </h3>
                        {weekdayLabel && (
                          <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {weekdayLabel}
                          </span>
                        )}
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                          audit.isGoalMet
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-rose-100 text-rose-800 border-rose-200'
                        }`}>
                          {audit.isGoalMet
                            ? `Meta Batida ✅ (${audit.attainmentPercent.toFixed(1)}%)`
                            : `Não Bateu ❌ (Faltou ${formatExactUnit(audit.deficit, audit.unit)})`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 font-semibold mt-1">
                        {emp.name} ({emp.role}) • Setor: <strong className="text-slate-700">{audit.sector}</strong> • Máquina: <strong className="text-slate-700">{audit.machine}</strong> • Turno: <strong className="text-slate-700">{audit.shift}</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDailySummary(null)}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Diagnóstico Rápido: Por que bateu ou não bateu / Causas das Perdas */}
                <div className={`rounded-2xl border p-4 space-y-2 ${audit.isGoalMet ? 'bg-emerald-50/60 border-emerald-200' : 'bg-rose-50/70 border-rose-200'}`}>
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-800">
                    <Info className={`w-4 h-4 ${audit.isGoalMet ? 'text-emerald-600' : 'text-rose-600'}`} />
                    <span>Diagnóstico do Apontamento (Meta &amp; Causas das Perdas)</span>
                  </div>
                  <ul className="space-y-1.5 text-xs">
                    {diagnosticReasons.map((d, i) => (
                      <li key={i} className="flex items-start gap-2 font-semibold text-slate-700 leading-snug">
                        <span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                          d.tone === 'rose'
                            ? 'bg-rose-500'
                            : d.tone === 'amber'
                              ? 'bg-amber-500'
                              : d.tone === 'emerald'
                                ? 'bg-emerald-500'
                                : 'bg-indigo-500'
                        }`} />
                        <span>{d.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Cards de Produção Líquida & Meta */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Meta Nominal Base</div>
                    <div className="text-lg font-black text-slate-800">{formatExactUnit(audit.nominalTarget, audit.unit)}</div>
                    <div className="text-[11px] font-semibold text-slate-500">Ritmo: {audit.speedLabel}</div>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-1">
                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Meta Ajustada do Dia</div>
                    <div className="text-lg font-black text-slate-800">{formatExactUnit(audit.adjustedTarget, audit.unit)}</div>
                    <div className="text-[11px] font-semibold text-slate-500">Tempo útil: {audit.effectiveHoursLabel}</div>
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3.5 space-y-1">
                    <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                      {isFita ? 'Total Produzido' : 'Produzido Líquido'}
                    </div>
                    <div className="text-lg font-black text-indigo-800">{formatExactUnit(audit.produced, audit.unit)}</div>
                    <div className="text-[11px] font-semibold text-indigo-700">
                      {!isFita && rawEntry
                        ? `Bruto: ${formatExactUnit(rawEntry.grossWeight || 0, 'Kg')} • Tara: ${formatExactUnit(rawEntry.tara || 0, 'Kg')}`
                        : isFita && rawEntry
                          ? `Atingimento: ${audit.attainmentPercent.toFixed(1)}%`
                          : '—'}
                    </div>
                  </div>

                  <div className={`border rounded-2xl p-3.5 space-y-1 ${audit.deficit > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'}`}>
                    <div className={`text-[10px] font-black uppercase tracking-wider ${audit.deficit > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {audit.deficit > 0 ? 'Faltou para a Meta' : 'Saldo Acima da Meta'}
                    </div>
                    <div className={`text-lg font-black ${audit.deficit > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {audit.deficit > 0
                        ? `Falta ${formatExactUnit(audit.deficit, audit.unit)}`
                        : `+${formatExactUnit(audit.surplus, audit.unit)}`}
                    </div>
                    <div className={`text-[11px] font-bold ${audit.deficit > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      Atingimento: {audit.attainmentPercent.toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* Horário de Produção, OPs e Produtos */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                      <Clock className="w-4 h-4 text-indigo-600" />
                      <span>Horário de Produção, OPs &amp; Volumes</span>
                    </div>
                    <span className="text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">
                      Horário: {overallTimeLabel} • Útil: {audit.effectiveHoursLabel}
                    </span>
                  </div>

                  {!rawEntry ? (
                    <p className="text-xs text-slate-400 font-semibold">Detalhes brutos do lançamento não encontrados.</p>
                  ) : isFita ? (
                    <div className="space-y-3">
                      {jumboItems.length > 0 ? (
                        <div className="border border-slate-200 rounded-xl overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-slate-100 text-slate-600 text-[10px] font-black uppercase">
                                <th className="py-2 px-3">OP</th>
                                <th className="py-2 px-3">Jumbo / Formato</th>
                                <th className="py-2 px-3">Horário</th>
                                <th className="py-2 px-3 text-right">Meta Prop.</th>
                                <th className="py-2 px-3 text-right">Produzido</th>
                                <th className="py-2 px-3 text-right">Rolos / Dim.</th>
                                <th className="py-2 px-3 text-right">Perdas</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {jumboItems.map((it: any, idx: number) => {
                                const itTime = it.startTime && it.endTime
                                  ? `${it.startTime} às ${it.endTime}${it.durationHours ? ` (${Number(it.durationHours).toFixed(1)}h)` : ''}`
                                  : (it.durationHours ? `${Number(it.durationHours).toFixed(1)}h` : overallTimeLabel);
                                const itWasteM2 = calculateTapeLostM2(Number(it.wasteWeight) || 0, it.jumboType || rawEntry.jumboType);
                                const itTotalLoss = (Number(it.m2Tipo1) || 0) + (Number(it.m2Tipo2) || 0) + itWasteM2;
                                return (
                                  <tr key={it.id || idx} className="hover:bg-slate-50">
                                    <td className="py-2 px-3 font-black text-indigo-700 whitespace-nowrap">
                                      {it.orderNumber ? `OP #${it.orderNumber}` : `Item ${idx + 1}`}
                                    </td>
                                    <td className="py-2 px-3 font-semibold text-slate-800">
                                      {it.jumboType || rawEntry.jumboType || '—'}
                                      {it.formatLabel && <span className="block text-[10px] text-slate-500">{it.formatLabel}</span>}
                                    </td>
                                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{itTime}</td>
                                    <td className="py-2 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                                      {it.proportionalTargetM2 ? formatExactUnit(it.proportionalTargetM2, 'm²') : '—'}
                                    </td>
                                    <td className="py-2 px-3 text-right font-black text-slate-900 whitespace-nowrap">
                                      {formatExactUnit(it.producedM2 || 0, 'm²')}
                                    </td>
                                    <td className="py-2 px-3 text-right text-slate-600 whitespace-nowrap">
                                      {it.rollsCount ? `${it.rollsCount} rolos` : '—'}
                                      {it.rollWidth && it.rollLength ? ` (${it.rollWidth}mm x ${it.rollLength}m)` : ''}
                                    </td>
                                    <td className="py-2 px-3 text-right text-rose-600 font-bold whitespace-nowrap">
                                      {itTotalLoss > 0 ? `${Math.round(itTotalLoss).toLocaleString('pt-BR')} m²` : '0 m²'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                          <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">OP</span>
                            <span className="font-black text-indigo-700">{rawEntry.orderNumber ? `#${rawEntry.orderNumber}` : 'Não informada'}</span>
                          </div>
                          <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">Tipo de Jumbo</span>
                            <span className="font-bold text-slate-800">{rawEntry.jumboType || '—'} ({(Number(rawEntry.jumboM2) || 0).toLocaleString('pt-BR')} m²)</span>
                          </div>
                          <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">Rolos / Medida</span>
                            <span className="font-bold text-slate-800">
                              {rawEntry.rollsCount || 0} rolos
                              {rawEntry.rollWidth && rawEntry.rollLength ? ` (${rawEntry.rollWidth}x${rawEntry.rollLength})` : ''}
                            </span>
                          </div>
                          <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">Disponibilidade</span>
                            <span className="font-bold text-slate-800">
                              {tapeEval ? `${(tapeEval.netWorkingHours / ribbonShiftCfgForAudit.usefulHours * 100).toFixed(1)}% (${tapeEval.netWorkingHours.toFixed(1)}h)` : '—'}
                            </span>
                          </div>
                        </div>
                      )}

                      {rawEntry.generalObservation && (
                        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                          <span className="font-black uppercase text-[10px] block mb-0.5">
                            Observação Geral {rawEntry.generalObservationDe && rawEntry.generalObservationAte ? `(${rawEntry.generalObservationDe} às ${rawEntry.generalObservationAte})` : ''}
                          </span>
                          <p className="font-semibold">{rawEntry.generalObservation}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">OP / Material</span>
                          <span className="font-black text-slate-800">
                            {rawEntry.orderNumber ? `OP #${rawEntry.orderNumber} • ` : ''}
                            {formatEntryMaterialSummary(rawEntry) || rawEntry.materialType || (isErema ? 'Recuperado Erema' : 'Stretch')}
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Volumes / Bobinas</span>
                          <span className="font-black text-slate-800">
                            {Number(rawEntry.volumes || 0).toLocaleString('pt-BR')} vol.
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Tubetes (Prod. / Eco B)</span>
                          <span className="font-bold text-slate-800">
                            {Number(rawEntry.tubetes || 0).toLocaleString('pt-BR')} / {Number(rawEntry.tubetesEcoB || 0).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            {isErema ? 'Reciclado / Bags' : 'Velocidade Nominal'}
                          </span>
                          <span className="font-bold text-slate-800">
                            {isErema
                              ? `${Number(rawEntry.recycledUsed || 0).toLocaleString('pt-BR')} Kg • ${Number(rawEntry.recycledBags || 0)} bags`
                              : audit.speedLabel}
                          </span>
                        </div>
                      </div>

                      {extrusionMaterials.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {extrusionMaterials.map((m: any, idx: number) => (
                            <span key={m.id || idx} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700">
                              <Package className="w-3.5 h-3.5 text-slate-500" />
                              {formatMaterialWithThickness(m.materialType, m.thickness)}: {m.volumes || 0} vol • {m.tubetes || 0} tubetes{m.tubetesEcoB ? ` (${m.tubetesEcoB} Eco B)` : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      {isErema && eremaEval && (rawEntry.eremaWeight1 || rawEntry.eremaWeight2 || rawEntry.eremaWeight3 || rawEntry.eremaWeight4) ? (
                        <div className="flex flex-wrap gap-2 text-[11px] font-bold text-slate-600">
                          {rawEntry.eremaWeight1 ? <span className="px-2.5 py-1 bg-slate-100 rounded-lg">Pesagem 1: {Number(rawEntry.eremaWeight1).toLocaleString('pt-BR')} Kg</span> : null}
                          {rawEntry.eremaWeight2 ? <span className="px-2.5 py-1 bg-slate-100 rounded-lg">Pesagem 2: {Number(rawEntry.eremaWeight2).toLocaleString('pt-BR')} Kg</span> : null}
                          {rawEntry.eremaWeight3 ? <span className="px-2.5 py-1 bg-slate-100 rounded-lg">Pesagem 3: {Number(rawEntry.eremaWeight3).toLocaleString('pt-BR')} Kg</span> : null}
                          {rawEntry.eremaWeight4 ? <span className="px-2.5 py-1 bg-slate-100 rounded-lg">Pesagem 4: {Number(rawEntry.eremaWeight4).toLocaleString('pt-BR')} Kg</span> : null}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Paradas de Máquina */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                      <Wrench className="w-4 h-4 text-amber-600" />
                      <span>Paradas de Máquina Registradas ({detailedStops.length})</span>
                    </div>
                    <span className="text-xs font-bold text-slate-600">
                      Total: <strong className="text-slate-900">{totalStopMinutes} min</strong>
                      {abatedStopMin > 0 ? ` • Abatidas: ${abatedStopMin} min` : ''}
                      {faultNoAbateMin > 0 ? ` • Sem abatimento (Falha Prod.): ${faultNoAbateMin} min` : ''}
                    </span>
                  </div>

                  {detailedStops.length > 0 ? (
                    <div className="space-y-2">
                      {detailedStops.map((st) => (
                        <div
                          key={st.id}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                            st.impactTag === 'fault'
                              ? 'bg-rose-50/70 border-rose-200'
                              : st.impactTag === 'excess_cleaning'
                                ? 'bg-amber-50/70 border-amber-200'
                                : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white text-[10px] font-black uppercase">
                                {st.category}
                              </span>
                              <span className="font-black text-slate-800">
                                {st.durationMinutes} min
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                {!st.isAvulso && st.de && st.ate ? `(${st.de} às ${st.ate})` : '(Tempo avulso)'}
                              </span>
                            </div>
                            <p className="font-semibold text-slate-700 leading-snug">{st.motivo}</p>
                          </div>
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black shrink-0 self-start sm:self-center border ${
                            st.impactTag === 'fault'
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : st.impactTag === 'excess_cleaning'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : st.impactTag === 'included'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : 'bg-indigo-100 text-indigo-800 border-indigo-200'
                          }`}>
                            {st.impactLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-4 text-center text-xs text-slate-400 font-semibold bg-slate-50 rounded-xl border border-dashed border-slate-200">
                      Nenhuma parada de máquina registrada neste apontamento.
                    </div>
                  )}
                </div>

                {/* Refugo / Perdas e Ocorrências do Dia */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Card Perdas / Refugo */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                      <Scale className="w-4 h-4 text-rose-600" />
                      <span>Detalhamento de Perdas &amp; Refugo</span>
                    </div>

                    {isFita && tapeEval ? (
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="font-semibold text-slate-600">Não Conforme Tipo 1</span>
                          <span className="font-black text-slate-800">{formatExactUnit(tapeEval.lossTipo1M2, 'm²')}</span>
                        </div>
                        <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="font-semibold text-slate-600">Não Conforme Tipo 2</span>
                          <span className="font-black text-slate-800">{formatExactUnit(tapeEval.lossTipo2M2, 'm²')}</span>
                        </div>
                        <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="font-semibold text-slate-600">Lixo / Apara ({tapeEval.lossWasteKg.toFixed(1)} Kg)</span>
                          <span className="font-black text-slate-800">{formatExactUnit(tapeEval.lossWasteM2, 'm²')}</span>
                        </div>
                        <div className="flex items-center justify-between p-2.5 bg-rose-50 rounded-xl border border-rose-200">
                          <span className="font-black text-rose-800">Total de Perdas</span>
                          <span className="font-black text-rose-700">{formatExactUnit(tapeEval.totalLossM2, 'm²')} ({tapeEval.lossPercentOfTarget.toFixed(1)}% da meta)</span>
                        </div>
                      </div>
                    ) : rawEntry ? (
                      <div className="space-y-2 text-xs">
                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-700">Eco A (Sede / Apara)</span>
                            <span className="font-black text-slate-900">
                              {formatExactUnit(ecoAEval?.rawEcoAKg || 0, 'Kg')} ({ecoAEval ? `${ecoAEval.ecoAPct.toFixed(2)}%` : '0%'})
                            </span>
                          </div>
                          {(rawEntry.ecoAMotivo || rawEntry.ecoACategory || (ecoAEval && ecoAEval.rawEcoAKg > 0)) && (
                            <div className="text-[11px] text-slate-500 font-semibold">
                              {rawEntry.ecoACategory ? `[${rawEntry.ecoACategory}] ` : ''}
                              {rawEntry.ecoAMotivo || (ecoAEval?.isEcoAExempt ? 'Dentro da tolerância (isento até 8%).' : 'Excedeu a tolerância de refugo.')}
                            </div>
                          )}
                        </div>

                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-700">Eco B Produção (Eco BP)</span>
                            <span className="font-black text-slate-900">{formatExactUnit(ecoBPkg, 'Kg')}</span>
                          </div>
                          {ecoBItems.filter(i => i.type === 'producao' || !i.type).length > 0 ? (
                            <ul className="space-y-1 pt-1 border-t border-slate-200/70">
                              {ecoBItems
                                .filter(i => i.type === 'producao' || !i.type)
                                .map((it: any, idx: number) => (
                                  <li key={it.id || idx} className="text-[11px] text-slate-600 font-semibold flex items-start justify-between gap-2">
                                    <span>
                                      • {it.motivo || 'Eco B Produção'}{it.explicacao ? ` (${it.explicacao})` : ''}
                                      {it.countForBonusDiscount === false ? ' [Isento]' : ''}
                                    </span>
                                    <span className="font-bold text-slate-800 shrink-0">{Number(it.weightKg || 0)} Kg</span>
                                  </li>
                                ))}
                            </ul>
                          ) : rawEntry.ecoBPMotivo ? (
                            <div className="text-[11px] text-slate-500 font-semibold">{rawEntry.ecoBPMotivo}</div>
                          ) : null}
                        </div>

                        <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-700">Borra Total</span>
                            <span className="font-black text-slate-900">{formatExactUnit(borraKg, 'Kg')}</span>
                          </div>
                          {(rawEntry.borraTotalMotivo || rawEntry.borraCategory) && (
                            <div className="text-[11px] text-slate-500 font-semibold">
                              {rawEntry.borraCategory ? `[${rawEntry.borraCategory}] ` : ''}{rawEntry.borraTotalMotivo}
                            </div>
                          )}
                        </div>

                        <div className="p-2.5 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-indigo-800">Eco B Manutenção (Eco BM — Isento)</span>
                            <span className="font-black text-indigo-900">{formatExactUnit(ecoBMkg, 'Kg')}</span>
                          </div>
                          {rawEntry.ecoBMMotivo && (
                            <div className="text-[11px] text-indigo-700 font-semibold">{rawEntry.ecoBMMotivo}</div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 font-semibold">Sem dados de refugo para este dia.</p>
                    )}
                  </div>

                  {/* Card Ocorrências da Data */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                      <span>Ocorrências &amp; Descontos nesta Data ({incidentsOnDate.length})</span>
                    </div>

                    {incidentsOnDate.length > 0 ? (
                      <div className="space-y-2">
                        {incidentsOnDate.map((inc: any, idx: number) => {
                          const pct = getIncidentEffectivePenaltyPercent(inc, selectedCycle);
                          return (
                            <div key={inc.id || idx} className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-black text-rose-800">
                                  {getIncidentTypeLabel(inc.type, inc.date || selectedCycle)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black shrink-0">
                                  -{pct}%
                                </span>
                              </div>
                              {inc.description && (
                                <p className="text-[11px] font-semibold text-slate-700 leading-snug">{inc.description}</p>
                              )}
                              {inc.documentDetails && (
                                <p className="text-[10px] font-semibold text-slate-500">{inc.documentDetails}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="py-8 text-center text-xs text-emerald-700 font-semibold bg-emerald-50/50 rounded-xl border border-emerald-200">
                        Nenhuma ocorrência disciplinar, RH ou de limpeza excedente lançada nesta data.
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSelectedDailySummary(null)}
                    className="px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs transition-colors cursor-pointer"
                  >
                    Fechar Resumo
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* Menu Dropdown Portal: Apresentação, Relatório, CSV e Manual Técnico */}
      {isDocsMenuOpen && docsMenuPos && typeof document !== 'undefined' && createPortal(
        <div
          className="bonus-docs-menu-popover fixed z-[99999] w-[325px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          style={{ top: `${docsMenuPos.top}px`, left: `${docsMenuPos.left}px` }}
        >
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">
              Documentos &amp; Relatórios de Bônus
            </span>
            <button
              type="button"
              onClick={() => setIsDocsMenuOpen(false)}
              className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
          <div className="p-2 space-y-1">
            <button
              type="button"
              onClick={() => {
                setIsDocsMenuOpen(false);
                setIsManualOpen(true);
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-100/80 border border-amber-200/80 transition-colors flex items-start gap-3 group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <BookOpen size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 uppercase tracking-tight">Manual Técnico de Gestão de Bônus</p>
                <p className="text-[10px] text-amber-900/80 font-semibold leading-tight mt-0.5">
                  Regras completas, bases, auxiliares, descontos e exemplos de cálculo.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsDocsMenuOpen(false);
                void downloadBonusTechnicalManualDocx({
                  effectiveWasteLimit,
                  baseBonusValues,
                });
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-teal-50 transition-colors flex items-start gap-3 group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-[#065266]/10 text-[#065266] group-hover:bg-[#065266] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <FileText size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Manual Técnico de Gestão de Bônus (Word)</p>
                <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                  Documento normativo .docx 100% editável com logo, tabelas e exemplos.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsDocsMenuOpen(false);
                setIsPresentationOpen(true);
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-indigo-50 transition-colors flex items-start gap-3 group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <MonitorPlay size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Apresentação (Slides)</p>
                <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                  Modo tela cheia estilo PowerPoint das regras de bonificação.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsDocsMenuOpen(false);
                generateMonthSummaryPDF();
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-blue-50 transition-colors flex items-start gap-3 group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <Printer size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Relatório Consolidado (PDF)</p>
                <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                  Fechamento mensal completo da folha de bônus e descontos.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsDocsMenuOpen(false);
                handleExportCSV();
              }}
              className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-emerald-50 transition-colors flex items-start gap-3 group cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                <Download size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-800 uppercase tracking-tight">Exportar Planilha (CSV)</p>
                <p className="text-[10px] text-slate-500 font-medium leading-tight mt-0.5">
                  Dados estruturados de colaboradores e bônus para Excel.
                </p>
              </div>
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Modal de Apresentação em Tela Cheia (Estilo PowerPoint) */}
      <BonusRulesPresentationModal
        isOpen={isPresentationOpen}
        onClose={() => setIsPresentationOpen(false)}
      />

      {/* Modal: Manual Técnico de Gestão de Bônus de Produção */}
      <BonusTechnicalManualModal
        isOpen={isManualOpen}
        onClose={() => setIsManualOpen(false)}
        effectiveWasteLimit={effectiveWasteLimit}
        baseBonusValues={baseBonusValues}
      />

      {/* ======================================================== */}
      {/* MODAL: CONFIRMAÇÃO DE EXCLUSÃO DE APONTAMENTO (IN-APP)   */}
      {/* ======================================================== */}
      {incidentToDelete && typeof document !== 'undefined' && createPortal(
        (() => {
          const refundPct = getIncidentEffectivePenaltyPercent(incidentToDelete);
          const isMachineTarget = Boolean(incidentToDelete.targetMachine && incidentToDelete.type === 'meta_maquina_nao_atingida');
          return (
            <div className="fixed inset-0 z-[80] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-5 border border-slate-200">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                      <Trash2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-slate-800 tracking-tight">
                        Excluir Apontamento?
                      </h3>
                      <p className="text-xs text-slate-500 font-semibold">
                        Confirme para remover do sistema e devolver o bônus.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isDeletingIncident}
                    onClick={() => setIncidentToDelete(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-500 uppercase text-[10px]">
                      {isMachineTarget ? 'Alvo / Máquina' : 'Colaborador'}
                    </span>
                    <span className="font-black text-slate-800 text-right">
                      {incidentToDelete.employeeName || incidentToDelete.targetMachine || 'Colaborador'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-500 uppercase text-[10px]">Data</span>
                    <span className="font-semibold text-slate-700">{incidentToDelete.date || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-500 uppercase text-[10px]">Tipo</span>
                    <span className="font-bold text-slate-800 text-right">{getIncidentTypeLabel(incidentToDelete.type)}</span>
                  </div>
                  {incidentToDelete.description && (
                    <div className="pt-2 border-t border-slate-200/80 text-slate-600 leading-snug">
                      {incidentToDelete.description}
                    </div>
                  )}
                </div>

                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-start gap-2.5 text-xs text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed font-medium">
                    Ao confirmar, este lançamento será excluído do sistema e{' '}
                    <strong className="font-black text-emerald-800">
                      +{refundPct}% será devolvido imediatamente
                    </strong>{' '}
                    {isMachineTarget ? 'à equipe vinculada.' : 'ao bônus do operador.'}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isDeletingIncident}
                    onClick={() => setIncidentToDelete(null)}
                    className="px-4 py-2.5 border border-slate-200 rounded-xl text-slate-700 font-bold text-xs hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingIncident}
                    onClick={handleConfirmDeleteIncident}
                    className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isDeletingIncident ? 'Excluindo...' : `Excluir e Devolver +${refundPct}%`}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* ======================================================== */}
      {/* FEEDBACK DE AÇÃO (ESTORNO / ERRO)                        */}
      {/* ======================================================== */}
      {actionFeedback && typeof document !== 'undefined' && createPortal(
        <div className="fixed bottom-5 right-5 z-[85] max-w-sm animate-in fade-in slide-in-from-bottom-3 duration-200">
          <div className={`rounded-2xl shadow-xl border px-4 py-3 flex items-center gap-3 text-xs font-bold ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : 'bg-rose-900 text-white border-rose-700'
          }`}>
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
            )}
            <span className="leading-snug">{actionFeedback.message}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
