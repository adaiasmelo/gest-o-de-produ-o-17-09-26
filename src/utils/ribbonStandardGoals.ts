// Matriz Técnica e Engenharia de Metas Diárias de Produtividade (m²)
// Baseado nos estudos técnicos consolidados das cortadoras Ghezzi, Lintech e Wutec
// Vigência da Escala 5×2 (07:30 às 11:30 / 12:30 às 16:54 — 504 min úteis / 8,4h): a partir de 16/12/2026
// Vigência anterior (< 16/12/2026): Turno Comercial 07:30 às 17:18 (528 min úteis / 8,8h)

export const DEFAULT_EREMA_STANDARD_GOAL = 2600; // Meta padrão por turno de 12 horas (2.600 kg = 2.6 t)

export const EREMA_STANDARD_GOAL_STORAGE_KEY = 'manupackaging_erema_standard_goal';
export const RIBBON_STANDARD_GOALS_STORAGE_KEY = 'manupackaging_ribbon_custom_matrix_v1';

/**
 * Data oficial de vigência da Escala 5×2 (504 min úteis / 8h24m — 07:30 às 11:30 e 12:30 às 16:54)
 * e das novas metas técnicas diárias do setor de Corte de Fita.
 */
export const RIBBON_5X2_EFFECTIVE_DATE = '2026-12-16';
export const RIBBON_5X2_USEFUL_MINUTES = 504;
export const RIBBON_5X2_USEFUL_HOURS = 8.4;
export const RIBBON_5X2_GROSS_MINUTES = 564; // 07:30 às 16:54 (9h24m com 1h de intervalo)
export const RIBBON_5X2_END_TIME = '16:54';

export const RIBBON_LEGACY_USEFUL_MINUTES = 528;
export const RIBBON_LEGACY_USEFUL_HOURS = 8.8;
export const RIBBON_LEGACY_GROSS_MINUTES = 588; // 07:30 às 17:18 (9h48m com 1h de intervalo)
export const RIBBON_LEGACY_END_TIME = '17:18';

export interface RibbonShiftScheduleConfig {
  is5x2: boolean;
  startTime: string;
  endTime: string;
  usefulMinutes: number;
  usefulHours: number;
  grossMinutes: number;
  shortHoursLabel: string;
  scheduleName: string;
  scheduleLabel: string;
  fullPeriodLabel: string;
}

/**
 * Indica se a data informada ('YYYY-MM-DD' ou 'YYYY-MM') está sob vigência da Escala 5×2 (>= 16/12/2026).
 * Quando nenhuma data é informada, assume a escala vigente atual (5×2).
 */
export function isRibbon5x2Schedule(dateStr?: string): boolean {
  if (!dateStr) return true;
  const clean = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
    return clean.substring(0, 10) >= RIBBON_5X2_EFFECTIVE_DATE;
  }
  if (/^\d{4}-\d{2}$/.test(clean)) {
    return clean >= RIBBON_5X2_EFFECTIVE_DATE.substring(0, 7);
  }
  return true;
}

/**
 * Retorna os parâmetros oficiais de jornada útil do setor de Corte de Fita para a data informada:
 * - A partir de 16/12/2026 (Escala 5×2): 07:30 às 16:54 (1h intervalo) = 504 min úteis (8,4h / 8h24m).
 * - Anterior a 16/12/2026 (Legado): 07:30 às 17:18 (1h intervalo) = 528 min úteis (8,8h / 8h48m).
 */
export function getRibbonShiftConfigForDate(dateStr?: string): RibbonShiftScheduleConfig {
  if (isRibbon5x2Schedule(dateStr)) {
    return {
      is5x2: true,
      startTime: '07:30',
      endTime: RIBBON_5X2_END_TIME,
      usefulMinutes: RIBBON_5X2_USEFUL_MINUTES,
      usefulHours: RIBBON_5X2_USEFUL_HOURS,
      grossMinutes: RIBBON_5X2_GROSS_MINUTES,
      shortHoursLabel: '8,4h',
      scheduleName: 'Escala 5×2',
      scheduleLabel: 'Escala 5×2 · 07:30–11:30 / 12:30–16:54 (504 min / 8,4h)',
      fullPeriodLabel: '07:30 às 16:54 • 504 min',
    };
  }
  return {
    is5x2: false,
    startTime: '07:30',
    endTime: RIBBON_LEGACY_END_TIME,
    usefulMinutes: RIBBON_LEGACY_USEFUL_MINUTES,
    usefulHours: RIBBON_LEGACY_USEFUL_HOURS,
    grossMinutes: RIBBON_LEGACY_GROSS_MINUTES,
    shortHoursLabel: '8,8h',
    scheduleName: 'Turno Anterior',
    scheduleLabel: 'Comercial Anterior · 07:30 às 17:18 (528 min / 8,8h)',
    fullPeriodLabel: '07:30 às 17:18 • 528 min',
  };
}

export function getEremaStandardGoal(): number {
  if (typeof window === 'undefined') return DEFAULT_EREMA_STANDARD_GOAL;
  try {
    const val = localStorage.getItem(EREMA_STANDARD_GOAL_STORAGE_KEY);
    if (val && !isNaN(Number(val)) && Number(val) > 0) {
      return Number(val);
    }
  } catch {}
  return DEFAULT_EREMA_STANDARD_GOAL;
}

export function saveEremaStandardGoal(val: number): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EREMA_STANDARD_GOAL_STORAGE_KEY, String(val));
  } catch {}
}

export interface TechnicalRibbonPreset {
  id: string;
  machine: 'Ghezzi' | 'Lintech' | 'Wultec';
  jumboCategory: '8000m' | '6000m' | 'all';
  materials: string[]; // ['AA38', 'Hotmelt', 'AR9'] ou ['AS50']
  widthMm?: number;
  lengthM?: number;
  formatLabel: string;
  dailyTargetM2: number;
  jumbosConsumed: number | string;
  setupsDescription: string;
  boxesDescription?: string;
  palletsDescription?: string;
  notes?: string;
}

