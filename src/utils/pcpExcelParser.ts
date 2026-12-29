import * as XLSX from 'xlsx';
import {
  PcpExcelParsePreview,
  PcpExtrusionMaterialClass,
  PcpMachineName,
  PcpOrderItem,
  PcpParseSummary,
  PcpSector,
} from '../types/pcpPlanning';

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function parseNumericCell(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined) return 0;
  const raw = String(value)
    .trim()
    .replace(/\s+/g, '')
    .replace(/^R\$/i, '')
    .replace(/KG$/i, '')
    .replace(/M2$/i, '')
    .replace(/M²$/i, '')
    .replace(/UN(D|ID)?$/i, '');
  if (!raw || raw === '-' || raw === '—') return 0;

  let cleaned = raw;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    cleaned = cleaned.replace(',', '.');
  } else if (hasDot) {
    // Trata separador de milhar brasileiro sem casas decimais (ex.: "20.000" ou "1.250")
    const dotParts = cleaned.split('.');
    if (dotParts.length >= 2 && dotParts.slice(1).every((p) => p.length === 3)) {
      cleaned = dotParts.join('');
    }
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Converte data Excel (serial numérico, Date ou string DD/MM/YYYY / YYYY-MM-DD) para ISO YYYY-MM-DD.
 * Usa matemática UTC determinística para seriais Excel (sem depender de XLSX.SSF.parse_date_code).
 */
export function parseExcelDateToIso(value: unknown, fallbackYear?: number): string | undefined {
  if (value === null || value === undefined || value === '') return undefined;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    if (y >= 2000 && y <= 2100) return `${y}-${m}-${d}`;
    return undefined;
  }

  if (typeof value === 'number' && Number.isFinite(value) && value > 25000 && value < 80000) {
    const utcMs = Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000;
    const dt = new Date(utcMs);
    if (!Number.isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  const str = String(value).trim();
  if (!str) return undefined;

  const isoMatch = str.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const brFullMatch = str.match(/(\d{1,2})[/. -](\d{1,2})[/. -](\d{2,4})/);
  if (brFullMatch) {
    const d = Number(brFullMatch[1]);
    const m = Number(brFullMatch[2]);
    let y = Number(brFullMatch[3]);
    if (y < 100) y += 2000;
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const brShortMatch = str.match(/^(\d{1,2})[/. -](\d{1,2})$/);
  if (brShortMatch) {
    const d = Number(brShortMatch[1]);
    const m = Number(brShortMatch[2]);
    const y = fallbackYear || new Date().getFullYear();
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return undefined;
}

/**
 * Classifica material de extrusão pela descrição:
 * - Regra principal: contém "ATX" -> 'ATX'; contém "LC" -> 'LC'
 *   (Ex.: "STRETCH FIL. 3\"500X25 MAQ ATX/50 LIQ - MANAUS" -> ATX)
 * - Fallback secundário (apenas quando não houver ATX nem LC explícitos):
 *   "MAQ AT" / "250/50" -> 'ATX'; "150/50" -> 'LC'
 */
export function classifyExtrusionMaterialFromDescription(
  description: string
): PcpExtrusionMaterialClass {
  const norm = normalizeText(description);
  if (!norm) return 'OUTRO';

  // Regra principal: ATX / LC literais na descrição (incluindo ATX/50, LC2, LC3, LC/50)
  if (norm.includes('ATX')) {
    return 'ATX';
  }
  if (/(^|[^A-Z])LC($|[^A-Z0-9]|[0-9])/.test(norm) || norm.includes('MAQ LC')) {
    return 'LC';
  }

  // Fallback secundário sem conflito
  if (/\bMAQ\s*AT\b/.test(norm) || /\b250\s*\/\s*50\b/.test(norm)) return 'ATX';
  if (/\b150\s*\/\s*50\b/.test(norm)) return 'LC';

  return 'OUTRO';
}

/**
 * Extrai a espessura em micra da descrição de uma OP de extrusão.
 * Exemplos:
 * - "STRETCH FIL. 3\"500X25 MAQ ATX/50 LIQ - MANAUS" -> 25
 * - "STRETCH FIL. 3\"500X30 MAQ ATX/50" -> 30
 * - "STRETCH 500X0,025 MAQ LC3" -> 25
 * - "STRETCH 500X40MC ATX" -> 40
 */
export function extractThicknessFromExtrusionDescription(description?: string | null): number | undefined {
  const norm = normalizeText(description);
  if (!norm) return undefined;

  // 1. Formato largura x espessura em mm decimal (ex.: 500X0,025 -> 25 micra)
  const mmMatch = norm.match(/(?:^|[^0-9])(\d{3,4})\s*[X×]\s*0[.,]0(\d{2})(?=[^0-9]|$)/);
  if (mmMatch) {
    const widthMm = Number(mmMatch[1]);
    const micra = Number(mmMatch[2]);
    if (widthMm >= 150 && widthMm <= 2000 && micra >= 8 && micra <= 100) {
      return micra;
    }
  }

  // 2. Formato padrão largura x espessura em micra (ex.: 500X25, 500X30, 500X40, 500X17, 500X25MC)
  const widthThickMatch = norm.match(/(?:^|[^0-9])(\d{3,4})\s*[X×]\s*(\d{1,2}(?:[.,]\d{1,2})?)(?=\s*(?:MC|MIC|UM|X|[^0-9]|$))/);
  if (widthThickMatch) {
    const widthMm = Number(widthThickMatch[1]);
    const micra = Number(widthThickMatch[2].replace(',', '.'));
    if (widthMm >= 150 && widthMm <= 2000 && Number.isFinite(micra) && micra >= 8 && micra <= 100) {
      return Number(micra.toFixed(2));
    }
  }

  // 3. Menção explícita em micra (ex.: "25MC", "30 MICRA", "25 MICRAS", "40UM")
  const explicitUnitMatch = norm.match(/(?:^|[^0-9])(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:MC|MICRAS?|UM)(?=[^A-Z0-9]|$)/);
  if (explicitUnitMatch) {
    const micra = Number(explicitUnitMatch[1].replace(',', '.'));
    if (Number.isFinite(micra) && micra >= 8 && micra <= 100) {
      return Number(micra.toFixed(2));
    }
  }

  // 4. Padrão "ATX 30" ou "LC3 25" (evitando "/50" de peso ou "50KG")
  const matThickMatch = norm.match(/\b(?:ATX(?:\s*PLUS)?|LC[23]?)\s+(\d{2})(?!(?:\s*(?:KG|G|MM|M\b|\/)))/);
  if (matThickMatch) {
    const micra = Number(matThickMatch[1]);
    if (micra >= 10 && micra <= 80) {
      return micra;
    }
  }

  return undefined;
}

export function inferJumboHintFromDescription(description: string): string | undefined {
  const norm = normalizeText(description);
  if (!norm) return undefined;
  if (norm.includes('AR9') && (norm.includes('VM') || norm.includes('VERM'))) return 'AR9 VM 45';
  if (norm.includes('AR9')) return 'AR9 TR 45';
  if (norm.includes('HM 45') || norm.includes('HM45') || norm.includes('HM-45')) return 'HM 45';
  if (norm.includes('HM 40') || norm.includes('HM40') || norm.includes('HM-40')) return 'HM 40';
  if (norm.includes('AS 50') || norm.includes('AS50') || norm.includes('AS-50') || norm.includes('AS- 50')) {
    return 'AS 50';
  }
  if (norm.includes('AA 40') || norm.includes('AA40') || norm.includes('ACRIL')) return 'AA 40 (Acrílica)';
  return undefined;
}

/**
 * Tenta estimar m² de fita quando a coluna m² está ausente mas há unidades e dimensão na descrição (ex.: 048X100 = 48mm x 100m).
 */
function estimateFitaM2FromDescription(description: string, units: number): number {
  if (!units || units <= 0) return 0;
  const norm = normalizeText(description);
  const match = norm.match(/\b0?(\d{2,3})\s*X\s*0?(\d{2,4})\b/);
  if (!match) return 0;
  const widthMm = Number(match[1]);
  const lengthM = Number(match[2]);
  if (widthMm < 12 || widthMm > 600 || lengthM < 10 || lengthM > 5000) return 0;
  return Number(((widthMm / 1000) * lengthM * units).toFixed(2));
}

function normalizeHeaderToken(value: unknown): string {
  return normalizeText(value)
    .replace(/[°ºª]/g, ' ')
    .replace(/[.:;\-_/\\()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isOpHeaderCell(rawCell: unknown): boolean {
  const cell = normalizeText(rawCell);
  if (!cell) return false;
  const clean = normalizeHeaderToken(rawCell);
  if (!clean) return false;

  if (
    clean === 'OP' ||
    clean === 'O P' ||
    clean === 'N OP' ||
    clean === 'NO OP' ||
    clean === 'NR OP' ||
    clean === 'NRO OP' ||
    clean === 'NUM OP' ||
    clean === 'NUMERO OP' ||
    clean === 'NUMERO DA OP' ||
    clean === 'ORDEM' ||
    clean === 'ORDEM DE PRODUCAO' ||
    clean === 'ORDEM PRODUCAO' ||
    /^N\s+O\s*P$/.test(clean) ||
    /^OP\s+(NUM|NUMERO|N|NR)$/.test(clean) ||
    clean.startsWith('ORDEM PROD')
  ) {
    return true;
  }

  // Aceita variações como "N° Op", "Nº Op", "N° O.P.", "OP."
  if (/^(N[°ºªO.]*\s*)?O\.?P\.?$/.test(cell)) {
    return true;
  }

  return false;
}

function isDescriptionHeaderCell(rawCell: unknown): boolean {
  const clean = normalizeHeaderToken(rawCell);
  if (!clean) return false;
  return (
    clean.includes('DESCRIC') ||
    clean === 'DESC' ||
    clean === 'DESC PRODUTO' ||
    clean === 'DESCR PRODUTO' ||
    clean === 'PRODUTO' ||
    clean.startsWith('PRODUTO ') ||
    clean === 'MATERIAL' ||
    clean === 'ESPECIFICACAO'
  );
}

function isCodeHeaderCell(rawCell: unknown): boolean {
  const clean = normalizeHeaderToken(rawCell);
  if (!clean) return false;
  return (
    clean === 'CODIGO' ||
    clean.startsWith('CODIGO ') ||
    clean === 'COD' ||
    clean.startsWith('COD ') ||
    clean.includes('COD PROD') ||
    clean === 'ITEM' ||
    clean === 'SKU'
  );
}

function resolveSheetRole(
  sheetName: string
): { sector: PcpSector; defaultMachine: PcpMachineName; role: 'Cast 1' | 'Cast 2' | 'Fita PP' | 'Espelho Fita'; isMirror: boolean } | null {
  const norm = normalizeText(sheetName);
  if (!norm) return null;

  // Ignora abas claramente auxiliares caso contenham palavras coincidentes
  if (
    norm.includes('RESUMO') ||
    norm.includes('PARAMETRO') ||
    norm.includes('CADASTRO') ||
    norm.includes('GRAFICO') ||
    norm.includes('ESTOQUE')
  ) {
    return null;
  }

  // CAST 2 tem prioridade sobre qualquer nome genérico com CAST / EXTRUSORA
  if (/\bCAST\s*0?2\b/.test(norm) || norm.includes('CAST2')) {
    return { sector: 'extrusao', defaultMachine: 'Cast 2', role: 'Cast 2', isMirror: false };
  }

  // Qualquer aba cujo nome sem espaços/acentos contenha EXTRUSORA, EXTRUSAO ou CAST -> Extrusão (Cast 1 padrão)
  if (norm.includes('EXTRUSORA') || norm.includes('EXTRUSAO') || norm.includes('CAST')) {
    return { sector: 'extrusao', defaultMachine: 'Cast 1', role: 'Cast 1', isMirror: false };
  }

  if (norm === 'FITA PP' || norm.includes('FITA PP') || norm === 'FITA' || norm === 'CORTE DE FITA') {
    return { sector: 'fita', defaultMachine: 'Fita PP', role: 'Fita PP', isMirror: false };
  }

  if (norm.includes('GHEZZI') || norm.includes('GEZZI')) {
    return { sector: 'fita', defaultMachine: 'Ghezzi', role: 'Espelho Fita', isMirror: true };
  }
  if (norm.includes('LYNTECH') || norm.includes('LINTECH') || norm.includes('LINTEC')) {
    return { sector: 'fita', defaultMachine: 'Lintech', role: 'Espelho Fita', isMirror: true };
  }
  if (norm.includes('WUTEC') || norm.includes('WULTEC') || norm.includes('ULTECH')) {
    return { sector: 'fita', defaultMachine: 'Wultec', role: 'Espelho Fita', isMirror: true };
  }

  return null;
}

function normalizeMachineCell(raw: unknown, fallback: PcpMachineName, sector: PcpSector): PcpMachineName {
  const norm = normalizeText(raw);
  if (!norm) return fallback;
  if (sector === 'extrusao') {
    if (
      /\bCAST\s*0?2\b/.test(norm) ||
      norm.includes('CAST2') ||
      /\bEXTRUSORA\s*0?2\b/.test(norm) ||
      norm === '2' ||
      norm === '02' ||
      norm === 'C2' ||
      norm === 'C02'
    ) {
      return 'Cast 2';
    }
    if (
      /\bCAST\s*0?1\b/.test(norm) ||
      norm.includes('CAST1') ||
      /\bEXTRUSORA\s*0?1\b/.test(norm) ||
      norm === '1' ||
      norm === '01' ||
      norm === 'C1' ||
      norm === 'C01' ||
      norm.includes('EXTRUS')
    ) {
      return 'Cast 1';
    }
    return fallback;
  }
  if (norm.includes('GHEZZI') || norm.includes('GEZZI')) return 'Ghezzi';
  if (norm.includes('LYNTECH') || norm.includes('LINTECH') || norm.includes('LINTEC')) return 'Lintech';
  if (norm.includes('WUTEC') || norm.includes('WULTEC') || norm.includes('ULTECH')) return 'Wultec';
  return fallback;
}

interface DetectedColumns {
  headerRowIdx: number;
  opCol: number;
  codeCol: number;
  descCol: number;
  qtyKgCol: number;
  qtyUnitsCol: number;
  qtyM2Col: number;
  progDateCol: number;
  prontDateCol: number;
  fallbackDateCol: number;
  machineCol: number;
}

function detectHeaderColumns(rows: unknown[][], sector: PcpSector): DetectedColumns | null {
  // Procura cabeçalho prioritariamente nas primeiras 10 linhas (estendendo até 15 caso haja cabeçalhos extras)
  const maxScan = Math.min(rows.length, 15);
  let bestScore = -1;
  let bestCols: DetectedColumns | null = null;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    let opCol = -1;
    let codeCol = -1;
    let descCol = -1;
    let explicitQtyKgCol = -1;
    let loosePesoCol = -1;
    let qtyUnitsCol = -1;
    let qtyM2Col = -1;
    let progDateCol = -1;
    let prontDateCol = -1;
    let fallbackDateCol = -1;
    let machineCol = -1;
    let genericQtyCol = -1;

    for (let c = 0; c < row.length; c++) {
      const cell = normalizeText(row[c]);
      const clean = normalizeHeaderToken(row[c]);
      if (!cell || !clean) continue;

      if (opCol === -1 && isOpHeaderCell(row[c])) {
        opCol = c;
      } else if (codeCol === -1 && isCodeHeaderCell(row[c])) {
        codeCol = c;
      } else if (descCol === -1 && isDescriptionHeaderCell(row[c])) {
        descCol = c;
      } else if (
        qtyM2Col === -1 &&
        (cell === 'M2' ||
          cell === 'M²' ||
          cell.includes('M2') ||
          cell.includes('M²') ||
          clean.includes('METROS QUAD') ||
          clean.includes('AREA'))
      ) {
        qtyM2Col = c;
      } else if (
        explicitQtyKgCol === -1 &&
        !clean.includes('PESO UNIT') &&
        !clean.includes('PESO BOB') &&
        !clean.includes('PESO TUBO') &&
        !clean.includes('PESO PALET') &&
        !clean.includes('PESO MED') &&
        (clean.includes('QDE KG') ||
          clean.includes('QTDE KG') ||
          clean.includes('QTD KG') ||
          clean.includes('QUANTIDADE KG') ||
          clean.includes('SALDO KG') ||
          clean.includes('PROGRAMADO KG') ||
          clean.includes('PESO PROG') ||
          clean.includes('PESO TOTAL'))
      ) {
        explicitQtyKgCol = c;
      } else if (
        genericQtyCol === -1 &&
        // Captura a PRIMEIRA coluna "Qde" / "Qtd" / "Qtde" / "Quantidade" (ex.: Col H em EXTRUSORA e CAST 2),
        // ignorando colunas derivadas como "Qtd Tubo" e "Qtd Palets"
        (clean === 'QDE' ||
          clean === 'QTD' ||
          clean === 'QTDE' ||
          clean === 'QUANT' ||
          clean === 'QUANTIDADE' ||
          clean === 'PROGRAMADO' ||
          clean === 'SALDO')
      ) {
        genericQtyCol = c;
      } else if (
        loosePesoCol === -1 &&
        !clean.includes('PESO UNIT') &&
        !clean.includes('PESO BOB') &&
        !clean.includes('PESO TUBO') &&
        !clean.includes('PESO PALET') &&
        !clean.includes('PESO MED') &&
        (clean === 'KG' ||
          cell.includes('(KG)') ||
          clean === 'PESO' ||
          clean.includes('PESO LIQ'))
      ) {
        loosePesoCol = c;
      } else if (
        qtyUnitsCol === -1 &&
        (clean === 'UN' ||
          clean === 'UND' ||
          clean === 'UNID' ||
          clean.includes('UNIDADE') ||
          clean.includes('ROLOS') ||
          clean.includes('ROLO') ||
          clean.includes('CAIXA') ||
          clean === 'CX' ||
          clean.includes('QDE UN') ||
          clean.includes('QTDE UN') ||
          clean.includes('QTD UN') ||
          clean.includes('PECAS') ||
          clean === 'PCS')
      ) {
        qtyUnitsCol = c;
      } else if (
        progDateCol === -1 &&
        (clean.includes('DATA PROG') ||
          clean.includes('DT PROG') ||
          clean === 'PROGRAMACAO' ||
          clean === 'DATA PROGRAMACAO' ||
          clean === 'DATA PROGRAMADA')
      ) {
        progDateCol = c;
      } else if (
        prontDateCol === -1 &&
        (clean.includes('PRONTIDAO') ||
          clean.includes('DATA PRONT') ||
          clean.includes('DT PRONT') ||
          clean === 'PRONT')
      ) {
        prontDateCol = c;
      } else if (
        fallbackDateCol === -1 &&
        !clean.includes('EMISSAO') &&
        (clean.includes('PREVISAO') ||
          clean.includes('ENTREGA') ||
          clean.includes('SAIDA') ||
          clean === 'DATA' ||
          clean === 'DT' ||
          clean === 'PRAZO' ||
          clean === 'INICIO')
      ) {
        fallbackDateCol = c;
      } else if (
        machineCol === -1 &&
        (clean.includes('MAQUINA') ||
          clean === 'MAQ' ||
          clean === 'LINHA' ||
          clean === 'EQUIPAMENTO' ||
          clean === 'SETOR')
      ) {
        machineCol = c;
      }
    }

    // Na extrusão, prioridade: coluna explícita "Qde/Qtd Kg" -> primeira coluna "Qde" (ex.: Col H) -> coluna "Peso/Kg"
    const qtyKgCol =
      sector === 'extrusao'
        ? explicitQtyKgCol !== -1
          ? explicitQtyKgCol
          : genericQtyCol !== -1
            ? genericQtyCol
            : loosePesoCol
        : explicitQtyKgCol !== -1
          ? explicitQtyKgCol
          : loosePesoCol;

    if (sector === 'fita' && qtyUnitsCol === -1 && genericQtyCol !== -1) {
      qtyUnitsCol = genericQtyCol;
    }

    const hasDate = progDateCol !== -1 || prontDateCol !== -1 || fallbackDateCol !== -1;

    let score = 0;
    if (opCol !== -1) score += 4;
    if (descCol !== -1) score += 4;
    // Bônus decisivo para a linha que contém OP e Descrição juntas (regra real do PCP)
    if (opCol !== -1 && descCol !== -1) score += 10;
    if (codeCol !== -1) score += 2;
    if (sector === 'extrusao' && qtyKgCol !== -1) score += 4;
    if (sector === 'fita' && (qtyM2Col !== -1 || qtyUnitsCol !== -1)) score += 4;
    if (hasDate) score += 2;
    if (progDateCol !== -1 || prontDateCol !== -1) score += 1;
    if (machineCol !== -1) score += 1;
    // Prioridade leve para linhas dentro das primeiras 10 linhas (0..9)
    if (r < 10) score += 1;

    const isValidHeader =
      (opCol !== -1 && descCol !== -1) ||
      (descCol !== -1 && (qtyKgCol !== -1 || qtyM2Col !== -1 || qtyUnitsCol !== -1) && score >= 9);

    if (isValidHeader && score > bestScore) {
      bestScore = score;
      bestCols = {
        headerRowIdx: r,
        opCol,
        codeCol,
        descCol,
        qtyKgCol,
        qtyUnitsCol,
        qtyM2Col,
        progDateCol,
        prontDateCol,
        fallbackDateCol,
        machineCol,
      };
    }
  }

  return bestCols;
}

function isSummaryOrFooterRow(opStr: string, descStr: string): boolean {
  const opClean = normalizeHeaderToken(opStr);
  const descClean = normalizeHeaderToken(descStr);
  if (
    opClean === 'TOTAL' ||
    opClean.startsWith('TOTAL ') ||
    opClean === 'SUBTOTAL' ||
    opClean === 'SUB TOTAL' ||
    opClean === 'SOMA' ||
    descClean === 'TOTAL' ||
    descClean.startsWith('TOTAL ') ||
    descClean === 'SUBTOTAL' ||
    descClean === 'SUB TOTAL' ||
    descClean === 'SOMA' ||
    descClean.startsWith('RESUMO')
  ) {
    return true;
  }
  // Ignora linhas que repetem o próprio cabeçalho no meio da tabela
  if (isOpHeaderCell(opStr) && isDescriptionHeaderCell(descStr)) {
    return true;
  }
  return false;
}

function extractDateFromFileName(fileName: string): string | undefined {
  const matchBr = fileName.match(/(\d{2})[._-](\d{2})[._-](\d{4})/);
  if (matchBr) {
    const [, dd, mm, yyyy] = matchBr;
    const m = Number(mm);
    const d = Number(dd);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  const matchIso = fileName.match(/(\d{4})[._-](\d{2})[._-](\d{2})/);
  if (matchIso) {
    const [, yyyy, mm, dd] = matchIso;
    const m = Number(mm);
    const d = Number(dd);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  return undefined;
}

export function parsePcpWorkbook(
  workbook: XLSX.WorkBook,
  fileName: string,
  fallbackIsoDate?: string
): PcpExcelParsePreview {
  const todayIso =
    fallbackIsoDate ||
    (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
  const fileDate = extractDateFromFileName(fileName) || todayIso;
  const fallbackYear = Number(fileDate.slice(0, 4)) || new Date().getFullYear();

  const sheetNames = workbook.SheetNames || [];
  const classifiedSheets = sheetNames
    .map((name) => ({ name, meta: resolveSheetRole(name) }))
    .filter((item): item is { name: string; meta: NonNullable<ReturnType<typeof resolveSheetRole>> } => item.meta !== null);

  if (classifiedSheets.length === 0) {
    throw new Error(
      `Nenhuma aba do PCP reconhecida no arquivo. Abas esperadas: "EXTRUSORA", "CAST 2", "FITA PP" (ou espelhos Ghezzi/Lyntech/Wutec). Abas encontradas: ${sheetNames.join(', ') || 'nenhuma'}.`
    );
  }

  // Processa primeiro as abas principais (EXTRUSORA, CAST 2, FITA PP) e depois os espelhos de Fita (deduplicando OPs já lidas em FITA PP)
  const orderedSheets = [...classifiedSheets].sort((a, b) => Number(a.meta.isMirror) - Number(b.meta.isMirror));

  const orders: PcpOrderItem[] = [];
  const seenFitaKeys = new Set<string>();
  const detectedSheets: PcpParseSummary['detectedSheets'] = [];
  const warnings: string[] = [];

  for (const { name: sheetName, meta } of orderedSheets) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    });

    const cols = detectHeaderColumns(rows, meta.sector);
    if (!cols) {
      warnings.push(
        `Aba "${sheetName.trim()}" encontrada (${meta.role}), mas não foi possível localizar linha de cabeçalho com OP e Descrição nas primeiras linhas.`
      );
      detectedSheets.push({
        sheetName: sheetName.trim() || sheetName,
        role: meta.role,
        rowCount: 0,
        usedCount: 0,
      });
      continue;
    }

    if (meta.sector === 'extrusao' && cols.qtyKgCol < 0) {
      warnings.push(
        `Aba "${sheetName.trim()}" (${meta.role}): cabeçalho encontrado na linha ${cols.headerRowIdx + 1}, mas nenhuma coluna de quantidade (Qde / Kg) foi identificada.`
      );
    }

    let rawValidCount = 0;
    let usedCount = 0;
    let estimatedM2Count = 0;

    for (let r = cols.headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;

      const opRaw = cols.opCol >= 0 ? String(row[cols.opCol] ?? '').trim() : '';
      const codeRaw = cols.codeCol >= 0 ? String(row[cols.codeCol] ?? '').trim() : '';
      const descRaw = cols.descCol >= 0 ? String(row[cols.descCol] ?? '').trim() : '';

      if (!opRaw && !codeRaw && !descRaw) continue;
      if (isSummaryOrFooterRow(opRaw, descRaw)) continue;
      // Em abas com coluna OP e Descrição, descarta linhas soltas sem OP nem Descrição (ex.: rodapés/notas de subtotal)
      if (meta.sector === 'extrusao' && !opRaw && !descRaw) continue;

      const qtyKg = cols.qtyKgCol >= 0 ? Math.max(0, parseNumericCell(row[cols.qtyKgCol])) : 0;
      const qtyUnits = cols.qtyUnitsCol >= 0 ? Math.max(0, parseNumericCell(row[cols.qtyUnitsCol])) : 0;
      let qtyM2 = cols.qtyM2Col >= 0 ? Math.max(0, parseNumericCell(row[cols.qtyM2Col])) : 0;
      let m2EstimatedFromDescription = false;

      if (meta.sector === 'extrusao' && qtyKg <= 0) continue;
      if (meta.sector === 'fita') {
        if (qtyM2 <= 0 && qtyUnits > 0) {
          const est = estimateFitaM2FromDescription(descRaw, qtyUnits);
          if (est > 0) {
            qtyM2 = est;
            m2EstimatedFromDescription = true;
            estimatedM2Count++;
          }
        }
        if (qtyM2 <= 0 && qtyUnits <= 0) continue;
      }

      const rawProgDate = cols.progDateCol >= 0 ? row[cols.progDateCol] : undefined;
      const rawProntDate = cols.prontDateCol >= 0 ? row[cols.prontDateCol] : undefined;
      const rawFallbackDate = cols.fallbackDateCol >= 0 ? row[cols.fallbackDateCol] : undefined;

      const scheduledDate =
        parseExcelDateToIso(rawProgDate, fallbackYear) ||
        parseExcelDateToIso(rawProntDate, fallbackYear) ||
        parseExcelDateToIso(rawFallbackDate, fallbackYear);

      const firstRawDateText = [rawProgDate, rawProntDate, rawFallbackDate]
        .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
        .find((s) => Boolean(s));
      const scheduledDateRaw = !scheduledDate && firstRawDateText ? firstRawDateText : undefined;

      const machine = normalizeMachineCell(
        cols.machineCol >= 0 ? row[cols.machineCol] : undefined,
        meta.defaultMachine,
        meta.sector
      );

      rawValidCount++;

      // Deduplicação de espelhos Ghezzi/Lyntech/Wutec caso a OP já tenha vindo na aba principal "FITA PP"
      if (meta.sector === 'fita') {
        const dedupKey = `${normalizeText(opRaw)}::${normalizeText(codeRaw || descRaw)}::${Math.round(qtyM2 || qtyUnits)}`;
        if (meta.isMirror && opRaw && seenFitaKeys.has(dedupKey)) {
          continue;
        }
        if (opRaw) {
          seenFitaKeys.add(dedupKey);
        }
      }

      const extrusionType =
        meta.sector === 'extrusao' ? classifyExtrusionMaterialFromDescription(descRaw) : null;
      const thickness =
        meta.sector === 'extrusao' ? extractThicknessFromExtrusionDescription(descRaw) : undefined;

      const displaySheetName = sheetName.trim() || sheetName;
      const item: PcpOrderItem = {
        id: `pcp-${normalizeText(sheetName).replace(/[^A-Z0-9]+/g, '-').toLowerCase()}-${r + 1}-${opRaw || codeRaw || usedCount + 1}`,
        op: opRaw || `S/OP-${r + 1}`,
        productCode: codeRaw,
        description: descRaw || codeRaw || 'Item sem descrição',
        sector: meta.sector,
        machine,
        extrusionType,
        thickness,
        qtyKg: meta.sector === 'extrusao' ? Number(qtyKg.toFixed(2)) : 0,
        qtyUnits: meta.sector === 'fita' ? Number(qtyUnits.toFixed(2)) : 0,
        qtyM2: meta.sector === 'fita' ? Number(qtyM2.toFixed(2)) : 0,
        scheduledDate,
        scheduledDateRaw,
        sheetName: displaySheetName,
        rowIndex: r + 1,
        m2EstimatedFromDescription: m2EstimatedFromDescription || undefined,
        inferredJumboHint: meta.sector === 'fita' ? inferJumboHintFromDescription(descRaw) : undefined,
      };

      orders.push(item);
      usedCount++;
    }

    if (estimatedM2Count > 0) {
      warnings.push(
        `Aba "${sheetName.trim()}": ${estimatedM2Count} OP(s) sem coluna m² preenchida tiveram os m² estimados pela dimensão na descrição (largura × comprimento × unidades).`
      );
    }

    detectedSheets.push({
      sheetName: sheetName.trim() || sheetName,
      role: meta.role,
      rowCount: rawValidCount,
      usedCount,
      headerRowNumber: cols.headerRowIdx + 1,
    });
  }

  if (orders.length === 0) {
    throw new Error(
      `Nenhuma OP válida com quantidade positiva foi encontrada nas abas do PCP. Abas no arquivo: ${sheetNames.join(', ')}. Verifique se há cabeçalho com OP, Descrição e Quantidade (Qde / kg / m²).`
    );
  }

  const extrusionOrders = orders.filter((o) => o.sector === 'extrusao');
  const fitaOrders = orders.filter((o) => o.sector === 'fita');

  const cast1Orders = extrusionOrders.filter((o) => o.machine === 'Cast 1');
  const cast2Orders = extrusionOrders.filter((o) => o.machine === 'Cast 2');
  const atxOrders = extrusionOrders.filter((o) => o.extrusionType === 'ATX');
  const lcOrders = extrusionOrders.filter((o) => o.extrusionType === 'LC');

  const opsCast1 = cast1Orders.length;
  const opsCast2 = cast2Orders.length;
  const opsFita = fitaOrders.length;
  const opsATX = atxOrders.length;
  const opsLC = lcOrders.length;

  const totalKgCast1 = Number(cast1Orders.reduce((s, o) => s + o.qtyKg, 0).toFixed(2));
  const totalKgCast2 = Number(cast2Orders.reduce((s, o) => s + o.qtyKg, 0).toFixed(2));

  const totalKgATX = Number(atxOrders.reduce((s, o) => s + o.qtyKg, 0).toFixed(2));
  const totalKgLC = Number(lcOrders.reduce((s, o) => s + o.qtyKg, 0).toFixed(2));
  const totalKgOutro = Number(
    extrusionOrders
      .filter((o) => o.extrusionType !== 'ATX' && o.extrusionType !== 'LC')
      .reduce((s, o) => s + o.qtyKg, 0)
      .toFixed(2)
  );
  const totalKgExtrusion = Number((totalKgATX + totalKgLC + totalKgOutro).toFixed(2));
  const totalM2Fita = Number(fitaOrders.reduce((s, o) => s + o.qtyM2, 0).toFixed(2));
  const totalUnitsFita = Number(fitaOrders.reduce((s, o) => s + o.qtyUnits, 0).toFixed(2));

  const stretchMissing = extrusionOrders.length === 0 || totalKgExtrusion <= 0;
  if (stretchMissing) {
    warnings.unshift(
      `ATENÇÃO: Nenhuma OP de Stretch (Cast 1 / Cast 2) foi lida neste arquivo (total 0 kg). Abas encontradas na planilha: ${sheetNames.map((s) => `"${s}"`).join(', ')}. Verifique se as abas EXTRUSORA / CAST 2 possuem cabeçalho (OP, Descrição, Qde) e quantidades preenchidas.`
    );
  }

  if (totalKgOutro > 0) {
    const countOutro = extrusionOrders.filter(
      (o) => o.extrusionType !== 'ATX' && o.extrusionType !== 'LC'
    ).length;
    warnings.push(
      `${countOutro} OP(s) de extrusão (${totalKgOutro.toLocaleString('pt-BR')} kg) não continham "ATX" nem "LC" na descrição e foram marcadas como "Outro" (não entram na receita até classificação).`
    );
  }

  const dates = orders
    .map((o) => o.scheduledDate)
    .filter((d): d is string => Boolean(d))
    .sort();

  const summary: PcpParseSummary = {
    totalOrders: orders.length,
    opsCast1,
    opsCast2,
    opsFita,
    opsATX,
    opsLC,
    totalKgCast1,
    totalKgCast2,
    totalKgATX,
    totalKgLC,
    totalKgOutro,
    totalKgExtrusion,
    totalM2Fita,
    totalUnitsFita,
    detectedSheets,
    allWorkbookSheets: sheetNames,
    stretchMissing,
    warnings,
    earliestDate: dates[0],
    latestDate: dates[dates.length - 1],
  };

  return {
    fileName,
    fileDate,
    orders,
    summary,
  };
}

export async function parsePcpExcelFile(file: File): Promise<PcpExcelParsePreview> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  return parsePcpWorkbook(workbook, file.name);
}
