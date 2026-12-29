import * as XLSX from 'xlsx';
import {
  StockLogisticsImportRecord,
  StockMaterial,
} from '../types/stockManagement';
import {
  classifyFactoryMaterial,
  inferDefaultMaterialUnit,
} from '../data/stockFactoryMaterialsSeed';
import { isKgUnit, normalizeUnit } from './stockManagementCalculations';

const MONTH_NAME_MAP: Record<string, number> = {
  JANEIRO: 1,
  JAN: 1,
  FEVEREIRO: 2,
  FEV: 2,
  MARCO: 3,
  MAR: 3,
  ABRIL: 4,
  ABR: 4,
  MAIO: 5,
  MAI: 5,
  JUNHO: 6,
  JUN: 6,
  JULHO: 7,
  JUL: 7,
  AGOSTO: 8,
  AGO: 8,
  SETEMBRO: 9,
  SET: 9,
  OUTUBRO: 10,
  OUT: 10,
  NOVEMBRO: 11,
  NOV: 11,
  DEZEMBRO: 12,
  DEZ: 12,
};

export interface LogisticsExcelItemRow {
  code: string;
  normalizedCode: string;
  description: string;
  matrizQty: number;
  galpaoQty: number;
  totalQty: number;
  sectionCategoryHint?: string;
}

export interface LogisticsExcelDateColumnOption {
  id: string; // `${sheetName}__${dateIso}__${matrizCol}`
  sheetName: string;
  sheetMonth: number | null;
  dateIso: string; // YYYY-MM-DD
  matrizCol: number;
  galpaoCol: number;
  hasGalpaoSplit?: boolean;
  filledCellsCount: number;
  nonZeroItemsCount: number;
  items: LogisticsExcelItemRow[];
}

export interface ParsedLogisticsWorkbook {
  fileName: string;
  allSheets: string[];
  monthSheetsDetected: string[];
  dateOptions: LogisticsExcelDateColumnOption[];
  defaultOptionId: string;
  warnings: string[];
}

export interface LogisticsImportPreviewItem {
  code: string;
  normalizedCode: string;
  description: string;
  existingMaterialId?: string;
  existingMaterialName?: string;
  status: 'atualizar' | 'novo';
  category: string;
  unit: string;
  prevMatrizQty: number | null;
  prevGalpaoQty: number | null;
  matrizQty: number;
  galpaoQty: number;
  totalQty: number;
}