/* ============================================================================
 * MATRIZES OFICIAIS VIGENTES — ESCALA 5×2 (504 MIN ÚTEIS / 8H24M)
 * Vigência: a partir de 16/12/2026 (07:30 às 11:30 / 12:30 às 16:54)
 * ============================================================================ */

// 1. Matriz Cortadora Rebobinadora GHEZZI — Escala 5×2 (33 rolos/ciclo, 48mm, 40 min setup, 504 min úteis)
export const GHEZZI_TECHNICAL_PRESETS: TechnicalRibbonPreset[] = [
  // A. Materiais 8.000m (AA38, Hotmelt, AR9 / AR45)
  {
    id: 'ghz-8k-40m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 40,
    formatLabel: '48 mm × 40 m (8.000m)',
    dailyTargetM2: 32077,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '232 cx (72/cx) · 4v e 579r',
    palletsDescription: '4v e 579r',
    notes: 'Escala 5×2 (504 min) · Jumbo 8.000m: AA38, Hotmelt e AR9'
  },
  {
    id: 'ghz-8k-45m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 45,
    formatLabel: '48 mm × 45 m (8.000m)',
    dailyTargetM2: 34054,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '218 cx (72/cx) · 3v e 3.670r',
    palletsDescription: '3v e 3.670r',
    notes: 'Escala 5×2 (504 min) · Jumbo 8.000m: AA38, Hotmelt e AR9'
  },
  {
    id: 'ghz-8k-50m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 50,
    formatLabel: '48 mm × 50 m (8.000m)',
    dailyTargetM2: 39454,
    jumbosConsumed: 4,
    setupsDescription: '3 Setups (120 min)',
    boxesDescription: '228 cx (72/cx) · 4v e 311r',
    palletsDescription: '4v e 311r',
    notes: 'Escala 5×2 (504 min) · Jumbo 8.000m: AA38, Hotmelt e AR9'
  },
  {
    id: 'ghz-8k-80m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 80,
    formatLabel: '48 mm × 80 m (8.000m)',
    dailyTargetM2: 52050,
    jumbosConsumed: 5,
    setupsDescription: '4 Setups (160 min)',
    boxesDescription: '188 cx (72/cx) · 3v e 1.459r',
    palletsDescription: '3v e 1.459r',
    notes: 'Escala 5×2 (504 min) · Jumbo 8.000m: AA38, Hotmelt e AR9'
  },
  {
    id: 'ghz-8k-90m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 90,
    formatLabel: '48 mm × 90 m (8.000m)',
    dailyTargetM2: 68230,
    jumbosConsumed: 6,
    setupsDescription: '4 Setups (160 min)',
    boxesDescription: '219 cx (72/cx) · 3v e 3.698r',
    palletsDescription: '3v e 3.698r',
    notes: 'Escala 5×2 (504 min) · Jumbo 8.000m: AA38, Hotmelt e AR9'
  },
  {
    id: 'ghz-8k-100m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 100,
    formatLabel: '48 mm × 100 m (8.000m)',
    dailyTargetM2: 64205,
    jumbosConsumed: 5,
    setupsDescription: '5 Setups (200 min)',
    boxesDescription: '185 cx (72/cx) · 3v e 1.280r',
    palletsDescription: '3v e 1.280r',
    notes: 'Escala 5×2 (504 min) · Jumbo 8.000m: Alta produtividade'
  },
  {
    id: 'ghz-8k-1200m',
    machine: 'Ghezzi',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 48,
    lengthM: 1200,
    formatLabel: '48 mm × 1200 m Ind. (8.000m)',
    dailyTargetM2: 41518,
    jumbosConsumed: 4,
    setupsDescription: '3 Setups (120 min)',
    boxesDescription: '120 cx (6/cx) · 1v e 289r',
    palletsDescription: '1v e 289r',
    notes: 'Escala 5×2 (504 min) · Industrial 1.200m'
  },

  // B. Material AS50 (50 micras, Jumbo exclusivo de 6.000m)
  {
    id: 'ghz-6k-40m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 40,
    formatLabel: '48 mm × 40 m (AS50 - 6.000m)',
    dailyTargetM2: 29051,
    jumbosConsumed: 3,
    setupsDescription: '3 Setups (120 min)',
    boxesDescription: '210 cx (72/cx) · 3v e 3.035r',
    palletsDescription: '3v e 3.035r',
    notes: 'Escala 5×2 (504 min) · AS50 (50 micras) Jumbo 6.000m'
  },
  {
    id: 'ghz-6k-45m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 45,
    formatLabel: '48 mm × 45 m (AS50 - 6.000m)',
    dailyTargetM2: 30841,
    jumbosConsumed: 4,
    setupsDescription: '3 Setups (120 min)',
    boxesDescription: '198 cx (72/cx) · 3v e 2.182r',
    palletsDescription: '3v e 2.182r',
    notes: 'Escala 5×2 (504 min) · AS50 (50 micras) Jumbo 6.000m'
  },
  {
    id: 'ghz-6k-50m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 50,
    formatLabel: '48 mm × 50 m (AS50 - 6.000m)',
    dailyTargetM2: 39454,
    jumbosConsumed: 5,
    setupsDescription: '3 Setups (120 min)',
    boxesDescription: '228 cx (72/cx) · 4v e 311r',
    palletsDescription: '4v e 311r',
    notes: 'Escala 5×2 (504 min) · AS50 (50 micras) Jumbo 6.000m'
  },
  {
    id: 'ghz-6k-80m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 80,
    formatLabel: '48 mm × 80 m (AS50 - 6.000m)',
    dailyTargetM2: 52050,
    jumbosConsumed: 6,
    setupsDescription: '4 Setups (160 min)',
    boxesDescription: '188 cx (72/cx) · 3v e 1.459r',
    palletsDescription: '3v e 1.459r',
    notes: 'Escala 5×2 (504 min) · AS50 (50 micras) Jumbo 6.000m'
  },
  {
    id: 'ghz-6k-90m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 90,
    formatLabel: '48 mm × 90 m (AS50 - 6.000m)',
    dailyTargetM2: 60297,
    jumbosConsumed: 7,
    setupsDescription: '5 Setups (200 min)',
    boxesDescription: '194 cx (72/cx) · 3v e 1.862r',
    palletsDescription: '3v e 1.862r',
    notes: 'Escala 5×2 (504 min) · AS50 (50 micras) Jumbo 6.000m'
  },
  {
    id: 'ghz-6k-100m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 100,
    formatLabel: '48 mm × 100 m (AS50 - 6.000m)',
    dailyTargetM2: 64205,
    jumbosConsumed: 7,
    setupsDescription: '5 Setups (200 min)',
    boxesDescription: '185 cx (72/cx) · 3v e 1.280r',
    palletsDescription: '3v e 1.280r',
    notes: 'Escala 5×2 (504 min) · AS50 (50 micras) Jumbo 6.000m'
  },
  {
    id: 'ghz-6k-1200m',
    machine: 'Ghezzi',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 48,
    lengthM: 1200,
    formatLabel: '48 mm × 1200 m Ind. (AS50 - 6.000m)',
    dailyTargetM2: 41518,
    jumbosConsumed: 5,
    setupsDescription: '3 Setups (120 min)',
    boxesDescription: '120 cx (6/cx) · 1v e 289r',
    palletsDescription: '1v e 289r',
    notes: 'Escala 5×2 (504 min) · AS50 Industrial 1.200m'
  }
];

