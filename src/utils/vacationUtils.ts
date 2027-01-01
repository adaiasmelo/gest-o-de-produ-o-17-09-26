import { Employee, PersonnelLog, Vacation } from '../types';
import { normalizeText } from './silenceUtils';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function ymdToUtcMs(ymd: string): number | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

/**
 * Soma ou subtrai dias corridos de uma data no formato "YYYY-MM-DD" sem desvio de fuso horário.
 */
export function addDaysYMD(ymd: string, deltaDays: number): string | null {
  const ms = ymdToUtcMs(ymd);
  if (ms === null) return null;
  const d = new Date(ms + deltaDays * MS_PER_DAY);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Retorna a diferença em dias corridos (toYMD - fromYMD).
 */
export function diffDaysYMD(fromYMD: string, toYMD: string): number | null {
  const fromMs = ymdToUtcMs(fromYMD);
  const toMs = ymdToUtcMs(toYMD);
  if (fromMs === null || toMs === null) return null;
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Normaliza qualquer formato de data (YYYY-MM-DD, DD/MM/YYYY, DD/MM, ISO) para string "YYYY-MM-DD".
 * Quando o ano é omitido (DD/MM) e referenceYMD é informado, escolhe o ano mais próximo de referenceYMD
 * (evitando erro na virada de ano, ex.: em 30/12, "04/01" resolve para 04/01 do ano seguinte).
 */
export function parseDateToYMD(
  dateStr?: string | null,
  fallbackYear?: number,
  referenceYMD?: string | null
): string | null {
  if (!dateStr) return null;
  const str = String(dateStr).trim();
  if (!str) return null;

  // 1. Formato YYYY-MM-DD ou YYYY-MM-DDTHH...
  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = String(isoMatch[2]).padStart(2, '0');
    const d = String(isoMatch[3]).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // 2. Formato DD/MM/YYYY ou DD-MM-YYYY (aceita também 2 dígitos no ano)
  const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmyMatch) {
    const d = String(dmyMatch[1]).padStart(2, '0');
    const m = String(dmyMatch[2]).padStart(2, '0');
    const rawYear = dmyMatch[3];
    const y = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    return `${y}-${m}-${d}`;
  }

  // 3. Formato DD/MM ou DD-MM (sem ano especificado)
  const dmMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (dmMatch) {
    const d = String(dmMatch[1]).padStart(2, '0');
    const m = String(dmMatch[2]).padStart(2, '0');
    const baseYear = fallbackYear || (referenceYMD ? parseInt(referenceYMD.slice(0, 4), 10) : new Date().getFullYear());

    if (referenceYMD) {
      const candidates = [baseYear - 1, baseYear, baseYear + 1].map(y => `${y}-${m}-${d}`);
      let best = `${baseYear}-${m}-${d}`;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const cand of candidates) {
        const diff = diffDaysYMD(referenceYMD, cand);
        if (diff !== null) {
          const dist = Math.abs(diff);
          if (dist < bestDist) {
            bestDist = dist;
            best = cand;
          }
        }
      }
      return best;
    }

    return `${baseYear}-${m}-${d}`;
  }

  // 4. Tentativa via Date parser nativo
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return null;
}

/**
 * Obtém a data de referência no formato "YYYY-MM-DD".
 * Se targetDate não for fornecida ou for inválida, utiliza a data atual do sistema (hoje).
 */