export interface LogisticsImportPreview {
  fileName: string;
  sheetName: string;
  countDate: string;
  totalItemsInFile: number;
  updatedCount: number;
  createdCount: number;
  unchangedExistingCount: number;
  totalMatrizKg: number;
  totalGalpaoKg: number;
  totalGeneralKg: number;
  totalMatrizUn: number;
  totalGalpaoUn: number;
  totalGeneralUn: number;
  items: LogisticsImportPreviewItem[];
  duplicateCodesInFile: string[];
}

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeLogisticsCode(code: string): string {
  return String(code ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

export function buildLogisticsMaterialId(code: string): string {
  const slug = normalizeLogisticsCode(code)
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `mat-log-${slug || Date.now()}`;
}

function detectSheetMonth(sheetName: string): number | null {
  const clean = stripAccents(sheetName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .trim();
  if (!clean) return null;
  if (MONTH_NAME_MAP[clean]) return MONTH_NAME_MAP[clean];
  const tokens = clean.split(/\s+/);
  for (const tok of tokens) {
    if (MONTH_NAME_MAP[tok]) return MONTH_NAME_MAP[tok];
  }
  for (const [key, num] of Object.entries(MONTH_NAME_MAP)) {
    if (key.length >= 4 && clean.includes(key)) return num;
  }
  return null;
}

function detectYearFromText(text: string): number | null {
  const m = String(text || '').match(/\b(20\d{2})\b/);
  return m ? Number(m[1]) : null;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const SHORT_MONTH_MAP: Record<string, number> = {
  JAN: 1,
  FEV: 2,
  FEB: 2,
  MAR: 3,
  ABR: 4,
  APR: 4,
  MAI: 5,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  AUG: 8,
  SET: 9,
  SEP: 9,
  OUT: 10,
  OCT: 10,
  NOV: 11,
  DEZ: 12,
  DEC: 12,
};

function parseExcelDateCell(
  raw: unknown,
  fallbackYear: number,
  sheetMonth: number | null,
  allowDayOnly = true
): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return toIsoDate(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Número serial do Excel (ex.: 46385 -> 2026-12-29)
    if (raw >= 30000 && raw <= 75000) {
      const ssfParse = (XLSX as any)?.SSF?.parse_date_code;
      if (typeof ssfParse === 'function') {
        const parsed = ssfParse(raw);
        if (parsed && parsed.y && parsed.m && parsed.d) {
          return toIsoDate(parsed.y, parsed.m, parsed.d);
        }
      }
      // Conversão matemática UTC padrão Excel 1900 (independe de XLSX.SSF)
      const utcMs = Date.UTC(1899, 11, 30) + Math.floor(raw) * 86400000;
      const dt = new Date(utcMs);
      return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    }
    // Apenas o número do dia dentro de uma aba mensal (1..31)
    if (allowDayOnly && sheetMonth && Number.isInteger(raw) && raw >= 1 && raw <= 31) {
      return toIsoDate(fallbackYear, sheetMonth, raw);
    }
    return null;
  }

  const text = String(raw).trim();
  if (!text) return null;

  // ISO YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // BR DD/MM/YYYY ou DD/MM/YY ou DD-MM-YYYY
  const brFullMatch = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/);
  if (brFullMatch) {
    const d = Number(brFullMatch[1]);
    const m = Number(brFullMatch[2]);
    let y = Number(brFullMatch[3]);
    if (y < 100) y += 2000;
    return toIsoDate(y, m, d);
  }

  // Texto com mês abreviado (ex.: 29-dez, 29/dez/2026, 29-Dec-26)
  const textMonthMatch = stripAccents(text)
    .toUpperCase()
    .match(/\b(\d{1,2})[\s./-]+([A-Z]{3,9})(?:[\s./-]+(\d{2,4}))?\b/);
  if (textMonthMatch) {
    const d = Number(textMonthMatch[1]);
    const mTok = textMonthMatch[2].slice(0, 3);
    const mNum = SHORT_MONTH_MAP[mTok] || MONTH_NAME_MAP[textMonthMatch[2]];
    if (mNum) {
      let y = textMonthMatch[3] ? Number(textMonthMatch[3]) : fallbackYear;
      if (y < 100) y += 2000;
      return toIsoDate(y, mNum, d);
    }
  }

  // BR DD/MM sem ano
  const brShortMatch = text.match(/\b(\d{1,2})[./-](\d{1,2})\b/);
  if (brShortMatch) {
    const d = Number(brShortMatch[1]);
    const m = Number(brShortMatch[2]);
    return toIsoDate(fallbackYear, m, d);
  }

  // Apenas dia numérico em aba mensal (ex.: "29" ou "Dia 29")
  if (allowDayOnly && sheetMonth) {
    const dayOnly = text.match(/^(?:DIA\s*)?(\d{1,2})$/i);
    if (dayOnly) {
      return toIsoDate(fallbackYear, sheetMonth, Number(dayOnly[1]));
    }
  }

  return null;
}

function hasExplicitYearInDateCell(raw: unknown): boolean {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return true;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 30000 && raw <= 75000) return true;
  const text = String(raw ?? '').trim();
  return /\b20\d{2}\b/.test(text) || /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/.test(text);
}

function parseNumericCell(raw: unknown): { value: number; filled: boolean } {
  if (raw === null || raw === undefined) {
    return { value: 0, filled: false };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { value: 0, filled: false };
    return { value: Number(raw.toFixed(2)), filled: true };
  }

  let s = String(raw).trim();
  if (!s || s === '-' || s === '—' || s === '–' || s.toUpperCase() === 'N/A') {
    return { value: 0, filled: false };
  }

  // Remove unidades comuns se vierem no texto (kg, un, etc.)
  s = s.replace(/\s*(kg|kgs|un|und|unid\.?)\s*$/i, '').replace(/\s+/g, '');

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      // Formato PT-BR: 76.245,50
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato US: 76,245.50
      s = s.replace(/,/g, '');
    }
  } else if (hasComma) {
    // 38469,7 ou 1,250,000
    const parts = s.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      s = s.replace(',', '.');
    } else if (parts.length > 2) {
      s = s.replace(/,/g, '');
    } else {
      // Caso ambíguo como "6,410": em planilhas BR costuma ser decimal (6,41) se < 4 dígitos,
      // mas no Excel real geralmente vem como number puro; tratamos vírgula como decimal BR.
      s = s.replace(',', '.');
    }
  } else if (hasDot) {
    // Formato PT-BR com separador de milhar sem decimais: "76.245" ou "1.250.000"
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
  }

  const parsed = Number(s);
  if (!Number.isFinite(parsed)) {
    return { value: 0, filled: false };
  }
  return { value: Number(parsed.toFixed(2)), filled: true };
}

function isHeaderCodeLabel(val: unknown): boolean {
  const s = stripAccents(String(val ?? ''))
    .trim()
    .toUpperCase()
    .replace(/[\s\-_.:/]+$/g, '')
    .replace(/\s+/g, ' ');
  return (
    s === 'CODIGO' ||
    s === 'COD' ||
    s.startsWith('CODIGO ') ||
    s.startsWith('CODIGO-') ||
    s.startsWith('COD ') ||
    s.startsWith('COD.')
  );
}

