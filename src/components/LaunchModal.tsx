
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Save, Edit2, Package, Layers, Trash2, Clock, Wrench, CalendarX, Camera, Loader2, Search, Plus, ShieldAlert, AlertTriangle, ArrowLeft, Zap, Target, CheckCircle2, Info } from 'lucide-react';
import { ProductionEntry, RibbonCuttingEntry, Shift, Collaborator, Employee, Vacation, PersonnelLog, EcoBItem, ExtruderRecipeEntry } from '../types';
import { extractProductionData } from '../services/aiService';
import { extractDowntimeMotives } from '../constants/downtimeReasons';
import { StopItemCard } from './StopItemCard';
import { ReasonInputWithSave } from './ReasonInputWithSave';
import {
  ExtruderRecipeSection,
  createEmptyExtruderRecipe,
  hasExtruderRecipeData,
  normalizeExtruderRecipes,
  sanitizeExtruderRecipesForSave,
} from './ExtruderRecipeSection';
import { isEmployeeSilenced, isCollaboratorSilenced, getSilencedNamesSet } from '../utils/silenceUtils';
import { isOperatorOnVacation, getVacationingOperatorNamesSet } from '../utils/vacationUtils';
import { triggerHaptic } from '../utils/haptics';
import { getEremaStandardGoal, DEFAULT_EREMA_STANDARD_GOAL } from '../utils/ribbonStandardGoals';
import {
  evaluateExtrusionStoppageAbatement,
  ParsedStop,
  evaluateEremaProductivityAndStops,
  evaluateEcoAForBonus,
  isNewBonusRulesDate,
  getDefaultIncidentPenaltyPercent
} from '../utils/bonusRuleHelpers';
import {
  EXTRUSION_THICKNESS_PRESETS,
  formatMaterialWithThickness,
  normalizeThicknessValue,
} from '../utils/extrusionMaterialUtils';


interface EcoBReasonCardProps {
  label: string;
  weightName: 'ecoBP' | 'ecoBM';
  motivoName: 'ecoBPMotivo' | 'ecoBMMotivo';
  categoryName: 'ecoBPCategory' | 'ecoBMCategory';
  weightValue: number;
  motivoValue: string;
  categoryValue: string;
  categoryGroups?: { groupName: string; reasons: string[] }[];
  onWeightChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onMotivoChange: (fieldName: 'ecoBPMotivo' | 'ecoBMMotivo', newValue: string) => void;
  onCategoryChange: (fieldName: 'ecoBPCategory' | 'ecoBMCategory', newCategory: string) => void;
  loggedUserName?: string;
  sectorPrefix?: 'extrusao' | 'erema';
}

const EcoBReasonCard: React.FC<EcoBReasonCardProps> = ({
  label,
  weightName,
  motivoName,
  categoryName,
  weightValue,
  motivoValue,
  categoryValue,
  onWeightChange,
  onMotivoChange,
  onCategoryChange,
  loggedUserName = 'Sistema',
  sectorPrefix = 'extrusao'
}) => {
  const lossCategoryKey = motivoName === 'ecoBPMotivo' ? 'ecoBP' : 'ecoBM';

  return (
    <div className="bg-white p-2.5 rounded-xl border border-orange-200/80 space-y-2.5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[10px] font-black text-orange-600 uppercase tracking-wider">{label}</label>
        <div className="flex items-center gap-1">
          <input
            type="number"
            name={weightName}
            value={weightValue || ''}
            onChange={onWeightChange}
            className="w-20 bg-slate-50 border border-orange-200 rounded-lg px-2 py-0.5 text-xs font-black text-slate-800 text-right focus:bg-white focus:ring-1 focus:ring-orange-400 outline-none h-6"
            placeholder="0"
          />
          <span className="text-[10px] font-bold text-slate-400">Kg</span>
        </div>
      </div>

      {weightValue > 0 && (
        <div className="space-y-1.5 pt-1.5 border-t border-dashed border-orange-150">
          <label className="text-[9px] font-black uppercase text-slate-700 flex items-center justify-between">
            <span>✍️ Justificativa Detalhada da Perda:</span>
            <span className="text-[8px] text-amber-600 font-bold lowercase">*descreva como e por que aconteceu</span>
          </label>
          <ReasonInputWithSave
            category={motivoName === 'ecoBPMotivo' ? `${sectorPrefix}_ecobp_manual` : `${sectorPrefix}_ecobm_manual`}
            value={(motivoValue || '').replace(/^\[[^\]]+\]\s*:?\s*/, '')}
            onChange={(val) => {
              onMotivoChange(motivoName, val);
            }}
            placeholder={`Descreva detalhadamente como aconteceu a perda de ${label} e a causa raiz...`}
            loggedUserName={loggedUserName}
            hideLabel={true}
            inputClassName="!py-1.5 !text-[11px]"
          />
        </div>
      )}
    </div>
  );
};

interface LaunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (entry: Omit<ProductionEntry, 'id'> & { id?: string }) => void;
  collaborators: Collaborator[];
  employees: Employee[];
  vacations?: Vacation[];
  personnelLogs?: PersonnelLog[];
  activeMachines: string[];
  availableShifts: Shift[];
  initialData?: ProductionEntry | null;
  dashboardMonth?: string;
  productionEntries?: ProductionEntry[];
  ribbonEntries?: RibbonCuttingEntry[];
  isStandaloneDowntimeInitial?: boolean;
  presetOperator?: string;
  presetShift?: string;
  presetMachine?: string;
  presetDate?: string;
  isExternalOperatorMode?: boolean;
  operatorRegistration?: string;
  onOperatorLogout?: () => void;
  onBackToMachineSelect?: () => void;
  isReadOnly?: boolean;
}

interface StopItem {
  id: string;
  de: string;
  ate: string;
  motivo: string;
  explicacao?: string;
  keyword?: string;
  justification?: string;
  isAvulso?: boolean;
  durationMinutes?: number;
  noGoalAbatement?: boolean;
}

const getYesterdayStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString('sv-SE');
};

const formatWeight = (val: number | null | undefined) => {
  const num = Number(val);
  if (isNaN(num)) return '0 Kg';
  const absVal = Math.abs(num);
  if (absVal >= 1000) {
    return (num / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).replace(',', '.') + ' T';
  }
  return num.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' Kg';
};

const getDefaultDateForMonth = (dbMonth?: string) => {
  const yesterdayStr = getYesterdayStr();
  if (!dbMonth) return yesterdayStr;

  const todayStr = new Date().toLocaleDateString('sv-SE');
  const todayYm = todayStr.slice(0, 7);
  const yesterdayYm = yesterdayStr.slice(0, 7);

  if (dbMonth === todayYm || dbMonth === yesterdayYm) {
    return yesterdayStr;
  }
  return `${dbMonth}-01`;
};

const LAUNCH_DRAFT_KEY = 'manupackaging_extrusion_launch_draft';
const LAUNCH_ACTIVE_SESSION_DRAFT_KEY = 'manupackaging_extrusion_active_session_draft';
const LAUNCH_RESUME_FLAG_KEY = 'manupackaging_resuming_launch_draft';

const getMachineDraftKey = (machine?: string) => {
  if (!machine) return null;
  const clean = machine.trim().toLowerCase().replace(/\s+/g, '_');
  return `${LAUNCH_DRAFT_KEY}_${clean}`;
};

export const saveLaunchDraft = (draft: any, machine?: string) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const serialized = JSON.stringify(draft);
      localStorage.setItem(LAUNCH_DRAFT_KEY, serialized);
      localStorage.setItem(LAUNCH_ACTIVE_SESSION_DRAFT_KEY, serialized);
      const targetMach = machine || draft?.formData?.machine;
      const machKey = getMachineDraftKey(targetMach);
      if (machKey) {
        localStorage.setItem(machKey, serialized);
      }
    }
  } catch (e) {}
};

export const loadLaunchDraft = (machine?: string) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const activeSaved = localStorage.getItem(LAUNCH_ACTIVE_SESSION_DRAFT_KEY);
      if (activeSaved) return JSON.parse(activeSaved);
      const machKey = getMachineDraftKey(machine);
      if (machKey) {
        const savedMach = localStorage.getItem(machKey);
        if (savedMach) return JSON.parse(savedMach);
      }
      const saved = localStorage.getItem(LAUNCH_DRAFT_KEY);
      return saved ? JSON.parse(saved) : null;
    }
  } catch (e) {}
  return null;
};

export const clearLaunchDraft = (machine?: string) => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.removeItem(LAUNCH_DRAFT_KEY);
      localStorage.removeItem(LAUNCH_ACTIVE_SESSION_DRAFT_KEY);
      localStorage.removeItem(LAUNCH_RESUME_FLAG_KEY);
      const machKey = getMachineDraftKey(machine);
      if (machKey) {
        localStorage.removeItem(machKey);
      }
      localStorage.removeItem(`${LAUNCH_DRAFT_KEY}_cast_1`);
      localStorage.removeItem(`${LAUNCH_DRAFT_KEY}_cast_2`);
      localStorage.removeItem(`${LAUNCH_DRAFT_KEY}_erema`);
    }
  } catch (e) {}
};

const getDiffMinutes = (startTimeStr: string, endTimeStr: string): number => {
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

const calcTotalMinutes = (stops: StopItem[]): number => {
  return stops.reduce((sum, item) => {
    const manual = Number(item.durationMinutes);
    if (item.isAvulso || (!item.de && !item.ate)) {
      return sum + (isNaN(manual) ? 0 : manual);
    }
    const diff = getDiffMinutes(item.de, item.ate);
    return sum + (diff > 0 ? diff : (isNaN(manual) ? 0 : manual));
  }, 0);
};

const formatDurationHuman = (mins: number) => {
  if (!mins || mins <= 0) return '0 min';
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 24) {
    return rem > 0 ? `${hours}h ${rem}min` : `${hours}h`;
  }
  const days = (mins / (24 * 60)).toFixed(1).replace('.0', '');
  return `${hours}h ${rem > 0 ? `${rem}min ` : ''}(~${days} dias)`;
};

const PRESET_INFRACTIONS = [
  '🚨 Informação Falsa / Fraude no Apontamento (Ex: desvio de refugo para manutenção, parada inverídica)',
  '🛑 Não realizou parada obrigatória de limpeza (ex: 6h/6h)',
  '⚠️ Descumprimento de Procedimento Operacional Padrão (POP)',
  '🦺 Inobservância de Normas de Segurança / Uso de EPI',
  '🗑️ Geração excessiva de aparas por falta de regulagem',
  '⚙️ Operação de máquina fora dos parâmetros do processo',
  '🕒 Atraso / Ausência não notificada no início do turno',
  '📝 Outra Infração Personalizada...',
];

export const normalizeExtrusionShift = (sh?: string): 'Diurno' | 'Noturno' => {
  if (!sh) return 'Diurno';
  const lower = sh.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "").trim();
  if (lower.includes('noturno') || lower.includes('noite') || lower === 'n1' || lower === 'n2') {
    return 'Noturno';
  }
  return 'Diurno';
};