// 2. Matriz Cortadora LINTECH — Escala 5×2 (2 eixos, Jumbo 1600mm x 8.000m BOPP 38 mic, 40 min setup, 504 min úteis)
export const LINTECH_TECHNICAL_PRESETS: TechnicalRibbonPreset[] = [
  // Largura 24mm (67 rolos/ciclo | 3x arruelas)
  {
    id: 'lin-24-100m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 24,
    lengthM: 100,
    formatLabel: '24 mm × 100 m (67 rolos/ciclo)',
    dailyTargetM2: 26253,
    jumbosConsumed: 2,
    setupsDescription: '1 Setup (40 min)',
    boxesDescription: '2v e 2.875r',
    palletsDescription: '2v e 2.875r',
    notes: 'Escala 5×2 (504 min) · Alta carga manual (3x arruelas)'
  },
  {
    id: 'lin-24-90m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 24,
    lengthM: 90,
    formatLabel: '24 mm × 90 m (67 rolos/ciclo)',
    dailyTargetM2: 24159,
    jumbosConsumed: 2,
    setupsDescription: '1 Setup (40 min)',
    boxesDescription: '2v e 3.121r',
    palletsDescription: '2v e 3.121r',
    notes: 'Escala 5×2 (504 min) · Alta carga manual (3x arruelas)'
  },
  {
    id: 'lin-24-40m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 24,
    lengthM: 40,
    formatLabel: '24 mm × 40 m (67 rolos/ciclo)',
    dailyTargetM2: 13141,
    jumbosConsumed: 1,
    setupsDescription: '0 Setups (1 jumbo)',
    boxesDescription: '3v e 1.593r',
    palletsDescription: '3v e 1.593r',
    notes: 'Escala 5×2 (504 min) · Alta carga manual (3x arruelas)'
  },

  // Largura 36mm (43 rolos/ciclo | 2x arruelas)
  {
    id: 'lin-36-100m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 36,
    lengthM: 100,
    formatLabel: '36 mm × 100 m (43 rolos/ciclo)',
    dailyTargetM2: 28083,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '1v e 3.769r',
    palletsDescription: '1v e 3.769r',
    notes: 'Escala 5×2 (504 min) · Média carga manual (2x arruelas)'
  },
  {
    id: 'lin-36-90m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 36,
    lengthM: 90,
    formatLabel: '36 mm × 90 m (43 rolos/ciclo)',
    dailyTargetM2: 25969,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '1v e 3.983r',
    palletsDescription: '1v e 3.983r',
    notes: 'Escala 5×2 (504 min) · Média carga manual (2x arruelas)'
  },
  {
    id: 'lin-36-40m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 36,
    lengthM: 40,
    formatLabel: '36 mm × 40 m (43 rolos/ciclo)',
    dailyTargetM2: 14644,
    jumbosConsumed: 2,
    setupsDescription: '1 Setup (40 min)',
    boxesDescription: '2v e 2.105r',
    palletsDescription: '2v e 2.105r',
    notes: 'Escala 5×2 (504 min) · Média carga manual (2x arruelas)'
  },

  // Largura 45mm (35 rolos/ciclo)
  {
    id: 'lin-45-100m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 45,
    lengthM: 100,
    formatLabel: '45 mm × 100 m (35 rolos/ciclo)',
    dailyTargetM2: 36445,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '2v e 35r',
    palletsDescription: '2v e 35r',
    notes: 'Escala 5×2 (504 min) · Carga padrão (35 rolos)'
  },
  {
    id: 'lin-45-90m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 45,
    lengthM: 90,
    formatLabel: '45 mm × 90 m (35 rolos/ciclo)',
    dailyTargetM2: 33959,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '2v e 321r',
    palletsDescription: '2v e 321r',
    notes: 'Escala 5×2 (504 min) · Carga padrão (35 rolos)'
  },
  {
    id: 'lin-45-40m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 45,
    lengthM: 40,
    formatLabel: '45 mm × 40 m (35 rolos/ciclo)',
    dailyTargetM2: 12872,
    jumbosConsumed: 1,
    setupsDescription: '0 Setups (1 jumbo)',
    boxesDescription: '1v e 3.119r',
    palletsDescription: '1v e 3.119r',
    notes: 'Escala 5×2 (504 min) · Carga alta no 40m (35 rolos)'
  },

  // Largura 72mm (21 rolos/ciclo | 1x arruelas)
  {
    id: 'lin-72-100m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 72,
    lengthM: 100,
    formatLabel: '72 mm × 100 m (21 rolos/ciclo)',
    dailyTargetM2: 34988,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '1v e 827r',
    palletsDescription: '1v e 827r',
    notes: 'Escala 5×2 (504 min) · Carga padrão (1x arruelas)'
  },
  {
    id: 'lin-72-90m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 72,
    lengthM: 90,
    formatLabel: '72 mm × 90 m (21 rolos/ciclo)',
    dailyTargetM2: 32601,
    jumbosConsumed: 3,
    setupsDescription: '2 Setups (80 min)',
    boxesDescription: '1v e 999r',
    palletsDescription: '1v e 999r',
    notes: 'Escala 5×2 (504 min) · Carga padrão (1x arruelas)'
  },
  {
    id: 'lin-72-40m',
    machine: 'Lintech',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'],
    widthMm: 72,
    lengthM: 40,
    formatLabel: '72 mm × 40 m (21 rolos/ciclo)',
    dailyTargetM2: 19258,
    jumbosConsumed: 2,
    setupsDescription: '1 Setup (40 min)',
    boxesDescription: '1v e 2.655r',
    palletsDescription: '1v e 2.655r',
    notes: 'Escala 5×2 (504 min) · Carga padrão (1x arruelas)'
  }
];