function isHeaderDescLabel(val: unknown): boolean {
  const s = stripAccents(String(val ?? ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  return (
    s === 'DESCRICAO' ||
    s === 'DESC' ||
    s === 'DESC.' ||
    s.startsWith('DESCRICAO') ||
    s.startsWith('DESC ') ||
    s.startsWith('DESC.') ||
    s === 'MATERIAL' ||
    s === 'PRODUTO' ||
    s === 'ITEM'
  );
}

function isLegacyMetaHeader(val: unknown): boolean {
  const s = stripAccents(String(val ?? ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  if (!s) return false;
  return (
    s === 'FAMILIA' ||
    s.startsWith('FAMILIA ') ||
    s === 'UN' ||
    s === 'UNID' ||
    s === 'UNID.' ||
    s === 'UNIDADE' ||
    s === 'CATEGORIA' ||
    s === 'GRUPO' ||
    s === 'SETOR' ||
    s === 'TIPO' ||
    s === 'OBS' ||
    s.startsWith('OBSERVA') ||
    s.startsWith('ESTOQUE MIN') ||
    s === 'MINIMO' ||
    s === 'SALDO' ||
    s === 'TOTAL'
  );
}

function isMatrizHeader(val: unknown): boolean {
  const s = stripAccents(String(val ?? ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  return s === 'MATRIZ' || s.startsWith('MATRIZ');
}

function isGalpaoHeader(val: unknown): boolean {
  const s = stripAccents(String(val ?? ''))
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  return (
    s.includes('GALPAO') ||
    s.includes('DEP:401') ||
    s.includes('DEP 401') ||
    s.includes('DEP.401') ||
    s.includes('DEP401') ||
    s.includes('DEPOSITO')
  );
}

function detectSectionCategoryLabel(codeText: string, descText: string): string | null {
  const combined = stripAccents(`${codeText} ${descText}`)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  if (!combined) return null;
  // Se parece um código de item (tem dígitos e pontos), não é cabeçalho de seção
  if (/\d+\.\d+/.test(codeText)) return null;

  // Subcabeçalho repetido no meio da planilha (ex.: "CODIGO-" | "DESCRIÇÃO MATÉRIA PRIMA")
  if (isHeaderCodeLabel(codeText) && isHeaderDescLabel(descText)) {
    const descUpper = stripAccents(descText).trim().toUpperCase().replace(/\s+/g, ' ');
    if (descUpper.includes('MATERIA-PRIMA') || descUpper.includes('MATERIA PRIMA') || descUpper.includes('RESINA')) {
      return 'Matéria-prima';
    }
    if (descUpper.includes('PRODUTO ACABADO') || descUpper.includes('ACABADO')) {
      return 'Produto acabado';
    }
    if (descUpper.includes('INSUMO')) {
      return 'Insumos';
    }
    return null;
  }

  if (
    combined === 'MATERIA-PRIMA' ||
    combined === 'MATERIA PRIMA' ||
    combined === 'MATERIAS-PRIMAS' ||
    combined === 'MATERIAS PRIMAS' ||
    combined === 'RESINAS'
  ) {
    return 'Matéria-prima';
  }
  if (combined === 'INSUMOS' || combined === 'INSUMO') {
    return 'Insumos';
  }
  if (
    combined === 'PRODUTO ACABADO' ||
    combined === 'PRODUTOS ACABADOS' ||
    combined === 'ACABADO'
  ) {
    return 'Produto acabado';
  }
  return null;
}

function inferCategoryForNewLogisticsItem(
  code: string,
  description: string,
  sectionHint?: string
): string {
  const c = normalizeLogisticsCode(code);
  const d = stripAccents(description || '').toUpperCase();
  const looksLikeRawMaterial =
    c.startsWith('20.40.') ||
    c.startsWith('20.10.') ||
    c.startsWith('30.20.10.26.') ||
    d.includes('RESINA') ||
    d.includes('POLIETILENO') ||
    d.includes('VISTAMAXX') ||
    d.includes('AUX. DE FLUXO') ||
    d.includes('ECOSTRETCH');
  if (looksLikeRawMaterial) {
    return 'Matéria-prima';
  }
  if (c.startsWith('30.10.') || c.startsWith('20.20.')) {
    return 'Produto acabado';
  }
  if (sectionHint) return sectionHint;
  return 'Insumos';
}

function isIgnoredRowLabel(codeText: string, descText: string): boolean {
  const c = stripAccents(codeText).trim().toUpperCase();
  const d = stripAccents(descText).trim().toUpperCase();
  if (!c && !d) return true;
  if (isHeaderCodeLabel(c)) return true;
  const totalRegex = /^(TOTAL|SUBTOTAL|TOTAL GERAL|SOMA|RESUMO|MATRIZ|GALPAO|DATA|CONTAGEM)\b/;
  if (totalRegex.test(c) || (!c && totalRegex.test(d))) return true;
  return false;
}

function findCodeAndDescColumnsInRows(
  rows: unknown[][],
  candidateRowIndices: number[]
): { rowIdx: number; codeColIdx: number; descColIdx: number } | null {
  for (const r of candidateRowIndices) {
    if (r < 0 || r >= rows.length) continue;
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const scanLimit = Math.min(row.length, 8);
    let foundCode = -1;
    let foundDesc = -1;
    for (let c = 0; c < scanLimit; c++) {
      if (foundCode < 0 && isHeaderCodeLabel(row[c])) {
        foundCode = c;
      } else if (foundCode >= 0 && foundDesc < 0 && isHeaderDescLabel(row[c])) {
        foundDesc = c;
        break;
      }
    }
    if (foundCode >= 0 && foundDesc >= 0) {
      return { rowIdx: r, codeColIdx: foundCode, descColIdx: foundDesc };
    }
  }
  return null;
}

function parseSingleSheet(
  sheetName: string,
  sheet: XLSX.WorkSheet,
  fallbackYear: number
): LogisticsExcelDateColumnOption[] {
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: null,
  });

  if (!Array.isArray(rows) || rows.length < 3) return [];

  const sheetMonth = detectSheetMonth(sheetName);
  const sheetYear = detectYearFromText(sheetName) || fallbackYear;
  const maxHeaderScan = Math.min(rows.length, 30);

  interface RawPair {
    matrizCol: number;
    galpaoCol: number;
    dateRaw: unknown;
    dateRowIdx: number;
  }

  let codeColIdx = 0;
  let descColIdx = 1;
  let headerLabelRowIdx = -1;
  let rawPairs: RawPair[] = [];

  // =========================================================================
  // LAYOUT 1 (PRIORITÁRIO — ESTRUTURA REAL DE DEZEMBRO):
  // Localiza a linha que contém cabeçalhos MATRIZ / GALPÃO DEP:401,
  // identifica CODIGO- / DESCRIÇÃO na mesma linha (ou adjacente) e lê
  // a data de cada par na linha seguinte (coluna MATRIZ).
  // =========================================================================
  let bestMatrizRowIdx = -1;
  let bestMatrizCount = 0;

  for (let r = 0; r < maxHeaderScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    let mCount = 0;
    for (let c = 0; c < row.length; c++) {
      if (isMatrizHeader(row[c])) mCount += 1;
    }
    if (mCount > bestMatrizCount) {
      bestMatrizCount = mCount;
      bestMatrizRowIdx = r;
    }
  }

  if (bestMatrizRowIdx >= 0 && bestMatrizCount >= 1) {
    const headerRow = rows[bestMatrizRowIdx] || [];
    const nextRow = rows[bestMatrizRowIdx + 1] || [];
    const prevRow = bestMatrizRowIdx > 0 ? rows[bestMatrizRowIdx - 1] || [] : [];

    const codeDescHit = findCodeAndDescColumnsInRows(rows, [
      bestMatrizRowIdx,
      bestMatrizRowIdx - 1,
      bestMatrizRowIdx + 1,
      bestMatrizRowIdx - 2,
    ]);

    if (codeDescHit) {
      headerLabelRowIdx = codeDescHit.rowIdx;
      codeColIdx = codeDescHit.codeColIdx;
      descColIdx = codeDescHit.descColIdx;
    } else {
      headerLabelRowIdx = bestMatrizRowIdx;
      codeColIdx = 0;
      descColIdx = 1;
    }

    const maxCol = Math.max(headerRow.length, nextRow.length, prevRow.length);
    const startCol = Math.max(codeColIdx, descColIdx) + 1;

    for (let c = startCol; c < maxCol; c++) {
      const hCell = headerRow[c];
      if (!isMatrizHeader(hCell)) continue;

      const nextHeader = c + 1 < maxCol ? headerRow[c + 1] : null;
      const hasGalpaoNext =
        c + 1 < maxCol &&
        (isGalpaoHeader(nextHeader) ||
          (!isMatrizHeader(nextHeader) &&
            nextHeader !== null &&
            String(nextHeader).trim() !== '' &&
            !parseExcelDateCell(nextHeader, sheetYear, sheetMonth, false)));
      const galpaoCol = hasGalpaoNext ? c + 1 : -1;

      // Prioridade estrita para a linha seguinte (linha 4 em DEZEMBRO) na coluna MATRIZ
      const dateCandidates: Array<{ raw: unknown; rowIdx: number }> = [
        { raw: nextRow[c], rowIdx: bestMatrizRowIdx + 1 },
      ];
      if (galpaoCol >= 0) {
        dateCandidates.push({ raw: nextRow[galpaoCol], rowIdx: bestMatrizRowIdx + 1 });
      }
      if (bestMatrizRowIdx > 0) {
        dateCandidates.push({ raw: prevRow[c], rowIdx: bestMatrizRowIdx - 1 });
        if (galpaoCol >= 0) {
          dateCandidates.push({ raw: prevRow[galpaoCol], rowIdx: bestMatrizRowIdx - 1 });
        }
      }
      dateCandidates.push({ raw: hCell, rowIdx: bestMatrizRowIdx });

      let chosenRaw: unknown = null;
      let chosenRowIdx = bestMatrizRowIdx + 1;
      for (const cand of dateCandidates) {
        if (parseExcelDateCell(cand.raw, sheetYear, sheetMonth, true)) {
          chosenRaw = cand.raw;
          chosenRowIdx = cand.rowIdx;
          break;
        }
      }

      if (chosenRaw !== null) {
        rawPairs.push({
          matrizCol: c,
          galpaoCol,
          dateRaw: chosenRaw,
          dateRowIdx: chosenRowIdx,
        });
      }

      if (galpaoCol === c + 1) {
        c += 1;
      }
    }
  }

  // =========================================================================
  // LAYOUT 2 (FALLBACK — ABAS ANTIGAS):
  // Cabeçalho CÓDIGO / DESCRIÇÃO (/ FAMILIA) com datas na mesma linha do cabeçalho
  // (ou logo abaixo), podendo ter 1 coluna por dia (sem Galpão) ou par MATRIZ/GALPÃO.
  // =========================================================================
  if (rawPairs.length === 0) {
    const scanIndices: number[] = [];
    for (let r = 0; r < maxHeaderScan; r++) scanIndices.push(r);
    const codeDescHit = findCodeAndDescColumnsInRows(rows, scanIndices);
    if (!codeDescHit) return [];

    headerLabelRowIdx = codeDescHit.rowIdx;
    codeColIdx = codeDescHit.codeColIdx;
    descColIdx = codeDescHit.descColIdx;

    const headerRow = rows[headerLabelRowIdx] || [];
    const nextRow = rows[headerLabelRowIdx + 1] || [];
    const maxCol = Math.max(headerRow.length, nextRow.length);

    for (let c = descColIdx + 1; c < maxCol; c++) {
      const hCell = headerRow[c];
      const nCell = nextRow[c];

      if (isLegacyMetaHeader(hCell)) continue;

      // Caso 2a: data na linha do cabeçalho
      const dateInHeader = parseExcelDateCell(hCell, sheetYear, sheetMonth, true);
      if (dateInHeader) {
        const subIsMatriz = isMatrizHeader(nCell);
        const subNextIsGalpao = subIsMatriz && c + 1 < maxCol && isGalpaoHeader(nextRow[c + 1]);
        const galpaoCol = subNextIsGalpao ? c + 1 : -1;

        rawPairs.push({
          matrizCol: c,
          galpaoCol,
          dateRaw: hCell,
          dateRowIdx: subIsMatriz ? headerLabelRowIdx + 1 : headerLabelRowIdx,
        });

        if (galpaoCol === c + 1) {
          c += 1;
        }
        continue;
      }

      // Caso 2b: data na linha logo abaixo do cabeçalho (sem rótulo MATRIZ explícito)
      const dateBelow = parseExcelDateCell(nCell, sheetYear, sheetMonth, false);
      if (dateBelow) {
        rawPairs.push({
          matrizCol: c,
          galpaoCol: -1,
          dateRaw: nCell,
          dateRowIdx: headerLabelRowIdx + 1,
        });
      }
    }
  }

  if (rawPairs.length === 0) return [];

  // Descobre se alguma data na aba traz ano explícito para usar como referência nas datas DD/MM
  let detectedYearInSheet = sheetYear;
  for (const p of rawPairs) {
    if (!hasExplicitYearInDateCell(p.dateRaw)) continue;
    const candidate = parseExcelDateCell(p.dateRaw, sheetYear, sheetMonth, true);
    if (candidate) {
      const yr = Number(candidate.slice(0, 4));
      if (yr >= 2020 && yr <= 2100) {
        detectedYearInSheet = yr;
        break;
      }
    }
  }

  const maxDateRowIdx = rawPairs.reduce((acc, p) => Math.max(acc, p.dateRowIdx), headerLabelRowIdx);
  const effectiveHeaderEnd = Math.max(headerLabelRowIdx, bestMatrizRowIdx, maxDateRowIdx);
  const dataStartRow = effectiveHeaderEnd + 1;

  // 3. Extrai as linhas de itens válidos uma única vez
  interface ExtractedRow {
    code: string;
    normalizedCode: string;
    description: string;
    sectionCategoryHint?: string;
    cells: unknown[];
  }

  const itemRows: ExtractedRow[] = [];
  let currentSectionHint: string | undefined;

  for (let r = dataStartRow; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const rawCode = row[codeColIdx];
    const rawDesc = row[descColIdx];
    const codeStr = rawCode === null || rawCode === undefined ? '' : String(rawCode).trim();
    const descStr = rawDesc === null || rawDesc === undefined ? '' : String(rawDesc).trim();

    const sectionCat = detectSectionCategoryLabel(codeStr, descStr);
    if (sectionCat) {
      currentSectionHint = sectionCat;
      continue;
    }

    if (isIgnoredRowLabel(codeStr, descStr)) continue;
    if (!codeStr) continue;

    // Evita capturar linhas decorativas sem descrição e sem formato de código
    if (!descStr && !/\d/.test(codeStr)) continue;

    const normalizedCode = normalizeLogisticsCode(codeStr);
    itemRows.push({
      code: codeStr,
      normalizedCode,
      description: descStr || codeStr,
      sectionCategoryHint: currentSectionHint,
      cells: row,
    });
  }

  if (itemRows.length === 0) return [];

  // 4. Monta as opções por data preenchida
  const options: LogisticsExcelDateColumnOption[] = [];

  for (const pair of rawPairs) {
    const dateIso = parseExcelDateCell(pair.dateRaw, detectedYearInSheet, sheetMonth, true);
    if (!dateIso) continue;

    let filledCellsCount = 0;
    let nonZeroItemsCount = 0;
    const parsedItems: LogisticsExcelItemRow[] = [];

    for (const row of itemRows) {
      const mParsed = parseNumericCell(row.cells[pair.matrizCol]);
      const gParsed =
        pair.galpaoCol >= 0 ? parseNumericCell(row.cells[pair.galpaoCol]) : { value: 0, filled: false };

      if (mParsed.filled || gParsed.filled) {
        filledCellsCount += 1;
      }
      if (Math.abs(mParsed.value) > 0.001 || Math.abs(gParsed.value) > 0.001) {
        nonZeroItemsCount += 1;
      }

      parsedItems.push({
        code: row.code,
        normalizedCode: row.normalizedCode,
        description: row.description,
        matrizQty: mParsed.value,
        galpaoQty: gParsed.value,
        totalQty: Number((mParsed.value + gParsed.value).toFixed(2)),
        sectionCategoryHint: row.sectionCategoryHint,
      });
    }

    options.push({
      id: `${sheetName}__${dateIso}__${pair.matrizCol}`,
      sheetName,
      sheetMonth,
      dateIso,
      matrizCol: pair.matrizCol,
      galpaoCol: pair.galpaoCol,
      hasGalpaoSplit: pair.galpaoCol >= 0,
      filledCellsCount,
      nonZeroItemsCount,
      items: parsedItems,
    });
  }

  return options;
}

/**
 * Faz o parse completo do arquivo .xlsx/.xls de contagem diária da logística.
 * Identifica as abas mensais (JANEIRO..DEZEMBRO), pares MATRIZ + GALPÃO DEP:401
 * e seleciona automaticamente a data mais recente preenchida (priorizando o mês atual / data mais recente).
 */
export function parseLogisticsExcelBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  referenceDate: Date = new Date()
): ParsedLogisticsWorkbook {
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellDates: false,
    cellNF: false,
    cellText: false,
  });

  const allSheets = workbook.SheetNames || [];
  const fallbackYear = detectYearFromText(fileName) || referenceDate.getFullYear();
  const currentMonth = referenceDate.getMonth() + 1;
  const warnings: string[] = [];

  const monthSheetsDetected: string[] = [];
  const allOptions: LogisticsExcelDateColumnOption[] = [];

  for (const sheetName of allSheets) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const monthNum = detectSheetMonth(sheetName);
    if (monthNum !== null) {
      monthSheetsDetected.push(sheetName);
    }
    const sheetOptions = parseSingleSheet(sheetName, sheet, fallbackYear);
    allOptions.push(...sheetOptions);
  }

  if (allOptions.length === 0) {
    throw new Error(
      'Não foi possível identificar a estrutura de contagem da logística (cabeçalho CODIGO / DESCRIÇÃO e pares MATRIZ / GALPÃO DEP:401 com datas).'
    );
  }

  // Filtra colunas efetivamente preenchidas (prioriza colunas com algum saldo > 0; se todas forem 0, usa qualquer preenchida)
  const nonZeroOptions = allOptions.filter((o) => o.nonZeroItemsCount > 0);
  const filledOptions = allOptions.filter((o) => o.filledCellsCount > 0);
  const candidatePool =
    nonZeroOptions.length > 0 ? nonZeroOptions : filledOptions.length > 0 ? filledOptions : allOptions;

  if (nonZeroOptions.length === 0) {
    warnings.push('Nenhuma coluna com saldo maior que zero foi detectada; exibindo a data mais recente encontrada.');
  }

  // Seleciona a data mais recente preenchida:
  // Prioriza a data mais recente geral; em empate, prioriza layout atual (MATRIZ + GALPÃO DEP:401), depois aba do mês atual.
  const sortedCandidates = [...candidatePool].sort((a, b) => {
    const cmpDate = b.dateIso.localeCompare(a.dateIso);
    if (cmpDate !== 0) return cmpDate;
    const aSplit = a.hasGalpaoSplit ? 1 : 0;
    const bSplit = b.hasGalpaoSplit ? 1 : 0;
    if (aSplit !== bSplit) return bSplit - aSplit;
    const aCurrent = a.sheetMonth === currentMonth ? 1 : 0;
    const bCurrent = b.sheetMonth === currentMonth ? 1 : 0;
    if (aCurrent !== bCurrent) return bCurrent - aCurrent;
    return b.nonZeroItemsCount - a.nonZeroItemsCount;
  });

  const defaultOption = sortedCandidates[0];

  // Ordena todas as opções disponíveis para o seletor (mais recente primeiro, priorizando layout MATRIZ/GALPÃO)
  const orderedOptions = [...candidatePool].sort(
    (a, b) =>
      b.dateIso.localeCompare(a.dateIso) ||
      Number(Boolean(b.hasGalpaoSplit)) - Number(Boolean(a.hasGalpaoSplit)) ||
      a.sheetName.localeCompare(b.sheetName, 'pt-BR')
  );

  return {
    fileName,
    allSheets,
    monthSheetsDetected,
    dateOptions: orderedOptions,
    defaultOptionId: defaultOption.id,
    warnings,
  };
}