export function getReferenceDateYMD(targetDate?: string | null): string {
  if (targetDate) {
    const parsed = parseDateToYMD(targetDate);
    if (parsed) return parsed;
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractVacationDatesFromText(
  text?: string | null,
  fallbackYear?: number,
  refYMD?: string | null
): { startYMD: string | null; returnYMD: string | null } {
  if (!text) return { startYMD: null, returnYMD: null };
  const raw = String(text);

  let startYMD: string | null = null;
  let returnYMD: string | null = null;

  // Ex: "Início: 04/01/2027" ou "Início em 04/01/2027" ou "Saída: 04/01"
  const startMatch = raw.match(/(?:in[ií]cio|sa[ií]da)(?:\s+em)?\s*:?\s*(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?|\d{4}-\d{1,2}-\d{1,2})/i);
  if (startMatch) {
    startYMD = parseDateToYMD(startMatch[1], fallbackYear, refYMD);
  }

  // Ex: "Retorno: 03/02/2027" ou "Retorno em 03/02/2027"
  const retMatch = raw.match(/(?:retorno|volta)(?:\s+em)?\s*:?\s*(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?|\d{4}-\d{1,2}-\d{1,2})/i);
  if (retMatch) {
    returnYMD = parseDateToYMD(retMatch[1], fallbackYear, refYMD);
  }

  // Ex: "04/01/2027 a 03/02/2027" ou "04/01 - 03/02"
  if (!startYMD || !returnYMD) {
    const rangeMatch = raw.match(/(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)\s*(?:a|at[eé]|-)\s*(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/i);
    if (rangeMatch) {
      if (!startYMD) startYMD = parseDateToYMD(rangeMatch[1], fallbackYear, refYMD);
      if (!returnYMD) returnYMD = parseDateToYMD(rangeMatch[2], fallbackYear, refYMD);
    }
  }

  // Fallback legado: se só houver uma data solta sem rótulo de início, assume retorno
  if (!startYMD && !returnYMD) {
    const singleMatch = raw.match(/(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/);
    if (singleMatch) {
      returnYMD = parseDateToYMD(singleMatch[1], fallbackYear, refYMD);
    }
  }

  return { startYMD, returnYMD };
}

function resolveVacationFromList(
  emp: Employee,
  vacations: Vacation[] | undefined,
  retYMD: string | null,
  refYMD: string
): { startYMD: string | null; returnYMD: string | null } {
  if (!vacations || !Array.isArray(vacations) || vacations.length === 0) {
    return { startYMD: null, returnYMD: null };
  }

  const empNameNorm = normalizeText(emp.name);
  const empReg = emp.registration ? String(emp.registration).trim() : '';

  const matched = vacations
    .filter(v => {
      if (!v) return false;
      if (v.employeeId && emp.id && String(v.employeeId) === String(emp.id)) return true;
      if (empReg && v.registration && String(v.registration).trim() === empReg) return true;
      if (empNameNorm && v.employeeName && normalizeText(v.employeeName) === empNameNorm) return true;
      return false;
    })
    .map(v => {
      const startYMD = parseDateToYMD(v.startDate, v.year, refYMD);
      const endYMD = parseDateToYMD(v.endDate, v.year, refYMD);
      // Na Programação de Férias, endDate é o último dia de gozo (inclusivo), então retorno = endDate + 1
      const computedReturnYMD = endYMD
        ? addDaysYMD(endYMD, 1)
        : (startYMD && v.durationDays ? addDaysYMD(startYMD, Number(v.durationDays)) : null);
      return { startYMD, endYMD, computedReturnYMD };
    })
    .filter(v => Boolean(v.startYMD));

  if (matched.length === 0) return { startYMD: null, returnYMD: null };

  // Se já sabemos o returnDate do card, busca o registro de férias correspondente a esse período
  if (retYMD) {
    let bestMatch: { startYMD: string | null; returnYMD: string | null } | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const item of matched) {
      if (!item.startYMD) continue;
      const spanDays = diffDaysYMD(item.startYMD, retYMD);
      if (spanDays === null || spanDays < 1 || spanDays > 45) continue;

      const returnDelta = item.computedReturnYMD ? Math.abs(diffDaysYMD(item.computedReturnYMD, retYMD) ?? 999) : 30;
      const endDelta = item.endYMD ? Math.abs(diffDaysYMD(item.endYMD, retYMD) ?? 999) : 30;
      const score = Math.min(returnDelta, endDelta);

      if (score <= 10 && score < bestScore) {
        bestScore = score;
        bestMatch = { startYMD: item.startYMD, returnYMD: item.computedReturnYMD };
      }
    }

    if (bestMatch) return bestMatch;
    return { startYMD: null, returnYMD: null };
  }

  // Sem returnDate no card: pega o período que cobre refYMD ou o mais próximo futuro/recente (até 90 dias)
  const activeCovering = matched.find(
    item => item.startYMD && refYMD >= item.startYMD && (!item.computedReturnYMD || refYMD < item.computedReturnYMD)
  );
  if (activeCovering) {
    return { startYMD: activeCovering.startYMD, returnYMD: activeCovering.computedReturnYMD };
  }

  let closest: { startYMD: string | null; returnYMD: string | null } | null = null;
  let closestDist = Number.POSITIVE_INFINITY;
  for (const item of matched) {
    if (!item.startYMD) continue;
    const dist = Math.abs(diffDaysYMD(refYMD, item.startYMD) ?? 999);
    if (dist <= 90 && dist < closestDist) {
      closestDist = dist;
      closest = { startYMD: item.startYMD, returnYMD: item.computedReturnYMD };
    }
  }
  return closest || { startYMD: null, returnYMD: null };
}

function resolveStartFromPersonnelLogs(
  emp: Employee,
  personnelLogs: PersonnelLog[] | undefined,
  retYMD: string | null,
  refYMD: string
): string | null {
  if (!personnelLogs || !Array.isArray(personnelLogs) || personnelLogs.length === 0) return null;

  const empNameNorm = normalizeText(emp.name);
  if (!empNameNorm) return null;

  const refYear = parseInt(refYMD.slice(0, 4), 10) || new Date().getFullYear();

  const matchingLogs = personnelLogs
    .filter(log => {
      if (!log || !log.employeeName) return false;
      if (normalizeText(log.employeeName) !== empNameNorm) return false;
      const actNorm = normalizeText(log.action);
      if (!actNorm.includes('feria')) return false;
      if (actNorm.includes('retorno') || actNorm.includes('encerramento')) return false;
      return true;
    })
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  for (const log of matchingLogs) {
    const details = String(log.details || '');
    const extracted = extractVacationDatesFromText(details, refYear, refYMD);

    // 1. Log já registra explicitamente a data de início
    if (extracted.startYMD) {
      if (!retYMD) return extracted.startYMD;
      const span = diffDaysYMD(extracted.startYMD, retYMD);
      if (span !== null && span >= 1 && span <= 45) {
        return extracted.startYMD;
      }
    }

    // 2. Log legado do EmployeeModal: "30 dias. Retorno em 03/02/2027"
    const durationMatch = details.match(/(\d{1,2})\s*dias?/i);
    if (durationMatch && retYMD) {
      const durationDays = parseInt(durationMatch[1], 10);
      if (durationDays >= 1 && durationDays <= 45) {
        // Se o log também menciona uma data de retorno, confirma que pertence a estas mesmas férias (±3 dias por fuso)
        if (extracted.returnYMD) {
          const delta = Math.abs(diffDaysYMD(extracted.returnYMD, retYMD) ?? 999);
          if (delta > 3) continue;
        }
        const computedStart = addDaysYMD(retYMD, -durationDays);
        if (computedStart) return computedStart;
      }
    }
  }

  return null;
}

/**
 * Verifica se um operador está em período de férias na data de referência (data do lançamento ou hoje).
 *
 * Regra:
 * - Se o status no card da tela de pessoal NÃO for 'Férias' (ex: 'Ativo'):
 *   O operador está disponível -> retorna false.
 * - Se o colaborador estiver com status 'Férias' no card da tela de pessoal:
 *   - Antes da data de início das férias (refDate < data de início):
 *     Ele ainda NÃO entrou de férias -> retorna false (continua aparecendo na tela de lançamento).
 *   - A partir da data de início (inclusive) e antes da data de retorno (data de início <= refDate < data de retorno):
 *     Ele está de férias -> retorna true (some da tela de lançamento).
 *   - A partir da data de retorno (refDate >= data de retorno):
 *     Ele já retornou -> retorna false (volta automaticamente para a tela de lançamento).
 */
export function isOperatorOnVacation(
  emp?: Employee | null,
  referenceDate?: string | null,
  vacations?: Vacation[],
  personnelLogs?: PersonnelLog[]
): boolean {
  if (!emp) return false;

  const statusNorm = normalizeText(emp.status);
  // Se o status no card NÃO for de férias, o operador está disponível para qualquer data de lançamento
  if (!statusNorm.includes('feria')) {
    return false;
  }

  const refYMD = getReferenceDateYMD(referenceDate);
  const refYear = parseInt(refYMD.slice(0, 4), 10) || new Date().getFullYear();

  const detailsDates = extractVacationDatesFromText(emp.statusDetails, refYear, refYMD);

  // 1. Resolve data de retorno prevista
  let retYMD = parseDateToYMD(emp.returnDate, refYear, refYMD) || detailsDates.returnYMD;

  // 2. Resolve data de início das férias (prioridade: campo explícito -> statusDetails -> Programação de Férias -> histórico de pessoal)
  let startYMD = parseDateToYMD(emp.vacationStartDate, refYear, refYMD) || detailsDates.startYMD;

  if (!startYMD || !retYMD) {
    const vacDates = resolveVacationFromList(emp, vacations, retYMD, refYMD);
    if (!startYMD && vacDates.startYMD) startYMD = vacDates.startYMD;
    if (!retYMD && vacDates.returnYMD) retYMD = vacDates.returnYMD;
  }

  if (!startYMD) {
    startYMD = resolveStartFromPersonnelLogs(emp, personnelLogs, retYMD, refYMD);
  }

  // 3. Regra principal de período de férias:
  // Antes da data de início -> continua aparecendo normalmente
  if (startYMD && refYMD < startYMD) {
    return false;
  }

  // A partir da data de retorno (inclusive) -> volta automaticamente
  if (retYMD && refYMD >= retYMD) {
    return false;
  }

  // Proteção adicional para registros legados sem data de início salva:
  // Férias CLT têm no máximo 30 dias; se o retorno ainda está a mais de 30 dias da data de referência,
  // as férias certamente ainda não começaram.
  if (!startYMD && retYMD) {
    const daysUntilReturn = diffDaysYMD(refYMD, retYMD);
    if (daysUntilReturn !== null && daysUntilReturn > 30) {
      return false;
    }
  }

  // Dentro do período [startYMD, retYMD) ou status 'Férias' sem datas restritivas
  return true;
}

/**
 * Retorna um Set com todos os nomes normalizados de operadores que estão em período efetivo de férias
 * na data de referência informada (ou na data atual se não informada).
 */
export function getVacationingOperatorNamesSet(
  employees?: Employee[],
  referenceDate?: string | null,
  vacations?: Vacation[],
  personnelLogs?: PersonnelLog[]
): Set<string> {
  const set = new Set<string>();
  if (!employees || !Array.isArray(employees)) return set;

  employees.forEach(emp => {
    if (isOperatorOnVacation(emp, referenceDate, vacations, personnelLogs)) {
      if (emp.name && emp.name.trim()) {
        set.add(normalizeText(emp.name));
      }
    }
  });

  return set;
}