// 3. Matriz Rebobinadora WUTEC / WULTEC — Escala 5×2 (2 eixos: 5+4 jumbinhos de 144mm x 1200m = 172,8 m²/jumbinho, setup 40 min/jumbo, 504 min úteis)
export const WUTEC_TECHNICAL_PRESETS: TechnicalRibbonPreset[] = [
  {
    id: 'wut-8k-1200m',
    machine: 'Wultec',
    jumboCategory: '8000m',
    materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'],
    widthMm: 144,
    lengthM: 1200,
    formatLabel: '144 mm × 1.200 m (AA38, Hotmelt, AR9 - 8.000m)',
    dailyTargetM2: 35129, // 384 min rodando (504 min - 3 setups × 40 min) = 203 jumbinhos (1v e 59r)
    jumbosConsumed: '3,17 (~4)',
    setupsDescription: '3 Setups (40 min cada / −120 min)',
    boxesDescription: '203 jumbinhos · 384 min líquidos · 1v e 59r',
    palletsDescription: '1v e 59r (1,41 pl)',
    notes: 'Escala 5×2 (504 min · setup 40 min) · 384 min rodando: 35.129 m²'
  },
  {
    id: 'wut-6k-1200m',
    machine: 'Wultec',
    jumboCategory: '6000m',
    materials: ['AS50', 'AS 50'],
    widthMm: 144,
    lengthM: 1200,
    formatLabel: '144 mm × 1.200 m (AS50 50µ - 6.000m)',
    dailyTargetM2: 31470, // 344 min rodando (504 min - 4 setups × 40 min) = 182 jumbinhos 100% 1ª linha (1v e 38r)
    jumbosConsumed: '4,05 (~4)',
    setupsDescription: '4 Setups (40 min cada / −160 min)',
    boxesDescription: '182 jumbinhos (100% 1ª linha) · 344 min líquidos · 1v e 38r',
    palletsDescription: '1v e 38r (1,26 pl)',
    notes: 'Escala 5×2 (504 min · setup 40 min) · 344 min rodando: 31.470 m² (sem emendas)'
  }
];

/* ============================================================================
 * MATRIZES HISTÓRICAS LEGADAS — ANTERIORES A 16/12/2026 (528 MIN / 8,8H)
 * Preservadas integralmente para manter fidelidade de lançamentos antigos
 * ============================================================================ */