/**
 * Monta a prévia detalhada da carga da logística comparando os itens do Excel com o cadastro atual.
 * - Match estritamente por CÓDIGO normalizado (nunca soma Importado com Nacional).
 * - Identifica itens novos que serão cadastrados automaticamente.
 * - Separa totais em kg e em un (ex.: Tubete).
 */
export function buildLogisticsImportPreview(
  fileName: string,
  option: LogisticsExcelDateColumnOption,
  existingMaterials: StockMaterial[],
  currentMatrizByMaterialId?: Record<string, number>
): LogisticsImportPreview {
  const existingByCode = new Map<string, StockMaterial>();
  existingMaterials.forEach((m) => {
    const key = normalizeLogisticsCode(m.code);
    if (key) existingByCode.set(key, m);
  });

  const seenCodes = new Set<string>();
  const duplicateCodesInFile: string[] = [];
  const dedupedRows: LogisticsExcelItemRow[] = [];

  for (const row of option.items) {
    if (seenCodes.has(row.normalizedCode)) {
      duplicateCodesInFile.push(row.code);
      // Mantém a última ocorrência exata daquele mesmo código (nunca soma códigos diferentes)
      const prevIdx = dedupedRows.findIndex((r) => r.normalizedCode === row.normalizedCode);
      if (prevIdx >= 0) {
        dedupedRows[prevIdx] = row;
      }
      continue;
    }
    seenCodes.add(row.normalizedCode);
    dedupedRows.push(row);
  }

  let updatedCount = 0;
  let createdCount = 0;
  let totalMatrizKg = 0;
  let totalGalpaoKg = 0;
  let totalMatrizUn = 0;
  let totalGalpaoUn = 0;

  const previewItems: LogisticsImportPreviewItem[] = dedupedRows.map((row) => {
    const existing = existingByCode.get(row.normalizedCode);

    const category = existing
      ? existing.category
      : inferCategoryForNewLogisticsItem(row.code, row.description, row.sectionCategoryHint);
    const unit = existing
      ? normalizeUnit(existing.unit || 'kg')
      : inferDefaultMaterialUnit(row.code, row.description);

    if (existing) {
      updatedCount += 1;
    } else {
      createdCount += 1;
    }

    if (isKgUnit(unit)) {
      totalMatrizKg += row.matrizQty;
      totalGalpaoKg += row.galpaoQty;
    } else {
      totalMatrizUn += row.matrizQty;
      totalGalpaoUn += row.galpaoQty;
    }

    const prevMatrizQty = existing
      ? currentMatrizByMaterialId?.[existing.id] ?? existing.matrizQty ?? null
      : null;
    const prevGalpaoQty = existing ? existing.galpaoQty ?? 0 : null;

    return {
      code: row.code,
      normalizedCode: row.normalizedCode,
      description: row.description,
      existingMaterialId: existing?.id,
      existingMaterialName: existing?.name,
      status: existing ? 'atualizar' : 'novo',
      category,
      unit,
      prevMatrizQty,
      prevGalpaoQty,
      matrizQty: row.matrizQty,
      galpaoQty: row.galpaoQty,
      totalQty: row.totalQty,
    };
  });

  const unchangedExistingCount = Math.max(0, existingMaterials.length - updatedCount);

  return {
    fileName,
    sheetName: option.sheetName,
    countDate: option.dateIso,
    totalItemsInFile: previewItems.length,
    updatedCount,
    createdCount,
    unchangedExistingCount,
    totalMatrizKg: Number(totalMatrizKg.toFixed(2)),
    totalGalpaoKg: Number(totalGalpaoKg.toFixed(2)),
    totalGeneralKg: Number((totalMatrizKg + totalGalpaoKg).toFixed(2)),
    totalMatrizUn: Number(totalMatrizUn.toFixed(2)),
    totalGalpaoUn: Number(totalGalpaoUn.toFixed(2)),
    totalGeneralUn: Number((totalMatrizUn + totalGalpaoUn).toFixed(2)),
    items: previewItems,
    duplicateCodesInFile,
  };
}