const LaunchModal: React.FC<LaunchModalProps> = ({ 
  isOpen, onClose, onSave, collaborators, employees, vacations = [], personnelLogs = [], activeMachines, availableShifts, initialData, dashboardMonth,
  productionEntries = [], ribbonEntries = [], isStandaloneDowntimeInitial = false,
  presetOperator, presetShift, presetMachine, presetDate, isExternalOperatorMode = false,
  operatorRegistration, onOperatorLogout, onBackToMachineSelect,
  isReadOnly = false
}) => {
  const [downtimeVersion, setDowntimeVersion] = useState(0);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  useEffect(() => {
    const handleUpdate = () => setDowntimeVersion(v => v + 1);
    window.addEventListener('downtime_reasons_updated', handleUpdate);
    return () => window.removeEventListener('downtime_reasons_updated', handleUpdate);
  }, []);

  const downtimeSuggestions = useMemo(() => {
    return extractDowntimeMotives(productionEntries, ribbonEntries);
  }, [productionEntries, ribbonEntries, downtimeVersion]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [pendingEntries, setPendingEntries] = useState<any[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const isFormInitializedRef = useRef(false);
  const lastInitialDataIdRef = useRef<string | undefined>(undefined);
  const lastPresetMachineRef = useRef<string | undefined>(undefined);
  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);
  const [formData, setFormData] = useState({
    date: getYesterdayStr(),
    operator: '',
    machine: '',
    shift: '',
    grossWeight: 0,
    tara: 0,
    netWeight: 0,
    volumes: 0,
    tubetes: 0,
    tubetesEcoB: 0,
    ecoA: 0,
    ecoBP: 0,
    ecoBM: 0,
    borraTotal: 0,
    ecoAMotivo: '',
    ecoACategory: '',
    ecoACountForBonusDiscount: true,
    ecoAFullLossNoExemption: false,
    ecoBPMotivo: '',
    ecoBPCategory: '',
    ecoBMMotivo: '',
    ecoBMCategory: '',
    borraTotalMotivo: '',
    borraCategory: '',
    manutencaoMin: 0,
    manutencaoMotivo: '',
    processoMin: 0,
    processoMotivo: '',
    outrosMin: 0,
    outrosMotivo: '',
    isMaintenanceEntry: false,
    isStandaloneDowntime: false,
    downtimeCategory: 'manutencao' as 'manutencao' | 'processo' | 'outros',
    isNoWorkDay: false,
    noWorkReason: '',
    eremaWeight1: 0,
    eremaWeight2: 0,
    eremaWeight3: 0,
    eremaWeight4: 0,
    eremaDailyGoal: getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL,
    recycledUsed: 0,
    recycledBags: 0,
    materialType: 'LC3',
    thickness: undefined as number | undefined,
    kgPerHour: 0,
    lossTolerancePercent: 8,
    hasPenalty: false,
    infractionType: '',
    penaltyType: 'deduction_kg' as 'deduction_kg' | 'deduction_percent' | 'disqualify',
    deductionValue: 500,
    penaltyReason: '',
    hasBonusOccurrence: false,
    bonusOccurrenceType: 'informacao_falsa',
    bonusOccurrenceDiscount: 100,
    bonusOccurrenceReason: '',
  });

  const [selectedPresetInfraction, setSelectedPresetInfraction] = useState<string>(PRESET_INFRACTIONS[0]);
  const [customInfractionText, setCustomInfractionText] = useState<string>('');

  const [manutencaoStops, setManutencaoStops] = useState<StopItem[]>([]);
  const [processoStops, setProcessoStops] = useState<StopItem[]>([]);
  const [outrosStops, setOutrosStops] = useState<StopItem[]>([]);
  const [selectedStopCategory, setSelectedStopCategory] = useState<'manutencao' | 'processo' | 'outros' | 'todas'>('manutencao');
  const [materials, setMaterials] = useState<Array<{
    id: string;
    materialType: string;
    thickness?: number;
    volumes: number;
    tubetes: number;
    tubetesEcoB: number;
  }>>([]);
  const [confirmDeleteMatId, setConfirmDeleteMatId] = useState<string | null>(null);
  const [extruderRecipes, setExtruderRecipes] = useState<ExtruderRecipeEntry[]>(() => [createEmptyExtruderRecipe(1)]);

  const handleAddMaterial = () => {
    setMaterials(prev => [
      ...prev,
      {
        id: `mat-${Date.now()}-${Math.random()}`,
        materialType: 'LC3',
        thickness: undefined,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
      }
    ]);
  };

  const handleUpdateMaterial = (id: string, field: 'materialType' | 'thickness' | 'volumes' | 'tubetes' | 'tubetesEcoB', value: any) => {
    setMaterials(prev => prev.map(m => {
      if (m.id === id) {
        const nextVal = field === 'thickness' ? normalizeThicknessValue(value) : value;
        const updated = { ...m, [field]: nextVal };
        if (field === 'volumes') {
          const numVal = Number(value) || 0;
          // Sugere automaticamente tubetes = volumes * 16 apenas se o campo tubetes ainda não tiver sido preenchido manualmente
          if (!m.tubetes || m.tubetes === (Number(m.volumes) || 0) * 16) {
            updated.tubetes = numVal * 16;
          }
        }
        return updated;
      }
      return m;
    }));
  };

  const handleRemoveMaterial = (id: string) => {
    setMaterials(prev => prev.filter(m => m.id !== id));
    setConfirmDeleteMatId(null);
  };

  const manutencaoMinCalculado = useMemo(() => calcTotalMinutes(manutencaoStops), [manutencaoStops]);
  const processoMinCalculado = useMemo(() => calcTotalMinutes(processoStops), [processoStops]);
  const outrosMinCalculado = useMemo(() => calcTotalMinutes(outrosStops), [outrosStops]);

  // Eco B Produção (Múltiplos Lançamentos com Caixinha de Desconto de Bônus)
  const [ecoBPItems, setEcoBPItems] = useState<EcoBItem[]>([
    { id: 'ecobp-init', type: 'producao', weightKg: 0, motivo: '', countForBonusDiscount: true }
  ]);

  const ecoBPTotalCalculado = useMemo(() => {
    return ecoBPItems.reduce((sum, i) => sum + (Number(i.weightKg) || 0), 0);
  }, [ecoBPItems]);

  const ecoBPDiscountTotalCalculado = useMemo(() => {
    return ecoBPItems
      .filter(i => i.countForBonusDiscount)
      .reduce((sum, i) => sum + (Number(i.weightKg) || 0), 0);
  }, [ecoBPItems]);

  const ecoBPExemptTotalCalculado = useMemo(() => {
    return Math.max(0, ecoBPTotalCalculado - ecoBPDiscountTotalCalculado);
  }, [ecoBPTotalCalculado, ecoBPDiscountTotalCalculado]);

  const handleAddEcoBPItem = () => {
    const newItem: EcoBItem = {
      id: `ecobp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      type: 'producao',
      weightKg: 0,
      motivo: '',
      countForBonusDiscount: true
    };
    setEcoBPItems(prev => [...prev, newItem]);
  };

  const handleUpdateEcoBPItem = (id: string, field: keyof EcoBItem, value: any) => {
    setEcoBPItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const handleRemoveEcoBPItem = (id: string) => {
    setEcoBPItems(prev => {
      if (prev.length <= 1) {
        return [{ id: `ecobp-${Date.now()}`, type: 'producao', weightKg: 0, motivo: '', countForBonusDiscount: true }];
      }
      return prev.filter(item => item.id !== id);
    });
  };

  const [opSearchTerm, setOpSearchTerm] = useState('');
  const [isOpDropdownOpen, setIsOpDropdownOpen] = useState(false);

  // Mapeador canônico para máquinas de Extrusão e Reciclagem (K1/Cast 1, K2/Cast 2, Arena/Erema)
  const getCanonicalExtrusionMachine = (m?: string): 'cast 1' | 'cast 2' | 'erema' | null => {
    const norm = (m || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "").trim();
    if (norm.includes('cast 1') || norm.includes('cast1') || norm === 'k1' || norm === 'k 1') return 'cast 1';
    if (norm.includes('cast 2') || norm.includes('cast2') || norm === 'k2' || norm === 'k 2') return 'cast 2';
    if (norm.includes('erema') || norm.includes('arena') || norm.includes('recicla')) return 'erema';
    return null;
  };

  const filteredOperators = useMemo(() => {
    // Normalizador de textos
    const normalize = (val?: string) => 
      (val || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "").trim();

    const selectedMachineCanonical = getCanonicalExtrusionMachine(formData.machine);
    const isEremaSelected = selectedMachineCanonical === 'erema';
    const selectedShiftNorm = normalize(formData.shift);

    const operatorMap = new Map<string, { id: string; name: string; machine?: string; shift?: string; isMachineOp: boolean }>();
    const silencedNamesSet = getSilencedNamesSet(collaborators, employees);
    const vacationingNamesSet = getVacationingOperatorNamesSet(employees, formData.date, vacations, personnelLogs);

    // 1. Filtrar da tela de Pessoal (employees)
    if (employees && Array.isArray(employees)) {
      employees.forEach(emp => {
        // Ignora sumariamente qualquer operador silenciado
        if (isEmployeeSilenced(emp, collaborators)) return;

        // REGRA DE FÉRIAS: Operador de férias só some a partir da data de início das férias (inclusive)
        // e retorna automaticamente para a caixa de seleção a partir da data de retorno.
        if (isOperatorOnVacation(emp, formData.date, vacations, personnelLogs)) return;

        const empNameNorm = normalize(emp.name);
        const empStatusNorm = normalize(emp.status);
        if (empNameNorm.includes('excluid') || empStatusNorm.includes('excluid')) return;
        if (empNameNorm.includes('silenciad') || empStatusNorm.includes('silenciad')) return;
        if (silencedNamesSet.has(empNameNorm)) return;
        if (vacationingNamesSet.has(empNameNorm)) return;
        if (!emp.name || emp.name === 'Em Contratação' || emp.name === 'Vaga Disponível') return;

        // REGRA ESTRITA: Somente OPERADORES. Auxiliares de Produção, Líderes ou outros cargos NÃO devem aparecer
        const roleNorm = normalize(emp.role);
        const isOperator = roleNorm.includes('operador') && !roleNorm.includes('auxiliar');
        if (!isOperator) return;

        const empMachineNorm = normalize(emp.machine);
        const empSectorNorm = normalize(emp.sector);

        // Bloqueia expressamente funcionários de Corte de Fita (Ghezzi, Lintech, Wutec ou setor fita)
        if (empSectorNorm.includes('fita') || empMachineNorm.includes('ghez') || empMachineNorm.includes('lintec') || empMachineNorm.includes('wutec')) {
          return;
        }

        // Deve pertencer a uma das máquinas de Extrusão/Reciclagem: K1 (Cast 1), K2 (Cast 2) ou Arena (Erema)
        const empCanonicalMach = getCanonicalExtrusionMachine(emp.machine);
        if (!empCanonicalMach) return;

        // Regra de negócios:
        // - Se Erema estiver selecionado: exibe estritamente os operadores de Erema.
        // - Se Cast 1, Cast 2 (ou nenhuma) estiver selecionado: exibe TODOS os operadores do Cast 1 e Cast 2 (revezam entre si).
        if (isEremaSelected) {
          if (empCanonicalMach !== 'erema') return;
        } else {
          if (empCanonicalMach !== 'cast 1' && empCanonicalMach !== 'cast 2') return;
        }

        const nameClean = emp.name.trim();
        operatorMap.set(nameClean.toLowerCase(), {
          id: emp.id,
          name: nameClean,
          machine: emp.machine,
          shift: emp.shift,
          isMachineOp: true
        });
      });
    }

    // 2. Se for edição de lançamento existente ou houver operador já selecionado, preserva para não travar o dropdown
    if (initialData && initialData.operator) {
      const opName = initialData.operator.trim();
      if (opName && !operatorMap.has(opName.toLowerCase())) {
        operatorMap.set(opName.toLowerCase(), {
          id: `initial-op-${opName.toLowerCase()}`,
          name: opName,
          machine: initialData.machine,
          shift: initialData.shift,
          isMachineOp: true
        });
      }
    }
    if (formData.operator && formData.operator.trim()) {
      const opName = formData.operator.trim();
      if (opName && !operatorMap.has(opName.toLowerCase())) {
        operatorMap.set(opName.toLowerCase(), {
          id: `form-op-${opName.toLowerCase()}`,
          name: opName,
          machine: formData.machine,
          shift: formData.shift,
          isMachineOp: true
        });
      }
    }

    // Ordenação: se houver turno selecionado, prioriza os operadores daquele turno no topo
    return Array.from(operatorMap.values()).sort((a, b) => {
      if (selectedShiftNorm) {
        const aShiftNorm = normalize(a.shift);
        const bShiftNorm = normalize(b.shift);
        const aMatch = aShiftNorm.includes(selectedShiftNorm) || selectedShiftNorm.includes(aShiftNorm);
        const bMatch = bShiftNorm.includes(selectedShiftNorm) || selectedShiftNorm.includes(bShiftNorm);
        if (aMatch && !bMatch) return -1;
        if (!aMatch && bMatch) return 1;
      }
      return a.name.localeCompare(b.name, 'pt-BR');
    });
  }, [collaborators, employees, vacations, personnelLogs, initialData, formData.date, formData.machine, formData.shift]);

  const isErema = getCanonicalExtrusionMachine(formData.machine) === 'erema' || formData.machine.toLowerCase().includes('erema');
  const launchSectorPrefix: 'extrusao' | 'erema' = isErema ? 'erema' : 'extrusao';

  const parseMotivo = (motivo: string | undefined, min: number): StopItem[] => {
    if (!motivo) return [];
    try {
      if (motivo.startsWith('[') && motivo.endsWith(']')) {
        const parsed = JSON.parse(motivo);
        if (Array.isArray(parsed)) {
          return parsed.map((item, idx) => {
            const written = (item.explicacao || item.justification || item.observacao || item.observacoes || item.descricao || item.motivo || item.keyword || '').trim();
            const duration = Number(item.durationMinutes || item.minutos || item.minutes || 0);
            return {
              id: item.id || `stop-${idx}-${Date.now()}-${Math.random()}`,
              de: item.de || '',
              ate: item.ate || '',
              motivo: written,
              keyword: '',
              explicacao: written,
              justification: written,
              isAvulso: Boolean(item.isAvulso || (!item.de && !item.ate && (duration > 0 || min > 0))),
              durationMinutes: duration > 0 ? duration : (min > 0 && !item.de && !item.ate ? min : 0),
              noGoalAbatement: Boolean(item.noGoalAbatement || item.excludeFromGoalAbatement),
            };
          });
        }
      }
    } catch (e) {
      // continua no fallback
    }
    if (min > 0 || motivo) {
      return [{
        id: `stop-legacy-${Date.now()}-${Math.random()}`,
        de: '',
        ate: '',
        motivo: motivo || '',
        keyword: '',
        explicacao: motivo || '',
        justification: motivo || '',
        isAvulso: true,
        durationMinutes: min,
        noGoalAbatement: false,
      }];
    }
    return [];
  };

  const handleAddStop = (type: 'manutencao' | 'processo' | 'outros', isAvulso = false) => {
    const newItem: StopItem = {
      id: `stop-${Date.now()}-${Math.random()}`,
      de: '',
      ate: '',
      motivo: '',
      explicacao: '',
      isAvulso,
      durationMinutes: 0,
      noGoalAbatement: false,
    };
    setSelectedStopCategory(type);
    if (type === 'manutencao') {
      setManutencaoStops(prev => [newItem, ...prev]);
    } else if (type === 'processo') {
      setProcessoStops(prev => [newItem, ...prev]);
    } else {
      setOutrosStops(prev => [newItem, ...prev]);
    }
  };

  const handleUpdateStop = (type: 'manutencao' | 'processo' | 'outros', id: string, field: keyof StopItem, value: any) => {
    const updateFn = (prev: StopItem[]) => prev.map(item => item.id === id ? { ...item, [field]: value } : item);
    if (type === 'manutencao') {
      setManutencaoStops(updateFn);
    } else if (type === 'processo') {
      setProcessoStops(updateFn);
    } else {
      setOutrosStops(updateFn);
    }
  };

  const handleRemoveStop = (type: 'manutencao' | 'processo' | 'outros', id: string) => {
    const filterFn = (prev: StopItem[]) => prev.filter(item => item.id !== id);
    if (type === 'manutencao') {
      setManutencaoStops(filterFn);
    } else if (type === 'processo') {
      setProcessoStops(filterFn);
    } else {
      setOutrosStops(filterFn);
    }
  };

  // Reset initialization tracking when modal closes
  useEffect(() => {
    if (!isOpen) {
      isFormInitializedRef.current = false;
      lastInitialDataIdRef.current = undefined;
      lastPresetMachineRef.current = undefined;
    }
  }, [isOpen]);

  // Handle navigation across pendingEntries if imported from file
  useEffect(() => {
    if (!isOpen || pendingEntries.length === 0) return;
    const currentEntry = pendingEntries[currentIndex];
    if (currentEntry) {
      setManutencaoStops(parseMotivo(currentEntry.manutencaoMotivo, currentEntry.manutencaoMin));
      setProcessoStops(parseMotivo(currentEntry.processoMotivo, currentEntry.processoMin));
      setOutrosStops(parseMotivo(currentEntry.outrosMotivo, currentEntry.outrosMin));

      const initMats = currentEntry.materials && currentEntry.materials.length > 0 
        ? currentEntry.materials.map((m: any) => ({
            ...m,
            thickness:
              normalizeThicknessValue(m.thickness) ??
              (currentEntry.materials.length === 1 ? normalizeThicknessValue(currentEntry.thickness) : undefined),
          }))
        : [{
            id: `mat-init-${Date.now()}-${Math.random()}`,
            materialType: currentEntry.materialType || 'LC3',
            thickness: normalizeThicknessValue(currentEntry.thickness),
            volumes: currentEntry.volumes || 0,
            tubetes: currentEntry.tubetes || 0,
            tubetesEcoB: currentEntry.tubetesEcoB || 0,
          }];
      setMaterials(initMats);
      setExtruderRecipes(normalizeExtruderRecipes(currentEntry.extruderRecipes));
      setFormData(prev => ({
        ...prev,
        ...currentEntry,
        thickness: normalizeThicknessValue(currentEntry.thickness),
      }));
    }
  }, [isOpen, currentIndex, pendingEntries]);

  // Form initialization: ONLY runs on initial open, or when editing a different entry, or when presetMachine changes on initial open
  useEffect(() => {
    if (!isOpen) return;

    const initialDataId = initialData?.id;
    const hasInitialDataChanged = initialDataId !== lastInitialDataIdRef.current;
    const hasPresetMachineChanged = presetMachine !== lastPresetMachineRef.current;
    const shouldInitialize = !isFormInitializedRef.current || hasInitialDataChanged || hasPresetMachineChanged;

    if (!shouldInitialize) {
      // The modal is ALREADY OPEN and the operator is actively filling the form!
      // DO NOT reset formData, materials or stops on parent re-renders!
      return;
    }

    // Se o operador JÁ DIGITOU dados na tela (peso bruto, tara, volumes, tubetes) e não é troca de initialData (edição)
    const hasExistingUserInput = 
      !initialData && (
        (formData.grossWeight > 0) || 
        (formData.tara > 0) || 
        (formData.netWeight > 0) || 
        (formData.ecoA > 0) || 
        (formData.ecoBM > 0) || 
        ecoBPItems.some(i => (i.weightKg || 0) > 0 || Boolean(i.motivo)) ||
        (formData.borraTotal > 0) || 
        materials.some(m => (m.volumes || 0) > 0 || (m.tubetes || 0) > 0 || normalizeThicknessValue(m.thickness) !== undefined) ||
        manutencaoStops.length > 0 ||
        processoStops.length > 0 ||
        outrosStops.length > 0 ||
        extruderRecipes.some(r => hasExtruderRecipeData(r))
      );

    if (hasExistingUserInput && isFormInitializedRef.current && !hasInitialDataChanged) {
      // JAMAIS apaga os dados já digitados pelo operador em re-renderizações!
      lastPresetMachineRef.current = presetMachine;
      if (presetMachine && formData.machine !== presetMachine) {
        setFormData(prev => ({ ...prev, machine: presetMachine }));
      }
      return;
    }

    isFormInitializedRef.current = true;
    lastInitialDataIdRef.current = initialDataId;
    lastPresetMachineRef.current = presetMachine;

    setPendingEntries([]);
    setCurrentIndex(0);

    // Se retornou após bloqueio por inatividade / recarregamento, restaura integralmente os dados que estavam sendo digitados
    try {
      const shouldResumeFromInactivity = localStorage.getItem(LAUNCH_RESUME_FLAG_KEY) === '1';
      const activeDraftRaw = localStorage.getItem(LAUNCH_ACTIVE_SESSION_DRAFT_KEY);
      if (shouldResumeFromInactivity && activeDraftRaw) {
        const parsedDraft = JSON.parse(activeDraftRaw);
        const draftInitId = parsedDraft?.initialDataId || undefined;
        if (parsedDraft?.formData && draftInitId === initialDataId) {
          localStorage.removeItem(LAUNCH_RESUME_FLAG_KEY);
          if (Array.isArray(parsedDraft.materials) && parsedDraft.materials.length > 0) {
            setMaterials(parsedDraft.materials);
          }
          if (Array.isArray(parsedDraft.manutencaoStops)) {
            setManutencaoStops(parsedDraft.manutencaoStops);
          }
          if (Array.isArray(parsedDraft.processoStops)) {
            setProcessoStops(parsedDraft.processoStops);
          }
          if (Array.isArray(parsedDraft.outrosStops)) {
            setOutrosStops(parsedDraft.outrosStops);
          }
          if (Array.isArray(parsedDraft.ecoBPItems) && parsedDraft.ecoBPItems.length > 0) {
            setEcoBPItems(parsedDraft.ecoBPItems);
          }
          if (Array.isArray(parsedDraft.extruderRecipes) && parsedDraft.extruderRecipes.length > 0) {
            setExtruderRecipes(normalizeExtruderRecipes(parsedDraft.extruderRecipes));
          }
          if (parsedDraft.selectedStopCategory) {
            setSelectedStopCategory(parsedDraft.selectedStopCategory);
          }
          if (typeof parsedDraft.opSearchTerm === 'string') {
            setOpSearchTerm(parsedDraft.opSearchTerm);
          }
          setFormData(prev => ({ ...prev, ...parsedDraft.formData }));
          setHasRestoredDraft(true);
          return;
        }
      }
      localStorage.removeItem(LAUNCH_RESUME_FLAG_KEY);
    } catch {}

    if (initialData) {
      setOpSearchTerm(initialData.operator);
      const isInitStandalone = isStandaloneDowntimeInitial || Boolean(initialData.isStandaloneDowntime) || (Boolean(initialData.isMaintenanceEntry) && !initialData.grossWeight && !initialData.netWeight);
      const initCategory: 'manutencao' | 'processo' | 'outros' = (initialData.downtimeCategory as any) || (initialData.processoMin && !initialData.manutencaoMin ? 'processo' : 'manutencao');

      const parsedManut = parseMotivo(initialData.manutencaoMotivo, initialData.manutencaoMin);
      if (initialData.isMaintenanceEntry && parsedManut.length === 0) {
        setManutencaoStops([{
          id: `stop-${Date.now()}`,
          de: '',
          ate: '',
          motivo: '',
          explicacao: '',
          justification: '',
          isAvulso: false,
          durationMinutes: 0
        }]);
      } else {
        setManutencaoStops(parsedManut);
      }
      setProcessoStops(parseMotivo(initialData.processoMotivo, initialData.processoMin));
      setOutrosStops(parseMotivo(initialData.outrosMotivo, initialData.outrosMin));

      // Inicializa Eco B Produção (Múltiplos Lançamentos)
      if (initialData.ecoBItems && Array.isArray(initialData.ecoBItems) && initialData.ecoBItems.length > 0) {
        const prodItems = initialData.ecoBItems.filter(i => i.type === 'producao' || !i.type);
        setEcoBPItems(prodItems.length > 0 ? prodItems : [{
          id: `ecobp-${Date.now()}`,
          type: 'producao',
          weightKg: initialData.ecoBP || 0,
          motivo: (initialData.ecoBPMotivo || '').replace(/^\[[^\]]+\]\s*:?\s*/, ''),
          countForBonusDiscount: initialData.ecoBPDiscountKg !== undefined ? initialData.ecoBPDiscountKg > 0 : true
        }]);
      } else if ((initialData.ecoBP || 0) > 0 || initialData.ecoBPMotivo) {
        setEcoBPItems([{
          id: `ecobp-${Date.now()}`,
          type: 'producao',
          weightKg: initialData.ecoBP || 0,
          motivo: (initialData.ecoBPMotivo || '').replace(/^\[[^\]]+\]\s*:?\s*/, ''),
          countForBonusDiscount: initialData.ecoBPDiscountKg !== undefined ? initialData.ecoBPDiscountKg > 0 : true
        }]);
      } else {
        setEcoBPItems([{
          id: `ecobp-${Date.now()}`,
          type: 'producao',
          weightKg: 0,
          motivo: '',
          countForBonusDiscount: true
        }]);
      }

      const initMats = initialData.materials && initialData.materials.length > 0 
        ? initialData.materials.map(m => ({
            ...m,
            thickness:
              normalizeThicknessValue(m.thickness) ??
              (initialData.materials && initialData.materials.length === 1
                ? normalizeThicknessValue(initialData.thickness)
                : undefined),
          }))
        : [{
            id: `mat-init-${Date.now()}-${Math.random()}`,
            materialType: initialData.materialType || 'LC3',
            thickness: normalizeThicknessValue(initialData.thickness),
            volumes: initialData.volumes || 0,
            tubetes: initialData.tubetes || 0,
            tubetesEcoB: initialData.tubetesEcoB || 0,
          }];
      setMaterials(initMats);
      setExtruderRecipes(normalizeExtruderRecipes(initialData.extruderRecipes));

      setFormData({
        date: initialData.date,
        operator: initialData.operator,
        machine: initialData.machine,
        shift: initialData.shift || '',
        grossWeight: initialData.grossWeight || initialData.netWeight || 0,
        tara: initialData.tara || 0,
        netWeight: initialData.netWeight || 0,
        volumes: initialData.volumes,
        tubetes: initialData.tubetes,
        tubetesEcoB: initialData.tubetesEcoB ?? 0,
        ecoA: initialData.ecoA,
        ecoBP: initialData.ecoBP,
        ecoBM: initialData.ecoBM,
        borraTotal: initialData.borraTotal,
        ecoAMotivo: initialData.ecoAMotivo || '',
        ecoACountForBonusDiscount: initialData.ecoACountForBonusDiscount !== undefined ? initialData.ecoACountForBonusDiscount : true,
        ecoAFullLossNoExemption: Boolean(initialData.ecoAFullLossNoExemption),
        ecoBPMotivo: initialData.ecoBPMotivo || '',
        ecoBMMotivo: initialData.ecoBMMotivo || '',
        borraTotalMotivo: initialData.borraTotalMotivo || '',
        manutencaoMin: initialData.manutencaoMin,
        manutencaoMotivo: initialData.manutencaoMotivo || '',
        processoMin: initialData.processoMin,
        processoMotivo: initialData.processoMotivo || '',
        outrosMin: initialData.outrosMin,
        outrosMotivo: initialData.outrosMotivo || '',
        isMaintenanceEntry: initialData.isMaintenanceEntry || false,
        isStandaloneDowntime: isInitStandalone,
        downtimeCategory: initCategory,
        isNoWorkDay: initialData.isNoWorkDay || false,
        noWorkReason: initialData.noWorkReason || '',
        eremaWeight1: (initialData.eremaWeight1 !== undefined && initialData.eremaWeight1 !== null && Number(initialData.eremaWeight1) > 0)
          ? Number(initialData.eremaWeight1)
          : (!initialData.eremaWeight2 && !initialData.eremaWeight3 && !initialData.eremaWeight4 && Number(initialData.netWeight) > 0 ? Number(initialData.netWeight) : 0),
        eremaWeight2: initialData.eremaWeight2 ?? 0,
        eremaWeight3: initialData.eremaWeight3 ?? 0,
        eremaWeight4: initialData.eremaWeight4 ?? 0,
        eremaDailyGoal: initialData.eremaDailyGoal ?? (getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL),
        recycledUsed: initialData.recycledUsed ?? 0,
        recycledBags: initialData.recycledBags ?? (initialData.recycledUsed ? Number((initialData.recycledUsed / 1100).toFixed(2)) : 0),
        materialType: initialData.materialType || 'LC3',
        thickness: normalizeThicknessValue(initialData.thickness),
        kgPerHour: initialData.kgPerHour ?? (initialData.machine?.toLowerCase().includes('cast 2') ? 850 : initialData.machine?.toLowerCase().includes('cast 1') ? 1000 : 0),
        lossTolerancePercent: initialData.lossTolerancePercent ?? 8,
        hasPenalty: initialData.hasPenalty || false,
        infractionType: initialData.infractionType || '',
        penaltyType: initialData.penaltyType || 'deduction_kg',
        deductionValue: initialData.deductionValue ?? 500,
        penaltyReason: initialData.penaltyReason || '',
        hasBonusOccurrence: Boolean(initialData.bonusOccurrence?.enabled || initialData.hasPenalty),
        bonusOccurrenceType: initialData.bonusOccurrence?.type || 'informacao_falsa',
        bonusOccurrenceDiscount: initialData.bonusOccurrence?.penaltyRatePercent ?? (initialData.deductionValue ?? 100),
        bonusOccurrenceReason: initialData.bonusOccurrence?.reason || initialData.penaltyReason || '',
      });

      if (initialData.infractionType) {
        if (PRESET_INFRACTIONS.includes(initialData.infractionType)) {
          setSelectedPresetInfraction(initialData.infractionType);
          setCustomInfractionText('');
        } else {
          setSelectedPresetInfraction('📝 Outra Infração Personalizada...');
          setCustomInfractionText(initialData.infractionType);
        }
      } else {
        setSelectedPresetInfraction(PRESET_INFRACTIONS[0]);
        setCustomInfractionText('');
      }
    } else {
      setSelectedPresetInfraction(PRESET_INFRACTIONS[0]);
      setCustomInfractionText('');
      const initialOperator = presetOperator || '';
      const initialShift = normalizeExtrusionShift(presetShift);
      const initialMachine = presetMachine || (activeMachines.length > 0 ? activeMachines[0] : '');
      const initialDate = presetDate || getDefaultDateForMonth(dashboardMonth);

      // Toda vez que abrir Novo Lançamento, inicia sempre 100% limpo conforme solicitado
      clearLaunchDraft(initialMachine || presetMachine);
      setHasRestoredDraft(false);

      if (isStandaloneDowntimeInitial) {
        setManutencaoStops([{
          id: `stop-${Date.now()}`,
          de: '',
          ate: '',
          motivo: '',
          explicacao: '',
          isAvulso: true,
          durationMinutes: 0
        }]);
      } else {
        setManutencaoStops([]);
      }
      setProcessoStops([]);
      setOutrosStops([]);
      setEcoBPItems([{
        id: `ecobp-${Date.now()}`,
        type: 'producao',
        weightKg: 0,
        motivo: '',
        countForBonusDiscount: true
      }]);
      setMaterials([{
        id: `mat-init-${Date.now()}`,
        materialType: 'LC3',
        thickness: undefined,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
      }]);
      setExtruderRecipes([createEmptyExtruderRecipe(1)]);

      setFormData({
        date: initialDate,
        operator: initialOperator,
        machine: initialMachine,
        shift: initialShift,
        grossWeight: 0,
        tara: 0,
        netWeight: 0,
          volumes: 0,
          tubetes: 0,
          tubetesEcoB: 0,
          ecoA: 0,
          ecoBP: 0,
          ecoBM: 0,
          borraTotal: 0,
          ecoAMotivo: '',
          ecoACountForBonusDiscount: true,
          ecoAFullLossNoExemption: false,
          ecoBPMotivo: '',
          ecoBMMotivo: '',
          borraTotalMotivo: '',
          manutencaoMin: 0,
          manutencaoMotivo: '',
          processoMin: 0,
          processoMotivo: '',
          outrosMin: 0,
          outrosMotivo: '',
          isMaintenanceEntry: false,
          isStandaloneDowntime: isStandaloneDowntimeInitial,
          downtimeCategory: 'manutencao',
          isNoWorkDay: false,
          noWorkReason: '',
          eremaWeight1: 0,
          eremaWeight2: 0,
          eremaWeight3: 0,
          eremaWeight4: 0,
          eremaDailyGoal: getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL,
          recycledUsed: 0,
          recycledBags: 0,
          materialType: 'LC3',
          thickness: undefined,
          kgPerHour: (initialMachine?.toLowerCase().includes('cast 2') ? 850 : initialMachine?.toLowerCase().includes('cast 1') ? 1000 : 0),
          lossTolerancePercent: 8,
          hasPenalty: false,
          infractionType: '',
          penaltyType: 'deduction_kg',
          deductionValue: 500,
          penaltyReason: '',
          hasBonusOccurrence: false,
          bonusOccurrenceType: 'informacao_falsa',
          bonusOccurrenceDiscount: 100,
          bonusOccurrenceReason: '',
        });

        if (initialOperator) {
          setOpSearchTerm(initialOperator);
        }
      }
  }, [isOpen, initialData, activeMachines, availableShifts, dashboardMonth, isStandaloneDowntimeInitial, presetOperator, presetShift, presetMachine, presetDate]);

  // Autosave contínuo em background para garantir que nenhum dado digitado (produção, manutenção, paradas, textos) seja perdido
  useEffect(() => {
    if (!isOpen) return;

    const hasContent =
      Boolean(initialData) ||
      (formData.grossWeight > 0) ||
      (formData.tara > 0) ||
      (formData.netWeight > 0) ||
      (formData.ecoA > 0) ||
      (formData.ecoBP > 0) ||
      (formData.ecoBM > 0) ||
      (formData.borraTotal > 0) ||
      (formData.recycledUsed > 0) ||
      (formData.eremaWeight1 > 0) ||
      (formData.eremaWeight2 > 0) ||
      (formData.eremaWeight3 > 0) ||
      (formData.eremaWeight4 > 0) ||
      Boolean(formData.isMaintenanceEntry) ||
      Boolean(formData.isNoWorkDay) ||
      Boolean((formData.noWorkReason || '').trim()) ||
      Boolean((formData.ecoAMotivo || '').trim()) ||
      Boolean((formData.ecoBPMotivo || '').trim()) ||
      Boolean((formData.ecoBMMotivo || '').trim()) ||
      Boolean((formData.borraTotalMotivo || '').trim()) ||
      Boolean((formData.bonusOccurrenceReason || '').trim()) ||
      Boolean((formData.operator || '').trim()) ||
      ecoBPItems.some(i => (i.weightKg || 0) > 0 || Boolean((i.motivo || '').trim())) ||
      materials.some(m => (m.volumes || 0) > 0 || (m.tubetes || 0) > 0 || normalizeThicknessValue(m.thickness) !== undefined) ||
      manutencaoStops.length > 0 ||
      processoStops.length > 0 ||
      outrosStops.length > 0 ||
      extruderRecipes.some(r => hasExtruderRecipeData(r));

    if (hasContent) {
      saveLaunchDraft({
        initialDataId: initialData?.id || null,
        formData,
        materials,
        manutencaoStops,
        processoStops,
        outrosStops,
        ecoBPItems,
        extruderRecipes,
        selectedStopCategory,
        opSearchTerm,
        savedAt: Date.now()
      }, formData.machine || presetMachine);
      if (!initialData) {
        setHasRestoredDraft(true);
      }
    }
  }, [isOpen, initialData, formData, materials, manutencaoStops, processoStops, outrosStops, ecoBPItems, extruderRecipes, selectedStopCategory, opSearchTerm, presetMachine]);

  useEffect(() => {
    if (isErema) {
      setFormData(prev => {
        const sum = (prev.isMaintenanceEntry || prev.isNoWorkDay) ? 0 : (
          (Number(prev.eremaWeight1) || 0) +
          (Number(prev.eremaWeight2) || 0) +
          (Number(prev.eremaWeight3) || 0) +
          (Number(prev.eremaWeight4) || 0)
        );
        if (sum > 0) {
          if (prev.netWeight !== sum) return { ...prev, netWeight: sum };
        } else if (prev.isMaintenanceEntry || prev.isNoWorkDay) {
          if (prev.netWeight !== 0) return { ...prev, netWeight: 0 };
        }
        return prev;
      });
    } else {
      setFormData(prev => {
        const calculated = (prev.isMaintenanceEntry || prev.isNoWorkDay) ? 0 : Math.max(0, prev.grossWeight - prev.tara);
        if (prev.netWeight !== calculated) {
          return { ...prev, netWeight: calculated };
        }
        return prev;
      });
    }
  }, [
    formData.grossWeight,
    formData.tara,
    formData.eremaWeight1,
    formData.eremaWeight2,
    formData.eremaWeight3,
    formData.eremaWeight4,
    formData.isMaintenanceEntry,
    formData.isNoWorkDay,
    isErema
  ]);

  useEffect(() => {
    if (!isErema && !formData.isNoWorkDay && !formData.isMaintenanceEntry && materials && materials.length > 0) {
      const sumVolumes = materials.reduce((acc, current) => acc + (Number(current.volumes) || 0), 0);
      const sumTubetes = materials.reduce((acc, current) => acc + (Number(current.tubetes) || 0), 0);
      const sumTubetesEcoB = materials.reduce((acc, current) => acc + (Number(current.tubetesEcoB) || 0), 0);
      const uniqueTypes = Array.from(new Set(materials.map(m => m.materialType).filter(Boolean)));
      const primaryType = uniqueTypes.join(', ') || 'LC3';
      const primaryThickness = materials
        .map(m => normalizeThicknessValue(m.thickness))
        .find((t): t is number => t !== undefined);

      setFormData(prev => {
        if (
          prev.volumes !== sumVolumes ||
          prev.tubetes !== sumTubetes ||
          prev.tubetesEcoB !== sumTubetesEcoB ||
          prev.materialType !== primaryType ||
          prev.thickness !== primaryThickness
        ) {
          return {
            ...prev,
            volumes: sumVolumes,
            tubetes: sumTubetes,
            tubetesEcoB: sumTubetesEcoB,
            materialType: primaryType,
            thickness: primaryThickness,
          };
        }
        return prev;
      });
    }
  }, [materials, isErema, formData.isNoWorkDay, formData.isMaintenanceEntry]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) {
      triggerHaptic('error');
      alert('Modo de Leitura Ativo: Você possui acesso exclusivo para consulta. Não é permitido criar ou alterar lançamentos.');
      return;
    }
    if (!formData.operator && !formData.isNoWorkDay) {
      triggerHaptic('warning');
      alert('Por favor, selecione um operador.');
      return;
    }
    if (!formData.machine) {
      triggerHaptic('warning');
      alert('Nenhuma máquina ativa selecionada.');
      return;
    }
    if (!formData.shift) {
      triggerHaptic('warning');
      alert('Por favor, selecione um turno.');
      return;
    }
    
    const isSpecialEntry = formData.isMaintenanceEntry || formData.isNoWorkDay || formData.isStandaloneDowntime;
    const compileEntry = (data: typeof formData) => {
      const isCurrent = data === formData;
      const finalManutencaoMin = isCurrent ? manutencaoMinCalculado : data.manutencaoMin;
      const finalProcessoMin = isCurrent ? processoMinCalculado : data.processoMin;
      const finalOutrosMin = isCurrent ? outrosMinCalculado : data.outrosMin;

      const sanitizeStops = (stops: StopItem[]) => {
        return stops.map(s => {
          const written = (
            s.explicacao ||
            s.justification ||
            s.motivo ||
            s.keyword ||
            (s as any).observacao ||
            (s as any).descricao ||
            ''
          ).trim();
          return {
            ...s,
            motivo: written,
            explicacao: written,
            justification: written,
            keyword: '',
            noGoalAbatement: Boolean(s.noGoalAbatement),
          };
        });
      };

      const finalManutencaoMotivo = isCurrent ? (manutencaoStops.length > 0 ? JSON.stringify(sanitizeStops(manutencaoStops)) : '') : data.manutencaoMotivo;
      const finalProcessoMotivo = isCurrent ? (processoStops.length > 0 ? JSON.stringify(sanitizeStops(processoStops)) : '') : data.processoMotivo;
      const finalOutrosMotivo = isCurrent ? (outrosStops.length > 0 ? JSON.stringify(sanitizeStops(outrosStops)) : '') : data.outrosMotivo;

      const finalEcoBP = isCurrent
        ? (ecoBPItems.length > 0 ? ecoBPTotalCalculado : (Number(data.ecoBP) || 0))
        : (Number(data.ecoBP) || 0);

      const finalEcoBM = Number(data.ecoBM) || 0;

      const finalEcoBPDiscountKg = isCurrent
        ? (ecoBPItems.length > 0 ? ecoBPDiscountTotalCalculado : (Number(data.ecoBPDiscountKg) !== undefined ? Number(data.ecoBPDiscountKg) : (Number(data.ecoBP) || 0)))
        : (Number(data.ecoBPDiscountKg) !== undefined ? Number(data.ecoBPDiscountKg) : (Number(data.ecoBP) || 0));

      const finalEcoBPMotivo = isCurrent && ecoBPItems.length > 0
        ? ecoBPItems.filter(i => (Number(i.weightKg) > 0 || i.motivo)).map(i => `${i.motivo || 'Eco B Produção'}${i.explicacao ? ` (${i.explicacao})` : ''} [${i.weightKg}kg${!i.countForBonusDiscount ? ' - ISENTO BÔNUS' : ''}]`).join(' • ') || data.ecoBPMotivo
        : data.ecoBPMotivo;

      const finalEcoBMMotivo = data.ecoBMMotivo || '';

      const compiledEcoBItems: EcoBItem[] = isCurrent
        ? [
            ...ecoBPItems.filter(i => Number(i.weightKg) > 0 || i.motivo),
            ...(finalEcoBM > 0 || finalEcoBMMotivo ? [{
              id: 'ecobm-fixed',
              type: 'manutencao' as const,
              weightKg: finalEcoBM,
              motivo: finalEcoBMMotivo || 'Manutenção',
              countForBonusDiscount: false
            }] : [])
          ]
        : ((data as any).ecoBItems || []);

      const eremaEvalForSave = isErema
        ? evaluateEremaProductivityAndStops({
            date: data.date,
            eremaDailyGoal: Number(data.eremaDailyGoal) || (getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL),
            kgPerHour: Number(data.kgPerHour) || 0,
            netWeight: Number(data.netWeight) || 0,
            ecoBM: finalEcoBM,
            manutencaoMin: finalManutencaoMin,
            processoMin: finalProcessoMin,
            outrosMin: finalOutrosMin,
            manutencaoMotivo: finalManutencaoMotivo,
            processoMotivo: finalProcessoMotivo,
            outrosMotivo: finalOutrosMotivo,
          })
        : null;

      const rawMaterials = isCurrent ? materials : ((data as any).materials || []);
      const sanitizedMaterials = Array.isArray(rawMaterials)
        ? rawMaterials.map((m: any) => ({
            ...m,
            thickness: normalizeThicknessValue(m?.thickness),
          }))
        : [];
      const resolvedThickness =
        normalizeThicknessValue(data.thickness) ??
        sanitizedMaterials.find((m: any) => m.thickness !== undefined)?.thickness;

      const baseWithStops = {
        ...data,
        thickness: !isErema ? resolvedThickness : undefined,
        kgPerHour: Number(data.kgPerHour) || 0,
        lossTolerancePercent: Number(data.lossTolerancePercent) || 8,
        ecoACountForBonusDiscount: data.ecoACountForBonusDiscount !== undefined ? data.ecoACountForBonusDiscount : true,
        ecoAFullLossNoExemption: Boolean(data.ecoAFullLossNoExemption),
        shift: normalizeExtrusionShift(data.shift),
        ecoBP: finalEcoBP,
        ecoBM: finalEcoBM,
        ecoBPDiscountKg: finalEcoBPDiscountKg,
        ecoBPMotivo: finalEcoBPMotivo,
        ecoBMMotivo: finalEcoBMMotivo,
        ecoBItems: compiledEcoBItems,
        manutencaoMin: finalManutencaoMin,
        processoMin: finalProcessoMin,
        outrosMin: finalOutrosMin,
        manutencaoMotivo: finalManutencaoMotivo,
        processoMotivo: finalProcessoMotivo,
        outrosMotivo: finalOutrosMotivo,
        materials: sanitizedMaterials,
        extruderRecipes: !isErema
          ? sanitizeExtruderRecipesForSave(isCurrent ? extruderRecipes : ((data as any).extruderRecipes || []))
          : undefined,
        eremaDailyGoal: Number(data.eremaDailyGoal) || (getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL),
        eremaNetTargetKg: eremaEvalForSave ? eremaEvalForSave.effectiveGoalKg : undefined,
        eremaDeductedStoppageKg: eremaEvalForSave ? eremaEvalForSave.deductedStoppageKg : undefined,
        eremaMaintenanceStopsMin: eremaEvalForSave ? eremaEvalForSave.deductibleManutMin : undefined,
        eremaTotalStopsMin: eremaEvalForSave ? eremaEvalForSave.totalStopsMin : undefined,
        eremaNetWorkingHours: eremaEvalForSave
          ? Number(eremaEvalForSave.effectiveOperatingHours.toFixed(1))
          : undefined,
        bonusOccurrence: data.hasBonusOccurrence ? {
          enabled: true,
          type: data.bonusOccurrenceType || 'informacao_falsa',
          penaltyRatePercent: Number(data.bonusOccurrenceDiscount) || 0,
          rankingDiscountPercent: data.bonusOccurrenceType === 'parada_limpeza_nao_realizada' ? 50 : undefined,
          reason: data.bonusOccurrenceReason || '',
          description: data.bonusOccurrenceReason || ''
        } : undefined,
      };

      const isStandaloneOrMaintenance = data.isStandaloneDowntime || data.isMaintenanceEntry;

      return data.isNoWorkDay ? {
        ...baseWithStops,
        thickness: undefined,
        grossWeight: 0,
        tara: 0,
        netWeight: 0,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
        ecoA: 0,
        ecoACountForBonusDiscount: true,
        ecoAFullLossNoExemption: false,
        ecoBP: 0,
        ecoBM: 0,
        ecoBPDiscountKg: 0,
        ecoBItems: [],
        borraTotal: 0,
        ecoAMotivo: '',
        ecoBPMotivo: '',
        ecoBMMotivo: '',
        borraTotalMotivo: '',
        recycledUsed: 0,
        recycledBags: 0,
        manutencaoMin: 0,
        processoMin: 0,
        outrosMin: 0,
        isMaintenanceEntry: false,
        isStandaloneDowntime: false,
        extruderRecipes: undefined,
      } : isStandaloneOrMaintenance ? {
        ...baseWithStops,
        thickness: undefined,
        grossWeight: 0,
        tara: 0,
        netWeight: 0,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
        ecoA: 0,
        ecoACountForBonusDiscount: true,
        ecoAFullLossNoExemption: false,
        ecoBP: 0,
        ecoBM: 0,
        ecoBPDiscountKg: 0,
        ecoBItems: [],
        borraTotal: 0,
        ecoAMotivo: '',
        ecoBPMotivo: '',
        ecoBMMotivo: '',
        borraTotalMotivo: '',
        recycledUsed: 0,
        recycledBags: 0,
        manutencaoMin: baseWithStops.manutencaoMin || 0,
        processoMin: baseWithStops.processoMin || 0,
        outrosMin: baseWithStops.outrosMin || 0,
        isMaintenanceEntry: Boolean(data.isMaintenanceEntry || ((baseWithStops.manutencaoMin || 0) > 0 && (baseWithStops.processoMin || 0) === 0)),
        isStandaloneDowntime: true,
        extruderRecipes: undefined,
      } : (isErema ? {
        ...baseWithStops,
        thickness: undefined,
        grossWeight: 0,
        tara: 0,
        ecoA: 0,
        ecoACountForBonusDiscount: true,
        ecoAFullLossNoExemption: false,
        ecoBP: 0,
        ecoBM: 0,
        ecoBPDiscountKg: 0,
        ecoBItems: [],
        borraTotal: 0,
        ecoAMotivo: '',
        ecoBPMotivo: '',
        ecoBMMotivo: '',
        borraTotalMotivo: '',
        recycledUsed: 0,
        recycledBags: 0,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
        extruderRecipes: undefined,
      } : baseWithStops);
    };

    if (pendingEntries.length > 0) {
      pendingEntries.forEach((entry, idx) => {
        const targetData = idx === currentIndex ? formData : entry;
        const compiled = compileEntry(targetData);
        onSave(compiled);
      });
    } else {
      const compiled = compileEntry(formData);
      onSave(initialData ? { ...compiled, id: initialData.id } : compiled);
    }
    clearLaunchDraft(formData.machine);
    setHasRestoredDraft(false);
    triggerHaptic('success');
    onClose();
  };

  const handleClearDraft = () => {
    if (window.confirm('Deseja limpar todos os campos preenchidos e reiniciar este lançamento?')) {
      clearLaunchDraft(formData.machine);
      setHasRestoredDraft(false);
      const initialOperator = presetOperator || '';
      const initialShift = normalizeExtrusionShift(presetShift);
      const initialMachine = presetMachine || (activeMachines.length > 0 ? activeMachines[0] : '');
      const initialDate = presetDate || getDefaultDateForMonth(dashboardMonth);

      setMaterials([{
        id: `mat-init-${Date.now()}`,
        materialType: 'LC3',
        thickness: undefined,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
      }]);
      setManutencaoStops([]);
      setProcessoStops([]);
      setOutrosStops([]);
      setExtruderRecipes([createEmptyExtruderRecipe(1)]);
      setFormData({
        date: initialDate,
        operator: initialOperator,
        machine: initialMachine,
        shift: initialShift,
        grossWeight: 0,
        tara: 0,
        netWeight: 0,
        volumes: 0,
        tubetes: 0,
        tubetesEcoB: 0,
        ecoA: 0,
        ecoBP: 0,
        ecoBM: 0,
        borraTotal: 0,
        ecoAMotivo: '',
        ecoACountForBonusDiscount: true,
        ecoAFullLossNoExemption: false,
        ecoBPMotivo: '',
        ecoBMMotivo: '',
        borraTotalMotivo: '',
        manutencaoMin: 0,
        manutencaoMotivo: '',
        processoMin: 0,
        processoMotivo: '',
        outrosMin: 0,
        outrosMotivo: '',
        isMaintenanceEntry: false,
        isStandaloneDowntime: false,
        downtimeCategory: 'manutencao',
        isNoWorkDay: false,
        noWorkReason: '',
        eremaWeight1: 0,
        eremaWeight2: 0,
        eremaWeight3: 0,
        eremaWeight4: 0,
        eremaDailyGoal: getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL,
        recycledUsed: 0,
        recycledBags: 0,
        materialType: 'LC3',
        thickness: undefined,
        kgPerHour: (initialMachine?.toLowerCase().includes('cast 2') ? 850 : initialMachine?.toLowerCase().includes('cast 1') ? 1000 : 0),
        lossTolerancePercent: 8,
        hasPenalty: false,
        infractionType: '',
        penaltyType: 'deduction_kg',
        deductionValue: 500,
        penaltyReason: '',
        hasBonusOccurrence: false,
        bonusOccurrenceType: 'informacao_falsa',
        bonusOccurrenceDiscount: 100,
        bonusOccurrenceReason: '',
      });
      triggerHaptic('light');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    let val: any;
    
    if (name === 'recycledBags') {
      const bagsVal = parseFloat(value) || 0;
      setFormData(prev => {
        const next = {
          ...prev,
          recycledBags: bagsVal,
          recycledUsed: Number((bagsVal * 1100).toFixed(0))
        };
        if (pendingEntries.length > 0) {
          const newPending = [...pendingEntries];
          newPending[currentIndex] = next;
          setPendingEntries(newPending);
        }
        return next;
      });
      return;
    }

    if (name === 'recycledUsed') {
      const weightVal = parseFloat(value) || 0;
      setFormData(prev => {
        const next = {
          ...prev,
          recycledUsed: weightVal,
          recycledBags: Number((weightVal / 1100).toFixed(2))
        };
        if (pendingEntries.length > 0) {
          const newPending = [...pendingEntries];
          newPending[currentIndex] = next;
          setPendingEntries(newPending);
        }
        return next;
      });
      return;
    }

    if (name === 'volumes') {
      const volVal = parseFloat(value) || 0;
      setFormData(prev => {
        const next = {
          ...prev,
          volumes: volVal,
          tubetes: volVal * 16
        };
        if (pendingEntries.length > 0) {
          const newPending = [...pendingEntries];
          newPending[currentIndex] = next;
          setPendingEntries(newPending);
        }
        return next;
      });
      return;
    }

    if (name === 'date') {
      const newDate = value;
      setFormData(prev => {
        const next = {
          ...prev,
          date: newDate
        };
        if (pendingEntries.length > 0) {
          const newPending = [...pendingEntries];
          newPending[currentIndex] = next;
          setPendingEntries(newPending);
        }
        return next;
      });
      return;
    }

    if (name === 'machine') {
      const newMachine = value;
      const newCanonical = getCanonicalExtrusionMachine(newMachine);
      const isNewErema = newCanonical === 'erema';

      setFormData(prev => {
        const prevCanonical = getCanonicalExtrusionMachine(prev.machine);
        const isPrevErema = prevCanonical === 'erema';

        let opStillValid = false;
        // Se ambos são Cast (Cast 1 <-> Cast 2), os operadores revezam e continuam válidos
        if (!isNewErema && !isPrevErema && prev.operator) {
          opStillValid = true;
        } else if (isNewErema && isPrevErema && prev.operator) {
          opStillValid = true;
        } else if (prev.operator) {
          // Se alternou entre Erema e Cast, valida se o operador pertence à nova lista
          opStillValid = employees?.some(emp => {
            if (isEmployeeSilenced(emp, collaborators)) return false;
            if (isOperatorOnVacation(emp, prev.date, vacations, personnelLogs)) return false;
            const roleNorm = (emp.role || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "").trim();
            if (!roleNorm.includes('operador') || roleNorm.includes('auxiliar')) return false;
            if (emp.name?.trim().toLowerCase() !== prev.operator?.trim().toLowerCase()) return false;
            const empCanonical = getCanonicalExtrusionMachine(emp.machine);
            return isNewErema ? (empCanonical === 'erema') : (empCanonical === 'cast 1' || empCanonical === 'cast 2');
          }) || false;
        }

        const isCast1 = newMachine.toLowerCase().includes('cast 1') || newMachine.toLowerCase() === 'k1';
        const isCast2 = newMachine.toLowerCase().includes('cast 2') || newMachine.toLowerCase() === 'k2';
        let updatedKgPerHour = prev.kgPerHour;
        if (isCast1 && (!prev.kgPerHour || prev.kgPerHour === 850)) {
          updatedKgPerHour = 1000;
        } else if (isCast2 && (!prev.kgPerHour || prev.kgPerHour === 1000)) {
          updatedKgPerHour = 850;
        }

        const next = {
          ...prev,
          machine: newMachine,
          kgPerHour: updatedKgPerHour,
          operator: opStillValid ? prev.operator : '',
          ...(isNewErema ? {
            ecoA: 0,
            ecoBP: 0,
            ecoBM: 0,
            borraTotal: 0,
            ecoAMotivo: '',
            ecoBPMotivo: '',
            ecoBMMotivo: '',
            borraTotalMotivo: '',
          } : {})
        };
        if (pendingEntries.length > 0) {
          const newPending = [...pendingEntries];
          newPending[currentIndex] = next;
          setPendingEntries(newPending);
        }
        return next;
      });
      return;
    }

    if (name === 'operator') {
      const selectedOpName = value;
      const opRecord = (employees || []).find(emp => (emp.name || '').trim().toLowerCase() === selectedOpName.trim().toLowerCase()) ||
        filteredOperators.find(o => o.name.trim().toLowerCase() === selectedOpName.trim().toLowerCase());

      const autoShift = opRecord?.shift ? normalizeExtrusionShift(opRecord.shift) : '';

      setFormData(prev => {
        const next = {
          ...prev,
          operator: selectedOpName,
          ...(autoShift ? { shift: autoShift } : {})
        };
        if (pendingEntries.length > 0) {
          const newPending = [...pendingEntries];
          newPending[currentIndex] = next;
          setPendingEntries(newPending);
        }
        return next;
      });
      return;
    }

    if (type === 'checkbox') {
      val = (e.target as HTMLInputElement).checked;
      
      if (name === 'isNoWorkDay' && val) {
        setFormData(prev => ({ ...prev, [name]: val, isMaintenanceEntry: false }));
        return;
      }
      if (name === 'isMaintenanceEntry' && val) {
        setFormData(prev => ({
          ...prev,
          isMaintenanceEntry: true,
          isNoWorkDay: false,
          downtimeCategory: 'manutencao'
        }));
        setSelectedStopCategory('manutencao');
        setManutencaoStops(prev => {
          if (prev.length > 0) return prev;
          return [{
            id: `stop-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            de: '',
            ate: '',
            motivo: '',
            explicacao: '',
            justification: '',
            isAvulso: false,
            durationMinutes: 0
          }];
        });
        return;
      }
    } else {
      val = type === 'number' ? parseFloat(value) || 0 : value;
    }
    
    setFormData(prev => {
      const next = { ...prev, [name]: val };
      if (pendingEntries.length > 0) {
        const newPending = [...pendingEntries];
        newPending[currentIndex] = next;
        setPendingEntries(newPending);
      }
      return next;
    });
  };

  const handleMotivoChange = (fieldName: 'ecoBPMotivo' | 'ecoBMMotivo', newValue: string) => {
    setFormData(prev => {
      const next = {
        ...prev,
        [fieldName]: newValue
      };
      if (pendingEntries.length > 0) {
        const newPending = [...pendingEntries];
        newPending[currentIndex] = next;
        setPendingEntries(newPending);
      }
      return next;
    });
  };

  const handleScanAI = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsScanning(true);
    try {
      const newEntries: any[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        const extracted = await extractProductionData(base64);
        
        const entryData = {
          date: extracted.date || getYesterdayStr(),
          operator: extracted.operator || '',
          machine: extracted.machine ? (activeMachines.find(m => m.toLowerCase().includes(extracted.machine!.toLowerCase())) || extracted.machine) : (activeMachines.length > 0 ? activeMachines[0] : ''),
          shift: extracted.shift || (availableShifts.length > 0 ? availableShifts[0].name : ''),
          grossWeight: extracted.grossWeight ?? 0,
          tara: extracted.tara ?? 0,
          netWeight: extracted.netWeight ?? 0,
          volumes: extracted.volumes ?? 0,
          tubetes: extracted.tubetes ?? 0,
          ecoA: extracted.ecoA ?? 0,
          ecoBP: extracted.ecoBP ?? 0,
          ecoBM: extracted.ecoBM ?? 0,
          borraTotal: extracted.borraTotal ?? 0,
          manutencaoMin: extracted.manutencaoMin ?? 0,
          manutencaoMotivo: extracted.manutencaoMotivo || '',
          processoMin: extracted.processoMin ?? 0,
          processoMotivo: extracted.processoMotivo || '',
          outrosMin: extracted.outrosMin ?? 0,
          outrosMotivo: extracted.outrosMotivo || '',
          isMaintenanceEntry: false,
          isNoWorkDay: false,
          noWorkReason: '',
          eremaWeight1: 0,
          eremaWeight2: 0,
          eremaWeight3: 0,
          eremaWeight4: 0,
        };
        newEntries.push(entryData);
      }

      if (newEntries.length > 0) {
        setPendingEntries(newEntries);
        setCurrentIndex(0);
        setFormData(newEntries[0]);
      }
    } catch (error) {
      console.error("Erro ao escanear com IA:", error);
      alert("Falha ao extrair dados da imagem. Verifique a nitidez da foto e tente novamente.");
    } finally {
      setIsScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      const nextIndex = currentIndex - 1;
      setCurrentIndex(nextIndex);
      setFormData(pendingEntries[nextIndex]);
    }
  };

  const handleNext = () => {
    if (currentIndex < pendingEntries.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      setFormData(pendingEntries[nextIndex]);
    }
  };

  const handleRemoveEntry = () => {
    if (pendingEntries.length <= 1) {
      setPendingEntries([]);
      return;
    }
    const newPending = pendingEntries.filter((_, i) => i !== currentIndex);
    const nextIndex = Math.min(currentIndex, newPending.length - 1);
    setPendingEntries(newPending);
    setCurrentIndex(nextIndex);
    setFormData(newPending[nextIndex]);
  };

  const totalParadas = manutencaoMinCalculado + processoMinCalculado + outrosMinCalculado;
  const isHiddenProduction = formData.isMaintenanceEntry || formData.isNoWorkDay || formData.isStandaloneDowntime;

  const activeStoppageCategory = formData.downtimeCategory || 'manutencao';
  const targetStops = activeStoppageCategory === 'manutencao' 
    ? manutencaoStops 
    : activeStoppageCategory === 'processo' 
    ? processoStops 
    : outrosStops;
  const setTargetStops = activeStoppageCategory === 'manutencao'
    ? setManutencaoStops
    : activeStoppageCategory === 'processo'
    ? setProcessoStops
    : setOutrosStops;

  const firstAvulsoStop = targetStops.find(s => s.isAvulso) || targetStops[0];
  const activeStoppageMinutes = firstAvulsoStop 
    ? (Number(firstAvulsoStop.durationMinutes) || 0) 
    : (activeStoppageCategory === 'manutencao' ? manutencaoMinCalculado : activeStoppageCategory === 'processo' ? processoMinCalculado : outrosMinCalculado);
  const activeStoppageReason = firstAvulsoStop 
    ? (firstAvulsoStop.explicacao || firstAvulsoStop.justification || firstAvulsoStop.motivo || '') 
    : '';

  const handleStandaloneMinutesChange = (newMinutes: number) => {
    const mins = Math.max(0, newMinutes);
    setTargetStops(prev => {
      if (prev.length === 0) {
        return [{
          id: `stop-avulso-${Date.now()}`,
          de: '',
          ate: '',
          motivo: activeStoppageReason || '',
          explicacao: activeStoppageReason || '',
          justification: activeStoppageReason || '',
          isAvulso: true,
          durationMinutes: mins,
        }];
      }
      return prev.map((item, idx) => idx === 0 ? {
        ...item,
        isAvulso: true,
        durationMinutes: mins,
      } : item);
    });
  };

  const handleStandaloneReasonChange = (newReason: string) => {
    setTargetStops(prev => {
      if (prev.length === 0) {
        return [{
          id: `stop-avulso-${Date.now()}`,
          de: '',
          ate: '',
          motivo: newReason,
          explicacao: newReason,
          justification: newReason,
          isAvulso: true,
          durationMinutes: activeStoppageMinutes || 0,
        }];
      }
      return prev.map((item, idx) => idx === 0 ? {
        ...item,
        motivo: newReason,
        explicacao: newReason,
        justification: newReason,
      } : item);
    });
  };

  const handleStandaloneAddMinutes = (increment: number) => {
    const cur = activeStoppageMinutes || 0;
    handleStandaloneMinutesChange(cur + increment);
  };

  const handleSelectStandaloneCategory = (cat: 'manutencao' | 'processo' | 'outros') => {
    setFormData(prev => ({ ...prev, downtimeCategory: cat }));
    setSelectedStopCategory(cat);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col w-full h-[100dvh] overflow-hidden animate-in fade-in duration-200">
      <div className="bg-slate-50 w-full h-full flex flex-col overflow-hidden relative max-w-[1850px] mx-auto">
        {/* Header Bar */}
        <div className="bg-[#1e293b] text-white px-3 md:px-5 py-2 flex items-center justify-between shrink-0 shadow-md z-20 border-b border-slate-700">
          <div className="flex items-center gap-2 min-w-0">
            {isExternalOperatorMode ? (
              <div className="flex items-center gap-1.5 sm:gap-2">
                {onBackToMachineSelect && (
                  <button 
                    type="button" 
                    onClick={onBackToMachineSelect} 
                    className="flex items-center gap-1 bg-blue-800/80 hover:bg-blue-700 text-white px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all border border-blue-500/50 cursor-pointer shrink-0 shadow-sm"
                    title="Voltar para seleção de máquina"
                  >
                    <ArrowLeft size={15} />
                    <span className="uppercase text-[9px] sm:text-[10px]">Trocar Máquina</span>
                  </button>
                )}
                {onOperatorLogout && (
                  <button 
                    type="button" 
                    onClick={onOperatorLogout} 
                    className="flex items-center gap-1 bg-red-950/60 hover:bg-red-900/80 text-red-200 hover:text-white px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition-all border border-red-700/50 cursor-pointer shrink-0"
                    title="Sair / Trocar Operador"
                  >
                    <span className="uppercase text-[9px] sm:text-[10px]">Sair</span>
                  </button>
                )}
                <div className="flex items-center gap-1.5 bg-blue-950/60 border border-blue-500/40 px-2 py-1 rounded-lg max-w-[200px] sm:max-w-none truncate">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="text-[10px] sm:text-xs font-bold text-slate-200 truncate">
                    Operador: <strong className="text-white">{presetOperator || formData.operator || 'Identificado'}</strong>
                    {operatorRegistration && <span className="text-blue-300 ml-1 hidden sm:inline">({operatorRegistration})</span>}
                  </span>
                  {presetShift && (
                    <span className="hidden md:inline-block text-[9px] bg-blue-500/30 text-blue-200 font-bold px-1.5 py-0.5 rounded">
                      {presetShift}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <button 
                type="button" 
                onClick={() => {
                  clearLaunchDraft(formData.machine);
                  onClose();
                }} 
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white px-2.5 py-1 rounded-lg text-xs font-bold transition-all border border-slate-600/50 cursor-pointer shrink-0"
                title="Voltar"
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline uppercase text-[10px]">Voltar</span>
              </button>
            )}
            <div className="h-5 w-px bg-slate-700 mx-0.5 hidden sm:block"></div>
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              {initialData ? <Edit2 size={16} className="text-blue-400 shrink-0" /> : <Save size={16} className="text-blue-400 shrink-0" />}
              <h2 className="text-xs sm:text-sm md:text-base font-black tracking-tight uppercase text-white truncate">
                {initialData ? 'Editar Lançamento' : 'Novo Lançamento'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex bg-blue-600 rounded-lg overflow-hidden shadow-sm shadow-blue-500/20 border border-blue-400/30">
              <button 
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isScanning}
                className="flex items-center gap-1 hover:bg-blue-700 disabled:bg-blue-400 text-white px-2.5 py-1 text-[9px] font-black uppercase border-r border-blue-500/50 transition-all cursor-pointer"
                title="Carregar Imagem"
              >
                {isScanning ? <Loader2 size={12} className="animate-spin" /> : <Package size={12} />}
                <span>{isScanning ? 'Lendo...' : 'IA Imagem'}</span>
              </button>
              <button 
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isScanning}
                className="flex items-center gap-1 hover:bg-blue-700 disabled:bg-blue-400 text-white px-2.5 py-1 text-[9px] font-black uppercase transition-all cursor-pointer"
                title="Usar Câmera"
              >
                {isScanning ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
                <span>{isScanning ? 'Lendo...' : 'IA Câmera'}</span>
              </button>
            </div>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleScanAI} 
              accept="image/*" 
              multiple
              className="hidden" 
            />
            <input 
              type="file" 
              ref={cameraInputRef} 
              onChange={handleScanAI} 
              accept="image/*" 
              capture="environment"
              className="hidden" 
            />
            {!isExternalOperatorMode ? (
              <button
                type="button"
                onClick={() => {
                  clearLaunchDraft(formData.machine);
                  onClose();
                }}
                className="hover:bg-slate-700 p-1 text-slate-300 hover:text-white rounded-lg transition-colors cursor-pointer"
                title="Fechar"
              >
                <X size={18} />
              </button>
            ) : (
              onOperatorLogout && (
                <button 
                  type="button" 
                  onClick={onOperatorLogout} 
                  className="hover:bg-red-800/60 p-1 text-red-300 hover:text-white rounded-lg transition-colors cursor-pointer" 
                  title="Sair do Lançamento"
                >
                  <X size={18} />
                </button>
              )
            )}
          </div>
        </div>

        {/* Form Container */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden relative w-full">
          {isReadOnly && (
            <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-950 px-3 md:px-5 py-2 text-xs font-black flex items-center justify-between shrink-0 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                <span>MODO DE LEITURA ATIVO: Você possui acesso exclusivo para consulta. Não é permitido criar, editar ou excluir lançamentos.</span>
              </div>
              <span className="text-[10px] bg-amber-600 text-white px-2 py-0.5 rounded-full uppercase font-bold">Bloqueado</span>
            </div>
          )}

          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-2 md:p-3 custom-scrollbar relative space-y-2.5">


          {pendingEntries.length > 1 && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl px-3 py-1.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <button type="button" onClick={handlePrev} disabled={currentIndex === 0} className="p-1 bg-white rounded-lg border border-blue-200 text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-blue-50 transition-all">
                  <Clock size={14} className="rotate-180" />
                </button>
                <div className="text-center flex items-center gap-2">
                  <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest">Documento</p>
                  <p className="text-xs font-black text-blue-700">{currentIndex + 1} de {pendingEntries.length}</p>
                </div>
                <button type="button" onClick={handleNext} disabled={currentIndex === pendingEntries.length - 1} className="p-1 bg-white rounded-lg border border-blue-200 text-blue-600 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-blue-50 transition-all">
                  <Clock size={14} />
                </button>
              </div>
              <button type="button" onClick={handleRemoveEntry} className="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all" title="Remover este documento">
                <Trash2 size={16} />
              </button>
            </div>
          )}

          {isScanning && (
            <div className="absolute inset-0 z-50 bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center animate-in fade-in duration-300">
              <div className="relative">
                <div className="w-20 h-20 border-4 border-blue-100 border-t-blue-500 rounded-full animate-spin" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-12 h-12 bg-blue-500 rounded-full flex items-center justify-center animate-pulse">
                    <Camera className="text-white" size={24} />
                  </div>
                </div>
              </div>
              <div className="mt-4 text-center">
                <h3 className="text-base font-black text-slate-800 uppercase tracking-tighter">Processando Documento</h3>
                <p className="text-xs font-bold text-blue-600 animate-bounce mt-1">A IA está extraindo as informações...</p>
              </div>
            </div>
          )}

          {/* Header Controls Bar */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2 shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              {/* Toggles */}
              <div className="md:col-span-3 grid grid-cols-2 gap-1.5">
                {/* Manutenção */}
                <div className={`px-2 py-1 rounded-lg flex items-center justify-between transition-colors border ${formData.isMaintenanceEntry ? 'bg-orange-50 border-orange-200' : 'bg-white border-slate-200'}`}>
                  <div className="flex items-center gap-1 min-w-0">
                    <Wrench size={12} className={formData.isMaintenanceEntry ? 'text-orange-600 shrink-0' : 'text-slate-400 shrink-0'} />
                    <span className="text-[9px] font-black text-slate-800 uppercase truncate">Manutenção</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input type="checkbox" name="isMaintenanceEntry" checked={formData.isMaintenanceEntry} onChange={handleChange} className="sr-only peer" />
                    <div className="w-6 h-3 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-2.5 after:w-2.5 after:transition-all peer-checked:bg-orange-600"></div>
                  </label>
                </div>

                {/* Parado / Sem Expediente */}
                <div className={`px-2 py-1 rounded-lg flex items-center justify-between transition-colors border ${formData.isNoWorkDay ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
                  <div className="flex items-center gap-1 min-w-0">
                    <CalendarX size={12} className={formData.isNoWorkDay ? 'text-red-600 shrink-0' : 'text-slate-400 shrink-0'} />
                    <span className="text-[9px] font-black text-slate-800 uppercase truncate">Parado</span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input type="checkbox" name="isNoWorkDay" checked={formData.isNoWorkDay} onChange={handleChange} className="sr-only peer" />
                    <div className="w-6 h-3 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:rounded-full after:h-2.5 after:w-2.5 after:transition-all peer-checked:bg-red-600"></div>
                  </label>
                </div>
              </div>

              {/* Data, Máquina, Operador, Turno */}
              <div className="md:col-span-9 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block">Data</label>
                  <input type="date" name="date" value={formData.date} onChange={handleChange} className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-blue-500/20 h-7" />
                </div>

                <div>
                  <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block">Máquina</label>
                  <select 
                    name="machine" 
                    value={formData.machine} 
                    onChange={handleChange} 
                    disabled={isExternalOperatorMode}
                    className={`w-full ${isExternalOperatorMode ? 'bg-slate-100 text-slate-900 font-black cursor-not-allowed border-blue-400' : 'bg-white'} border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-blue-500/20 h-7 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20fill%3D%22none%22%20viewBox%3D%220%200%2020%2020%22%3E%3Cpath%20stroke%3D%22%236b7280%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%20d%3D%22m6%208%204%204%204-4%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.8rem_0.8rem] bg-right-[0.3rem]_center bg-no-repeat`}
                  >
                    <option value="" disabled>Selecionar Máquina</option>
                    {Array.from(new Set([
                      ...((activeMachines && activeMachines.length > 0) ? activeMachines : ['Cast 1', 'Cast 2', 'Erema']),
                      'Cast 1', 'Cast 2', 'Erema',
                      ...(formData.machine ? [formData.machine] : []),
                      ...(initialData?.machine ? [initialData.machine] : [])
                    ].filter(Boolean))).map(mach => (
                      <option key={mach} value={mach}>{mach}</option>
                    ))}
                  </select>
                </div>

                {!formData.isNoWorkDay ? (
                  <div>
                    <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block">Operador</label>
                    <select 
                      name="operator" 
                      value={formData.operator} 
                      onChange={handleChange} 
                      disabled={isExternalOperatorMode}
                      className={`w-full ${isExternalOperatorMode ? 'bg-slate-100 text-slate-900 font-black cursor-not-allowed border-blue-400' : 'bg-white'} border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-blue-500/20 h-7 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20fill%3D%22none%22%20viewBox%3D%220%200%2020%2020%22%3E%3Cpath%20stroke%3D%22%236b7280%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%20d%3D%22m6%208%204%204%204-4%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.8rem_0.8rem] bg-right-[0.3rem]_center bg-no-repeat`}
                    >
                      <option value="">
                        {filteredOperators.length === 0 
                          ? (formData.machine ? `Nenhum operador na ${formData.machine}` : 'Nenhum operador encontrado') 
                          : 'Selecionar Operador...'}
                      </option>
                      {filteredOperators.map(emp => {
                        const shiftLabel = normalizeExtrusionShift(emp.shift);
                        return (
                          <option key={emp.id} value={emp.name}>
                            {emp.name} ({shiftLabel})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                ) : (
                  <div className="hidden sm:block" />
                )}

                <div>
                  <label className="text-[8px] font-black text-slate-500 uppercase tracking-widest block">Turno</label>
                  <select 
                    name="shift" 
                    value={formData.shift} 
                    onChange={handleChange} 
                    disabled={isExternalOperatorMode}
                    className={`w-full ${isExternalOperatorMode ? 'bg-slate-100 text-slate-900 font-black cursor-not-allowed border-blue-400' : 'bg-white'} border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-blue-500/20 h-7 appearance-none bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20fill%3D%22none%22%20viewBox%3D%220%200%2020%2020%22%3E%3Cpath%20stroke%3D%22%236b7280%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20stroke-width%3D%221.5%22%20d%3D%22m6%208%204%204%204-4%22%2F%3E%3C%2Fsvg%3E')] bg-[length:0.8rem_0.8rem] bg-right-[0.3rem]_center bg-no-repeat`}
                  >
                    <option value="" disabled>Selecionar Turno</option>
                    <option value="Diurno">Diurno</option>
                    <option value="Noturno">Noturno</option>
                    {formData.shift && formData.shift !== 'Diurno' && formData.shift !== 'Noturno' && (
                      <option value={formData.shift}>{formData.shift}</option>
                    )}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Slot Horizontal de Ponta a Ponta: Velocidade (kg/h) & Tolerância de Perdas (%) */}
          {Boolean(
            !formData.isNoWorkDay &&
            !formData.isStandaloneDowntime &&
            (formData.machine?.toLowerCase().includes('cast') || 
             formData.machine?.toLowerCase().includes('k1') || 
             formData.machine?.toLowerCase().includes('k2') ||
             !isErema)
          ) && (() => {
            // Regra de Paradas e Tempo Efetivo de Produção:
            // 1) TODAS as paradas não-limpeza (Manutenção, Queda de Energia, Aquecimento de Água, Raio, Processo, Outros):
            //    Abatem 100% dos minutos da jornada de 12h, reduzindo a meta proporcionalmente ao tempo parado.
            // 2) Paradas de Limpeza de Matriz/Máquina:
            //    - Até 30 min por parada individual: abate normalmente do tempo de produção.
            //    - Passou de 30 min na limpeza: o excedente NÃO abate da meta e gera DESCONTO NO BÔNUS.
            const allEnteredStops: ParsedStop[] = [...processoStops, ...outrosStops, ...manutencaoStops].map((s, idx) => {
              const manual = Number(s.durationMinutes);
              let dur = 0;
              if (s.isAvulso || (!s.de && !s.ate)) {
                dur = isNaN(manual) ? 0 : manual;
              } else {
                const diff = getDiffMinutes(s.de, s.ate);
                dur = diff > 0 ? diff : (isNaN(manual) ? 0 : manual);
              }
              const written = (s.explicacao || s.justification || s.motivo || '').trim();
              const combined = [
                s.explicacao,
                s.justification,
                s.motivo,
                s.keyword,
                (s as any).observacao,
                (s as any).observacoes,
                (s as any).descricao,
                (s as any).defect,
                (s as any).component,
                (s as any).category,
              ]
                .filter((v) => typeof v === 'string' && v.trim().length > 0)
                .join(' ')
                .trim();
              return {
                id: s.id || `stop-${idx}`,
                motivo: written || combined || '',
                rawCombinedText: combined || written || '',
                durationMinutes: dur,
                de: s.de,
                ate: s.ate,
                isAvulso: s.isAvulso,
                noGoalAbatement: Boolean(s.noGoalAbatement),
              };
            });

            const abatement = evaluateExtrusionStoppageAbatement(allEnteredStops, 12);
            const cleaningStopsList = abatement.cleaningEval.cleaningStops;
            const cleaningStopsOver30 = abatement.cleaningEval.cleaningStopsOver30;
            const hasCleaningOver30 = abatement.cleaningEval.hasCleaningOver30;
            const maxCleaningRecorded = abatement.cleaningEval.maxCleaningRecorded;
            const allowedCleaningMinutes = abatement.allowedCleaningMinutes;
            const nonCleaningMinutes = abatement.nonCleaningMinutes;
            const excessCleaningMinutes = abatement.excessCleaningMinutes;

            // Total de minutos abatidos (todas as paradas não-limpeza + até 30m por limpeza)
            const totalAbatedStopsMin = abatement.totalAbatedMinutes;
            const effectiveOperatingHours = abatement.effectiveOperatingHours;

            const kgH = Number(formData.kgPerHour) || 0;
            // Teórico nominal de 12h e Teórico efetivo abatido das paradas justificadas
            const theoretical12h = kgH * 12;
            const effectiveTheoreticalKg = kgH * effectiveOperatingHours;

            const tolerancePct = Number(formData.lossTolerancePercent) > 0 ? Number(formData.lossTolerancePercent) : 8;
            const maxAllowedLossKg = effectiveTheoreticalKg * (tolerancePct / 100);
            const ecoBMKg = Math.max(0, Number(formData.ecoBM) || 0);
            const targetNetKg = Math.max(0, effectiveTheoreticalKg - maxAllowedLossKg - ecoBMKg);

            const netKg = Number(formData.netWeight) || 0;
            
            // Regra 1: ECO A (Sede) é avaliado INDIVIDUALMENTE via evaluateEcoAForBonus:
            // - Se marcado como Isento (ecoACountForBonusDiscount === false): 100% ISENTO (0 kg).
            // - Se marcado como Produção Reprovada / Virou Eco A (ecoAFullLossNoExemption === true): 100% entra como perda sem isenção de 8%.
            // - Se Bruto e Líquido estiverem zerados (toda produção virou Eco A): usa 100% como percentual real (nunca 0% isento).
            const ecoAEval = evaluateEcoAForBonus({
              date: formData.date,
              ecoA: formData.ecoA,
              grossWeight: formData.grossWeight,
              netWeight: formData.netWeight,
              tara: formData.tara,
              lossTolerancePercent: tolerancePct,
              ecoACountForBonusDiscount: formData.ecoACountForBonusDiscount,
              ecoAFullLossNoExemption: formData.ecoAFullLossNoExemption,
            });
            const rawEcoA = ecoAEval.rawEcoAKg;
            const ecoACountsForDiscount = ecoAEval.ecoACountsForDiscount;
            const ecoAPct = ecoAEval.ecoAPct;
            const isEcoAExempt = ecoAEval.isEcoAExempt;
            const evaluatedEcoA = ecoAEval.evaluatedEcoAKg;

            // Regra 2: ECO B (Produção) é avaliado INDIVIDUALMENTE:
            // Apenas ECOBP marcado para desconto no bônus é contabilizado!
            // ECOBM (Manutenção) é SEMPRE 100% ISENTO do refugo e abate 100% da Meta Líquida Mínima!
            const discountableEcoBP = ecoBPDiscountTotalCalculado;
            const borraKg = Number(formData.borraTotal) || 0;
            
            // Total de refugo computável para a meta do operador:
            const realLossesKg = evaluatedEcoA + discountableEcoBP + borraKg;
            
            // Percentual de refugo de produção avaliado do operador
            const totalProcessed = netKg + realLossesKg;
            const realLossPct = totalProcessed > 0 ? (realLossesKg / totalProcessed) * 100 : (effectiveTheoreticalKg > 0 ? (realLossesKg / effectiveTheoreticalKg) * 100 : 0);

            const lossExcessKg = Math.max(0, realLossesKg - maxAllowedLossKg);
            const isLossWithinTolerance = realLossesKg <= maxAllowedLossKg;
            const isNetGoalMet = effectiveTheoreticalKg > 0 && netKg >= targetNetKg;
            const netAttainmentPct = targetNetKg > 0 ? (netKg / targetNetKg) * 100 : 0;

            return (
              <div className="bg-slate-50 border border-amber-300/80 rounded-xl p-2 shrink-0 shadow-xs">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  
                  {/* Bloco 1: Identificador (2 colunas) */}
                  <div className="md:col-span-2 flex items-center gap-2 border-b md:border-b-0 md:border-r border-slate-200 pr-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs">
                      ⚡
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase text-amber-950 tracking-tight truncate">
                        {formData.machine || 'Extrusão'} (12h)
                      </div>
                      <div className="text-[8px] font-bold text-slate-500 truncate">
                        Meta & Tolerância
                      </div>
                    </div>
                  </div>

                  {/* Bloco 2: Velocidade Nominal kg/h (3 colunas) */}
                  <div className="md:col-span-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[8px] font-black text-slate-600 uppercase tracking-wider">
                        1. Velocidade (kg/h)
                      </label>
                      <span className="text-[8px] font-bold text-slate-400">
                        Teórico: <strong className="text-slate-800">{theoretical12h > 0 ? formatWeight(theoretical12h) : '—'}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          name="kgPerHour"
                          value={formData.kgPerHour || ''}
                          onChange={handleChange}
                          placeholder={formData.machine?.toLowerCase().includes('cast 2') ? '850' : '1000'}
                          className="w-full bg-white border border-slate-200 focus:border-amber-500 rounded-lg px-2 py-1 text-xs font-black text-slate-900 outline-none pr-9 h-7"
                        />
                        <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[8px] font-black text-slate-400 uppercase pointer-events-none">
                          kg/h
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {[1000, 950, 900, 850, 800].map(val => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setFormData(p => ({ ...p, kgPerHour: val }))}
                            className={`px-1 py-0.5 rounded text-[7.5px] font-black uppercase border transition-all cursor-pointer ${
                              formData.kgPerHour === val 
                                ? 'bg-amber-500 text-white border-amber-600 shadow-2xs' 
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bloco 3: Tolerância de Perdas % (3 colunas) */}
                  <div className="md:col-span-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[8px] font-black text-slate-600 uppercase tracking-wider">
                        2. Tolerância Perdas (%)
                      </label>
                      <span className="text-[8px] font-bold text-slate-400">
                        Teto: <strong className="text-slate-800">{theoretical12h > 0 ? formatWeight(maxAllowedLossKg) : '—'}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="relative flex-1">
                        <input
                          type="number"
                          step="0.1"
                          name="lossTolerancePercent"
                          value={formData.lossTolerancePercent || ''}
                          onChange={handleChange}
                          placeholder="8.0"
                          className="w-full bg-white border border-slate-200 focus:border-amber-500 rounded-lg px-2 py-1 text-xs font-black text-slate-900 outline-none pr-6 h-7"
                        />
                        <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[8px] font-black text-slate-400 uppercase pointer-events-none">
                          %
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        {[2.5, 3.0, 3.5, 4.0, 8.0].map(val => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setFormData(p => ({ ...p, lossTolerancePercent: val }))}
                            className={`px-1 py-0.5 rounded text-[7.5px] font-black uppercase border transition-all cursor-pointer ${
                              Number(formData.lossTolerancePercent) === val 
                                ? 'bg-amber-500 text-white border-amber-600 shadow-2xs' 
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {val.toFixed(1)}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Bloco 4: Indicadores em Tempo Real de Meta e Refugo (4 colunas) */}
                  <div className="md:col-span-4 bg-white border border-slate-200 rounded-lg px-2.5 py-1 space-y-0.5 text-[8.5px]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className="text-slate-500 font-bold uppercase">Meta Líq. Mínima ({100 - tolerancePct}%):</span>
                        {totalAbatedStopsMin > 0 && (
                          <span
                            className="text-[7px] font-black text-amber-700 bg-amber-50 px-1 rounded border border-amber-200"
                            title={`Abatido ${totalAbatedStopsMin} min da meta (Paradas de Máquina/Energia/Processo: ${nonCleaningMinutes}m + Limpeza até 30m: ${allowedCleaningMinutes}m). Tempo útil: ${effectiveOperatingHours.toFixed(1)}h`}
                          >
                            -{totalAbatedStopsMin}m ({effectiveOperatingHours.toFixed(1)}h)
                          </span>
                        )}
                        {abatement.nonAbatedFaultMinutes > 0 && (
                          <span
                            className="text-[7px] font-black text-rose-700 bg-rose-50 px-1 rounded border border-rose-300"
                            title={`${abatement.nonAbatedFaultMinutes} min marcados como "Não abater na meta (Vacilo/Falha da Produção)" — o turno continua contando normalmente contra a meta.`}
                          >
                            {abatement.nonAbatedFaultMinutes}m Falha Prod. (s/ abat.)
                          </span>
                        )}
                        {abatement.breakMinutes > 0 && (
                          <span
                            className="text-[7px] font-black text-slate-600 bg-slate-100 px-1 rounded border border-slate-200"
                            title={`Intervalo/Refeição (${abatement.breakMinutes}m) já contabilizado na meta: não desconta do tempo produtivo.`}
                          >
                            Interv. {abatement.breakMinutes}m (s/ abat.)
                          </span>
                        )}
                        {ecoBMKg > 0 && (
                          <span
                            className="text-[7px] font-black text-purple-700 bg-purple-50 px-1 rounded border border-purple-200"
                            title={`Abatido 100% do Eco B Manutenção (${formatWeight(ecoBMKg)}) da Meta Líquida Mínima`}
                          >
                            -{formatWeight(ecoBMKg)} EcoBM
                          </span>
                        )}
                      </div>
                      <span className="font-black text-blue-700">
                        {targetNetKg > 0 || ecoBMKg > 0 ? formatWeight(targetNetKg) : '—'}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded font-black uppercase text-[7.5px] ${isNetGoalMet ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {isNetGoalMet ? `Batida (${netAttainmentPct.toFixed(0)}%)` : `Falta ${formatWeight(Math.max(0, targetNetKg - netKg))}`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-0.5 border-t border-dashed border-slate-100">
                      <span className="text-slate-500 font-bold uppercase">Refugo Produção ({realLossPct.toFixed(1)}%):</span>
                      <span className={`font-black ${isLossWithinTolerance ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {formatWeight(realLossesKg)}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded font-black text-[7.5px] ${isLossWithinTolerance ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-100 text-rose-800'}`}>
                        {isLossWithinTolerance ? 'Dentro da Tolerância ✅' : `Excesso (+${formatWeight(lossExcessKg)}) ⚠️`}
                      </span>
                    </div>

                    {rawEcoA > 0 && (
                      <div className="flex items-center justify-between text-[7.5px] text-slate-500 font-semibold pt-0.5">
                        <span>📦 Eco A (Sede): <strong>{formatWeight(rawEcoA)}</strong> ({ecoAPct.toFixed(1)}%)</span>
                        <span className={`font-black uppercase text-[7px] px-1 rounded border ${isEcoAExempt ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-rose-700 bg-rose-50 border-rose-200'}`}>
                          {!ecoACountsForDiscount
                            ? 'Isento (Não Desconta)'
                            : ecoAEval.isFullLossNoExemption
                              ? '100% Perda (Sem Isenção 8%)'
                              : ecoAEval.isZeroGoodProductionWithEcoA
                                ? `100% Eco A (Perda: ${formatWeight(evaluatedEcoA)})`
                                : ecoAPct <= tolerancePct
                                  ? `≤${tolerancePct.toFixed(0)}% (100% Isento)`
                                  : `Excedeu +${(ecoAPct - tolerancePct).toFixed(1)}%`}
                        </span>
                      </div>
                    )}

                    {ecoBMKg > 0 && (
                      <div className="flex items-center justify-between text-[7.5px] text-slate-500 font-semibold pt-0.5">
                        <span>🛡️ EcoBM (Manutenção): <strong>{formatWeight(ecoBMKg)}</strong></span>
                        <span className="text-purple-700 font-black uppercase text-[7px] bg-purple-50 px-1 rounded border border-purple-200">100% Abatido da Meta</span>
                      </div>
                    )}

                    {ecoBPExemptTotalCalculado > 0 && (
                      <div className="flex items-center justify-between text-[7.5px] text-slate-500 font-semibold pt-0.5">
                        <span>🛡️ EcoBP Isento (Supervisor/Ajuste): <strong>{formatWeight(ecoBPExemptTotalCalculado)}</strong></span>
                        <span className="text-emerald-700 font-black uppercase text-[7px] bg-emerald-50 px-1 rounded border border-emerald-200">Não Desconta Bônus</span>
                      </div>
                    )}

                    {/* Avaliação Estrita das Paradas de Limpeza (30 min por ocorrência) */}
                    {hasCleaningOver30 ? (
                      <div className="text-[7.5px] font-black text-rose-700 leading-tight pt-0.5 flex items-center justify-between gap-1">
                        <span>⏱️ Limpeza &gt; 30m (Desconta Bônus / +{excessCleaningMinutes}m não abate meta):</span>
                        <span className="bg-rose-100 text-rose-800 px-1 py-0.2 rounded font-black shrink-0">
                          {cleaningStopsOver30.map(s => `${s.durationMinutes} min (+${s.durationMinutes - 30}m)`).join(', ')} ⚠️
                        </span>
                      </div>
                    ) : cleaningStopsList.length > 0 ? (
                      <div className="text-[7.5px] font-bold text-emerald-700 leading-tight pt-0.5 flex items-center justify-between">
                        <span>⏱️ Limpeza Matriz/Máq. ({cleaningStopsList.length}x):</span>
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-1 py-0.2 rounded font-black">
                          Máx {maxCleaningRecorded} min (≤ 30 min por parada ✅)
                        </span>
                      </div>
                    ) : (
                      <div className="text-[7.5px] font-semibold text-slate-400 leading-tight pt-0.5">
                        ⏱️ Paradas de Limpeza de Matriz/Máquina: Nenhuma registrada
                      </div>
                    )}
                  </div>

                </div>
              </div>
            );
          })()}

          {formData.isNoWorkDay && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-2 animate-in fade-in duration-300">
              <div className="flex items-center gap-2 text-red-700 font-black text-[10px] uppercase tracking-widest"><CalendarX size={14} /> Motivo da Parada Total</div>
              <div>
                <label className="text-[8px] font-black text-red-500 uppercase block mb-1">Descrição do Motivo</label>
                <ReasonInputWithSave
                  category={`${launchSectorPrefix}_maquina_parada`}
                  value={formData.noWorkReason}
                  onChange={(val) => setFormData(prev => ({ ...prev, noWorkReason: val }))}
                  placeholder="Ex: Falta de energia, feriado, falta de pessoal..."
                  loggedUserName={formData.operator || 'Sistema'}
                  hideLabel={true}
                  aiContext="Motivo da Parada Total da Máquina"
                  inputClassName="!bg-white !border-red-200 !py-1.5 !text-xs focus:!ring-red-500/20"
                />
              </div>
            </div>
          )}

          {!formData.isNoWorkDay && (
            <>
            <div className={`grid grid-cols-1 ${formData.isStandaloneDowntime ? 'lg:grid-cols-12 gap-3' : isErema ? 'md:grid-cols-2 gap-3' : 'md:grid-cols-2 xl:grid-cols-3 gap-2.5'} items-start`}>
              {formData.isStandaloneDowntime ? (
                /* PAINEL DEDICADO DE LANÇAMENTO AVULSO */
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="p-3.5 bg-gradient-to-br from-amber-50 via-white to-amber-50/40 border-2 border-amber-300/80 rounded-2xl shadow-sm space-y-3">
                    {/* Header do Card Avulso */}
                    <div className="flex items-center justify-between pb-2 border-b border-amber-200">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-xs">
                          <Zap size={16} />
                        </div>
                        <div>
                          <h3 className="text-xs font-black uppercase text-amber-950 tracking-tight">Lançamento Avulso de Parada</h3>
                          <p className="text-[9px] font-semibold text-amber-800">Lance qualquer quantidade de minutos diretamente sem fixar horários</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-black uppercase bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-md">
                        Modo Avulso
                      </span>
                    </div>

                    {/* Seleção de Categoria */}
                    <div className="space-y-1">
                      <label className="text-[9px] font-black text-amber-900 uppercase tracking-wider block">
                        Classificação da Parada
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelectStandaloneCategory('manutencao')}
                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-black uppercase border transition-all cursor-pointer ${activeStoppageCategory === 'manutencao' ? 'bg-orange-600 text-white border-orange-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-orange-50'}`}
                        >
                          <Wrench size={13} />
                          <span>Manutenção</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectStandaloneCategory('processo')}
                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-black uppercase border transition-all cursor-pointer ${activeStoppageCategory === 'processo' ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'}`}
                        >
                          <Layers size={13} />
                          <span>Processo / Prod.</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectStandaloneCategory('outros')}
                          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-black uppercase border transition-all cursor-pointer ${activeStoppageCategory === 'outros' ? 'bg-slate-700 text-white border-slate-800 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}`}
                        >
                          <Package size={13} />
                          <span>Outros</span>
                        </button>
                      </div>
                    </div>

                    {/* Campo Principal de Minutos */}
                    <div className="p-3 bg-white border border-amber-200 rounded-xl space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-black text-amber-950 uppercase tracking-wider flex items-center gap-1">
                          <Clock size={13} className="text-amber-600" />
                          Quantidade Total de Minutos:
                        </label>
                        <span className="text-[10px] font-black text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md">
                          {formatDurationHuman(activeStoppageMinutes)}
                        </span>
                      </div>

                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={activeStoppageMinutes || ''}
                          onChange={(e) => handleStandaloneMinutesChange(parseInt(e.target.value) || 0)}
                          placeholder="Digite os minutos (ex: 5240)..."
                          className="w-full bg-amber-50/40 border-2 border-amber-400 focus:border-amber-600 rounded-xl px-3 py-2 text-xl font-black text-slate-900 tracking-tight outline-none"
                        />
                        <span className="absolute right-3 text-xs font-black text-amber-800 uppercase pointer-events-none">
                          MINUTOS
                        </span>
                      </div>

                      {/* Botões Rápidos de Acréscimo */}
                      <div className="space-y-1">
                        <p className="text-[8px] font-black text-slate-500 uppercase tracking-widest">
                          Atalhos Rápidos (+ Minutos):
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {[
                            { label: '+30 min', val: 30 },
                            { label: '+60 min (1h)', val: 60 },
                            { label: '+120 min (2h)', val: 120 },
                            { label: '+480 min (8h/Turno)', val: 480 },
                            { label: '+1.440 min (24h/Dia)', val: 1440 },
                            { label: '+5.000 min', val: 5000 },
                          ].map((btn, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleStandaloneAddMinutes(btn.val)}
                              className="px-2 py-1 bg-amber-100/80 hover:bg-amber-200 border border-amber-300 text-amber-900 rounded-lg text-[10px] font-black transition-all cursor-pointer"
                            >
                              {btn.label}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => handleStandaloneMinutesChange(0)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-600 rounded-lg text-[10px] font-bold transition-all cursor-pointer ml-auto"
                          >
                            Zerar
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Motivo e Justificativa com salvamento na relação */}
                    <div className="space-y-1.5 pt-1">
                      <ReasonInputWithSave
                        label="Motivo / Justificativa da Parada"
                        value={activeStoppageReason}
                        onChange={(val) => handleStandaloneReasonChange(val)}
                        category={`${launchSectorPrefix}_paradas_${activeStoppageCategory}`}
                        placeholder="Descreva a justificativa desta parada ou selecione da relação cadastrada..."
                        multiline={true}
                        rows={2}
                        loggedUserName={formData.operator || 'Sistema'}
                        aiContext={`Parada Avulsa (${activeStoppageCategory})`}
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {/* COLUNA 1: PRODUÇÃO & REUTILIZAÇÃO */}
              <div className="space-y-2">
                {!isHiddenProduction && (
                  <>
                    {isErema ? (
                      <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2.5 flex-1 flex flex-col justify-between shadow-2xs">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-emerald-800 font-black text-[10px] uppercase tracking-widest">
                            <Package size={13} /> Produção Reciclada (Erema)
                          </div>
                          <span className="text-[9px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full border border-emerald-300">
                            Recuperadora
                          </span>
                        </div>

                        {/* Campo para Definir / Inserir a Meta Diária de Erema */}
                        <div className="bg-emerald-100/70 p-2.5 rounded-xl border border-emerald-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black shrink-0 shadow-2xs">
                              <Target className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[10px] font-black uppercase text-emerald-950 tracking-wider block leading-tight">Meta Diária (kg) • Erema</span>
                                <span className="text-[8px] font-black uppercase px-1.5 py-0.2 bg-emerald-200/80 text-emerald-900 rounded">Padrão: {((getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} t / turno</span>
                              </div>
                              <span className="text-[8px] text-emerald-800 font-bold block mt-0.5">
                                12h: {(getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL).toLocaleString('pt-BR')} kg ({((getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} t) • Dia: {(((getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL) * 2) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} t
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 self-end sm:self-auto">
                            <button
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, eremaDailyGoal: getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL }))}
                              className="px-2 py-1 rounded bg-white hover:bg-emerald-50 border border-emerald-300 text-[8.5px] font-black text-emerald-900 cursor-pointer shadow-2xs"
                              title="Restaurar meta padrão configurada"
                            >
                              Restaurar Padrão ({(getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL).toLocaleString('pt-BR')} kg)
                            </button>
                            <div className="flex items-center gap-1">
                              <input 
                                type="number" 
                                name="eremaDailyGoal" 
                                value={formData.eremaDailyGoal ?? (getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL)} 
                                onChange={handleChange} 
                                className="w-24 bg-white border border-emerald-300 rounded-lg px-2 py-1 text-xs font-black text-emerald-950 text-right outline-none focus:ring-2 focus:ring-emerald-400" 
                                placeholder={String(getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL)}
                              />
                              <span className="text-[9px] font-black text-emerald-700">KG</span>
                            </div>
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[8px] font-black text-emerald-700 uppercase">Lançamento 1 (kg)</label>
                            <input 
                              type="number" 
                              name="eremaWeight1" 
                              value={formData.eremaWeight1 || ''} 
                              onChange={handleChange} 
                              className="w-full bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none h-7" 
                              placeholder="0"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] font-black text-emerald-700 uppercase">Lançamento 2 (kg)</label>
                            <input 
                              type="number" 
                              name="eremaWeight2" 
                              value={formData.eremaWeight2 || ''} 
                              onChange={handleChange} 
                              className="w-full bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none h-7" 
                              placeholder="0"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] font-black text-emerald-700 uppercase">Lançamento 3 (kg)</label>
                            <input 
                              type="number" 
                              name="eremaWeight3" 
                              value={formData.eremaWeight3 || ''} 
                              onChange={handleChange} 
                              className="w-full bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none h-7" 
                              placeholder="0"
                            />
                          </div>
                          <div>
                            <label className="text-[8px] font-black text-emerald-700 uppercase">Lançamento 4 (kg)</label>
                            <input 
                              type="number" 
                              name="eremaWeight4" 
                              value={formData.eremaWeight4 || ''} 
                              onChange={handleChange} 
                              className="w-full bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 outline-none h-7" 
                              placeholder="0"
                            />
                          </div>
                        </div>

                        {/* Comparativo de Atingimento da Meta Diária da Erema (Intervalo já contabilizado na meta e não desconta) */}
                        {(() => {
                          const eremaEval = evaluateEremaProductivityAndStops({
                            date: formData.date,
                            eremaDailyGoal: Number(formData.eremaDailyGoal) || (getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL),
                            netWeight: Number(formData.netWeight) || 0,
                            ecoBM: Number(formData.ecoBM) || 0,
                            manutencaoMin: manutencaoMinCalculado || 0,
                            processoMin: processoMinCalculado || 0,
                            outrosMin: outrosMinCalculado || 0,
                            manutencaoMotivo: manutencaoStops.length > 0 ? JSON.stringify(manutencaoStops) : '',
                            processoMotivo: processoStops.length > 0 ? JSON.stringify(processoStops) : '',
                            outrosMotivo: outrosStops.length > 0 ? JSON.stringify(outrosStops) : '',
                          });

                          const eBaseGoal = eremaEval.baseGoalKg;
                          const netVal = eremaEval.netWeightKg;
                          const manutMin = eremaEval.manutMin;
                          const procMin = eremaEval.procMin;
                          const outMin = eremaEval.outMin;
                          const totalStopsMin = eremaEval.totalStopsMin;
                          const eremaFromNov = !formData.date || formData.date >= '2026-11-01';
                          const deductibleStopsMin = eremaEval.deductibleStopsMin;
                          const includedInGoalStopsMin = eremaEval.includedInGoalStopsMin;
                          const netWorkingHours = eremaEval.effectiveOperatingHours;

                          const grossShiftMinutes = 720; // 12h * 60 min
                          const deductedStoppageKg = eremaEval.deductedStoppageKg;
                          const maintenanceDeductedKg = Math.round(eBaseGoal * (eremaEval.deductibleManutMin / grossShiftMinutes));
                          const processoDeductedKg = Math.round(eBaseGoal * (eremaEval.deductibleProcMin / grossShiftMinutes));
                          const outrosDeductedKg = Math.round(eBaseGoal * (eremaEval.deductibleOutMin / grossShiftMinutes));
                          const deductedEcoBMKg = eremaEval.deductedEcoBMKg;
                          const totalAbatedKg = deductedStoppageKg + deductedEcoBMKg;
                          const effectiveGoalKg = eremaEval.effectiveGoalKg;

                          const isMet = eremaEval.isGoalMet;
                          const netAttainmentPct = eremaEval.attainmentPercent.toFixed(0);

                          return (
                            <div className="bg-white p-3.5 rounded-2xl border border-emerald-200 space-y-3 shadow-2xs">
                              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                                <div className="flex flex-wrap items-center gap-3">
                                  <div>
                                    <span className="text-[8px] font-black text-emerald-600 uppercase block">Produção Total</span>
                                    <span className="text-sm font-black text-emerald-800">{formatWeight(formData.netWeight)}</span>
                                  </div>
                                  <div className="h-6 w-px bg-emerald-100 hidden sm:block" />
                                  <div>
                                    <span className="text-[8px] font-black text-slate-400 uppercase block">Meta Base (12h)</span>
                                    <span className="text-xs font-bold text-slate-700">{formatWeight(eBaseGoal)}</span>
                                  </div>
                                  {(deductibleStopsMin > 0 || deductedEcoBMKg > 0) && (
                                    <>
                                      <div className="h-6 w-px bg-emerald-100 hidden sm:block" />
                                      <div>
                                        <span className="text-[8px] font-black text-amber-600 uppercase block">Abatimento Isento</span>
                                        <span className="text-xs font-bold text-amber-700">
                                          -{formatWeight(totalAbatedKg)}
                                          {deductedEcoBMKg > 0 && <span className="text-[9px] text-purple-700 ml-1">({formatWeight(deductedEcoBMKg)} EcoBM)</span>}
                                        </span>
                                      </div>
                                      <div className="h-6 w-px bg-emerald-100 hidden sm:block" />
                                      <div>
                                        <span className="text-[8px] font-black text-indigo-600 uppercase block">Meta Justa Ajustada</span>
                                        <span className="text-xs font-black text-indigo-900">{formatWeight(effectiveGoalKg)}</span>
                                      </div>
                                    </>
                                  )}
                                </div>

                                <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-wider ${
                                  isMet
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                                }`}>
                                  {isMet
                                    ? `Meta Batida ✅ (${netAttainmentPct}%)`
                                    : `Abaixo da Meta Ajustada ❌ (${netAttainmentPct}%)`}
                                </span>
                              </div>

                              {/* Barra informativa de Paradas de Máquina da Erema */}
                              {totalStopsMin > 0 ? (
                                <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl p-2.5 text-[9.5px] space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-black text-amber-950">
                                    <span className="flex items-center gap-1">
                                      <Clock size={12} className="text-amber-600" />
                                      <span>Paradas Registradas: <strong>{totalStopsMin} min</strong> (Abatem da meta: <strong>{deductibleStopsMin} min</strong>)</span>
                                    </span>
                                    <span className="text-slate-600 text-[9px]">
                                      Jornada Útil Ajustada: <strong>{netWorkingHours.toFixed(1).replace('.', ',')}h</strong> de 12h
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-amber-200/60 text-[9px]">
                                    {manutMin > 0 && (
                                      <span className="inline-flex items-center gap-1 font-bold text-orange-800 bg-orange-100 px-2 py-0.5 rounded border border-orange-200">
                                        <Wrench size={10} /> Manutenção: <strong>{manutMin} min</strong> ({eremaEval.deductibleManutMin > 0 ? `-${formatWeight(maintenanceDeductedKg)} na meta` : '0 kg na meta'})
                                      </span>
                                    )}
                                    {outMin > 0 && (
                                      <span className="inline-flex items-center gap-1 font-bold text-slate-800 bg-slate-200/80 px-2 py-0.5 rounded border border-slate-300">
                                        Outros/Energia: <strong>{outMin} min</strong> ({eremaEval.deductibleOutMin > 0 ? `-${formatWeight(outrosDeductedKg)} na meta` : '0 kg na meta'})
                                      </span>
                                    )}
                                    {procMin > 0 && (
                                      eremaFromNov ? (
                                        <span className="inline-flex items-center gap-1 font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded border border-blue-200">
                                          <Layers size={10} /> Processo: <strong>{procMin} min</strong> ({eremaEval.deductibleProcMin > 0 ? `-${formatWeight(processoDeductedKg)} na meta` : '0 kg na meta'})
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200" title="Registro anterior a 01/11/2026: processo não abatia da meta">
                                          <Layers size={10} /> Processo (Troca Filtro/Faca): <strong>{procMin} min</strong> (Pré-Nov)
                                        </span>
                                      )
                                    )}
                                    {eremaEval.noAbatementFaultStopsMin > 0 && (
                                      <span
                                        className="inline-flex items-center gap-1 font-bold text-rose-800 bg-rose-100 px-2 py-0.5 rounded border border-rose-300"
                                        title="Parada marcada como Vacilo/Falha da Produção: NÃO abate da meta e o tempo continua contando normalmente."
                                      >
                                        <AlertTriangle size={10} /> Falha Produção: <strong>{eremaEval.noAbatementFaultStopsMin} min</strong> (não abate meta)
                                      </span>
                                    )}
                                    {includedInGoalStopsMin > 0 && (
                                      <span
                                        className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300"
                                        title="O intervalo de 1h já está contabilizado na meta padrão e não gera abatimento."
                                      >
                                        ☕ Intervalo/Refeição: <strong>{includedInGoalStopsMin} min</strong> (já incluso na meta • não desconta)
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-[9px] text-slate-400 font-medium italic flex items-center gap-1">
                                  <Info size={11} className="text-slate-400 shrink-0" />
                                  <span>Sem paradas registradas para a Erema neste apontamento (Regime integral de 12 horas úteis).</span>
                                </div>
                              )}

                               {/* Aviso de Cálculo Automático Mensal na Gestão de Bônus */}
                               {!isMet && netVal > 0 && (
                                 <div className="mt-1 px-2.5 py-1.5 rounded-xl bg-indigo-50/90 border border-indigo-200 flex items-center gap-1.5 text-[9.5px] text-indigo-900 font-bold">
                                   <Zap className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                   <span>
                                     Meta ajustada diária não atingida. O saldo acumulado e a projeção de desconto proporcional são calculados automaticamente no fechamento mensal na Gestão de Bônus de Produção (sem necessidade de lançamento manual).
                                   </span>
                                 </div>
                               )}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <>
                        {/* Card Produção Líquida */}
                        <div className="p-2.5 bg-blue-50/50 border border-blue-100 rounded-xl space-y-2 flex-1 flex flex-col justify-between">
                          <div className="flex items-center gap-1.5 text-blue-700 font-black text-[10px] uppercase tracking-widest"><Package size={13} /> Produção Líquida</div>
                          
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[8px] font-black text-blue-600 uppercase">T. Bruto (kg)</label>
                              <input type="number" name="grossWeight" value={formData.grossWeight || ''} onChange={handleChange} className="w-full bg-white border border-blue-200 rounded-lg px-2 py-1 text-xs font-bold h-7" placeholder="0" />
                            </div>
                            <div>
                              <label className="text-[8px] font-black text-blue-600 uppercase">Tara (kg)</label>
                              <input type="number" name="tara" value={formData.tara || ''} onChange={handleChange} className="w-full bg-white border border-blue-200 rounded-lg px-2 py-1 text-xs font-bold h-7" placeholder="0" />
                            </div>
                          </div>

                          <div className="border-t border-dashed border-blue-150 pt-2 space-y-1.5">
                            <div className="flex justify-between items-center">
                              <span className="text-[9px] font-black text-blue-800 uppercase">Materiais Produzidos ({materials.length})</span>
                              <button
                                type="button"
                                onClick={handleAddMaterial}
                                className="inline-flex items-center gap-0.5 text-[8px] font-black text-blue-600 hover:text-blue-700 uppercase bg-blue-100 px-2 py-0.5 rounded transition-all cursor-pointer"
                              >
                                <Plus size={9} /> Add
                              </button>
                            </div>

                            <div className="space-y-1.5">
                              {materials.map((item, idx) => {
                                const showDeleteConfirm = confirmDeleteMatId === item.id;
                                const combinedLabel = formatMaterialWithThickness(item.materialType, item.thickness);
                                const datalistId = `ext-thickness-presets-${item.id}`;
                                return (
                                  <div key={item.id} className="p-1.5 bg-white border border-blue-100 rounded-lg space-y-1.5 shadow-2xs">
                                    <div className="flex justify-between items-center border-b border-dashed border-blue-50 pb-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[8px] font-black text-blue-500 uppercase">Item #{idx + 1}</span>
                                        <span className="text-[9px] font-black text-slate-700 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded">
                                          {combinedLabel}
                                        </span>
                                      </div>
                                      {materials.length > 1 && (
                                        <div className="flex items-center gap-1">
                                          {showDeleteConfirm ? (
                                            <div className="flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => handleRemoveMaterial(item.id)}
                                                className="text-[7px] font-black bg-red-100 text-red-700 px-1 py-0.2 rounded"
                                              >
                                                Sim
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setConfirmDeleteMatId(null)}
                                                className="text-[7px] font-black bg-slate-100 text-slate-700 px-1 py-0.2 rounded"
                                              >
                                                Não
                                              </button>
                                            </div>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteMatId(item.id)}
                                              className="text-slate-400 hover:text-red-500 transition-colors"
                                            >
                                              <Trash2 size={11} />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-12 gap-1.5 items-center">
                                      <div className="col-span-3">
                                        <label className="text-[7px] font-black text-slate-400 uppercase block">Tipo</label>
                                        <select
                                          value={item.materialType}
                                          onChange={(e) => handleUpdateMaterial(item.id, 'materialType', e.target.value)}
                                          className="w-full bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-[10px] font-bold h-6"
                                        >
                                          <option value="LC3">LC3</option>
                                          <option value="LC2">LC2</option>
                                          <option value="ATX">ATX</option>
                                          <option value="ATX Plus">ATX Plus</option>
                                        </select>
                                      </div>

                                      <div className="col-span-3">
                                        <label className="text-[7px] font-black text-blue-500 uppercase block">Espessura (µm)</label>
                                        <input
                                          type="number"
                                          min="1"
                                          step="any"
                                          list={datalistId}
                                          value={item.thickness ?? ''}
                                          onChange={(e) => handleUpdateMaterial(item.id, 'thickness', e.target.value)}
                                          placeholder="Ex: 25"
                                          className="w-full bg-blue-50/40 border border-blue-200 rounded px-1 py-0.5 text-[10px] font-bold text-center text-slate-800 h-6 focus:outline-none focus:ring-1 focus:ring-blue-400"
                                        />
                                        <datalist id={datalistId}>
                                          {EXTRUSION_THICKNESS_PRESETS.map(preset => (
                                            <option key={preset} value={preset} />
                                          ))}
                                        </datalist>
                                      </div>

                                      <div className="col-span-2">
                                        <label className="text-[7px] font-black text-slate-400 uppercase block">Vols</label>
                                        <input
                                          type="number"
                                          value={item.volumes || ''}
                                          onChange={(e) => handleUpdateMaterial(item.id, 'volumes', parseFloat(e.target.value) || 0)}
                                          placeholder="0"
                                          className="w-full bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-[10px] font-bold text-center h-6"
                                        />
                                      </div>

                                      <div className="col-span-2">
                                        <label className="text-[7px] font-black text-slate-400 uppercase block">TubUsados</label>
                                        <input
                                          type="number"
                                          value={item.tubetes || ''}
                                          onChange={(e) => handleUpdateMaterial(item.id, 'tubetes', parseFloat(e.target.value) || 0)}
                                          placeholder="0"
                                          className="w-full bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-[10px] font-bold text-center h-6"
                                        />
                                      </div>

                                      <div className="col-span-2">
                                        <label className="text-[7px] font-black text-slate-400 uppercase block">TubEcoB</label>
                                        <input
                                          type="number"
                                          value={item.tubetesEcoB || ''}
                                          onChange={(e) => handleUpdateMaterial(item.id, 'tubetesEcoB', parseFloat(e.target.value) || 0)}
                                          placeholder="0"
                                          className="w-full bg-slate-50 border border-slate-200 rounded px-1 py-0.5 text-[10px] font-bold text-center h-6"
                                        />
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                      <span className="text-[7px] font-black text-slate-400 uppercase mr-0.5">Micra:</span>
                                      {EXTRUSION_THICKNESS_PRESETS.map(preset => {
                                        const isSelected = item.thickness === preset;
                                        return (
                                          <button
                                            key={preset}
                                            type="button"
                                            onClick={() => handleUpdateMaterial(item.id, 'thickness', isSelected ? '' : preset)}
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-black border transition-colors cursor-pointer ${
                                              isSelected
                                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200'
                                            }`}
                                          >
                                            {preset}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="bg-white px-2 py-1.5 rounded-lg border border-blue-200 flex justify-between items-center mt-1">
                            <span className="text-[9px] font-black text-blue-500 uppercase">Peso Líquido Total</span>
                            <span className="text-base font-black text-blue-700">{formatWeight(formData.netWeight)}</span>
                          </div>
                        </div>

                        {/* Saída de Reciclado / Reutilização */}
                        <div className="p-2.5 bg-emerald-50/50 border border-emerald-100 rounded-xl space-y-1.5">
                          <div>
                            <label className="text-[9px] font-black text-emerald-700 uppercase tracking-widest block">♻️ Saída de Reciclado (Cast)</label>
                            <span className="text-[8px] text-slate-500 block leading-none">Padronizado: <strong>1100kg / Bag</strong>.</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[8px] font-black text-emerald-600 uppercase">Qtd (Bags)</label>
                              <input 
                                type="number" 
                                step="any"
                                name="recycledBags" 
                                value={formData.recycledBags || ''} 
                                onChange={handleChange} 
                                placeholder="0" 
                                className="w-full bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-black text-emerald-700 h-7" 
                              />
                            </div>
                            <div>
                              <label className="text-[8px] font-black text-emerald-600 uppercase">Peso Abatido (Kg)</label>
                              <input 
                                type="number" 
                                name="recycledUsed" 
                                value={formData.recycledUsed || ''} 
                                onChange={handleChange} 
                                placeholder="0" 
                                className="w-full bg-white border border-emerald-200 rounded-lg px-2 py-1 text-xs font-black text-emerald-800 h-7" 
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>

              {/* COLUNA 2: PERDAS & RECICLAGEM (Excluído na máquina Erema) */}
              {!isErema && (
                <div className="space-y-2">
                  {/* Card Eco A */}
                  {/* Card Eco A */}
                  <div className="p-2.5 bg-indigo-50/50 border border-indigo-100 rounded-xl space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-2 text-indigo-800 font-black text-[10px] uppercase tracking-widest">
                      <div className="flex items-center gap-1.5">
                        <Layers size={13} className="text-indigo-600" /> Envio Eco A (Sede)
                      </div>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          name="ecoA"
                          value={formData.ecoA || ''}
                          onChange={handleChange}
                          className="w-20 bg-white border border-indigo-200 rounded-lg px-2 py-0.5 text-xs font-bold text-right h-6"
                          placeholder="0"
                        />
                        <span className="text-[10px] font-bold text-slate-400">Kg</span>
                      </div>
                    </div>
                    {formData.ecoA > 0 && (
                      <div className="space-y-1.5 pt-1.5 border-t border-dashed border-indigo-200">
                        <label className="text-[9px] font-black uppercase text-slate-700 flex items-center justify-between">
                          <span>✍️ Justificativa Detalhada da Perda:</span>
                          <span className="text-[8px] text-indigo-600 font-bold lowercase">*descreva como e por que aconteceu</span>
                        </label>
                        <ReasonInputWithSave
                          category={`${launchSectorPrefix}_ecoa_manual`}
                          value={(formData.ecoAMotivo || '').replace(/^\[[^\]]+\]\s*:?\s*/, '')}
                          onChange={(val) => {
                            setFormData((prev) => ({
                              ...prev,
                              ecoAMotivo: val
                            }));
                          }}
                          placeholder="Descreva detalhadamente como e por que aconteceu a perda Eco A..."
                          loggedUserName={formData.operator || 'Sistema'}
                          hideLabel={true}
                          aiContext="Justificativa de Perda Eco A (Refugo Limpo)"
                           inputClassName="!py-1.5 !text-[11px]"
                         />

                         {/* CAIXINHA DE SELEÇÃO: Contar para desconto no bônus (Eco A) */}
                         <label className={`flex items-start gap-2.5 p-2 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                           formData.ecoACountForBonusDiscount !== false
                             ? 'bg-indigo-50/90 border-indigo-300 text-indigo-950 hover:bg-indigo-100/50'
                             : 'bg-emerald-50/90 border-emerald-300 text-emerald-950 hover:bg-emerald-100/50'
                         }`}>
                           <input
                             type="checkbox"
                             checked={formData.ecoACountForBonusDiscount !== false}
                             onChange={(e) => setFormData(prev => ({ ...prev, ecoACountForBonusDiscount: e.target.checked }))}
                             className="mt-0.5 w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                           />
                           <div className="flex-1">
                             <div className="flex items-center gap-1.5 font-black text-[10px]">
                               {formData.ecoACountForBonusDiscount !== false ? (
                                 <>
                                   <span className="text-indigo-800">⚠️ Descontar no Bônus de Produção (Eco A)</span>
                                   <span className="text-[8px] px-1.5 py-0.2 rounded bg-indigo-200 text-indigo-900 font-black uppercase">Entra no cálculo</span>
                                 </>
                               ) : (
                                 <>
                                   <span className="text-emerald-700 font-black">✅ Isento de Desconto no Bônus de Produção (Eco A)</span>
                                   <span className="text-[8px] px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900 font-black uppercase">NÃO desconta</span>
                                 </>
                               )}
                             </div>
                             <p className="text-[9px] text-slate-500 font-medium mt-0.5 leading-tight">
                               {formData.ecoACountForBonusDiscount !== false
                                 ? 'Este valor de Eco A será contado para desconto na apuração do bônus do operador.'
                                 : 'Perda Eco A isenta por decisão gerencial ou motivo técnico. Não desconta do bônus!'}
                             </p>
                           </div>
                         </label>

                         {formData.ecoACountForBonusDiscount !== false && (() => {
                           const cardEcoAEval = evaluateEcoAForBonus({
                             date: formData.date,
                             ecoA: formData.ecoA,
                             grossWeight: formData.grossWeight,
                             netWeight: formData.netWeight,
                             tara: formData.tara,
                             lossTolerancePercent: formData.lossTolerancePercent,
                             ecoACountForBonusDiscount: formData.ecoACountForBonusDiscount,
                             ecoAFullLossNoExemption: formData.ecoAFullLossNoExemption,
                           });
                           return (
                             <div className="space-y-1.5">
                               <label className={`flex items-start gap-2.5 p-2 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                                 formData.ecoAFullLossNoExemption
                                   ? 'bg-rose-50 border-rose-300 text-rose-950 hover:bg-rose-100/60'
                                   : 'bg-white border-indigo-200/80 text-slate-700 hover:bg-indigo-50/40'
                               }`}>
                                 <input
                                   type="checkbox"
                                   checked={Boolean(formData.ecoAFullLossNoExemption)}
                                   onChange={(e) => setFormData(prev => ({ ...prev, ecoAFullLossNoExemption: e.target.checked }))}
                                   className="mt-0.5 w-4 h-4 rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                                 />
                                 <div className="flex-1">
                                   <div className="flex items-center justify-between gap-1.5 font-black text-[10px] flex-wrap">
                                     <span className={formData.ecoAFullLossNoExemption ? 'text-rose-800' : 'text-slate-800'}>
                                       🚫 Produção Reprovada / Virou Eco A (Descontar 100% sem isenção de 8%)
                                     </span>
                                     {formData.ecoAFullLossNoExemption && (
                                       <span className="text-[8px] px-1.5 py-0.2 rounded bg-rose-200 text-rose-900 font-black uppercase">
                                         100% Perda no Bônus
                                       </span>
                                     )}
                                   </div>
                                   <p className="text-[9px] text-slate-500 font-medium mt-0.5 leading-tight">
                                     {formData.ecoAFullLossNoExemption
                                       ? `Todo o Eco A (${formatWeight(cardEcoAEval.rawEcoAKg)}) entra integralmente como perda no bônus, sem abater a tolerância de ${cardEcoAEval.tolerancePercent}%.`
                                       : 'Marque em casos atípicos (ex.: qualidade reprovou a produção para Eco A) para descontar 100% do Eco A sem isenção de 8%.'}
                                   </p>
                                 </div>
                               </label>

                               {cardEcoAEval.isZeroGoodProductionWithEcoA && (
                                 <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[9px] font-bold text-amber-900 leading-tight">
                                   ⚠️ Total bruto e líquido estão zerados: o sistema já reconhece que 100% do produzido virou Eco A e está contabilizando <strong>{formatWeight(cardEcoAEval.evaluatedEcoAKg)}</strong> como perda no bônus ({formData.ecoAFullLossNoExemption ? '100% integral sem isenção' : `descontada tolerância de ${cardEcoAEval.tolerancePercent}%`}).
                                 </div>
                               )}
                             </div>
                           );
                         })()}
                       </div>
                    )}
                  </div>

                  {/* Card Eco B (Reciclagem e Perdas Detalhadas) */}
                  <div className="p-2.5 bg-orange-50/50 border border-orange-200 rounded-xl space-y-2.5 shrink-0">
                    <div className="flex items-center justify-between gap-1 flex-wrap border-b border-orange-200/80 pb-1.5">
                      <div className="flex items-center gap-1.5 text-orange-800 font-black text-[10px] uppercase tracking-wider">
                        <Layers size={13} className="text-orange-600" />
                        <span>Lançamentos de Eco B (Kg)</span>
                        {(ecoBPTotalCalculado > 0 || (Number(formData.ecoBM) || 0) > 0) && (
                          <span className="bg-orange-200/80 text-orange-900 px-1.5 py-0.2 rounded-full text-[9px] font-bold">
                            Total Geral: {ecoBPTotalCalculado + (Number(formData.ecoBM) || 0)} kg
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleAddEcoBPItem}
                        className="inline-flex items-center gap-1 text-[8.5px] font-black text-amber-900 hover:text-amber-950 uppercase bg-amber-200/90 hover:bg-amber-300 border border-amber-400 px-2 py-0.5 rounded-lg shadow-2xs cursor-pointer transition-all"
                        title="Adicionar novo lançamento de Eco B Produção"
                      >
                        <Plus size={10} /> + Lançamento Eco B (P)
                      </button>
                    </div>

                    {/* BLOCO 1: ECO B PRODUÇÃO (Múltiplos Lançamentos) */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[9px] font-black uppercase text-amber-900">
                        <span className="flex items-center gap-1">
                          <span>📦 Eco B Produção</span>
                          <span className="text-[8px] font-bold px-1.5 py-0.2 bg-amber-100 border border-amber-300 rounded text-amber-800">
                            {ecoBPItems.length} {ecoBPItems.length === 1 ? 'item' : 'itens'}
                          </span>
                        </span>
                        <span className="text-[8px] text-amber-700 font-semibold normal-case">
                          Selecione na caixinha o que desconta ou isenta no bônus
                        </span>
                      </div>

                      {ecoBPItems.map((item, idx) => (
                        <div 
                          key={item.id}
                          className="p-2.5 rounded-xl border border-amber-200/90 bg-white space-y-2 shadow-2xs transition-all"
                        >
                          {/* Topo do item: Índice, Peso e Botão Excluir */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                                Eco B (P) #{idx + 1}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={item.weightKg || ''}
                                  onChange={(e) => handleUpdateEcoBPItem(item.id, 'weightKg', parseFloat(e.target.value) || 0)}
                                  placeholder="0"
                                  className="w-20 bg-slate-50 border border-slate-300 rounded-lg px-2 py-0.5 text-xs font-black text-slate-800 text-right focus:bg-white focus:ring-1 focus:ring-amber-400 outline-none h-6"
                                />
                                <span className="text-[10px] font-bold text-slate-400">Kg</span>
                              </div>
                              {ecoBPItems.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveEcoBPItem(item.id)}
                                  className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                  title="Excluir este lançamento de Eco B Produção"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Motivo / Justificativa com biblioteca salva */}
                          <div className="space-y-1">
                            <label className="text-[8.5px] font-black text-slate-600 uppercase flex items-center justify-between">
                              <span>✍️ Motivo / Justificativa da Perda:</span>
                              <span className="text-[7.5px] text-amber-700 font-semibold normal-case">
                                escolha da lista ou digite e salve
                              </span>
                            </label>
                            <ReasonInputWithSave
                              category={`${launchSectorPrefix}_ecobp_manual`}
                              value={(item.motivo || '').replace(/^\[[^\]]+\]\s*:?\s*/, '')}
                              onChange={(val) => handleUpdateEcoBPItem(item.id, 'motivo', val)}
                              placeholder="Descreva o motivo (ex: ajuste de bobina, troca de micragem, acerto de velocidade...)"
                              loggedUserName={formData.operator || 'Sistema'}
                              hideLabel={true}
                              aiContext="Justificativa de Perda Eco B Produção"
                               inputClassName="!py-1.5 !text-[11px]"
                          />
                          </div>


                          {/* CAIXINHA DE SELEÇÃO: Contar para desconto no bônus */}
                          <label className={`flex items-start gap-2.5 p-2 rounded-xl border text-xs cursor-pointer select-none transition-all ${
                            item.countForBonusDiscount
                              ? 'bg-amber-50/90 border-amber-300 text-amber-950 hover:bg-amber-100/50'
                              : 'bg-emerald-50/90 border-emerald-300 text-emerald-950 hover:bg-emerald-100/50'
                          }`}>
                            <input
                              type="checkbox"
                              checked={item.countForBonusDiscount}
                              onChange={(e) => handleUpdateEcoBPItem(item.id, 'countForBonusDiscount', e.target.checked)}
                              className="mt-0.5 w-4 h-4 rounded text-amber-600 focus:ring-amber-500 cursor-pointer"
                            />
                            <div className="flex-1">
                              <div className="flex items-center gap-1.5 font-black text-[10px]">
                                {item.countForBonusDiscount ? (
                                  <>
                                    <span className="text-amber-800">⚠️ Descontar no Bônus de Produção</span>
                                    <span className="text-[8px] px-1.5 py-0.2 rounded bg-amber-200 text-amber-900 font-black uppercase">Entra nos 8%</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="text-emerald-700 font-black">✅ Isento de Desconto no Bônus de Produção</span>
                                    <span className="text-[8px] px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900 font-black uppercase">NÃO desconta</span>
                                  </>
                                )}
                              </div>
                              <p className="text-[9px] text-slate-500 font-medium mt-0.5 leading-tight">
                                {item.countForBonusDiscount 
                                  ? 'Este valor será contado para desconto na meta de 8% do bônus do operador.' 
                                  : 'Perda não relacionada ao operador (ex: acerto do supervisor, ajuste técnico, troca de micragem). Não desconta do bônus!'}
                              </p>
                            </div>
                          </label>
                        </div>
                      ))}
                    </div>

                    {/* BLOCO 2: ECO B MANUTENÇÃO (Entrada Fixa • 100% Isento) */}
                    <div className="p-2.5 rounded-xl border border-purple-200/90 bg-white space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider bg-purple-100 text-purple-900 border border-purple-300">
                            🔧 Eco B Manutenção
                          </span>
                          <span className="text-[8px] font-bold px-1.5 py-0.2 bg-purple-50 text-purple-700 border border-purple-200 rounded">
                            Entrada Fixa • 100% Isento
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            name="ecoBM"
                            value={formData.ecoBM || ''}
                            onChange={handleChange}
                            placeholder="0"
                            className="w-20 bg-slate-50 border border-purple-300 rounded-lg px-2 py-0.5 text-xs font-black text-purple-950 text-right focus:bg-white focus:ring-1 focus:ring-purple-400 outline-none h-6"
                          />
                          <span className="text-[10px] font-bold text-slate-400">Kg</span>
                        </div>
                      </div>

                      {/* Motivo de Manutenção com biblioteca salva */}
                      <div className="space-y-1">
                        <label className="text-[8.5px] font-black text-purple-900 uppercase flex items-center justify-between">
                          <span>✍️ Justificativa de Manutenção:</span>
                          <span className="text-[7.5px] text-purple-600 font-semibold normal-case">
                            partida de máquina ou mecânica/elétrica
                          </span>
                        </label>
                        <ReasonInputWithSave
                          category={`${launchSectorPrefix}_ecobm_manual`}
                          value={(formData.ecoBMMotivo || '').replace(/^\[[^\]]+\]\s*:?\s*/, '')}
                          onChange={(val) => {
                            setFormData(prev => ({
                              ...prev,
                              ecoBMMotivo: val
                            }));
                          }}
                          placeholder="Descreva o motivo de manutenção..."
                          loggedUserName={formData.operator || 'Sistema'}
                          hideLabel={true}
                          aiContext="Justificativa de Perda Eco B Manutenção"
                          inputClassName="!py-1.5 !text-[11px]"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-purple-50 border border-purple-200 text-purple-800 text-[9.5px] font-medium">
                        <CheckCircle2 size={12} className="text-purple-600 shrink-0" />
                        <span>O Eco B Manutenção possui apenas uma entrada fixa e é sempre 100% isento, sem penalidade no bônus do operador.</span>
                      </div>
                    </div>

                    {/* Subtotal Informativo */}
                    <div className="p-2 bg-white rounded-xl border border-orange-200/80 text-[9.5px] space-y-1 shadow-2xs">
                      <div className="flex justify-between items-center text-slate-700 font-bold">
                        <span>Eco B Produção Total:</span>
                        <span className="text-amber-700 font-black">{ecoBPTotalCalculado} Kg</span>
                      </div>
                      {ecoBPTotalCalculado > 0 && (
                        <div className="flex justify-between items-center text-[8.5px] pl-2 border-l-2 border-amber-300 text-slate-500">
                          <span>• Sujeito a Desconto no Bônus: <strong className="text-amber-800">{ecoBPDiscountTotalCalculado} Kg</strong></span>
                          <span>• Isento de Desconto: <strong className="text-emerald-700">{ecoBPExemptTotalCalculado} Kg</strong></span>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-slate-700 font-bold">
                        <span>Eco B Manutenção (Isento):</span>
                        <span className="text-purple-700 font-black">{Number(formData.ecoBM) || 0} Kg</span>
                      </div>
                      <div className="flex justify-between items-center pt-1 border-t border-slate-100 text-[10px] font-black text-slate-800">
                        <span>Total Eco B Geral (Relatórios & Outlook):</span>
                        <span className="text-orange-600">{ecoBPTotalCalculado + (Number(formData.ecoBM) || 0)} Kg</span>
                      </div>
                    </div>
                  </div>

                  {/* Card Borra Total */}
                  <div className="p-2.5 bg-red-50/50 border border-red-100 rounded-xl space-y-2 shrink-0">
                    <div className="flex items-center justify-between gap-2 text-red-700 font-black text-[10px] uppercase tracking-widest">
                      <label className="text-[10px] font-black text-red-700 uppercase tracking-widest block">🗑️ Borra Total</label>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          name="borraTotal"
                          value={formData.borraTotal || ''}
                          onChange={handleChange}
                          className="w-20 bg-white border border-red-200 rounded-lg px-2 py-0.5 text-xs font-black text-red-600 text-right h-6"
                          placeholder="0"
                        />
                        <span className="text-[10px] font-bold text-slate-400">Kg</span>
                      </div>
                    </div>
                    {formData.borraTotal > 0 && (
                      <div className="space-y-1.5 pt-1.5 border-t border-dashed border-red-150">
                        <label className="text-[9px] font-black uppercase text-slate-700 flex items-center justify-between">
                          <span>✍️ Justificativa Detalhada da Perda:</span>
                          <span className="text-[8px] text-red-600 font-bold lowercase">*descreva como e por que aconteceu</span>
                        </label>
                        <ReasonInputWithSave
                          category={`${launchSectorPrefix}_borra_manual`}
                          value={(formData.borraTotalMotivo || '').replace(/^\[[^\]]+\]\s*:?\s*/, '')}
                          onChange={(val) => {
                            setFormData((prev) => ({
                              ...prev,
                              borraTotalMotivo: val,
                            }));
                          }}
                          placeholder="Descreva detalhadamente como e por que aconteceu a perda de Borra..."
                          loggedUserName={formData.operator || 'Sistema'}
                          hideLabel={true}
                          aiContext="Justificativa de Perda de Borra Total"
                          inputClassName="!py-1.5 !text-[11px]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* COLUNA 3: TEMPOS DE PARADA & RANKING */}
              <div className={`${formData.isStandaloneDowntime ? 'lg:col-span-5' : ''} space-y-2`}>
                <div className="p-2.5 bg-slate-100/70 border border-slate-200 rounded-xl space-y-2 shadow-2xs flex-1 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5 text-slate-700 font-black text-[10px] uppercase tracking-widest border-b border-slate-200 pb-1">
                    <span className="flex items-center gap-1.5"><Clock size={13} /> Tempos de Parada</span>
                    <span className="text-[9px] text-slate-500 font-bold">{totalParadas} min</span>
                  </div>

                  {/* Caixa de Seleção da Categoria de Parada */}
                  <div className="bg-white p-1.5 rounded-lg border border-slate-200 shadow-2xs space-y-1">
                    <label htmlFor="stopCategorySelect" className="text-[9px] font-black text-slate-500 uppercase tracking-wider block">
                      Selecione a Categoria:
                    </label>
                    <select
                      id="stopCategorySelect"
                      value={selectedStopCategory}
                      onChange={(e) => setSelectedStopCategory(e.target.value as any)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-xs font-black text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="manutencao">
                        🔧 Manutenção {manutencaoStops.length > 0 ? `(${manutencaoMinCalculado} min)` : ''}
                      </option>
                      {(!formData.isMaintenanceEntry || formData.isStandaloneDowntime) && (
                        <>
                          <option value="processo">
                            ⚙️ Processo {processoStops.length > 0 ? `(${processoMinCalculado} min)` : ''}
                          </option>
                          <option value="outros">
                            📦 Outros {outrosStops.length > 0 ? `(${outrosMinCalculado} min)` : ''}
                          </option>
                          <option value="todas">
                            📋 Mostrar Todas as Paradas ({totalParadas} min)
                          </option>
                        </>
                      )}
                    </select>
                  </div>

                  {/* Datalists de sugestões extraídas do banco */}
                  <datalist id="datalist-manutencao-reasons">
                    {downtimeSuggestions.manutencao.map((r, i) => (
                      <option key={i} value={r} />
                    ))}
                  </datalist>
                  <datalist id="datalist-processo-reasons">
                    {downtimeSuggestions.processo.map((r, i) => (
                      <option key={i} value={r} />
                    ))}
                  </datalist>
                  <datalist id="datalist-outros-reasons">
                    {downtimeSuggestions.outros.map((r, i) => (
                      <option key={i} value={r} />
                    ))}
                  </datalist>

                  <div className="space-y-1.5">
                    {/* Seção Manutenção */}
                    {(selectedStopCategory === 'manutencao' || selectedStopCategory === 'todas') && (
                      <div className="p-2 bg-white border border-slate-150 rounded-lg space-y-1.5 shadow-2xs">
                        <div className="flex justify-between items-center border-b border-slate-100 pb-1">
                          <div className="flex items-center gap-1 text-orange-600 font-black text-[9px] uppercase tracking-wider">
                            <Wrench size={11} /> Manutenção
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAddStop('manutencao', true)}
                              className="inline-flex items-center gap-0.5 text-[8px] font-black text-amber-800 hover:text-amber-900 uppercase bg-amber-100 hover:bg-amber-200 border border-amber-300 px-1.5 py-0.5 rounded cursor-pointer"
                              title="Lançar parada avulsa digitando minutos livres"
                            >
                              <Zap size={9} /> + Minutos
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddStop('manutencao', false)}
                              className="inline-flex items-center gap-0.5 text-[8px] font-black text-blue-600 hover:text-blue-700 uppercase bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded cursor-pointer"
                              title="Lançar parada por horário de início e fim"
                            >
                              <Clock size={9} /> + Horário
                            </button>
                          </div>
                        </div>
                        
                        {manutencaoStops.length === 0 ? (
                          formData.isMaintenanceEntry ? (
                            <div className="p-2.5 bg-orange-50/70 border border-orange-200 rounded-xl space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[9px] font-black uppercase text-orange-800">
                                  ✍️ Motivo da Parada por Manutenção:
                                </label>
                                <span className="text-[8px] font-bold text-orange-600">
                                  Informe o motivo e o tempo de parada
                                </span>
                              </div>
                              <ReasonInputWithSave
                                value=""
                                onChange={(val) => {
                                  if (!val) return;
                                  setManutencaoStops([{
                                    id: `stop-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                                    de: '',
                                    ate: '',
                                    motivo: val,
                                    explicacao: val,
                                    justification: val,
                                    isAvulso: false,
                                    durationMinutes: 0
                                  }]);
                                }}
                                category={`${launchSectorPrefix}_paradas_manutencao`}
                                placeholder="Digite o motivo da parada por manutenção ou selecione da relação..."
                                multiline={false}
                                hideLabel={true}
                                loggedUserName={formData.operator || 'Sistema'}
                              />
                            </div>
                          ) : (
                            <p className="text-[9px] font-bold text-slate-400 italic text-center py-1">Sem paradas de manutenção</p>
                          )
                        ) : (
                          <div className="space-y-1.5">
                            {manutencaoStops.map((stop) => (
                              <StopItemCard
                                key={stop.id}
                                stop={stop}
                                type="manutencao"
                                sectorPrefix={launchSectorPrefix}
                                onUpdate={(id, field, value) => handleUpdateStop('manutencao', id, field, value)}
                                onRemove={(id) => handleRemoveStop('manutencao', id)}
                              />
                            ))}
                          </div>
                        )}
                        <div className="flex justify-between items-center pt-1 border-t border-slate-50 text-[8px] font-black text-slate-400 uppercase">
                          <span>Subtotal Manutenção</span>
                          <span className="text-slate-700 font-bold">{manutencaoMinCalculado} min</span>
                        </div>
                      </div>
                    )}

                    {(!formData.isMaintenanceEntry || formData.isStandaloneDowntime) && (
                      <>
                        {/* Seção Processo */}
                        {(selectedStopCategory === 'processo' || selectedStopCategory === 'todas') && (
                          <div className="p-2 bg-white border border-slate-150 rounded-lg space-y-1.5 shadow-2xs">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-1">
                              <div className="flex items-center gap-1 text-blue-600 font-black text-[9px] uppercase tracking-wider">
                                <Layers size={11} /> Processo
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleAddStop('processo', true)}
                                  className="inline-flex items-center gap-0.5 text-[8px] font-black text-amber-800 hover:text-amber-900 uppercase bg-amber-100 hover:bg-amber-200 border border-amber-300 px-1.5 py-0.5 rounded cursor-pointer"
                                  title="Lançar parada avulsa digitando minutos livres"
                                >
                                  <Zap size={9} /> + Minutos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAddStop('processo', false)}
                                  className="inline-flex items-center gap-0.5 text-[8px] font-black text-blue-600 hover:text-blue-700 uppercase bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded cursor-pointer"
                                  title="Lançar parada por horário de início e fim"
                                >
                                  <Clock size={9} /> + Horário
                                </button>
                              </div>
                            </div>
                            
                            {processoStops.length === 0 ? (
                              <p className="text-[9px] font-bold text-slate-400 italic text-center py-1">Sem paradas de processo</p>
                            ) : (
                              <div className="space-y-1.5">
                                {processoStops.map((stop) => (
                                  <StopItemCard
                                    key={stop.id}
                                    stop={stop}
                                    type="processo"
                                    sectorPrefix={launchSectorPrefix}
                                    onUpdate={(id, field, value) => handleUpdateStop('processo', id, field, value)}
                                    onRemove={(id) => handleRemoveStop('processo', id)}
                                  />
                                ))}
                              </div>
                            )}
                            <div className="flex justify-between items-center pt-1 border-t border-slate-50 text-[8px] font-black text-slate-400 uppercase">
                              <span>Subtotal Processo</span>
                              <span className="text-slate-700 font-bold">{processoMinCalculado} min</span>
                            </div>
                          </div>
                        )}

                        {/* Seção Outros */}
                        {(selectedStopCategory === 'outros' || selectedStopCategory === 'todas') && (
                          <div className="p-2 bg-white border border-slate-150 rounded-lg space-y-1.5 shadow-2xs">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-1">
                              <div className="flex items-center gap-1 text-slate-600 font-black text-[9px] uppercase tracking-wider">
                                <Package size={11} /> Outros
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleAddStop('outros', true)}
                                  className="inline-flex items-center gap-0.5 text-[8px] font-black text-amber-800 hover:text-amber-900 uppercase bg-amber-100 hover:bg-amber-200 border border-amber-300 px-1.5 py-0.5 rounded cursor-pointer"
                                  title="Lançar parada avulsa digitando minutos livres"
                                >
                                  <Zap size={9} /> + Minutos
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAddStop('outros', false)}
                                  className="inline-flex items-center gap-0.5 text-[8px] font-black text-blue-600 hover:text-blue-700 uppercase bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded cursor-pointer"
                                  title="Lançar parada por horário de início e fim"
                                >
                                  <Clock size={9} /> + Horário
                                </button>
                              </div>
                            </div>
                            
                            {outrosStops.length === 0 ? (
                              <p className="text-[9px] font-bold text-slate-400 italic text-center py-1">Sem outras paradas</p>
                            ) : (
                              <div className="space-y-1.5">
                                {outrosStops.map((stop) => (
                                  <StopItemCard
                                    key={stop.id}
                                    stop={stop}
                                    type="outros"
                                    sectorPrefix={launchSectorPrefix}
                                    onUpdate={(id, field, value) => handleUpdateStop('outros', id, field, value)}
                                    onRemove={(id) => handleRemoveStop('outros', id)}
                                  />
                                ))}
                              </div>
                            )}
                            <div className="flex justify-between items-center pt-1 border-t border-slate-50 text-[8px] font-black text-slate-400 uppercase">
                              <span>Subtotal Outros</span>
                              <span className="text-slate-700 font-bold">{outrosMinCalculado} min</span>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="pt-1 border-t border-slate-200 flex justify-between items-center">
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Total Parado Geral</span>
                    <span className="text-xs font-black text-slate-800">{totalParadas} min</span>
                  </div>
                </div>

                {/* SLOT: LANÇAR OCORRÊNCIA DA META DE PRODUÇÃO (BÔNUS) */}
                <div className="p-3 bg-gradient-to-br from-amber-50/90 via-rose-50/40 to-amber-50/70 border-2 border-amber-300/80 rounded-2xl space-y-2.5 shadow-2xs">
                  {/* Header com Toggle */}
                  <div className="flex items-center justify-between border-b border-amber-200/80 pb-2 flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-xs">
                        <ShieldAlert size={15} className="text-slate-950" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-black text-amber-950 uppercase tracking-tight">
                            Lançar Ocorrência da Meta de Produção
                          </h4>
                          <span className="text-[8px] font-black uppercase px-1.5 py-0.2 rounded bg-amber-200/80 text-amber-900 border border-amber-300">
                            Bônus
                          </span>
                        </div>
                        <p className="text-[9px] text-amber-800/90 font-medium">
                          Vai direto para a Gestão de Bônus e para o Extrato do Colaborador
                        </p>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer bg-white px-2.5 py-1 rounded-xl border border-amber-300 hover:border-amber-400 hover:bg-amber-50/50 shadow-2xs transition-all">
                      <input
                        type="checkbox"
                        checked={formData.hasBonusOccurrence || false}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setFormData(prev => ({
                            ...prev,
                            hasBonusOccurrence: checked,
                            bonusOccurrenceType: checked ? (prev.bonusOccurrenceType || 'informacao_falsa') : '',
                            bonusOccurrenceDiscount: checked ? (prev.bonusOccurrenceDiscount || 100) : 0,
                            hasPenalty: checked,
                            infractionType: checked ? (prev.bonusOccurrenceType === 'informacao_falsa' ? '🚨 Informação Falsa (Desqualificação Imediata)' : `Ocorrência: ${prev.bonusOccurrenceType || 'informacao_falsa'}`) : '',
                            penaltyType: checked ? (prev.bonusOccurrenceType === 'informacao_falsa' ? 'disqualify' : 'deduction_percent') : 'deduction_kg',
                            deductionValue: checked ? (prev.bonusOccurrenceDiscount || 100) : 0,
                          }));
                        }}
                        className="w-4 h-4 text-amber-600 rounded border-amber-300 focus:ring-amber-500 cursor-pointer accent-amber-600"
                      />
                      <span className="text-[10px] font-black uppercase text-amber-950">
                        Lançar Ocorrência
                      </span>
                    </label>
                  </div>

                  {formData.hasBonusOccurrence && (
                    <div className="space-y-2.5 pt-0.5 animate-in fade-in duration-200">
                      {/* Resumo do Operador / Data */}
                      <div className="flex items-center justify-between bg-white/90 p-2 rounded-xl border border-amber-200/70 text-[10px]">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <span className="font-black text-slate-500 uppercase">Colaborador:</span>
                          <span className="font-black text-slate-900">{formData.operator || 'Operador não selecionado'}</span>
                          {formData.shift && (
                            <span className="text-[9px] font-bold text-slate-500">({formData.shift})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-slate-600 font-mono text-[9px] font-bold">
                          <span>{formData.date}</span>
                          <span>•</span>
                          <span className="text-amber-800 font-black">{formData.machine || 'Máquina'}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        {/* 1. Tipo de Ocorrência */}
                        <div className="sm:col-span-8 space-y-1">
                          <label className="text-[9px] font-black uppercase tracking-wider text-amber-950 flex items-center justify-between">
                            <span>Tipo de Ocorrência *</span>
                            <span className="text-[8px] text-amber-700 lowercase font-medium">selecione o motivo</span>
                          </label>
                          <select
                            value={formData.bonusOccurrenceType || 'informacao_falsa'}
                            onChange={(e) => {
                              const val = e.target.value;
                              const isNewLaunchRule = isNewBonusRulesDate(formData.date);
                              const defaultDiscount = getDefaultIncidentPenaltyPercent(val, formData.date);
                              
                              setFormData(prev => ({
                                ...prev,
                                bonusOccurrenceType: val,
                                bonusOccurrenceDiscount: defaultDiscount,
                                infractionType: val === 'informacao_falsa' 
                                  ? '🚨 Informação Falsa (Desqualificação Imediata)' 
                                  : val === 'uso_celular' && isNewLaunchRule
                                    ? '📱 Uso de Celular no Horário de Trabalho — Falta Grave (-100% + Advertência)'
                                    : val === 'uso_celular_reincidente'
                                      ? '📱 Uso de Celular Reincidente — Falta Grave (-100% + Advertência)'
                                      : val === 'parada_limpeza_nao_realizada'
                                        ? (isNewLaunchRule
                                            ? '🛑 Parada de Limpeza Não Realizada (-20% Bônus / -50% Ranking)'
                                            : '🛑 Parada de Limpeza Não Realizada (-50% Bônus / -50% Ranking)')
                                        : val === 'materia_prima_molhada'
                                          ? '💧 Abastecimento c/ Matéria-Prima Molhada (-20%)'
                                          : `Ocorrência: ${val}`,
                                penaltyType: defaultDiscount >= 100 ? 'disqualify' : 'deduction_percent',
                                deductionValue: defaultDiscount
                              }));
                            }}
                            className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/30 h-8 cursor-pointer shadow-2xs"
                          >
                            {isNewBonusRulesDate(formData.date) ? (
                              <>
                                <optgroup label="1. Qualidade, Erro Operacional e Apontamento (Desde 01/11/2026)">
                                  <option value="devolucao_externa">📦 Erro operacional — Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação. (-10% | Teto 10%)</option>
                                  <option value="reclamacao_interna">⚠️ Qualidade / Reclamação Interna (-20% | Teto 20%)</option>
                                  <option value="materia_prima_molhada">💧 Qualidade / Matéria-Prima Molhada (-20% | Teto 20%)</option>
                                  <option value="mau_preenchimento">📝 Mau Preenchimento de Apontamento (-10% | Teto 10%)</option>
                                </optgroup>
                                <optgroup label="2. RH, Segurança e Comportamento">
                                  <option value="atestado">🏥 Atestado Médico (-100% — Perda Total)</option>
                                  <option value="falta_injustificada">❌ Falta sem Justificativa (-100% — Perda Total)</option>
                                  <option value="atraso_injustificado">⏰ Atraso Não Justificado (-100% — Perda Total)</option>
                                  <option value="advertencia_escrita">⚠️ Medida Disciplinar / Advertência (-100% — Perda Total)</option>
                                  <option value="atraso_10min">⏰ RH: Atraso (-1% / 10 min | Teto 10%)</option>
                                  <option value="hora_extra_nao_autorizada">⏱️ RH: Hora Extra Não Autorizada (-1% / 10 min | Teto 10%)</option>
                                  <option value="atraso_justificado">⚠️ RH: Atraso Justificado (-5% | Teto 10%)</option>
                                  <option value="saida_mais_cedo">🚪 RH: Saída Antecipada Comunicada (-10% | Teto 10%)</option>
                                  <option value="saida_nao_comunicada">🚪 RH: Saída Não Comunicada (-10% | Teto 10%)</option>
                                  <option value="uso_celular">📱 Falta Grave: Uso de Celular no Trabalho (-100% + Advertência)</option>
                                  <option value="uso_celular_reincidente">📱 Falta Grave: Celular Reincidente (-100% + Advertência)</option>
                                  <option value="fumar_trabalho">🚬 Segurança: Fumar no Trabalho (-10% | Teto 10%)</option>
                                  <option value="fumar_reincidente">🚬 Falta Grave: Fumar Reincidente (-100%)</option>
                                  <option value="nao_uso_epi">🦺 Segurança: Não Uso de EPIs (-10% | Teto 10%)</option>
                                  <option value="nao_uso_epi_reincidente">🦺 Falta Grave: Não Uso de EPIs Reincidente (-100%)</option>
                                </optgroup>
                                <optgroup label="3. Paradas de Máquina &amp; Operacional">
                                  <option value="parada_limpeza_nao_realizada">🛑 Paradas: Limpeza Não Realizada (-20% Bônus / -50% Ranking)</option>
                                  <option value="limpeza_excessiva">⏱️ Paradas: Limpeza &gt; 30 min (0,5%/min até -20% Teto)</option>
                                  <option value="partida_demorada">⏳ Paradas: Partida Demorada (-15% | Teto 20%)</option>
                                  <option value="informacao_falsa">🚨 Informação Falsa / Fraude (-100% — Perda Total)</option>
                                  <option value="meta_maquina_nao_atingida">📉 Meta de Produção Não Atingida (-30%)</option>
                                  <option value="outra">📝 Outra Ocorrência Personalizada...</option>
                                </optgroup>
                              </>
                            ) : (
                              <>
                                <optgroup label="1. Qualidade &amp; Apontamento (Regra Pré-Nov/2026)">
                                  <option value="devolucao_externa">📦 Erro operacional — Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação. (-20%)</option>
                                  <option value="reclamacao_interna">⚠️ Reclamação Interna (-20%)</option>
                                  <option value="materia_prima_molhada">💧 Matéria-Prima Molhada (-20%)</option>
                                  <option value="mau_preenchimento">📝 Mau Preenchimento de Apontamento (-10%)</option>
                                </optgroup>
                                <optgroup label="2. RH, Segurança e Comportamento (Pré-Nov/2026)">
                                  <option value="atestado">🏥 Atestado Médico (-100%)</option>
                                  <option value="falta_injustificada">❌ Falta sem Justificativa (-100%)</option>
                                  <option value="atraso_injustificado">⏰ Atraso Sem Justificativa (-20%)</option>
                                  <option value="advertencia_escrita">⚠️ Medida Disciplinar / Advertência (-100%)</option>
                                  <option value="atraso_10min">⏰ Atraso (-1% / 10 min)</option>
                                  <option value="hora_extra_nao_autorizada">⏱️ Hora Extra Não Autorizada (-1% / 10 min)</option>
                                  <option value="atraso_justificado">⚠️ Atraso Justificado (-5%)</option>
                                  <option value="saida_mais_cedo">🚪 Saída Antecipada Comunicada (-10%)</option>
                                  <option value="saida_nao_comunicada">🚪 Saída Não Comunicada (-35%)</option>
                                  <option value="uso_celular">📱 Uso de Celular (-20%)</option>
                                  <option value="uso_celular_reincidente">📱 Celular Reincidente (-100%)</option>
                                  <option value="fumar_trabalho">🚬 Fumar no Trabalho (-20%)</option>
                                  <option value="fumar_reincidente">🚬 Fumar Reincidente (-100%)</option>
                                  <option value="nao_uso_epi">🦺 Não Uso de EPIs (-20%)</option>
                                  <option value="nao_uso_epi_reincidente">🦺 Não Uso de EPIs Reincidente (-100%)</option>
                                </optgroup>
                                <optgroup label="3. Paradas &amp; Operacional (Pré-Nov/2026)">
                                  <option value="parada_limpeza_nao_realizada">🛑 Parada de Limpeza Não Realizada (-50%)</option>
                                  <option value="limpeza_excessiva">⏱️ Limpeza &gt; 30 min (-20%)</option>
                                  <option value="partida_demorada">⏳ Partida Demorada (-15%)</option>
                                  <option value="informacao_falsa">🚨 Informação Falsa / Fraude (-100%)</option>
                                  <option value="meta_maquina_nao_atingida">📉 Meta de Máquina Não Atingida (-30%)</option>
                                  <option value="outra">📝 Outra Ocorrência Personalizada...</option>
                                </optgroup>
                              </>
                            )}
                          </select>
                        </div>

                        {/* 2. Desconto Aplicado (%) */}
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-[9px] font-black uppercase tracking-wider text-amber-950 block">
                            Desconto Aplicado
                          </label>
                          <div className="flex items-center gap-1 bg-white border border-amber-300 rounded-xl px-2 py-1 h-8 shadow-2xs">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={formData.bonusOccurrenceDiscount ?? 100}
                              onChange={(e) => {
                                const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                setFormData(prev => ({
                                  ...prev,
                                  bonusOccurrenceDiscount: val,
                                  deductionValue: val
                                }));
                              }}
                              className="w-full bg-transparent text-xs font-black text-rose-700 text-right outline-none"
                              placeholder="100"
                            />
                            <span className="text-xs font-black text-rose-700">%</span>
                          </div>
                        </div>
                      </div>

                      {formData.bonusOccurrenceType === 'devolucao_externa' && (
                        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-950 space-y-0.5">
                          <div className="font-black text-amber-900">Erro operacional</div>
                          <p className="text-amber-800 leading-snug">
                            Tudo relacionado a erro de operação: ação do operador na máquina, devolução externa e outros problemas de operação.
                          </p>
                        </div>
                      )}

                      {/* 3. Observação e Motivo */}
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase tracking-wider text-amber-950 flex items-center justify-between">
                          <span>Observação e Motivo *</span>
                          <span className="text-[8px] text-amber-700 font-bold lowercase">
                            *vai direto para o extrato do colaborador
                          </span>
                        </label>
                        <textarea
                          rows={2}
                          value={formData.bonusOccurrenceReason || ''}
                          onChange={(e) => setFormData(prev => ({
                            ...prev,
                            bonusOccurrenceReason: e.target.value,
                            penaltyReason: e.target.value
                          }))}
                          placeholder="Descreva o motivo da ocorrência (ex: Apontou parada mecânica indevida, desvio de eco de produção, atraso, etc.)..."
                          className="w-full bg-white border border-amber-300 rounded-xl p-2 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30 shadow-2xs resize-none"
                        />
                      </div>

                      {formData.bonusOccurrenceType === 'parada_limpeza_nao_realizada' && (
                        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-[10px] text-rose-900 flex items-start gap-2">
                          <AlertTriangle size={14} className="text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-black uppercase block">Parada de Limpeza Não Realizada:</span>
                            <span>Será aplicado desconto de 50% na produção deste dia <strong>exclusivamente para o Ranking de Produtividade do Operador</strong>. Os relatórios de produção, faturamento e estoque permanecem 100% inalterados.</span>
                          </div>
                        </div>
                      )}

                      {isErema && formData.bonusOccurrenceType === 'meta_maquina_nao_atingida' && (() => {
                        const eremaPreviewEval = evaluateEremaProductivityAndStops({
                          date: formData.date,
                          eremaDailyGoal: Number(formData.eremaDailyGoal) || (getEremaStandardGoal() || DEFAULT_EREMA_STANDARD_GOAL),
                          netWeight: Number(formData.netWeight) || 0,
                          ecoBM: Number(formData.ecoBM) || 0,
                          manutencaoMin: manutencaoMinCalculado || 0,
                          processoMin: processoMinCalculado || 0,
                          outrosMin: outrosMinCalculado || 0,
                          manutencaoMotivo: manutencaoStops.length > 0 ? JSON.stringify(manutencaoStops) : '',
                          processoMotivo: processoStops.length > 0 ? JSON.stringify(processoStops) : '',
                          outrosMotivo: outrosStops.length > 0 ? JSON.stringify(outrosStops) : '',
                        });
                        const eBase = eremaPreviewEval.baseGoalKg;
                        const abatedEremaMin = eremaPreviewEval.deductibleStopsMin;
                        const adjustedEremaGoal = eremaPreviewEval.effectiveGoalKg;
                        return (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-[10px] text-amber-950 space-y-1.5">
                          <div className="flex items-center justify-between font-black uppercase text-amber-900 border-b border-amber-200 pb-1">
                            <span className="flex items-center gap-1.5">
                              <Wrench size={13} className="text-orange-600" />
                              <span>Abatimento de Paradas na Meta da Erema:</span>
                            </span>
                            <span className="text-[9px] bg-amber-200/80 px-2 py-0.5 rounded text-amber-950 font-bold">
                              Turno 12h (720 min)
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[9px]">
                            <div className="bg-white p-1.5 rounded-lg border border-amber-200">
                              <span className="text-slate-400 block text-[7.5px] uppercase font-bold">Meta Base (12h):</span>
                              <span className="font-black text-slate-800">{formatWeight(eBase)}</span>
                            </div>
                            <div className="bg-white p-1.5 rounded-lg border border-amber-200">
                              <span className="text-orange-600 block text-[7.5px] uppercase font-bold">Paradas Manutenção:</span>
                              <span className="font-black text-orange-800">{eremaPreviewEval.deductibleManutMin} min</span>
                            </div>
                            <div className="bg-white p-1.5 rounded-lg border border-amber-200">
                              <span className="text-amber-600 block text-[7.5px] uppercase font-bold">Total Abatido:</span>
                              <span className="font-black text-amber-900">{abatedEremaMin} min</span>
                            </div>
                            <div className="bg-white p-1.5 rounded-lg border border-amber-200">
                              <span className="text-indigo-600 block text-[7.5px] uppercase font-bold">Meta Justa Ajustada:</span>
                              <span className="font-black text-indigo-950">{formatWeight(adjustedEremaGoal)}</span>
                            </div>
                          </div>
                          <p className="text-[8.5px] text-amber-800 font-medium italic">
                            * Paradas de Intervalo/Refeição já estão contabilizadas na meta e não geram abatimento{eremaPreviewEval.includedInGoalStopsMin > 0 ? ` (${eremaPreviewEval.includedInGoalStopsMin} min s/ abat.)` : ''}.
                            {eremaPreviewEval.noAbatementFaultStopsMin > 0 ? ` Paradas por Falha/Vacilo da Produção (${eremaPreviewEval.noAbatementFaultStopsMin} min) também NÃO abatem a meta.` : ''} As demais paradas (Manutenção, Processo e Outros/Energia) abatem 100% da meta diária.
                          </p>
                        </div>
                        );
                      })()}

                      {/* Rodapé informativo do slot */}
                      <div className="p-2 rounded-xl bg-amber-100/70 border border-amber-200/80 text-[9.5px] text-amber-900 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 size={13} className="text-emerald-700 shrink-0" />
                          <span>Não afeta o relatório de produção diária • Abate no bônus do mês</span>
                        </span>
                        <span className="font-mono font-bold text-rose-800">
                          Abatimento: {formData.bonusOccurrenceDiscount || 0}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {!isErema && !formData.isStandaloneDowntime && !formData.isMaintenanceEntry && (
              <ExtruderRecipeSection
                recipes={extruderRecipes}
                onChange={setExtruderRecipes}
                disabled={isReadOnly}
              />
            )}
            </>
          )}

          </div>

          {/* Static bottom action buttons bar - always fixed at the bottom of the screen */}
          <div className="shrink-0 bg-white border-t border-slate-200 px-3 md:px-5 py-2.5 flex gap-3 z-30 shadow-lg">
            <button
              type="button"
              onClick={() => {
                clearLaunchDraft(formData.machine);
                onClose();
              }}
              className="flex-1 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl font-black text-xs uppercase hover:bg-slate-50 transition-all cursor-pointer shadow-2xs"
            >
              {isReadOnly ? 'Fechar Visualização' : 'Cancelar'}
            </button>
            {isReadOnly ? (
              <button type="button" disabled className="flex-1 py-2.5 bg-slate-200 text-slate-500 rounded-xl font-black text-xs uppercase flex items-center justify-center gap-2 cursor-not-allowed border border-slate-300">
                Modo Leitura (Gravação Bloqueada)
              </button>
            ) : (
              <button type="submit" className="flex-1 py-2.5 bg-blue-600 text-white rounded-xl font-black text-xs uppercase shadow-md shadow-blue-500/20 hover:bg-blue-700 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer">
                <Save size={16} /> {initialData ? 'Atualizar Lançamento' : (pendingEntries.length > 1 ? `Salvar (${pendingEntries.length}) Lançamentos` : 'Salvar Lançamento')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default LaunchModal;