export const GHEZZI_TECHNICAL_PRESETS_LEGACY_528: TechnicalRibbonPreset[] = [
  { id: 'ghz-8k-40m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 40, formatLabel: '48 mm × 40 m (8.000m)', dailyTargetM2: 31623, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', boxesDescription: '228 cx (72/cx)', palletsDescription: '4 Pallets + 4 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-8k-45m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 45, formatLabel: '48 mm × 45 m (8.000m)', dailyTargetM2: 33572, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', boxesDescription: '215 cx (72/cx)', palletsDescription: '3 Pallets + 47 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-8k-50m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 50, formatLabel: '48 mm × 50 m (8.000m)', dailyTargetM2: 38838, jumbosConsumed: 4, setupsDescription: '3 Setups (120 min)', boxesDescription: '224 cx (72/cx)', palletsDescription: '4 Pallets', notes: 'Turno anterior 528 min' },
  { id: 'ghz-8k-80m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 80, formatLabel: '48 mm × 80 m (8.000m)', dailyTargetM2: 51142, jumbosConsumed: 5, setupsDescription: '4 Setups (160 min)', boxesDescription: '184 cx (72/cx)', palletsDescription: '3 Pallets + 16 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-8k-90m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 90, formatLabel: '48 mm × 90 m (8.000m)', dailyTargetM2: 67040, jumbosConsumed: 6, setupsDescription: '4 Setups (160 min)', boxesDescription: '215 cx (72/cx)', palletsDescription: '3 Pallets + 47 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-8k-100m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 100, formatLabel: '48 mm × 100 m (8.000m)', dailyTargetM2: 71386, jumbosConsumed: 6, setupsDescription: '4 Setups (160 min)', boxesDescription: '206 cx (72/cx)', palletsDescription: '3 Pallets + 38 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-8k-1200m', machine: 'Ghezzi', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 48, lengthM: 1200, formatLabel: '48 mm × 1200 m Ind. (8.000m)', dailyTargetM2: 40870, jumbosConsumed: 4, setupsDescription: '3 Setups (120 min)', boxesDescription: '118 cx (6/cx)', palletsDescription: '1 Pallet + 46 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-40m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 40, formatLabel: '48 mm × 40 m (AS50 - 6.000m)', dailyTargetM2: 28597, jumbosConsumed: 3, setupsDescription: '3 Setups (120 min)', boxesDescription: '206 cx (72/cx)', palletsDescription: '3 Pallets + 38 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-45m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 45, formatLabel: '48 mm × 45 m (AS50 - 6.000m)', dailyTargetM2: 30359, jumbosConsumed: 4, setupsDescription: '3 Setups (120 min)', boxesDescription: '195 cx (72/cx)', palletsDescription: '3 Pallets + 27 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-50m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 50, formatLabel: '48 mm × 50 m (AS50 - 6.000m)', dailyTargetM2: 38838, jumbosConsumed: 4, setupsDescription: '3 Setups (120 min)', boxesDescription: '224 cx (72/cx)', palletsDescription: '4 Pallets', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-80m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 80, formatLabel: '48 mm × 80 m (AS50 - 6.000m)', dailyTargetM2: 51142, jumbosConsumed: 6, setupsDescription: '4 Setups (160 min)', boxesDescription: '184 cx (72/cx)', palletsDescription: '3 Pallets + 16 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-90m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 90, formatLabel: '48 mm × 90 m (AS50 - 6.000m)', dailyTargetM2: 59107, jumbosConsumed: 7, setupsDescription: '5 Setups (200 min)', boxesDescription: '190 cx (72/cx)', palletsDescription: '3 Pallets + 22 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-100m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 100, formatLabel: '48 mm × 100 m (AS50 - 6.000m)', dailyTargetM2: 62938, jumbosConsumed: 7, setupsDescription: '5 Setups (200 min)', boxesDescription: '182 cx (72/cx)', palletsDescription: '3 Pallets + 14 cx', notes: 'Turno anterior 528 min' },
  { id: 'ghz-6k-1200m', machine: 'Ghezzi', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 48, lengthM: 1200, formatLabel: '48 mm × 1200 m Ind. (AS50 - 6.000m)', dailyTargetM2: 40870, jumbosConsumed: 5, setupsDescription: '3 Setups (120 min)', boxesDescription: '118 cx (6/cx)', palletsDescription: '1 Pallet + 46 cx', notes: 'Turno anterior 528 min' }
];

export const LINTECH_TECHNICAL_PRESETS_LEGACY_528: TechnicalRibbonPreset[] = [
  { id: 'lin-24-100m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 24, lengthM: 100, formatLabel: '24 mm × 100 m (67 rolos/ciclo)', dailyTargetM2: 25728, jumbosConsumed: 2, setupsDescription: '1 Setup (40 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-24-90m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 24, lengthM: 90, formatLabel: '24 mm × 90 m (67 rolos/ciclo)', dailyTargetM2: 25408, jumbosConsumed: 2, setupsDescription: '1 Setup (40 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-24-40m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 24, lengthM: 40, formatLabel: '24 mm × 40 m (67 rolos/ciclo)', dailyTargetM2: 12864, jumbosConsumed: 1, setupsDescription: '0 Setups (1 jumbo)', notes: 'Turno anterior 528 min' },
  { id: 'lin-36-100m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 36, lengthM: 100, formatLabel: '36 mm × 100 m (43 rolos/ciclo)', dailyTargetM2: 29671, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-36-90m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 36, lengthM: 90, formatLabel: '36 mm × 90 m (43 rolos/ciclo)', dailyTargetM2: 27440, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-36-40m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 36, lengthM: 40, formatLabel: '36 mm × 40 m (43 rolos/ciclo)', dailyTargetM2: 15401, jumbosConsumed: 2, setupsDescription: '1 Setup (40 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-45-100m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 45, lengthM: 100, formatLabel: '45 mm × 100 m (35 rolos/ciclo)', dailyTargetM2: 37800, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-45-90m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 45, lengthM: 90, formatLabel: '45 mm × 90 m (35 rolos/ciclo)', dailyTargetM2: 35883, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-45-40m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 45, lengthM: 40, formatLabel: '45 mm × 40 m (35 rolos/ciclo)', dailyTargetM2: 12600, jumbosConsumed: 1, setupsDescription: '0 Setups (1 jumbo)', notes: 'Turno anterior 528 min' },
  { id: 'lin-72-100m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 72, lengthM: 100, formatLabel: '72 mm × 100 m (21 rolos/ciclo)', dailyTargetM2: 36288, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-72-90m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 72, lengthM: 90, formatLabel: '72 mm × 90 m (21 rolos/ciclo)', dailyTargetM2: 34448, jumbosConsumed: 3, setupsDescription: '2 Setups (80 min)', notes: 'Turno anterior 528 min' },
  { id: 'lin-72-40m', machine: 'Lintech', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45', 'BOPP 38'], widthMm: 72, lengthM: 40, formatLabel: '72 mm × 40 m (21 rolos/ciclo)', dailyTargetM2: 20255, jumbosConsumed: 2, setupsDescription: '1 Setup (40 min)', notes: 'Turno anterior 528 min' }
];

export const WUTEC_TECHNICAL_PRESETS_LEGACY_528: TechnicalRibbonPreset[] = [
  { id: 'wut-8k-1200m', machine: 'Wultec', jumboCategory: '8000m', materials: ['AA38', 'AA 38', 'HOTMELT', 'HOTMAILT', 'AR9', 'AR45'], widthMm: 144, lengthM: 1200, formatLabel: '144 mm × 1.200 m (AA38, Hotmelt, AR9 - 8.000m)', dailyTargetM2: 40090, jumbosConsumed: '3,58 Jumbos', setupsDescription: '3 Setups (20 min cada)', boxesDescription: '232 jumbinhos (205 perf. + 27 emenda)', palletsDescription: '1 Pallet + 88 jumbinhos (1,61 pl)', notes: 'Turno anterior 528 min' },
  { id: 'wut-6k-1200m', machine: 'Wultec', jumboCategory: '6000m', materials: ['AS50', 'AS 50'], widthMm: 144, lengthM: 1200, formatLabel: '144 mm × 1.200 m (AS50 50µ - 6.000m)', dailyTargetM2: 36806, jumbosConsumed: '4,74 Jumbos', setupsDescription: '4 Setups (20 min cada)', boxesDescription: '213 jumbinhos (100% 1ª linha)', palletsDescription: '1 Pallet + 69 jumbinhos (1,48 pl)', notes: 'Turno anterior 528 min' }
];

export const ALL_TECHNICAL_PRESETS: TechnicalRibbonPreset[] = [
  ...GHEZZI_TECHNICAL_PRESETS,
  ...LINTECH_TECHNICAL_PRESETS,
  ...WUTEC_TECHNICAL_PRESETS
];

/**
 * Normaliza o nome da máquina para as chaves canônicas da fita
 */
export function normalizeRibbonMachineKey(machineName: string | undefined): 'Ghezzi' | 'Lintech' | 'Wultec' | null {
  if (!machineName) return null;
  const m = machineName.toLowerCase().trim();
  if (m.includes('ghez')) return 'Ghezzi';
  if (m.includes('lin')) return 'Lintech';
  if (m.includes('wut') || m.includes('wult') || m.includes('rebobinad')) return 'Wultec';
  return null;
}

/**
 * Retorna a matriz de presets técnicos aplicável à máquina e à data informada:
 * - >= 16/12/2026: Escala 5×2 (504 min úteis / 8,4h)
 * - < 16/12/2026: Turno comercial anterior (528 min úteis / 8,8h)
 */
export function getTechnicalRibbonPresetsForMachine(
  machineName: string | undefined,
  dateStr?: string
): TechnicalRibbonPreset[] {
  const norm = normalizeRibbonMachineKey(machineName);
  if (!norm) return [];
  const use5x2 = isRibbon5x2Schedule(dateStr);
  if (norm === 'Ghezzi') {
    return use5x2 ? GHEZZI_TECHNICAL_PRESETS : GHEZZI_TECHNICAL_PRESETS_LEGACY_528;
  }
  if (norm === 'Lintech') {
    return use5x2 ? LINTECH_TECHNICAL_PRESETS : LINTECH_TECHNICAL_PRESETS_LEGACY_528;
  }
  return use5x2 ? WUTEC_TECHNICAL_PRESETS : WUTEC_TECHNICAL_PRESETS_LEGACY_528;
}

/**
 * Localiza a meta padrão técnica em m² baseada no modelo da máquina, material, dimensões e data
 */
export function findTechnicalRibbonPreset(params: {
  machine?: string;
  jumboType?: string;
  widthMm?: number;
  lengthM?: number;
  date?: string;
}): TechnicalRibbonPreset | null {
  const normMachine = normalizeRibbonMachineKey(params.machine);
  if (!normMachine) return null;

  const rawMat = (params.jumboType || '').toUpperCase().replace(/\s+/g, '');
  const isAS50 = rawMat.includes('AS50') || rawMat.includes('50');

  const width = Number(params.widthMm) || 0;
  const length = Number(params.lengthM) || 0;
  const machinePresets = getTechnicalRibbonPresetsForMachine(normMachine, params.date);

  if (normMachine === 'Wultec') {
    if (isAS50) {
      return machinePresets.find(p => p.id === 'wut-6k-1200m') || null;
    }
    return machinePresets.find(p => p.id === 'wut-8k-1200m') || null;
  }

  if (normMachine === 'Ghezzi') {
    const list = machinePresets.filter(p => isAS50 ? p.jumboCategory === '6000m' : p.jumboCategory === '8000m');
    if (length > 0) {
      const match = list.find(p => p.lengthM === length);
      if (match) return match;
    }
    return list.find(p => p.lengthM === 100) || list[0] || null;
  }

  if (normMachine === 'Lintech') {
    let sub = machinePresets;
    if (width > 0) {
      const matchWidth = sub.filter(p => p.widthMm === width);
      if (matchWidth.length > 0) sub = matchWidth;
    }
    if (length > 0) {
      const matchLen = sub.find(p => p.lengthM === length);
      if (matchLen) return matchLen;
    }
    return sub[0] || null;
  }

  return null;
}

/**
 * Calcula a diferença em horas entre dois horários "HH:mm"
 */
export function calcHoursBetween(start?: string, end?: string): number {
  if (!start || !end) return 0;
  const [h1, m1] = start.split(':').map(Number);
  const [h2, m2] = end.split(':').map(Number);
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
  let totalMin = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (totalMin < 0) totalMin += 24 * 60; // virada de turno
  return Math.max(0, Number((totalMin / 60).toFixed(2)));
}

export interface ProportionalItemCalculated {
  id: string;
  orderNumber?: string;
  jumboType: string;
  rollWidth?: number;
  rollLength?: number;
  formatLabel: string;
  startTime?: string;
  endTime?: string;
  durationHours: number;
  sharePercent: number; // ex: 25.0%
  producedM2: number;
  nominalTargetDailyM2: number; // Meta nominal de turno cheio (8,4h a partir de 16/12/2026; 8,8h anterior)
  proportionalTargetM2: number; // Meta líquida ajustada após rateio e abatimento de paradas
  attainmentPercent: number;
  hasMetGoal: boolean;
}

export interface ProportionalCalculationResult {
  isProportional: boolean;
  itemCount: number;
  nominalBaseTargetM2: number; // Meta nominal sem abatimento de paradas
  deductedStoppageTargetM2: number; // m² abatidos da meta devido às paradas registradas
  totalCompositeTargetM2: number; // Meta líquida justa final após abater paradas
  totalProducedM2: number;
  overallAttainmentPercent: number;
  totalHours: number;
  grossShiftHours: number; // Turno padrão (8,4h a partir de 16/12/2026; 8,8h anterior)
  stoppedMinutes: number; // Minutos parados apontados (almoço, intervalo, reunião, manutenção, etc.)
  stoppedHours: number; // Horas paradas
  netWorkingHours: number; // Horas produtivas líquidas disponíveis
  availabilityFactor: number; // Fator de disponibilidade OEE (netWorkingHours / grossShiftHours)
  hasMetOverallGoal: boolean;
  items: ProportionalItemCalculated[];
}

/**
 * Calcula os minutos totais de um conjunto de paradas
 */
export function calcStopsTotalMinutes(stops?: Array<{ de?: string; ate?: string; durationMinutes?: number; isAvulso?: boolean }>): number {
  if (!stops || !Array.isArray(stops)) return 0;
  return stops.reduce((sum, item) => {
    const manual = Number(item.durationMinutes);
    if (item.de === '07:30' && item.ate === '16:54' && manual === 504) {
      return sum + 504;
    }
    if (item.de === '07:30' && item.ate === '17:18' && manual === 528) {
      return sum + 528;
    }
    if (item.isAvulso || (!item.de && !item.ate)) {
      return sum + (isNaN(manual) ? 0 : manual);
    }
    if (item.de && item.ate) {
      const [h1, m1] = item.de.split(':').map(Number);
      const [h2, m2] = item.ate.split(':').map(Number);
      if (!isNaN(h1) && !isNaN(m1) && !isNaN(h2) && !isNaN(m2)) {
        let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
        if (diff < 0) diff += 24 * 60;
        return sum + (diff > 0 ? diff : (isNaN(manual) ? 0 : manual));
      }
    }
    return sum + (isNaN(manual) ? 0 : manual);
  }, 0);
}

/**
 * Calcula a meta composta proporcional do dia para cortes com múltiplos formatos/OPs/materiais
 * com abatimento proporcional de paradas de máquina (almoço, intervalos, reuniões, manutenção, processo, etc.).
 */
export function calculateProportionalRibbonGoals(params: {
  machine?: string;
  date?: string;
  items: Array<{
    id?: string;
    orderNumber?: string;
    jumboType?: string;
    rollWidth?: number;
    rollLength?: number;
    producedM2?: number;
    startTime?: string;
    endTime?: string;
    durationHours?: number;
  }>;
  stoppedMinutes?: number;
  fallbackTargetM2?: number;
  defaultShiftHours?: number;
}): ProportionalCalculationResult {
  const machine = params.machine || '';
  const rawItems = params.items || [];
  const shiftCfg = getRibbonShiftConfigForDate(params.date);
  const grossShiftHours = params.defaultShiftHours ?? shiftCfg.usefulHours;
  const fallback = params.fallbackTargetM2 || 50000;

  // 1. Calcula o impacto das paradas no tempo disponível do turno
  const stoppedMinutes = Math.max(0, Number(params.stoppedMinutes) || 0);
  const stoppedHours = Number((stoppedMinutes / 60).toFixed(2));
  const netWorkingHours = Math.max(0, Number((grossShiftHours - stoppedHours).toFixed(2)));

  // Fator de disponibilidade da máquina (entre 0 e 1)
  const availabilityFactor = grossShiftHours > 0
    ? Math.min(1, Math.max(0, netWorkingHours / grossShiftHours))
    : 1;

  if (rawItems.length === 0) {
    const adjustedTarget = Math.round(fallback * availabilityFactor);
    const deducted = Math.max(0, fallback - adjustedTarget);
    return {
      isProportional: false,
      itemCount: 0,
      nominalBaseTargetM2: fallback,
      deductedStoppageTargetM2: deducted,
      totalCompositeTargetM2: adjustedTarget,
      totalProducedM2: 0,
      overallAttainmentPercent: 0,
      totalHours: netWorkingHours,
      grossShiftHours,
      stoppedMinutes,
      stoppedHours,
      netWorkingHours,
      availabilityFactor: Number(availabilityFactor.toFixed(3)),
      hasMetOverallGoal: false,
      items: []
    };
  }

  // 2. Mapeia dados nominais e durações de cada OP/item
  const mapped = rawItems.map((it, idx) => {
    const id = it.id || `item_${idx}`;
    const preset = findTechnicalRibbonPreset({
      machine,
      jumboType: it.jumboType,
      widthMm: it.rollWidth,
      lengthM: it.rollLength,
      date: params.date,
    });

    const nominalTarget = preset?.dailyTargetM2 ?? fallback;
    const formatLabel = preset?.formatLabel || `${it.rollWidth || 48}mm × ${it.rollLength || 100}m (${it.jumboType || 'Fita'})`;

    let hours = Number(it.durationHours) || 0;
    if (hours <= 0 && it.startTime && it.endTime) {
      hours = calcHoursBetween(it.startTime, it.endTime);
    }

    const prod = Number(it.producedM2) || 0;

    return {
      id,
      orderNumber: it.orderNumber,
      jumboType: it.jumboType || 'AR9',
      rollWidth: it.rollWidth,
      rollLength: it.rollLength,
      formatLabel,
      startTime: it.startTime,
      endTime: it.endTime,
      specifiedHours: hours,
      producedM2: prod,
      nominalTargetDailyM2: nominalTarget
    };
  });

  const totalProd = mapped.reduce((acc, it) => acc + it.producedM2, 0);

  // 3. Se houver apenas 1 item/OP
  if (mapped.length === 1) {
    const single = mapped[0];
    const nominal = single.nominalTargetDailyM2;
    const adjustedTarget = Math.round(nominal * availabilityFactor);
    const deducted = Math.max(0, nominal - adjustedTarget);
    const pct = adjustedTarget > 0 ? (single.producedM2 / adjustedTarget) * 100 : 0;

    const itemCalc: ProportionalItemCalculated = {
      id: single.id,
      orderNumber: single.orderNumber,
      jumboType: single.jumboType,
      rollWidth: single.rollWidth,
      rollLength: single.rollLength,
      formatLabel: single.formatLabel,
      startTime: single.startTime,
      endTime: single.endTime,
      durationHours: single.specifiedHours || netWorkingHours,
      sharePercent: 100,
      producedM2: single.producedM2,
      nominalTargetDailyM2: nominal,
      proportionalTargetM2: adjustedTarget,
      attainmentPercent: Number(pct.toFixed(1)),
      hasMetGoal: single.producedM2 >= adjustedTarget && adjustedTarget > 0
    };

    return {
      isProportional: false,
      itemCount: 1,
      nominalBaseTargetM2: nominal,
      deductedStoppageTargetM2: deducted,
      totalCompositeTargetM2: adjustedTarget,
      totalProducedM2: single.producedM2,
      overallAttainmentPercent: Number(pct.toFixed(1)),
      totalHours: single.specifiedHours || netWorkingHours,
      grossShiftHours,
      stoppedMinutes,
      stoppedHours,
      netWorkingHours,
      availabilityFactor: Number(availabilityFactor.toFixed(3)),
      hasMetOverallGoal: single.producedM2 >= adjustedTarget && adjustedTarget > 0,
      items: [itemCalc]
    };
  }

  // 4. Múltiplos itens: cálculo proporcional ponderado com abatimento de paradas
  const hasAnyHours = mapped.some(it => it.specifiedHours > 0);
  let totalCalculatedHours = 0;
  let shares: number[] = [];

  const effectiveShiftToDistribute = netWorkingHours > 0 ? netWorkingHours : grossShiftHours;

  if (hasAnyHours) {
    const knownSum = mapped.reduce((acc, it) => acc + (it.specifiedHours > 0 ? it.specifiedHours : 0), 0);
    const unassignedCount = mapped.filter(it => !(it.specifiedHours > 0)).length;
    const remainingTime = Math.max(0, effectiveShiftToDistribute - knownSum);

    const filledHours = mapped.map(it => {
      if (it.specifiedHours > 0) return it.specifiedHours;
      return unassignedCount > 0 ? remainingTime / unassignedCount : 0;
    });

    totalCalculatedHours = filledHours.reduce((acc, h) => acc + h, 0) || effectiveShiftToDistribute;
    shares = filledHours.map(h => (totalCalculatedHours > 0 ? h / totalCalculatedHours : 1 / mapped.length));
  } else {
    const idealHours = mapped.map(it => {
      if (it.nominalTargetDailyM2 > 0 && it.producedM2 > 0) {
        return (it.producedM2 / it.nominalTargetDailyM2) * effectiveShiftToDistribute;
      }
      return 1;
    });

    const sumIdeal = idealHours.reduce((acc, h) => acc + h, 0);
    totalCalculatedHours = effectiveShiftToDistribute;
    shares = idealHours.map(h => (sumIdeal > 0 ? h / sumIdeal : 1 / mapped.length));
  }

  let nominalCompositeSum = 0;
  let adjustedCompositeSum = 0;

  const itemsResult: ProportionalItemCalculated[] = mapped.map((it, idx) => {
    const share = shares[idx] || 0;
    const sharePct = Number((share * 100).toFixed(1));

    const opNominalTarget = Math.round(it.nominalTargetDailyM2 * share);
    nominalCompositeSum += opNominalTarget;

    const proportionalTarget = Math.round(it.nominalTargetDailyM2 * share * availabilityFactor);
    adjustedCompositeSum += proportionalTarget;

    const attainment = proportionalTarget > 0 ? (it.producedM2 / proportionalTarget) * 100 : 0;
    const itemHours = hasAnyHours
      ? (it.specifiedHours > 0 ? it.specifiedHours : (totalCalculatedHours * share))
      : (totalCalculatedHours * share);

    return {
      id: it.id,
      orderNumber: it.orderNumber,
      jumboType: it.jumboType,
      rollWidth: it.rollWidth,
      rollLength: it.rollLength,
      formatLabel: it.formatLabel,
      startTime: it.startTime,
      endTime: it.endTime,
      durationHours: Number(itemHours.toFixed(2)),
      sharePercent: sharePct,
      producedM2: it.producedM2,
      nominalTargetDailyM2: it.nominalTargetDailyM2,
      proportionalTargetM2: proportionalTarget,
      attainmentPercent: Number(attainment.toFixed(1)),
      hasMetGoal: it.producedM2 >= proportionalTarget && proportionalTarget > 0
    };
  });

  const finalCompositeTarget = Math.max(1, adjustedCompositeSum);
  const deductedTotal = Math.max(0, nominalCompositeSum - finalCompositeTarget);
  const overallAttainment = finalCompositeTarget > 0 ? (totalProd / finalCompositeTarget) * 100 : 0;

  return {
    isProportional: true,
    itemCount: itemsResult.length,
    nominalBaseTargetM2: nominalCompositeSum,
    deductedStoppageTargetM2: deductedTotal,
    totalCompositeTargetM2: finalCompositeTarget,
    totalProducedM2: totalProd,
    overallAttainmentPercent: Number(overallAttainment.toFixed(1)),
    totalHours: Number(totalCalculatedHours.toFixed(1)),
    grossShiftHours,
    stoppedMinutes,
    stoppedHours,
    netWorkingHours,
    availabilityFactor: Number(availabilityFactor.toFixed(3)),
    hasMetOverallGoal: totalProd >= finalCompositeTarget && finalCompositeTarget > 0,
    items: itemsResult
  };
}