/**
 * Aplica a carga confirmada do Excel da logística sobre o catálogo de materiais:
 * - Atualiza MATRIZ e GALPÃO (DEP:401) dos itens encontrados por CÓDIGO.
 * - Cadastra automaticamente itens que existiam no Excel e não estavam no sistema (prefixo mat-log-*).
 * - NÃO zera nem altera itens cadastrados que não constavam no arquivo.
 * - Mantém Importado e Nacional 100% separados por código.
 */
export function applyLogisticsImportToMaterials(params: {
  existingMaterials: StockMaterial[];
  preview: LogisticsImportPreview;
  currentUserName: string;
}): {
  materials: StockMaterial[];
  importRecord: StockLogisticsImportRecord;
} {
  const { existingMaterials, preview, currentUserName } = params;
  const now = new Date().toISOString();

  const itemByCode = new Map<string, LogisticsImportPreviewItem>();
  preview.items.forEach((it) => itemByCode.set(it.normalizedCode, it));

  const updatedMaterials: StockMaterial[] = existingMaterials.map((mat) => {
    const key = normalizeLogisticsCode(mat.code);
    const incoming = key ? itemByCode.get(key) : undefined;
    if (!incoming) {
      // Regra obrigatória: NÃO apagar nem zerar itens fora do arquivo!
      return mat;
    }
    return {
      ...mat,
      matrizQty: incoming.matrizQty,
      galpaoQty: incoming.galpaoQty,
      lastLogisticsDate: preview.countDate,
      updatedAt: now,
      updatedBy: currentUserName || 'Logística',
    };
  });

  const existingCodes = new Set(existingMaterials.map((m) => normalizeLogisticsCode(m.code)));
  const createdItemsSample: Array<{ code: string; name: string }> = [];

  for (const incoming of preview.items) {
    if (existingCodes.has(incoming.normalizedCode)) continue;

    const classification = classifyFactoryMaterial(
      incoming.code,
      incoming.description,
      incoming.category
    );

    const newMaterial: StockMaterial = {
      id: buildLogisticsMaterialId(incoming.code),
      code: incoming.code.trim(),
      name: incoming.description.trim(),
      category: classification.category,
      unit: incoming.unit,
      minStock: 0,
      active: true,
      notes: `Cadastrado automaticamente via Excel da Logística (${preview.fileName})`,
      systemRole: classification.systemRole,
      recipeKey: classification.recipeKey,
      isFavorite: classification.isFavorite,
      lots: [],
      matrizQty: incoming.matrizQty,
      galpaoQty: incoming.galpaoQty,
      lastLogisticsDate: preview.countDate,
      origin: 'logistica_excel',
      createdAt: now,
      updatedAt: now,
      createdBy: currentUserName || 'Logística',
      updatedBy: currentUserName || 'Logística',
    };

    updatedMaterials.push(newMaterial);
    existingCodes.add(incoming.normalizedCode);
    if (createdItemsSample.length < 15) {
      createdItemsSample.push({ code: newMaterial.code, name: newMaterial.name });
    }
  }

  const importRecord: StockLogisticsImportRecord = {
    id: `logimp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    importedAt: now,
    importedBy: currentUserName || 'Logística',
    fileName: preview.fileName,
    sheetName: preview.sheetName,
    countDate: preview.countDate,
    totalItemsInFile: preview.totalItemsInFile,
    updatedCount: preview.updatedCount,
    createdCount: preview.createdCount,
    totalMatrizKg: preview.totalMatrizKg,
    totalGalpaoKg: preview.totalGalpaoKg,
    totalGeneralKg: preview.totalGeneralKg,
    totalMatrizUn: preview.totalMatrizUn,
    totalGalpaoUn: preview.totalGalpaoUn,
    totalGeneralUn: preview.totalGeneralUn,
    createdItemsSample,
  };

  return {
    materials: updatedMaterials,
    importRecord,
  };
}
