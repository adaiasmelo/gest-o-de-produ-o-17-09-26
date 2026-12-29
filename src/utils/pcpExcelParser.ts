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

function resolveSheetRole(
  sheetName: string
): { sector: PcpSector; defaultMachine: PcpMachineName; role: 'Cast 1' | 'Cast 2' | 'Fita PP' | 'Espelho Fita'; isMirror: boolean } | null {
  const norm = normalizeText(sheetName);
  if (!norm) return null;

  if (norm === 'EXTRUSORA' || norm.includes('EXTRUSORA') || norm === 'CAST 1' || norm === 'CAST1') {
    if (norm.includes('CAST 2') || norm.includes('CAST2')) {
      return { sector: 'extrusao', defaultMachine: 'Cast 2', role: 'Cast 2', isMirror: false };
    }
    return { sector: 'extrusao', defaultMachine: 'Cast 1', role: 'Cast 1', isMirror: false };
  }

  if (norm === 'CAST 2' || norm === 'CAST2' || norm.includes('CAST 2') || norm.includes('CAST2')) {
    return { sector: 'extrusao', defaultMachine: 'Cast 2', role: 'Cast 2', isMirror: false };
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
    if (norm.includes('CAST 2') || norm.includes('CAST2') || norm === '2' || norm === 'C2') {
      return 'Cast 2';
    }
    if (norm.includes('CAST 1') || norm.includes('CAST1') || norm === '1' || norm === 'C1' || norm.includes('EXTRUS')) {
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
  dateCol: number;
  machineCol: number;
}

function detectHeaderColumns(rows: unknown[][], sector: PcpSector): DetectedColumns | null {
  const maxScan = Math.min(rows.length, 25);
  let bestScore = -1;
  let bestCols: DetectedColumns | null = null;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    let opCol = -1;
    let codeCol = -1;
    let descCol = -1;
    let qtyKgCol = -1;
    let qtyUnitsCol = -1;
    let qtyM2Col = -1;
    let dateCol = -1;
    let machineCol = -1;
    let genericQtyCol = -1;

    for (let c = 0; c < row.length; c++) {
      const cell = normalizeText(row[c]);
      if (!cell) continue;

      if (
        opCol === -1 &&
        (cell === 'OP' ||
          cell === 'O.P' ||
          cell === 'O.P.' ||
          cell.startsWith('OP ') ||
          cell.startsWith('N OP') ||
          cell.startsWith('NO OP') ||
          cell.includes('ORDEM') ||
          cell === 'NUM OP' ||
          cell === 'NUMERO OP')
      ) {
        opCol = c;
      } else if (
        codeCol === -1 &&
        (cell === 'CODIGO' ||
          cell.startsWith('CODIGO') ||
          cell === 'COD' ||
          cell === 'COD.' ||
          cell.startsWith('COD ') ||
          cell.includes('COD PROD') ||
          cell === 'ITEM' ||
          cell === 'SKU')
      ) {
        codeCol = c;
      } else if (
        descCol === -1 &&
        (cell.includes('DESCRIC') ||
          cell === 'PRODUTO' ||
          cell.startsWith('PRODUTO') ||
          cell === 'MATERIAL' ||
          cell === 'ESPECIFICACAO')
      ) {
        descCol = c;
      } else if (
        qtyM2Col === -1 &&
        (cell === 'M2' ||
          cell === 'M²' ||
          cell.includes('M2') ||
          cell.includes('M²') ||
          cell.includes('METROS QUAD') ||
          cell.includes('AREA'))
      ) {
        qtyM2Col = c;
      } else if (
        qtyKgCol === -1 &&
        (cell === 'KG' ||
          cell.includes('(KG)') ||
          cell.includes('PESO') ||
          cell.includes('QTDE KG') ||
          cell.includes('QTD KG') ||
          cell.includes('QUANTIDADE KG') ||
          cell.includes('SALDO KG') ||
          cell.includes('PROGRAMADO KG'))
      ) {
        qtyKgCol = c;
      } else if (
        qtyUnitsCol === -1 &&
        (cell === 'UN' ||
          cell === 'UND' ||
          cell === 'UNID' ||
          cell.includes('UNIDADE') ||
          cell.includes('ROLOS') ||
          cell.includes('ROLO') ||
          cell.includes('CAIXA') ||
          cell.includes('CX') ||
          cell.includes('QTDE UN') ||
          cell.includes('QTD UN') ||
          cell.includes('PECAS') ||
          cell.includes('PCS'))
      ) {
        qtyUnitsCol = c;
      } else if (
        genericQtyCol === -1 &&
        (cell === 'QTD' ||
          cell === 'QTDE' ||
          cell === 'QUANT' ||
          cell === 'QUANT.' ||
          cell === 'QUANTIDADE' ||
          cell === 'PROGRAMADO' ||
          cell === 'SALDO' ||
          cell === 'TOTAL')
      ) {
        genericQtyCol = c;
      } else if (
        dateCol === -1 &&
        (cell.includes('PRONTIDAO') ||
          cell.includes('DATA PROG') ||
          cell.includes('DT PROG') ||
          cell.includes('PREVISAO') ||
          cell.includes('ENTREGA') ||
          cell.includes('DATA') ||
          cell === 'DT' ||
          cell === 'PRAZO' ||
          cell === 'INICIO')
      ) {
        dateCol = c;
      } else if (
        machineCol === -1 &&
        (cell.includes('MAQUINA') ||
          cell === 'MAQ' ||
          cell === 'MAQ.' ||
          cell === 'LINHA' ||
          cell === 'EQUIPAMENTO' ||
          cell === 'SETOR')
      ) {
        machineCol = c;
      }
    }

    if (sector === 'extrusao' && qtyKgCol === -1 && genericQtyCol !== -1) {
      qtyKgCol = genericQtyCol;
    }
    if (sector === 'fita' && qtyUnitsCol === -1 && genericQtyCol !== -1) {
      qtyUnitsCol = genericQtyCol;
    }

    let score = 0;
    if (opCol !== -1) score += 3;
    if (codeCol !== -1) score += 2;
    if (descCol !== -1) score += 3;
    if (sector === 'extrusao' && qtyKgCol !== -1) score += 3;
    if (sector === 'fita' && (qtyM2Col !== -1 || qtyUnitsCol !== -1)) score += 3;
    if (dateCol !== -1) score += 2;
    if (machineCol !== -1) score += 1;

    if (score >= 5 && score > bestScore) {
      bestScore = score;
      bestCols = {
        headerRowIdx: r,
        opCol,
        codeCol,
        descCol,
        qtyKgCol,
        qtyUnitsCol,
        qtyM2Col,
        dateCol,
        machineCol,
      };
    }
  }

  return bestCols;
}

function isSummaryOrFooterRow(opStr: string, descStr: string): boolean {
  const opNorm = normalizeText(opStr);
  const descNorm = normalizeText(descStr);
  if (
    opNorm === 'TOTAL' ||
    opNorm.startsWith('TOTAL ') ||
    opNorm === 'SUBTOTAL' ||
    descNorm === 'TOTAL' ||
    descNorm.startsWith('TOTAL ') ||
    descNorm === 'SUBTOTAL' ||
    descNorm.startsWith('RESUMO')
  ) {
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
        `Aba "${sheetName}" encontrada, mas não foi possível localizar cabeçalhos (OP, Código, Descrição, Quantidade/m², Data).`
      );
      detectedSheets.push({
        sheetName,
        role: meta.role,
        rowCount: 0,
        usedCount: 0,
      });
      continue;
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

      const rawDateCell = cols.dateCol >= 0 ? row[cols.dateCol] : undefined;
      const scheduledDate = parseExcelDateToIso(rawDateCell, fallbackYear);
      const scheduledDateRaw =
        !scheduledDate && rawDateCell !== undefined && rawDateCell !== null && String(rawDateCell).trim()
          ? String(rawDateCell).trim()
          : undefined;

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

      const item: PcpOrderItem = {
        id: `pcp-${normalizeText(sheetName).replace(/[^A-Z0-9]+/g, '-').toLowerCase()}-${r + 1}-${opRaw || codeRaw || usedCount + 1}`,
        op: opRaw || `S/OP-${r + 1}`,
        productCode: codeRaw,
        description: descRaw || codeRaw || 'Item sem descrição',
        sector: meta.sector,
        machine,
        extrusionType,
        qtyKg: meta.sector === 'extrusao' ? Number(qtyKg.toFixed(2)) : 0,
        qtyUnits: meta.sector === 'fita' ? Number(qtyUnits.toFixed(2)) : 0,
        qtyM2: meta.sector === 'fita' ? Number(qtyM2.toFixed(2)) : 0,
        scheduledDate,
        scheduledDateRaw,
        sheetName,
        rowIndex: r + 1,
        m2EstimatedFromDescription: m2EstimatedFromDescription || undefined,
        inferredJumboHint: meta.sector === 'fita' ? inferJumboHintFromDescription(descRaw) : undefined,
      };

      orders.push(item);
      usedCount++;
    }

    if (estimatedM2Count > 0) {
      warnings.push(
        `Aba "${sheetName}": ${estimatedM2Count} OP(s) sem coluna m² preenchida tiveram os m² estimados pela dimensão na descrição (largura × comprimento × unidades).`
      );
    }

    detectedSheets.push({
      sheetName,
      role: meta.role,
      rowCount: rawValidCount,
      usedCount,
    });
  }

  if (orders.length === 0) {
    throw new Error(
      'Nenhuma OP válida com quantidade positiva foi encontrada nas abas do PCP. Verifique se o arquivo contém colunas de OP, Descrição e Quantidade (kg / m²).'
    );
  }

  const extrusionOrders = orders.filter((o) => o.sector === 'extrusao');
  const fitaOrders = orders.filter((o) => o.sector === 'fita');

  const opsCast1 = extrusionOrders.filter((o) => o.machine === 'Cast 1').length;
  const opsCast2 = extrusionOrders.filter((o) => o.machine === 'Cast 2').length;
  const opsFita = fitaOrders.length;

  const totalKgATX = Number(
    extrusionOrders
      .filter((o) => o.extrusionType === 'ATX')
      .reduce((s, o) => s + o.qtyKg, 0)
      .toFixed(2)
  );
  const totalKgLC = Number(
    extrusionOrders
      .filter((o) => o.extrusionType === 'LC')
      .reduce((s, o) => s + o.qtyKg, 0)
      .toFixed(2)
  );
  const totalKgOutro = Number(
    extrusionOrders
      .filter((o) => o.extrusionType !== 'ATX' && o.extrusionType !== 'LC')
      .reduce((s, o) => s + o.qtyKg, 0)
      .toFixed(2)
  );
  const totalKgExtrusion = Number((totalKgATX + totalKgLC + totalKgOutro).toFixed(2));
  const totalM2Fita = Number(fitaOrders.reduce((s, o) => s + o.qtyM2, 0).toFixed(2));
  const totalUnitsFita = Number(fitaOrders.reduce((s, o) => s + o.qtyUnits, 0).toFixed(2));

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
    totalKgATX,
    totalKgLC,
    totalKgOutro,
    totalKgExtrusion,
    totalM2Fita,
    totalUnitsFita,
    detectedSheets,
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
