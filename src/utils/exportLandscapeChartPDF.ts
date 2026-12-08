import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { toPng } from 'html-to-image';

export interface LandscapeChartExportDetails {
  id: string;
  title: string;
  period?: string;
  chartType?:
    | 'bi-chart-composed'
    | 'bi-chart-scatter'
    | 'bi-chart-stacked'
    | 'bi-chart-donut'
    | 'bi-chart-dynamic'
    | 'stops-motifs-card'
    | 'ribbon-chart-composed'
    | 'ribbon-chart-scatter'
    | 'ribbon-chart-stacked'
    | 'ribbon-chart-prod'
    | 'ribbon-chart-waste'
    | 'ribbon-chart-hourly'
    | 'generic';
  data?: any;
  chartImageUri?: string;
  sector?: 'extrusao' | 'fita' | 'reciclagem' | string;
  customSlogan?: string;
  parametersSummary?: string;
  formatWeight?: (val: number) => string;
  formatM2?: (val: number) => string;
  formatMinutes?: (val: number) => string;
  extraInfo?: {
    groupBy?: string;
    metricLabel?: string;
    extruderEcoB?: number;
    extruderEcoBP?: number;
    extruderEcoBM?: number;
    eremaRecycled?: number;
    registeredDaysCount?: number;
    latestDate?: string;
    wasteLimit?: number;
    subtitle?: string;
    filters?: {
      machine?: string;
      operator?: string;
      shift?: string;
      startDate?: string;
      endDate?: string;
      dateRange?: string;
    };
  };
  tableBlocks?: Array<{
    title: string;
    subtitle?: string;
    headers: string[];
    rows: string[][];
  }>;
  chartLogoImage?: string | null;
  systemLogo?: string;
  systemName?: string;
  loggedUser?: {
    name?: string;
    role?: string;
  } | null;
}

/**
 * Escapa texto para uso seguro dentro de SVG e HTML
 */
function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formatação de peso industrial padronizado (Kg ou Toneladas)
 */
export function formatAnnexWeight(kg: number): string {
  const val = Number(kg) || 0;
  if (val === 0) return '0 Kg';
  if (Math.abs(val) < 1000) {
    return `${Math.round(val).toLocaleString('pt-BR')} Kg`;
  }
  const tons = val / 1000;
  return `${tons.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} T`;
}

/**
 * Formatação compacta para barras estreitas (ex: 18,6 T ou 850 Kg)
 */
function formatCompactWeight(kg: number): string {
  const val = Number(kg) || 0;
  if (val === 0) return '0';
  if (Math.abs(val) < 1000) {
    return `${Math.round(val)} Kg`;
  }
  const tons = val / 1000;
  return `${tons.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} T`;
}

/**
 * Formatação de m² padronizada
 */
export function formatAnnexM2(m2: number): string {
  const val = Number(m2) || 0;
  return `${Math.round(val).toLocaleString('pt-BR')} m²`;
}

/**
 * Formatação de percentual PT-BR com vírgula
 */
function formatPctBR(val: number, decimals: number = 1): string {
  const n = Number(val) || 0;
  if (n === 0) return '0%';
  return `${n.toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`;
}

/**
 * Formatação de minutos em "Xh YYm"
 */
function formatHoursMin(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Converte datas YYYY-MM-DD para DD/MM/YYYY e YYYY-MM para MM/YYYY
 */
function formatIsoDateToken(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const isoFull = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoFull) {
    return `${isoFull[3].padStart(2, '0')}/${isoFull[2].padStart(2, '0')}/${isoFull[1]}`;
  }
  const isoYm = trimmed.match(/^(\d{4})-(\d{1,2})$/);
  if (isoYm) {
    return `${isoYm[2].padStart(2, '0')}/${isoYm[1]}`;
  }
  return trimmed
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1')
    .replace(/(\d{4})-(\d{2})/g, '$2/$1');
}

/**
 * Monta texto limpo e fiel do período filtrado (respeitando filtro de data exata ou mês completo)
 */
function formatPeriodLabel(details: LandscapeChartExportDetails): string {
  const filters = details.extraInfo?.filters;
  const startDate = filters?.startDate;
  const endDate = filters?.endDate;
  const latestDate = details.extraInfo?.latestDate;

  if (startDate && endDate) {
    return `${formatIsoDateToken(startDate)} A ${formatIsoDateToken(endDate)}`;
  }
  if (startDate) {
    return `A PARTIR DE ${formatIsoDateToken(startDate)}`;
  }
  if (endDate) {
    return `ATÉ ${formatIsoDateToken(endDate)}`;
  }

  const basePeriod = formatIsoDateToken(details.period || filters?.dateRange || 'Mês Atual');
  if (latestDate && /^\d{4}-\d{2}-\d{2}/.test(latestDate.trim())) {
    return `${basePeriod} (ATÉ ${formatIsoDateToken(latestDate)})`;
  }
  return basePeriod;
}

/**
 * Slogan por setor no rodapé do documento
 */
export function getSectorSlogan(sectorOrMachine?: string, customSlogan?: string): string {
  if (customSlogan) return customSlogan;
  const s = (sectorOrMachine || '').toLowerCase().trim();
  if (s.includes('erema') || s.includes('recicla')) {
    return 'A TRANSFORMAÇÃO QUE SUSTENTA.';
  }
  if (s.includes('cast') || s.includes('extrus')) {
    return 'QUALIDADE E ESTABILIDADE EM CADA BOBINA!';
  }
  return 'FOCO, EFICIÊNCIA E PRODUTIVIDADE EM CADA ROLO!';
}

/**
 * Converte imagem remota para Data URL (evita taint de CORS ao renderizar com html-to-image)
 */
async function resolveLogoToSafeDataUrl(logoSrc?: string | null): Promise<string | null> {
  if (!logoSrc) return null;
  if (logoSrc.startsWith('data:image/')) return logoSrc;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(logoSrc, { mode: 'cors', signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Monta o logotipo corporativo no topo azul-petróleo
 */
function buildHeaderBrandHtml(safeLogoDataUrl?: string | null): string {
  if (safeLogoDataUrl) {
    return `
      <div class="mp-header-logo-custom">
        <img src="${safeLogoDataUrl}" alt="Logo" />
      </div>
    `;
  }

  return `
    <div class="mp-brand-lockup">
      <svg class="mp-brand-mark" viewBox="0 0 64 56" width="52" height="46" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 11 C4 6 8 4 13 4 L19 4 L19 52 L10 52 L10 13 L4 13 Z" fill="#ffffff"/>
        <rect x="24" y="4" width="11" height="48" rx="3" fill="#ffffff"/>
        <path d="M41 4 L52 4 L52 43 L60 43 L60 52 L45 52 C42 52 41 50 41 47 Z" fill="#ffffff"/>
      </svg>
      <div class="mp-brand-wordmark">
        <div class="mp-brand-row-top">
          <span class="mp-brand-manu">manu</span>
          <svg class="mp-brand-leaf" viewBox="0 0 24 24" width="20" height="18" xmlns="http://www.w3.org/2000/svg">
            <path d="M19.5 3.5 C11 4.5 6.5 9.2 4.5 16.8 L6.8 17.6 C8.5 13 11.8 9.8 16.8 8.3 C12.8 11.3 10.2 14.4 8.6 18.8 C15.2 18.6 20.6 12.8 19.5 3.5 Z" fill="#9bc53d"/>
          </svg>
        </div>
        <div class="mp-brand-packaging">packaging</div>
        <div class="mp-brand-sub">FITASA &amp; AMAZÔNIA</div>
      </div>
    </div>
  `;
}

/**
 * Header corporativo unificado (altura fixa exata de 84px + 6px barra de acento)
 */
function buildCorporateHeader(
  details: LandscapeChartExportDetails,
  mainTitle: string,
  subtitleText: string,
  safeLogoDataUrl?: string | null
): string {
  const filters = details.extraInfo?.filters;
  const activeFilterTags: string[] = [];
  if (filters?.machine) activeFilterTags.push(`MÁQUINA: ${filters.machine.toUpperCase()}`);
  if (filters?.operator) activeFilterTags.push(`OPERADOR: ${filters.operator.toUpperCase()}`);
  if (filters?.shift) activeFilterTags.push(`TURNO: ${filters.shift.toUpperCase()}`);
  const filterSuffix = activeFilterTags.length > 0 ? ` • ${activeFilterTags.join(' • ')}` : '';

  return `
    <div class="mp-top-accent-bar">
      <div class="mp-top-accent-left"></div>
      <div class="mp-top-accent-right"></div>
    </div>
    <header class="mp-header">
      ${buildHeaderBrandHtml(safeLogoDataUrl)}
      <div class="mp-header-titles">
        <h1 class="mp-header-title">${escapeXml(mainTitle)}</h1>
        <div class="mp-header-subtitle">${escapeXml(subtitleText + filterSuffix)}</div>
      </div>
    </header>
  `;
}

/**
 * Faixa inferior decorativa dividida (Azul-Petróleo + Verde-Lima)
 */
function buildBottomSplitAccent(): string {
  return `
    <div class="mp-bottom-accent-bar">
      <div class="mp-bottom-accent-left"></div>
      <div class="mp-bottom-accent-right"></div>
    </div>
  `;
}

/**
 * SVG nítido de Rosca (Donut) para o Balanço de Massa: Eco B vs Reciclado
 */
function buildMassBalanceDonutSvg(ecoB: number, recycled: number): string {
  const total = ecoB + recycled;
  if (total <= 0) {
    return `
      <svg viewBox="0 0 380 260" width="380" height="260" xmlns="http://www.w3.org/2000/svg">
        <circle cx="190" cy="130" r="82" fill="none" stroke="#dce6ea" stroke-width="34" />
        <text x="190" y="130" text-anchor="middle" dominant-baseline="central" fill="#64748b" font-size="14" font-weight="700" font-family="'Segoe UI', Arial, sans-serif">
          SEM DADOS NO PERÍODO
        </text>
      </svg>
    `;
  }

  const r = 82;
  const cx = 190;
  const cy = 130;
  const circ = 2 * Math.PI * r;
  const ecoFrac = ecoB / total;
  const recFrac = recycled / total;

  const ecoPct = Math.round(ecoFrac * 100);
  const recPct = total > 0 ? 100 - ecoPct : 0;

  const ecoLen = ecoFrac * circ;
  const recLen = recFrac * circ;

  const thetaEco = -Math.PI / 2 + ecoFrac * Math.PI;
  const thetaRec = -Math.PI / 2 + ecoFrac * 2 * Math.PI + recFrac * Math.PI;

  const makeCallout = (theta: number, pctLabel: string, color: string) => {
    const rStart = r + 18;
    const rEnd = r + 32;
    const x1 = cx + rStart * Math.cos(theta);
    const y1 = cy + rStart * Math.sin(theta);
    const x2 = cx + rEnd * Math.cos(theta);
    const y2 = cy + rEnd * Math.sin(theta);
    const isRight = Math.cos(theta) >= 0;
    const tx = isRight ? x2 + 7 : x2 - 7;
    const anchor = isRight ? 'start' : 'end';
    return `
      <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="2.2" />
      <text x="${tx.toFixed(1)}" y="${y2.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" fill="#1e293b" font-size="20" font-weight="800" font-family="'Segoe UI', Arial, sans-serif">
        ${pctLabel}
      </text>
    `;
  };

  return `
    <svg viewBox="0 0 380 260" width="380" height="260" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#edf2f5" stroke-width="34" />
      ${ecoB > 0 ? `
        <circle
          cx="${cx}" cy="${cy}" r="${r}"
          fill="none"
          stroke="#ea8c1e"
          stroke-width="34"
          stroke-dasharray="${ecoLen.toFixed(2)} ${circ.toFixed(2)}"
          stroke-dashoffset="0"
          transform="rotate(-90 ${cx} ${cy})"
        />
      ` : ''}
      ${recycled > 0 ? `
        <circle
          cx="${cx}" cy="${cy}" r="${r}"
          fill="none"
          stroke="#5c9372"
          stroke-width="34"
          stroke-dasharray="${recLen.toFixed(2)} ${circ.toFixed(2)}"
          stroke-dashoffset="${(-ecoLen).toFixed(2)}"
          transform="rotate(-90 ${cx} ${cy})"
        />
      ` : ''}
      ${ecoB > 0 ? makeCallout(thetaEco, `${ecoPct}%`, '#ea8c1e') : ''}
      ${recycled > 0 ? makeCallout(thetaRec, `${recPct}%`, '#5c9372') : ''}
    </svg>
  `;
}

/**
 * SVG puro para barras duplas do Desempenho por Operador (centralização matemática perfeita)
 */
function buildOperatorDualBarsSvg(
  prod: number,
  ecoB: number,
  maxProd: number,
  maxEcoB: number,
  isHighLoss: boolean,
  rowH: number,
  uid: string
): string {
  const svgW = 286;
  const svgH = Math.max(22, Math.min(44, rowH - 8));
  const gap = svgH >= 34 ? 4 : 2;
  const barH = Math.max(9, Math.floor((svgH - gap) / 2));
  const rx = Math.min(barH / 2, 9);
  const fontSize = barH >= 17 ? 10 : barH >= 14 ? 9 : 8;

  const prodW = maxProd > 0 ? Math.max(12, Math.round((prod / maxProd) * (svgW - 6))) : 12;
  const ecoW = maxEcoB > 0 ? Math.max(10, Math.round((ecoB / maxEcoB) * (svgW - 6))) : 10;

  const prodLabel = `PRODUÇÃO: ${formatAnnexWeight(prod)}`;
  const ecoLabel = `ECO B: ${formatAnnexWeight(ecoB)}`;

  const prodTextEst = prodLabel.length * fontSize * 0.63 + 16;
  const ecoTextEst = ecoLabel.length * fontSize * 0.63 + 16;

  const prodInside = prodW >= prodTextEst;
  const ecoInside = ecoW >= ecoTextEst;

  const ecoColorStart = isHighLoss ? '#dc2626' : ecoW >= 78 ? '#d9532f' : '#546e7a';
  const ecoColorEnd = isHighLoss ? '#ef4444' : ecoW >= 78 ? '#ea6a3d' : '#64748b';

  const y1 = 0;
  const y2 = barH + gap;
  const cy1 = y1 + barH / 2;
  const cy2 = y2 + barH / 2;

  return `
    <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <defs>
        <linearGradient id="gp-${uid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#154f63" />
          <stop offset="100%" stop-color="#24748c" />
        </linearGradient>
        <linearGradient id="ge-${uid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${ecoColorStart}" />
          <stop offset="100%" stop-color="${ecoColorEnd}" />
        </linearGradient>
      </defs>

      <!-- Barra Produção -->
      <rect x="0" y="${y1}" width="${prodW}" height="${barH}" rx="${rx}" ry="${rx}" fill="url(#gp-${uid})" />
      <text
        x="${prodInside ? 9 : Math.min(prodW + 6, svgW - 4)}"
        y="${cy1}"
        dominant-baseline="central"
        text-anchor="start"
        fill="${prodInside ? '#ffffff' : '#0f172a'}"
        font-size="${fontSize}"
        font-weight="800"
        font-family="'Segoe UI', Arial, sans-serif"
      >${escapeXml(prodLabel)}</text>

      <!-- Barra Eco B -->
      <rect x="0" y="${y2}" width="${ecoW}" height="${barH}" rx="${rx}" ry="${rx}" fill="url(#ge-${uid})" />
      <text
        x="${ecoInside ? 9 : Math.min(ecoW + 6, svgW - 4)}"
        y="${cy2}"
        dominant-baseline="central"
        text-anchor="start"
        fill="${ecoInside ? '#ffffff' : '#0f172a'}"
        font-size="${fontSize}"
        font-weight="800"
        font-family="'Segoe UI', Arial, sans-serif"
      >${escapeXml(ecoLabel)}</text>
    </svg>
  `;
}

/**
 * SVG puro para barras 100% empilhadas de Distribuição Proporcional de Paradas
 */
function buildStopsStackedBarSvg(
  manutPct: number,
  procPct: number,
  outrosPct: number,
  barH: number,
  uid: string
): string {
  const svgW = 352;
  const trackW = 344;
  const rx = Math.min(10, Math.floor(barH / 3));
  const cy = barH / 2;
  const fontSize = barH >= 40 ? 15 : barH >= 28 ? 12.5 : 10.5;
  const pillFontSize = barH >= 40 ? 12.5 : 10.5;
  const pillH = Math.min(barH - 8, 28);
  const pillW = 54;

  const sumPct = manutPct + procPct + outrosPct || 100;
  const wM = (manutPct / sumPct) * trackW;
  const wP = (procPct / sumPct) * trackW;
  const wO = Math.max(0, trackW - wM - wP);

  const showOutrosBadge = outrosPct > 0 && wO < 44;

  return `
    <svg width="${svgW}" height="${barH}" viewBox="0 0 ${svgW} ${barH}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <defs>
        <clipPath id="sc-${uid}">
          <rect x="0" y="0" width="${trackW}" height="${barH}" rx="${rx}" ry="${rx}" />
        </clipPath>
      </defs>

      <rect x="0" y="0" width="${trackW}" height="${barH}" rx="${rx}" ry="${rx}" fill="#e2e8f0" />

      <g clip-path="url(#sc-${uid})">
        ${wM > 0 ? `<rect x="0" y="0" width="${wM.toFixed(2)}" height="${barH}" fill="#e53e49" />` : ''}
        ${wP > 0 ? `<rect x="${wM.toFixed(2)}" y="0" width="${wP.toFixed(2)}" height="${barH}" fill="#ec9712" />` : ''}
        ${wO > 0 ? `<rect x="${(wM + wP).toFixed(2)}" y="0" width="${wO.toFixed(2)}" height="${barH}" fill="#6e7f8d" />` : ''}
      </g>

      ${wM >= 46 ? `
        <text x="${(wM / 2).toFixed(1)}" y="${cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${fontSize}" font-weight="900" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(formatPctBR(manutPct, 1))}
        </text>
      ` : ''}

      ${wP >= 46 ? `
        <text x="${(wM + wP / 2).toFixed(1)}" y="${cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${fontSize}" font-weight="900" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(formatPctBR(procPct, 1))}
        </text>
      ` : ''}

      ${!showOutrosBadge && outrosPct > 0 && wO >= 44 ? `
        <text x="${(wM + wP + wO / 2).toFixed(1)}" y="${cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${fontSize}" font-weight="900" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(formatPctBR(outrosPct, 1))}
        </text>
      ` : ''}

      ${showOutrosBadge ? `
        <rect x="${svgW - pillW - 1}" y="${((barH - pillH) / 2).toFixed(1)}" width="${pillW}" height="${pillH}" rx="6" ry="6" fill="#6e7f8d" stroke="#ffffff" stroke-width="2" />
        <text x="${svgW - pillW / 2 - 1}" y="${cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${pillFontSize}" font-weight="900" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(formatPctBR(outrosPct, 1))}
        </text>
      ` : ''}
    </svg>
  `;
}

/**
 * SVG puro para barras de Produção por Turno (Noturno / Diurno) em Evolução de Perdas
 * - Até 12 dias: duas barras empilhadas (Noturno em cima, Diurno embaixo)
 * - 13 a 31 dias: uma barra dividida proporcional (Noturno + Diurno lado a lado) para caber TODOS os dias em 1 folha sem corte
 */
function buildShiftProductionBarSvg(
  noturnoVal: number,
  diurnoVal: number,
  maxShiftProd: number,
  maxDailyProd: number,
  rowH: number,
  rowCount: number,
  uid: string
): string {
  const svgW = 310;

  // MODO 1: Períodos curtos (<= 12 dias) — duas barras empilhadas com espaço generoso
  if (rowCount <= 12) {
    const svgH = Math.max(26, Math.min(36, rowH - 6));
    const gap = 3;
    const barH = Math.max(11, Math.floor((svgH - gap) / 2));
    const rx = Math.min(barH / 2, 7);
    const fontSize = barH >= 15 ? 9.5 : 8.5;

    const nW = maxShiftProd > 0 ? Math.max(noturnoVal > 0 ? 12 : 4, Math.round((noturnoVal / maxShiftProd) * (svgW - 6))) : 4;
    const dW = maxShiftProd > 0 ? Math.max(diurnoVal > 0 ? 12 : 4, Math.round((diurnoVal / maxShiftProd) * (svgW - 6))) : 4;

    const nLabel = `NOTURNO: ${formatAnnexWeight(noturnoVal)}`;
    const dLabel = `DIURNO: ${formatAnnexWeight(diurnoVal)}`;

    const nInside = nW >= nLabel.length * fontSize * 0.62 + 14;
    const dInside = dW >= dLabel.length * fontSize * 0.62 + 14;

    return `
      <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <rect x="0" y="0" width="${nW}" height="${barH}" rx="${rx}" ry="${rx}" fill="#1b5d73" />
        <text x="${nInside ? 8 : Math.min(nW + 6, svgW - 4)}" y="${barH / 2}" dominant-baseline="central" text-anchor="start" fill="${nInside ? '#ffffff' : '#0f172a'}" font-size="${fontSize}" font-weight="800" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(nLabel)}
        </text>
        <rect x="0" y="${barH + gap}" width="${dW}" height="${barH}" rx="${rx}" ry="${rx}" fill="#62a832" />
        <text x="${dInside ? 8 : Math.min(dW + 6, svgW - 4)}" y="${barH + gap + barH / 2}" dominant-baseline="central" text-anchor="start" fill="${dInside ? '#ffffff' : '#0f172a'}" font-size="${fontSize}" font-weight="800" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(dLabel)}
        </text>
      </svg>
    `;
  }

  // MODO 2: Períodos médios/longos (13 a 31 dias) — barra única dividida Noturno + Diurno (caberá 100% em 1 folha!)
  const barH = Math.max(11, Math.min(18, rowH - 4));
  const rx = Math.min(barH / 2, 7);
  const cy = barH / 2;
  const fontSize = barH >= 16 ? 9.2 : barH >= 13 ? 8.3 : 7.5;

  const dayTotal = noturnoVal + diurnoVal;
  const maxTrackW = svgW - 4;
  const totalW = maxDailyProd > 0 && dayTotal > 0
    ? Math.max(16, Math.round((dayTotal / maxDailyProd) * maxTrackW))
    : 0;

  if (totalW <= 0) {
    return `
      <svg width="${svgW}" height="${barH}" viewBox="0 0 ${svgW} ${barH}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <rect x="0" y="0" width="${maxTrackW}" height="${barH}" rx="${rx}" ry="${rx}" fill="#edf2f5" />
        <text x="10" y="${cy}" dominant-baseline="central" fill="#64748b" font-size="${fontSize}" font-weight="700" font-family="'Segoe UI', Arial, sans-serif">
          Sem produção Cast no dia
        </text>
      </svg>
    `;
  }

  const wN = dayTotal > 0 ? (noturnoVal / dayTotal) * totalW : 0;
  const wD = Math.max(0, totalW - wN);

  const nFull = `N: ${formatAnnexWeight(noturnoVal)}`;
  const dFull = `D: ${formatAnnexWeight(diurnoVal)}`;
  const nCompact = `N: ${formatCompactWeight(noturnoVal)}`;
  const dCompact = `D: ${formatCompactWeight(diurnoVal)}`;

  const nLabel = wN >= 82 ? nFull : wN >= 52 ? nCompact : '';
  const dLabel = wD >= 82 ? dFull : wD >= 52 ? dCompact : '';

  const needsExternalSummary = (!nLabel && noturnoVal > 0) || (!dLabel && diurnoVal > 0);
  const externalText = needsExternalSummary && totalW < maxTrackW - 76
    ? `${noturnoVal > 0 ? nCompact : ''}${noturnoVal > 0 && diurnoVal > 0 ? ' • ' : ''}${diurnoVal > 0 ? dCompact : ''}`
    : '';

  return `
    <svg width="${svgW}" height="${barH}" viewBox="0 0 ${svgW} ${barH}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <defs>
        <clipPath id="sh-${uid}">
          <rect x="0" y="0" width="${totalW}" height="${barH}" rx="${rx}" ry="${rx}" />
        </clipPath>
      </defs>

      <rect x="0" y="0" width="${maxTrackW}" height="${barH}" rx="${rx}" ry="${rx}" fill="#eaf1f4" />

      <g clip-path="url(#sh-${uid})">
        ${wN > 0 ? `<rect x="0" y="0" width="${wN.toFixed(1)}" height="${barH}" fill="#1a5c72" />` : ''}
        ${wD > 0 ? `<rect x="${wN.toFixed(1)}" y="0" width="${wD.toFixed(1)}" height="${barH}" fill="#5fa630" />` : ''}
        ${wN > 1 && wD > 1 ? `<line x1="${wN.toFixed(1)}" y1="0" x2="${wN.toFixed(1)}" y2="${barH}" stroke="#ffffff" stroke-width="1.5" />` : ''}
      </g>

      ${nLabel ? `
        <text x="${(wN / 2).toFixed(1)}" y="${cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${fontSize}" font-weight="800" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(nLabel)}
        </text>
      ` : ''}

      ${dLabel ? `
        <text x="${(wN + wD / 2).toFixed(1)}" y="${cy}" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="${fontSize}" font-weight="800" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(dLabel)}
        </text>
      ` : ''}

      ${externalText ? `
        <text x="${(totalW + 6).toFixed(1)}" y="${cy}" text-anchor="start" dominant-baseline="central" fill="#1e293b" font-size="${fontSize}" font-weight="800" font-family="'Segoe UI', Arial, sans-serif">
          ${escapeXml(externalText)}
        </text>
      ` : ''}
    </svg>
  `;
}

/**
 * SVG puro para barra horizontal única (Ranking Dinâmico)
 */
function buildSingleRankingBarSvg(raw: number, maxRaw: number, valueLabel: string, rowH: number, uid: string): string {
  const svgW = 316;
  const barH = Math.max(13, Math.min(24, rowH - 10));
  const rx = Math.min(barH / 2, 10);
  const cy = barH / 2;
  const fontSize = barH >= 20 ? 11 : barH >= 16 ? 10 : 8.8;
  const barW = maxRaw > 0 ? Math.max(14, Math.round((raw / maxRaw) * (svgW - 8))) : 14;
  const inside = barW >= valueLabel.length * fontSize * 0.65 + 18;

  return `
    <svg width="${svgW}" height="${barH}" viewBox="0 0 ${svgW} ${barH}" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <defs>
        <linearGradient id="dr-${uid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#154f63" />
          <stop offset="100%" stop-color="#25768e" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${barW}" height="${barH}" rx="${rx}" ry="${rx}" fill="url(#dr-${uid})" />
      <text
        x="${inside ? 10 : Math.min(barW + 8, svgW - 4)}"
        y="${cy}"
        dominant-baseline="central"
        text-anchor="start"
        fill="${inside ? '#ffffff' : '#0f172a'}"
        font-size="${fontSize}"
        font-weight="800"
        font-family="'Segoe UI', Arial, sans-serif"
      >${escapeXml(valueLabel)}</text>
    </svg>
  `;
}

/**
 * Paleta de marcadores de cor para operadores
 */
const OPERATOR_DOT_COLORS = [
  '#ea8c1e',
  '#475569',
  '#3b5998',
  '#64748b',
  '#eab308',
  '#ef4444',
  '#ec4899',
  '#22c55e',
  '#0ea5e9',
  '#8b5cf6',
  '#14b8a6',
  '#f97316',
];

/**
 * Constrói o HTML completo em página única A4 Paisagem (1123px x 794px)
 * com cálculo matemático de alturas para ZERO cortes e centralização exata
 */
export function buildCompanyIndustrialPosterHtml(
  details: LandscapeChartExportDetails,
  safeLogoDataUrl?: string | null
): string {
  const { title, chartType, data } = details;
  const rowsData = Array.isArray(data) ? data : [];
  const periodDisplay = formatPeriodLabel(details);
  const wasteLimit = details.extraInfo?.wasteLimit ?? 8.0;
  const registeredDaysCount = details.extraInfo?.registeredDaysCount ?? rowsData.length;

  // =========================================================================
  // MODELO 1: BALANÇO DE MASSA: ECO B VS RECICLADO (bi-chart-donut)
  // =========================================================================
  const normalizedTitleForDetect = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const isMassBalanceDonut =
    chartType === 'bi-chart-donut' ||
    details.id === 'bi-chart-donut' ||
    normalizedTitleForDetect.includes('balanco de massa') ||
    normalizedTitleForDetect.includes('residuo vs reciclado');

  if (isMassBalanceDonut) {
    const fallbackEcoB = Array.isArray(rowsData)
      ? Number(rowsData.find((d: any) => String(d?.name || '').toLowerCase().includes('eco b'))?.value ?? rowsData[0]?.value ?? 0)
      : 0;
    const fallbackRecycled = Array.isArray(rowsData)
      ? Number(rowsData.find((d: any) => String(d?.name || '').toLowerCase().includes('recicl'))?.value ?? rowsData[1]?.value ?? 0)
      : 0;

    const extruderEcoB = details.extraInfo?.extruderEcoB !== undefined
      ? Number(details.extraInfo.extruderEcoB) || 0
      : fallbackEcoB;
    const extruderEcoBP = details.extraInfo?.extruderEcoBP !== undefined
      ? Number(details.extraInfo.extruderEcoBP) || 0
      : null;
    const extruderEcoBM = details.extraInfo?.extruderEcoBM !== undefined
      ? Number(details.extraInfo.extruderEcoBM) || 0
      : null;
    const eremaRecycled = details.extraInfo?.eremaRecycled !== undefined
      ? Number(details.extraInfo.eremaRecycled) || 0
      : fallbackRecycled;

    const totalMass = extruderEcoB + eremaRecycled;
    const ecoBPct = totalMass > 0 ? Math.round((extruderEcoB / totalMass) * 100) : 0;
    const recycledPct = totalMass > 0 ? 100 - ecoBPct : 0;
    const netDiff = Math.abs(eremaRecycled - extruderEcoB);
    const isConsumingStock = eremaRecycled >= extruderEcoB;
    const reprocessingRate = extruderEcoB > 0
      ? (eremaRecycled / extruderEcoB) * 100
      : (eremaRecycled > 0 ? 100 : 0);

    const ecoBSubText = (extruderEcoBP !== null && extruderEcoBM !== null)
      ? `Prod: ${formatAnnexWeight(extruderEcoBP)} • Manut: ${formatAnnexWeight(extruderEcoBM)}`
      : 'Descarte das extrusoras';
    const balanceSubLabel = isConsumingStock ? 'Consumo de Eco B' : 'Acúmulo de Eco B';
    const balanceFooterPhrase = isConsumingStock
      ? `reprocessados acima do volume descartado (<span class="mp-hl-lime">Consumo de Eco B</span>)`
      : `gerados acima do volume reprocessado (<span class="mp-hl-amber">Acúmulo de Estoque</span>)`;

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          'BALANÇO DE MASSA: RESÍDUO VS RECICLADO',
          `PERÍODO: ${periodDisplay} • RELAÇÃO DIRETA DE MATÉRIA COLETADA NA EXTRUSORA VS REPROCESSADA NO EREMA`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-mass">
          <section class="mp-kpi-grid-4">
            <div class="mp-kpi-card mp-kpi-amber">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">ECO B GERADO (CAST)</div>
              <div class="mp-kpi-value">${formatAnnexWeight(extruderEcoB)}</div>
              <div class="mp-kpi-sub">${escapeXml(ecoBSubText)}</div>
            </div>
            <div class="mp-kpi-card mp-kpi-green">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">RECICLADO (EREMA)</div>
              <div class="mp-kpi-value">${formatAnnexWeight(eremaRecycled)}</div>
              <div class="mp-kpi-sub">Volume reprocessado</div>
            </div>
            <div class="mp-kpi-card mp-kpi-teal">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">BALANÇO LÍQUIDO</div>
              <div class="mp-kpi-value">${formatAnnexWeight(netDiff)}</div>
              <div class="mp-kpi-sub">${balanceSubLabel}</div>
            </div>
            <div class="mp-kpi-card mp-kpi-slate">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">TAXA DE REPROCESSAMENTO</div>
              <div class="mp-kpi-value">${formatPctBR(reprocessingRate, 1)}</div>
              <div class="mp-kpi-sub">Eficiência de reciclagem</div>
            </div>
          </section>

          <section class="mp-mass-split">
            <div class="mp-white-card mp-mass-chart-card">
              <div class="mp-card-head">
                <div class="mp-card-title">BALANÇO DE MASSA: ECO B VS RECICLADO</div>
                <div class="mp-card-sub">RELAÇÃO DIRETA DE MATÉRIA COLETADA NA EXTRUSORA VS REPROCESSADA NO EREMA</div>
              </div>
              <div class="mp-mass-donut-wrap">
                ${buildMassBalanceDonutSvg(extruderEcoB, eremaRecycled)}
              </div>
              <div class="mp-mass-legend">
                <div class="mp-mass-legend-item">
                  <span class="mp-dot" style="background:#ea8c1e;"></span>
                  <span>Eco B Gerado (Cast)</span>
                </div>
                <div class="mp-mass-legend-item">
                  <span class="mp-dot" style="background:#5c9372;"></span>
                  <span>Reciclado (Erema)</span>
                </div>
              </div>
            </div>

            <div class="mp-white-card mp-mass-table-card">
              <table class="mp-mass-table">
                <thead>
                  <tr>
                    <th style="width:28%; text-align:left;">CATEGORIA</th>
                    <th style="width:22%; text-align:center;">VOLUME</th>
                    <th style="width:20%; text-align:center;">PARTICIPAÇÃO<br/>(%)</th>
                    <th style="width:30%; text-align:left;">ORIGEM / DESTINO</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="mp-mass-cat">ECO B GERADO<br/>(CAST)</td>
                    <td class="mp-mass-val">${formatAnnexWeight(extruderEcoB)}</td>
                    <td class="mp-mass-pct">${ecoBPct}%</td>
                    <td class="mp-mass-origin">${escapeXml(ecoBSubText)}</td>
                  </tr>
                  <tr class="mp-mass-row-alt">
                    <td class="mp-mass-cat">RECICLADO<br/>(EREMA)</td>
                    <td class="mp-mass-val">${formatAnnexWeight(eremaRecycled)}</td>
                    <td class="mp-mass-pct">${recycledPct}%</td>
                    <td class="mp-mass-origin">Volume reprocessado no Erema</td>
                  </tr>
                  <tr class="mp-mass-row-total">
                    <td class="mp-mass-cat">BALANÇO<br/>LÍQUIDO</td>
                    <td class="mp-mass-val">${formatAnnexWeight(netDiff)}</td>
                    <td class="mp-mass-pct">-</td>
                    <td class="mp-mass-origin mp-mass-origin-bold">${balanceSubLabel}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <footer class="mp-mass-info-bar">
            <span class="mp-info-badge">i</span>
            <span class="mp-mass-info-text">
              <strong>DIFERENÇA DE RECICLADO:</strong>
              <span class="mp-hl-lime">${formatAnnexWeight(netDiff)}</span>
              ${balanceFooterPhrase}
              <span class="mp-info-sep">•</span>
              <strong>TAXA DE REPROCESSAMENTO:</strong>
              <span class="mp-hl-lime">${formatPctBR(reprocessingRate, 1)}</span>
            </span>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO 2: DESEMPENHO POR OPERADOR: PRODUÇÃO VS ECO B (bi-chart-scatter)
  // =========================================================================
  if (chartType === 'bi-chart-scatter') {
    let totProd = 0;
    let totEcoBP = 0;
    let totEcoBM = 0;
    let totEcoB = 0;
    let maxProd = 1;
    let maxEcoB = 1;

    rowsData.forEach((op: any) => {
      const p = Number(op.prod) || 0;
      const bp = Number(op.ecoBP) || 0;
      const bm = Number(op.ecoBM) || 0;
      const eb = Number(op.ecoB) || Number(op.wastes) || (bp + bm);
      totProd += p;
      totEcoBP += bp;
      totEcoBM += bm;
      totEcoB += eb;
      if (p > maxProd) maxProd = p;
      if (eb > maxEcoB) maxEcoB = eb;
    });

    const avgRateNum = totProd + totEcoB > 0 ? (totEcoB / (totProd + totEcoB)) * 100 : 0;
    const rowCount = Math.max(rowsData.length, 1);

    // Orçamento exato de altura do tbody com folga de segurança (548px úteis)
    const availBodyH = 548;
    const rowH = Math.max(24, Math.min(62, Math.floor(availBodyH / rowCount)));
    const numFontSize = rowH >= 48 ? '14px' : rowH >= 38 ? '13px' : rowH >= 30 ? '11.5px' : '10.5px';
    const baseNameSize = rowH >= 48 ? 13 : rowH >= 38 ? 12 : rowH >= 30 ? 11 : 10;

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          'DESEMPENHO POR OPERADOR: PRODUÇÃO VS ECO B',
          `PERÍODO: ${periodDisplay} • ${rowsData.length} OPERADORES REGISTRADOS • ${registeredDaysCount} DIAS REGISTRADOS`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-table">
          <div class="mp-table-shell">
            <table class="mp-op-table" style="font-size: ${numFontSize};">
              <thead>
                <tr style="height: 42px;">
                  <th style="width: 27.5%; text-align: left; padding-left: 16px;">OPERADOR</th>
                  <th style="width: 10.5%;">PRODUÇÃO<br/>LÍQUIDA</th>
                  <th style="width: 9%;">ECO B<br/>PROD.</th>
                  <th style="width: 9%;">ECO B<br/>MANUT.</th>
                  <th style="width: 9.5%;">ECO B<br/>TOTAL</th>
                  <th style="width: 7%;">TAXA<br/>PERDA</th>
                  <th style="width: 27.5%;">DESEMPENHO GRÁFICO<br/>(PRODUÇÃO VS ECO B)</th>
                </tr>
              </thead>
              <tbody>
                ${rowsData.length > 0 ? rowsData.map((op: any, idx: number) => {
                  const prod = Number(op.prod) || 0;
                  const bp = Number(op.ecoBP) || 0;
                  const bm = Number(op.ecoBM) || 0;
                  const ecoB = Number(op.ecoB) || Number(op.wastes) || (bp + bm);
                  const lossRate = prod + ecoB > 0 ? (ecoB / (prod + ecoB)) * 100 : 0;
                  const isHighLoss = lossRate > wasteLimit;
                  const dotColor = op.color || OPERATOR_DOT_COLORS[idx % OPERATOR_DOT_COLORS.length];
                  const opName = String(op.name || '-').toUpperCase();
                  const fittedNameSize = opName.length > 28 ? Math.max(9.5, baseNameSize - 1.5) : opName.length > 23 ? Math.max(10, baseNameSize - 0.8) : baseNameSize;

                  return `
                    <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${rowH}px;">
                      <td class="mp-op-name-td" style="padding: 0 8px 0 14px; height: ${rowH}px;">
                        <div class="mp-op-name-wrap">
                          <span class="mp-op-dot" style="background: ${dotColor};"></span>
                          <span class="mp-op-name-text" style="font-size: ${fittedNameSize}px;">${escapeXml(opName)}</span>
                        </div>
                      </td>
                      <td class="mp-num-cell">${formatAnnexWeight(prod)}</td>
                      <td class="mp-num-cell">${formatAnnexWeight(bp)}</td>
                      <td class="mp-num-cell">${formatAnnexWeight(bm)}</td>
                      <td class="mp-num-cell">${formatAnnexWeight(ecoB)}</td>
                      <td class="mp-num-cell ${isHighLoss ? 'mp-text-danger' : ''}">${formatPctBR(lossRate, 1)}</td>
                      <td class="mp-op-bars-cell" style="padding: 0 10px; height: ${rowH}px;">
                        <div class="mp-svg-cell-center">
                          ${buildOperatorDualBarsSvg(prod, ecoB, maxProd, maxEcoB, isHighLoss, rowH, `op${idx}`)}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') : `
                  <tr style="height: 200px;">
                    <td colspan="7" style="text-align: center; color: #64748b; font-weight: 700;">
                      Nenhum registro de operador encontrado para o período selecionado.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>

          <footer class="mp-op-footer-bar">
            <div class="mp-op-footer-title">TOTAL CONSOLIDADO</div>
            <div class="mp-op-footer-pills">
              <div class="mp-fpill mp-fpill-blue">
                <span class="mp-fpill-lbl">PRODUÇÃO LÍQUIDA:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totProd)}</span>
              </div>
              <div class="mp-fpill mp-fpill-purple">
                <span class="mp-fpill-lbl">ECO B PROD.:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totEcoBP)}</span>
              </div>
              <div class="mp-fpill mp-fpill-amber">
                <span class="mp-fpill-lbl">ECO B MANUT.:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totEcoBM)}</span>
              </div>
              <div class="mp-fpill mp-fpill-red">
                <span class="mp-fpill-lbl">ECO B TOTAL:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totEcoB)}</span>
              </div>
            </div>
            <div class="mp-op-footer-rate">
              TAXA MÉDIA: <span class="mp-hl-lime">${formatPctBR(avgRateNum, 1)}</span>
            </div>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO 3: DISTRIBUIÇÃO PROPORCIONAL DE PARADAS (bi-chart-stacked)
  // =========================================================================
  if (chartType === 'bi-chart-stacked') {
    let totManut = 0;
    let totProc = 0;
    let totOutros = 0;
    let totGeral = 0;

    const normalizedRows = rowsData.map((item: any) => {
      const totalMin = Number(item.totalMin) || 0;
      const manutMin = item.manut !== undefined
        ? Number(item.manut) || 0
        : Math.round((totalMin * (Number(item.manutPct) || 0)) / 100);
      const procMin = item.proc !== undefined
        ? Number(item.proc) || 0
        : Math.round((totalMin * (Number(item.procPct) || 0)) / 100);
      const outrosMin = item.outros !== undefined
        ? Number(item.outros) || 0
        : Math.max(0, totalMin - manutMin - procMin);

      const effectiveTotal = totalMin > 0 ? totalMin : (manutMin + procMin + outrosMin);
      const manutPct = effectiveTotal > 0 ? (manutMin / effectiveTotal) * 100 : 0;
      const procPct = effectiveTotal > 0 ? (procMin / effectiveTotal) * 100 : 0;
      const outrosPct = effectiveTotal > 0 ? (outrosMin / effectiveTotal) * 100 : 0;

      totManut += manutMin;
      totProc += procMin;
      totOutros += outrosMin;
      totGeral += effectiveTotal;

      return {
        name: String(item.name || '-'),
        manutMin,
        procMin,
        outrosMin,
        manutPct,
        procPct,
        outrosPct,
        totalMin: effectiveTotal,
      };
    });

    const pctManutGlobal = totGeral > 0 ? (totManut / totGeral) * 100 : 0;
    const pctProcGlobal = totGeral > 0 ? (totProc / totGeral) * 100 : 0;
    const pctOutrosGlobal = totGeral > 0 ? (totOutros / totGeral) * 100 : 0;

    const isByOperator = details.extraInfo?.groupBy === 'operator';
    const sectionLabel = isByOperator
      ? 'DESMEMBRAMENTO DE PARADAS POR OPERADOR'
      : 'DESMEMBRAMENTO DE PARADAS POR EQUIPAMENTO / LINHA';
    const firstColLabel = isByOperator ? 'OPERADOR' : 'EQUIPAMENTO /<br/>LINHA';

    const rowCount = Math.max(normalizedRows.length, 1);
    // Orçamento exato tbody com folga de segurança (372px úteis)
    const availBodyH = 372;
    const rowH = Math.max(30, Math.min(126, Math.floor(availBodyH / rowCount)));
    const stopFont = rowH >= 85 ? '21px' : rowH >= 55 ? '17px' : rowH >= 38 ? '14px' : '12px';
    const stopBarH = rowH >= 85 ? 46 : rowH >= 55 ? 36 : rowH >= 38 ? 26 : 20;

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          'DISTRIBUIÇÃO PROPORCIONAL DE PARADAS',
          `PERÍODO: ${periodDisplay} • TEMPO TOTAL PARADO: ${Math.round(totGeral).toLocaleString('pt-BR')} min (${formatHoursMin(totGeral)})`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-stops">
          <!-- 3 CARDS SUPERIORES CENTRALIZADOS VERTICALMENTE -->
          <section class="mp-stops-kpi-grid">
            <div class="mp-stop-kpi mp-stop-kpi-red">
              <div class="mp-stop-kpi-top"></div>
              <div class="mp-stop-kpi-label">MANUTENÇÃO</div>
              <div class="mp-stop-kpi-pct">${formatPctBR(pctManutGlobal, 1)}</div>
              <div class="mp-stop-kpi-sub">${Math.round(totManut).toLocaleString('pt-BR')} min no período</div>
            </div>
            <div class="mp-stop-kpi mp-stop-kpi-amber">
              <div class="mp-stop-kpi-top"></div>
              <div class="mp-stop-kpi-label">PROCESSO</div>
              <div class="mp-stop-kpi-pct">${formatPctBR(pctProcGlobal, 1)}</div>
              <div class="mp-stop-kpi-sub">${Math.round(totProc).toLocaleString('pt-BR')} min de regulagem</div>
            </div>
            <div class="mp-stop-kpi mp-stop-kpi-gray">
              <div class="mp-stop-kpi-top"></div>
              <div class="mp-stop-kpi-label">OUTROS MOTIVOS</div>
              <div class="mp-stop-kpi-pct">${formatPctBR(pctOutrosGlobal, 1)}</div>
              <div class="mp-stop-kpi-sub">${Math.round(totOutros).toLocaleString('pt-BR')} min paradas gerais</div>
            </div>
          </section>

          <div class="mp-stops-subrow">
            <div class="mp-stops-section-title">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="4" y="3" width="16" height="18" rx="2.5" stroke="#1b4d5c" stroke-width="2.2" fill="#ffffff"/>
                <path d="M8 8H16M8 12H16M8 16H13" stroke="#1b4d5c" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <span>${sectionLabel}</span>
            </div>
            <div class="mp-stops-legend">
              <span class="mp-stops-leg-item"><span class="mp-sq" style="background:#e53e49;"></span><span>Parada Manutenção</span></span>
              <span class="mp-stops-leg-item"><span class="mp-sq" style="background:#ec9712;"></span><span>Parada Processo</span></span>
              <span class="mp-stops-leg-item"><span class="mp-sq" style="background:#6e7f8d;"></span><span>Outras Paradas</span></span>
            </div>
          </div>

          <div class="mp-table-shell mp-stops-table-shell">
            <table class="mp-stops-table" style="font-size: ${stopFont};">
              <thead>
                <tr style="height: 46px;">
                  <th style="width: 18%; text-align: left; padding-left: 16px;">${firstColLabel}</th>
                  <th style="width: 11.5%;">MANUTENÇÃO<br/>(%)</th>
                  <th style="width: 10.5%;">PROCESSO<br/>(%)</th>
                  <th style="width: 9.5%;">OUTROS<br/>(%)</th>
                  <th style="width: 15.5%;">TEMPO TOTAL<br/>PARADO</th>
                  <th style="width: 35%;">DISTRIBUIÇÃO VISUAL (BARRAS HORIZONTAIS)</th>
                </tr>
              </thead>
              <tbody>
                ${normalizedRows.length > 0 ? normalizedRows.map((item, idx) => `
                  <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${rowH}px;">
                    <td class="mp-stop-name-cell">${escapeXml(item.name.toUpperCase())}</td>
                    <td class="mp-stop-num-cell">${formatPctBR(item.manutPct, 1)}</td>
                    <td class="mp-stop-num-cell">${formatPctBR(item.procPct, 1)}</td>
                    <td class="mp-stop-num-cell">${formatPctBR(item.outrosPct, 1)}</td>
                    <td class="mp-stop-num-cell">${Math.round(item.totalMin).toLocaleString('pt-BR')} min</td>
                    <td class="mp-stop-bar-cell">
                      <div class="mp-svg-cell-center">
                        ${buildStopsStackedBarSvg(item.manutPct, item.procPct, item.outrosPct, stopBarH, `st${idx}`)}
                      </div>
                    </td>
                  </tr>
                `).join('') : `
                  <tr style="height: 200px;">
                    <td colspan="6" style="text-align: center; color: #64748b; font-weight: 700;">
                      Nenhuma parada registrada no período filtrado.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>

          <footer class="mp-stops-footer-bar">
            <span>TOTAL GERAL: <strong>${Math.round(totGeral).toLocaleString('pt-BR')} min (${formatHoursMin(totGeral)})</strong></span>
            <span class="mp-footer-pipe">|</span>
            <span>MANUTENÇÃO: <strong>${Math.round(totManut).toLocaleString('pt-BR')} min</strong></span>
            <span class="mp-footer-pipe">|</span>
            <span>PROCESSO: <strong>${Math.round(totProc).toLocaleString('pt-BR')} min</strong></span>
            <span class="mp-footer-pipe">|</span>
            <span>OUTROS: <strong>${Math.round(totOutros).toLocaleString('pt-BR')} min</strong></span>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO 4: EVOLUÇÃO DE PERDAS VS PRODUÇÃO LÍQUIDA (bi-chart-composed)
  // TODOS os dias cabem 100% em 1 única folha paisagem sem corte
  // =========================================================================
  if (chartType === 'bi-chart-composed' || (!chartType && rowsData.length > 0 && rowsData[0]?.ecoBP !== undefined)) {
    let totEcoBP = 0;
    let totEcoBM = 0;
    let totBorra = 0;
    let totProd = 0;
    let totVols = 0;
    let maxShiftProd = 1;
    let maxDailyProd = 1;

    rowsData.forEach((r: any) => {
      totEcoBP += Number(r.ecoBP) || 0;
      totEcoBM += Number(r.ecoBM) || 0;
      totBorra += Number(r.borra) || 0;
      totProd += Number(r.prod) || 0;
      totVols += Number(r.totalVolumes) || 0;
      const nProd = Number(r.prodNoturno) || 0;
      const dProd = Number(r.prodDiurno) || 0;
      if (nProd > maxShiftProd) maxShiftProd = nProd;
      if (dProd > maxShiftProd) maxShiftProd = dProd;
      if (nProd + dProd > maxDailyProd) maxDailyProd = nProd + dProd;
    });

    const totEcoB = totEcoBP + totEcoBM;
    const totLosses = totEcoB + totBorra;
    const avgLossPct = totProd + totLosses > 0 ? (totLosses / (totProd + totLosses)) * 100 : 0;
    const avgDailyProd = rowsData.length > 0 ? totProd / rowsData.length : 0;

    const rowCount = Math.max(rowsData.length, 1);
    // Orçamento exato tbody com folga de segurança (446px úteis)
    const availBodyH = 446;
    const rowH = Math.max(14, Math.min(48, Math.floor(availBodyH / rowCount)));
    const fontSize = rowH >= 32 ? '12.5px' : rowH >= 22 ? '11px' : rowH >= 17 ? '10px' : '9px';

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          'EVOLUÇÃO DE PERDAS VS PRODUÇÃO LÍQUIDA',
          `PERÍODO: ${periodDisplay} • ${rowsData.length} DIAS REGISTRADOS • LIMITE REJEITO: ${formatPctBR(wasteLimit, 1)}`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-composed">
          <section class="mp-kpi-grid-4 mp-kpi-compact">
            <div class="mp-kpi-card mp-kpi-green">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">PRODUÇÃO LÍQUIDA</div>
              <div class="mp-kpi-value">${formatAnnexWeight(totProd)}</div>
              <div class="mp-kpi-sub">Média: ${formatAnnexWeight(avgDailyProd)}/dia</div>
            </div>
            <div class="mp-kpi-card mp-kpi-amber">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">ECO B TOTAL (PROD + MANUT)</div>
              <div class="mp-kpi-value">${formatAnnexWeight(totEcoB)}</div>
              <div class="mp-kpi-sub">Prod: ${formatAnnexWeight(totEcoBP)} • Manut: ${formatAnnexWeight(totEcoBM)}</div>
            </div>
            <div class="mp-kpi-card mp-kpi-rose">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">RESÍDUO BORRA</div>
              <div class="mp-kpi-value">${formatAnnexWeight(totBorra)}</div>
              <div class="mp-kpi-sub">Perdas Totais: ${formatAnnexWeight(totLosses)}</div>
            </div>
            <div class="mp-kpi-card mp-kpi-teal">
              <div class="mp-kpi-accent"></div>
              <div class="mp-kpi-label">TAXA DE PERDA MÉDIA</div>
              <div class="mp-kpi-value" style="color: ${avgLossPct > wasteLimit ? '#dc2626' : '#1b4d5c'};">${formatPctBR(avgLossPct, 1)}</div>
              <div class="mp-kpi-sub">${totVols.toLocaleString('pt-BR')} volumes produzidos</div>
            </div>
          </section>

          <div class="mp-stops-subrow mp-composed-subrow">
            <div class="mp-stops-section-title" style="font-size: 13px;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="4" y="3" width="16" height="18" rx="2.5" stroke="#1b4d5c" stroke-width="2.2" fill="#ffffff"/>
                <path d="M8 8H16M8 12H16M8 16H13" stroke="#1b4d5c" stroke-width="2" stroke-linecap="round"/>
              </svg>
              <span>DETALHAMENTO DIÁRIO DE PRODUÇÃO E PERDAS</span>
            </div>
            <div class="mp-stops-legend">
              <span class="mp-stops-leg-item"><span class="mp-sq" style="background:#1a5c72;"></span><span>Turno Noturno (N)</span></span>
              <span class="mp-stops-leg-item"><span class="mp-sq" style="background:#5fa630;"></span><span>Turno Diurno (D)</span></span>
            </div>
          </div>

          <div class="mp-table-shell">
            <table class="mp-op-table" style="font-size: ${fontSize};">
              <thead>
                <tr style="height: 34px;">
                  <th style="width: 10%;">DATA</th>
                  <th style="width: 12.5%;">PRODUÇÃO<br/>LÍQUIDA</th>
                  <th style="width: 10.5%;">ECO B<br/>PROD.</th>
                  <th style="width: 10.5%;">ECO B<br/>MANUT.</th>
                  <th style="width: 9.5%;">BORRA</th>
                  <th style="width: 8%;">TAXA<br/>PERDA</th>
                  <th style="width: 6.5%;">VOLS.</th>
                  <th style="width: 32.5%;">PRODUÇÃO POR TURNO (NOTURNO / DIURNO)</th>
                </tr>
              </thead>
              <tbody>
                ${rowsData.length > 0 ? rowsData.map((r: any, idx: number) => {
                  const dateStr = r.date ? formatIsoDateToken(r.date) : r.label || '-';
                  const prod = Number(r.prod) || 0;
                  const ecoBP = Number(r.ecoBP) || 0;
                  const ecoBM = Number(r.ecoBM) || 0;
                  const borra = Number(r.borra) || 0;
                  const dayLoss = ecoBP + ecoBM + borra;
                  const dayRate = prod + dayLoss > 0 ? (dayLoss / (prod + dayLoss)) * 100 : 0;
                  const isHigh = dayRate > wasteLimit;
                  const noturnoVal = Number(r.prodNoturno) || 0;
                  const diurnoVal = Number(r.prodDiurno) || 0;

                  return `
                    <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${rowH}px;">
                      <td class="mp-num-cell">${dateStr}</td>
                      <td class="mp-num-cell" style="color:#15803d;">${formatAnnexWeight(prod)}</td>
                      <td class="mp-num-cell" style="color:#0369a1;">${formatAnnexWeight(ecoBP)}</td>
                      <td class="mp-num-cell" style="color:#7e22ce;">${formatAnnexWeight(ecoBM)}</td>
                      <td class="mp-num-cell" style="color:#b45309;">${formatAnnexWeight(borra)}</td>
                      <td class="mp-num-cell ${isHigh ? 'mp-text-danger' : ''}">${formatPctBR(dayRate, 1)}</td>
                      <td class="mp-num-cell">${r.totalVolumes || 0}</td>
                      <td class="mp-op-bars-cell" style="padding: 0 10px; height: ${rowH}px;">
                        <div class="mp-svg-cell-center">
                          ${buildShiftProductionBarSvg(noturnoVal, diurnoVal, maxShiftProd, maxDailyProd, rowH, rowCount, `ev${idx}`)}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') : `
                  <tr style="height: 200px;">
                    <td colspan="8" style="text-align: center; color: #64748b; font-weight: 700;">
                      Nenhum lançamento encontrado para o período selecionado.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>

          <footer class="mp-op-footer-bar mp-footer-composed">
            <div class="mp-op-footer-title">TOTAL DO PERÍODO</div>
            <div class="mp-op-footer-pills">
              <div class="mp-fpill mp-fpill-green">
                <span class="mp-fpill-lbl">PRODUÇÃO:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totProd)}</span>
              </div>
              <div class="mp-fpill mp-fpill-blue">
                <span class="mp-fpill-lbl">ECO B PROD.:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totEcoBP)}</span>
              </div>
              <div class="mp-fpill mp-fpill-purple">
                <span class="mp-fpill-lbl">ECO B MANUT.:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totEcoBM)}</span>
              </div>
              <div class="mp-fpill mp-fpill-amber">
                <span class="mp-fpill-lbl">BORRA:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totBorra)}</span>
              </div>
              <div class="mp-fpill mp-fpill-red">
                <span class="mp-fpill-lbl">PERDAS TOTAIS:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totLosses)}</span>
              </div>
            </div>
            <div class="mp-op-footer-rate">
              TAXA: <span class="mp-hl-lime">${formatPctBR(avgLossPct, 1)}</span>
            </div>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO 5: RANKING E MÉTRICAS DINÂMICAS (bi-chart-dynamic)
  // =========================================================================
  if (chartType === 'bi-chart-dynamic') {
    const metricLabel = details.extraInfo?.metricLabel || 'Indicador Selecionado';
    const groupBy = details.extraInfo?.groupBy || 'operator';
    const groupTitle = groupBy === 'machine' ? 'EQUIPAMENTO' : groupBy === 'shift' ? 'TURNO' : 'OPERADOR';

    const maxRaw = rowsData.reduce((mx: number, d: any) => Math.max(mx, Number(d.rawValue) || 0), 1);
    const totalRaw = rowsData.reduce((sum: number, d: any) => sum + (Number(d.rawValue) || 0), 0);
    const rowCount = Math.max(rowsData.length, 1);
    const rowH = Math.max(22, Math.min(54, Math.floor(552 / rowCount)));
    const fontSize = rowH >= 40 ? '13.5px' : rowH >= 28 ? '12px' : '10.5px';

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          'RANKING E MÉTRICAS DINÂMICAS',
          `PERÍODO: ${periodDisplay} • MÉTRICA: ${metricLabel.toUpperCase()} • ${rowsData.length} REGISTROS`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-table">
          <div class="mp-table-shell">
            <table class="mp-op-table" style="font-size: ${fontSize};">
              <thead>
                <tr style="height: 42px;">
                  <th style="width: 7%;">POS.</th>
                  <th style="width: 29%; text-align: left; padding-left: 16px;">${groupTitle}</th>
                  <th style="width: 19%;">${escapeXml(metricLabel.toUpperCase())}</th>
                  <th style="width: 12%;">PARTICIPAÇÃO</th>
                  <th style="width: 33%;">COMPARATIVO VISUAL</th>
                </tr>
              </thead>
              <tbody>
                ${rowsData.length > 0 ? rowsData.map((d: any, idx: number) => {
                  const raw = Number(d.rawValue) || 0;
                  const pct = totalRaw > 0 ? (raw / totalRaw) * 100 : 0;
                  const dotColor = OPERATOR_DOT_COLORS[idx % OPERATOR_DOT_COLORS.length];
                  const valLabel = d.value !== undefined ? String(d.value) : '-';
                  return `
                    <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${rowH}px;">
                      <td class="mp-num-cell">${idx + 1}º</td>
                      <td class="mp-op-name-td" style="padding: 0 10px 0 16px; height: ${rowH}px;">
                        <div class="mp-op-name-wrap">
                          <span class="mp-op-dot" style="background:${dotColor};"></span>
                          <span class="mp-op-name-text">${escapeXml(String(d.name || '-').toUpperCase())}</span>
                        </div>
                      </td>
                      <td class="mp-num-cell" style="color:#1b4d5c;">${escapeXml(valLabel)}</td>
                      <td class="mp-num-cell">${formatPctBR(pct, 1)}</td>
                      <td class="mp-op-bars-cell" style="padding: 0 12px; height: ${rowH}px;">
                        <div class="mp-svg-cell-center">
                          ${buildSingleRankingBarSvg(raw, maxRaw, valLabel, rowH, `dk${idx}`)}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('') : `
                  <tr style="height: 200px;">
                    <td colspan="5" style="text-align: center; color: #64748b; font-weight: 700;">
                      Nenhum dado disponível para o filtro selecionado.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>

          <footer class="mp-stops-footer-bar">
            <span>MÉTRICA: <strong>${escapeXml(metricLabel.toUpperCase())}</strong></span>
            <span class="mp-footer-pipe">|</span>
            <span>AGRUPAMENTO: <strong>${groupTitle}</strong></span>
            <span class="mp-footer-pipe">|</span>
            <span>${getSectorSlogan(details.sector, details.customSlogan)}</span>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO 6B: CORTE DE FITA - PRODUTIVIDADE POR HORA (ribbon-chart-hourly)
  // =========================================================================
  if (chartType === 'ribbon-chart-hourly') {
    let totNetProd = 0;
    let totHours = 0;
    let totTargetExpected = 0;
    let totStopsMin = 0;
    rowsData.forEach((r: any) => {
      totNetProd += Number(r.netProdM2) || 0;
      totHours += Number(r.productiveHours) || 0;
      totTargetExpected += Number(r.expectedM2) || 0;
      totStopsMin += Number(r.stoppedMin) || 0;
    });
    const avgNetPerHour = totHours > 0 ? Math.round(totNetProd / totHours) : 0;
    const avgTargetPerHour = totHours > 0 ? Math.round(totTargetExpected / totHours) : 0;

    const rowCount = Math.max(rowsData.length, 1);
    const rowH = Math.max(16, Math.min(44, Math.floor(552 / rowCount)));
    const fontSize = rowH >= 32 ? '13px' : rowH >= 22 ? '11.5px' : '10px';

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          title.toUpperCase(),
          `PERÍODO: ${periodDisplay} • ${details.extraInfo?.subtitle ? details.extraInfo.subtitle.toUpperCase() : 'PRODUTIVIDADE POR HORA (m²/h)'}`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-table">
          <div class="mp-table-shell">
            <table class="mp-op-table" style="font-size: ${fontSize};">
              <thead>
                <tr style="height: 42px;">
                  <th style="width: 18%;">DATA / MÁQUINA</th>
                  <th style="width: 19%;">PRODUTIVIDADE REAL (m²/h)</th>
                  <th style="width: 19%;">CAPACIDADE / META (m²/h)</th>
                  <th style="width: 14%;">HORAS ÚTEIS</th>
                  <th style="width: 15%;">PARADAS (min)</th>
                  <th style="width: 15%;">EFICIÊNCIA (%)</th>
                </tr>
              </thead>
              <tbody>
                ${rowsData.map((r: any, idx: number) => {
                  const labelStr = r.date ? formatIsoDateToken(r.date) : r.machine || r.label || '-';
                  const actualH = Number(r.actualNetPerHour) || 0;
                  const targetH = Number(r.targetPerHour) || 0;
                  const hrs = Number(r.productiveHours) || 0;
                  const stops = Number(r.stoppedMin) || 0;
                  const eff = targetH > 0 ? ((actualH / targetH) * 100).toFixed(1) : '0.0';
                  return `
                    <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${rowH}px;">
                      <td class="mp-num-cell">${escapeXml(labelStr)}</td>
                      <td class="mp-num-cell" style="color:#15803d;">${actualH.toLocaleString('pt-BR')} m²/h</td>
                      <td class="mp-num-cell" style="color:#4338ca;">${targetH.toLocaleString('pt-BR')} m²/h</td>
                      <td class="mp-num-cell">${hrs.toFixed(1)} h</td>
                      <td class="mp-num-cell mp-text-danger">${Math.round(stops)} min</td>
                      <td class="mp-num-cell">${eff}%</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <footer class="mp-op-footer-bar">
            <div class="mp-op-footer-title">MÉDIA GERAL DO PERÍODO</div>
            <div class="mp-op-footer-pills">
              <div class="mp-fpill mp-fpill-green">
                <span class="mp-fpill-lbl">MÉDIA REAL:</span>
                <span class="mp-fpill-val">${avgNetPerHour.toLocaleString('pt-BR')} m²/h</span>
              </div>
              <div class="mp-fpill mp-fpill-blue">
                <span class="mp-fpill-lbl">CAPACIDADE/META:</span>
                <span class="mp-fpill-val">${avgTargetPerHour.toLocaleString('pt-BR')} m²/h</span>
              </div>
              <div class="mp-fpill mp-fpill-amber">
                <span class="mp-fpill-lbl">HORAS ÚTEIS:</span>
                <span class="mp-fpill-val">${totHours.toFixed(1)} h (${Math.round(totStopsMin)}m paradas)</span>
              </div>
            </div>
            <div class="mp-op-footer-rate">FITASA &amp; AMAZÔNIA</div>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO 6: CORTE DE FITA (ribbon-chart-*)
  // =========================================================================
  if (chartType?.startsWith('ribbon')) {
    let totProd = 0;
    let totWaste = 0;
    let totRolls = 0;
    rowsData.forEach((r: any) => {
      totProd += Number(r.prod) || Number(r.total) || 0;
      totWaste += Number(r.residuoWeight) || Number(r.totalWaste) || 0;
      totRolls += Number(r.rollsCount) || 0;
    });

    const rowCount = Math.max(rowsData.length, 1);
    const rowH = Math.max(16, Math.min(44, Math.floor(552 / rowCount)));
    const fontSize = rowH >= 32 ? '13px' : rowH >= 22 ? '11.5px' : '10px';

    return `
      <div id="company-pdf-root" class="mp-canvas">
        <style>${getCompanyVisualStyles()}</style>
        ${buildCorporateHeader(
          details,
          title.toUpperCase(),
          `PERÍODO: ${periodDisplay} • ${details.extraInfo?.subtitle ? details.extraInfo.subtitle.toUpperCase() : 'SETOR CORTE DE FITA'}`,
          safeLogoDataUrl
        )}

        <main class="mp-body mp-body-table">
          <div class="mp-table-shell">
            <table class="mp-op-table" style="font-size: ${fontSize};">
              <thead>
                <tr style="height: 42px;">
                  <th style="width: 18%;">DATA / ITEM</th>
                  <th style="width: 20%;">PRODUÇÃO (m²)</th>
                  <th style="width: 14%;">ROLOS (un)</th>
                  <th style="width: 16%;">NÃO CONF. 1</th>
                  <th style="width: 16%;">NÃO CONF. 2</th>
                  <th style="width: 16%;">LIXO ACUMULADO</th>
                </tr>
              </thead>
              <tbody>
                ${rowsData.map((r: any, idx: number) => {
                  const dateStr = r.date ? formatIsoDateToken(r.date) : r.label || r.name || '-';
                  const prodM2 = Number(r.prod) || Number(r.total) || 0;
                  const rolls = Number(r.rollsCount) || 0;
                  const nc1 = Number(r.tipo1) || 0;
                  const nc2 = Number(r.tipo2) || 0;
                  const waste = Number(r.residuoWeight) || Number(r.totalWaste) || 0;
                  return `
                    <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${rowH}px;">
                      <td class="mp-num-cell">${escapeXml(dateStr)}</td>
                      <td class="mp-num-cell" style="color:#15803d;">${formatAnnexM2(prodM2)}</td>
                      <td class="mp-num-cell">${rolls.toLocaleString('pt-BR')} un</td>
                      <td class="mp-num-cell" style="color:#b45309;">${formatAnnexM2(nc1)}</td>
                      <td class="mp-num-cell" style="color:#7e22ce;">${formatAnnexM2(nc2)}</td>
                      <td class="mp-num-cell mp-text-danger">${formatAnnexWeight(waste)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <footer class="mp-op-footer-bar">
            <div class="mp-op-footer-title">TOTAL CORTE DE FITA</div>
            <div class="mp-op-footer-pills">
              <div class="mp-fpill mp-fpill-green">
                <span class="mp-fpill-lbl">PRODUÇÃO:</span>
                <span class="mp-fpill-val">${formatAnnexM2(totProd)}</span>
              </div>
              <div class="mp-fpill mp-fpill-blue">
                <span class="mp-fpill-lbl">ROLOS:</span>
                <span class="mp-fpill-val">${totRolls.toLocaleString('pt-BR')} un</span>
              </div>
              <div class="mp-fpill mp-fpill-red">
                <span class="mp-fpill-lbl">LIXO TOTAL:</span>
                <span class="mp-fpill-val">${formatAnnexWeight(totWaste)}</span>
              </div>
            </div>
            <div class="mp-op-footer-rate">FITASA &amp; AMAZÔNIA</div>
          </footer>
        </main>

        ${buildBottomSplitAccent()}
      </div>
    `;
  }

  // =========================================================================
  // MODELO GENÉRICO (Fallback limpo no mesmo padrão corporativo)
  // =========================================================================
  const genericCount = Math.max(rowsData.length, 1);
  const genericRowH = Math.max(20, Math.min(46, Math.floor(552 / genericCount)));

  return `
    <div id="company-pdf-root" class="mp-canvas">
      <style>${getCompanyVisualStyles()}</style>
      ${buildCorporateHeader(
        details,
        (title || 'RELATÓRIO ANALÍTICO INDUSTRIAL').toUpperCase(),
        `PERÍODO: ${periodDisplay} • DADOS CONSOLIDADOS`,
        safeLogoDataUrl
      )}

      <main class="mp-body mp-body-table">
        <div class="mp-table-shell">
          <table class="mp-op-table" style="font-size: 13.5px;">
            <thead>
              <tr style="height: 42px;">
                <th style="width: 45%; text-align: left; padding-left: 16px;">ITEM / PARÂMETRO</th>
                <th style="width: 30%;">VALOR REGISTRADO</th>
                <th style="width: 25%;">STATUS</th>
              </tr>
            </thead>
            <tbody>
              ${rowsData.length > 0 ? rowsData.map((d: any, idx: number) => `
                <tr class="${idx % 2 === 1 ? 'mp-row-stripe' : ''}" style="height: ${genericRowH}px;">
                  <td class="mp-op-name-td" style="padding: 0 16px;">
                    <div class="mp-op-name-wrap">
                      <span class="mp-op-name-text">${escapeXml(String(d.name || d.label || d.date || `Item #${idx + 1}`))}</span>
                    </div>
                  </td>
                  <td class="mp-num-cell">${escapeXml(d.value !== undefined ? String(d.value) : d.prod ? formatAnnexWeight(d.prod) : '-')}</td>
                  <td class="mp-num-cell" style="color:#15803d;">CONFORME</td>
                </tr>
              `).join('') : `
                <tr style="height: 200px;">
                  <td colspan="3" style="text-align: center; color: #64748b; font-weight: 700;">
                    Nenhum registro encontrado para o período selecionado.
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>

        <footer class="mp-stops-footer-bar">
          <span>MANU PACKAGING FITASA &amp; AMAZÔNIA</span>
          <span class="mp-footer-pipe">|</span>
          <span>${getSectorSlogan(details.sector, details.customSlogan)}</span>
        </footer>
      </main>

      ${buildBottomSplitAccent()}
    </div>
  `;
}

/**
 * CSS Executivo com métricas exatas (zero deslocamento vertical, zero corte de texto/linhas)
 */
export function getCompanyVisualStyles(): string {
  return `
    #company-pdf-root,
    #company-pdf-root * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      font-family: 'Segoe UI', 'Helvetica Neue', Arial, system-ui, -apple-system, sans-serif;
    }

    /* Folha A4 Paisagem exata (1123px x 794px @ 96 DPI) */
    .mp-canvas {
      position: relative;
      left: 0;
      top: 0;
      width: 1123px !important;
      height: 794px !important;
      min-width: 1123px !important;
      max-width: 1123px !important;
      min-height: 794px !important;
      max-height: 794px !important;
      overflow: hidden !important;
      background: linear-gradient(180deg, #dde7eb 0%, #e7eff2 55%, #d6e2e7 100%);
      color: #0f172a;
      display: flex;
      flex-direction: column;
      user-select: none;
    }

    /* Linhas finas de acento topo e base (6px cada) */
    .mp-top-accent-bar,
    .mp-bottom-accent-bar {
      display: flex;
      width: 100%;
      height: 6px;
      flex-shrink: 0;
    }
    .mp-top-accent-left,
    .mp-bottom-accent-left {
      width: 50%;
      background: #1b4d5c;
    }
    .mp-top-accent-right,
    .mp-bottom-accent-right {
      width: 50%;
      background: #8ab833;
    }

    /* ================= CABEÇALHO CORPORATIVO (84px fixo) ================= */
    .mp-header {
      background: linear-gradient(90deg, #164453 0%, #1d5465 60%, #1b4f60 100%);
      height: 84px;
      padding: 0 28px;
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 22px;
      flex-shrink: 0;
    }

    .mp-header-logo-custom {
      background: #ffffff;
      border-radius: 10px;
      height: 58px;
      padding: 6px 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
    }
    .mp-header-logo-custom img {
      max-height: 46px;
      max-width: 190px;
      object-fit: contain;
      display: block;
    }

    .mp-brand-lockup {
      display: flex;
      align-items: center;
      gap: 11px;
      flex-shrink: 0;
    }
    .mp-brand-mark {
      display: block;
      flex-shrink: 0;
    }
    .mp-brand-wordmark {
      display: flex;
      flex-direction: column;
      justify-content: center;
      line-height: 1;
    }
    .mp-brand-row-top {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .mp-brand-manu {
      font-size: 24px;
      font-weight: 700;
      color: #ffffff;
      letter-spacing: -0.4px;
      line-height: 1;
    }
    .mp-brand-leaf {
      display: block;
    }
    .mp-brand-packaging {
      font-size: 25px;
      font-weight: 500;
      color: #ffffff;
      letter-spacing: -0.4px;
      line-height: 1.02;
      margin-top: -1px;
    }
    .mp-brand-sub {
      font-size: 9.5px;
      font-weight: 700;
      color: #d0e5ec;
      letter-spacing: 1.6px;
      margin-top: 3px;
      line-height: 1;
    }

    .mp-header-titles {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 5px;
      min-width: 0;
    }
    .mp-header-title {
      font-size: 29px;
      font-weight: 900;
      color: #ffffff;
      letter-spacing: 0.25px;
      line-height: 1.08;
      text-transform: uppercase;
    }
    .mp-header-subtitle {
      font-size: 12.5px;
      font-weight: 600;
      color: #d4e8ee;
      letter-spacing: 0.35px;
      line-height: 1.15;
      text-transform: uppercase;
    }

    /* ================= CORPO PRINCIPAL (698px fixo) ================= */
    .mp-body {
      height: 698px;
      padding: 14px 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow: hidden;
    }
    .mp-body-mass {
      padding: 16px 26px;
      gap: 14px;
    }
    .mp-body-stops {
      padding: 16px 26px;
      gap: 14px;
    }
    .mp-body-composed {
      padding: 11px 24px;
      gap: 8px;
    }

    /* ================= KPI CARDS (4 COLUNAS) ================= */
    .mp-kpi-grid-4 {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
      flex-shrink: 0;
    }
    .mp-kpi-card {
      position: relative;
      height: 112px;
      border-radius: 14px;
      padding: 13px 14px 10px 14px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      overflow: hidden;
      border: 2px solid transparent;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
    }
    .mp-kpi-compact .mp-kpi-card {
      height: 86px;
      padding: 11px 12px 8px 12px;
    }
    .mp-kpi-accent {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 6px;
    }
    .mp-kpi-label {
      font-size: 12px;
      font-weight: 800;
      color: #1e293b;
      letter-spacing: 0.25px;
      text-transform: uppercase;
      line-height: 1.1;
    }
    .mp-kpi-value {
      font-size: 31px;
      font-weight: 900;
      color: #111827;
      letter-spacing: -0.4px;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .mp-kpi-compact .mp-kpi-value {
      font-size: 24px;
    }
    .mp-kpi-sub {
      font-size: 12px;
      font-weight: 600;
      color: #334155;
      line-height: 1.15;
    }
    .mp-kpi-compact .mp-kpi-sub {
      font-size: 10.5px;
    }

    .mp-kpi-amber { background: #fae8be; border-color: #e4a13b; }
    .mp-kpi-amber .mp-kpi-accent { background: #e68a1e; }
    .mp-kpi-green { background: #d7ebb7; border-color: #82b548; }
    .mp-kpi-green .mp-kpi-accent { background: #74a938; }
    .mp-kpi-teal { background: #cde1e8; border-color: #4b8091; }
    .mp-kpi-teal .mp-kpi-accent { background: #2c687a; }
    .mp-kpi-slate { background: #d7e2e6; border-color: #2c5563; }
    .mp-kpi-slate .mp-kpi-accent { background: #1c4c5c; }
    .mp-kpi-rose { background: #fbe6e8; border-color: #e06d75; }
    .mp-kpi-rose .mp-kpi-accent { background: #dc3545; }

    /* ================= MASSA: SPLIT ROSCA + TABELA ================= */
    .mp-mass-split {
      flex: 1;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      min-height: 0;
    }
    .mp-white-card {
      background: #ffffff;
      border-radius: 16px;
      padding: 18px 20px;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .mp-card-head {
      border-bottom: 1.5px dashed #cbd5e1;
      padding-bottom: 10px;
      flex-shrink: 0;
    }
    .mp-card-title {
      font-size: 16.5px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      line-height: 1.15;
    }
    .mp-card-sub {
      font-size: 10px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      margin-top: 4px;
      line-height: 1.2;
    }
    .mp-mass-donut-wrap {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .mp-mass-legend {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 24px;
      padding-top: 4px;
      flex-shrink: 0;
    }
    .mp-mass-legend-item {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 13.5px;
      font-weight: 700;
      color: #1e293b;
      line-height: 1;
    }
    .mp-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      display: inline-block;
      flex-shrink: 0;
    }

    .mp-mass-table-card {
      justify-content: center;
      padding: 20px 22px;
    }
    .mp-mass-table {
      width: 100%;
      border-collapse: collapse;
    }
    .mp-mass-table thead tr { background: #cfdbe0; }
    .mp-mass-table th {
      padding: 12px 10px;
      font-size: 12.5px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      line-height: 1.2;
      border-bottom: 2px solid #9db3bc;
      vertical-align: middle;
    }
    .mp-mass-table td {
      padding: 22px 10px;
      border-bottom: 1.5px solid #cbd5e1;
      vertical-align: middle;
      line-height: 1.2;
    }
    .mp-mass-table tbody tr:last-child td { border-bottom: none; }
    .mp-mass-row-alt { background: #f1f5f7; }
    .mp-mass-row-total { background: #dde5e9; }
    .mp-mass-cat { font-size: 14px; font-weight: 900; color: #0f172a; text-align: left; }
    .mp-mass-val { font-size: 17px; font-weight: 800; color: #111827; text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mp-mass-pct { font-size: 17px; font-weight: 800; color: #111827; text-align: center; font-variant-numeric: tabular-nums; }
    .mp-mass-origin { font-size: 13.5px; font-weight: 500; color: #1e293b; text-align: left; }
    .mp-mass-origin-bold { font-weight: 800; color: #0f172a; }

    .mp-mass-info-bar {
      background: #1b4d5c;
      height: 52px;
      border-radius: 12px;
      padding: 0 20px;
      display: flex;
      align-items: center;
      gap: 12px;
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      flex-shrink: 0;
    }
    .mp-info-badge {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #8ab833;
      color: #143742;
      font-weight: 900;
      font-size: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      line-height: 1;
    }
    .mp-mass-info-text { line-height: 1.2; }
    .mp-info-sep { margin: 0 8px; color: #8ab833; }
    .mp-hl-lime { color: #a8e048; font-weight: 900; }
    .mp-hl-amber { color: #fbbf24; font-weight: 900; }

    /* ================= TABELA OPERADORES & EVOLUÇÃO ================= */
    .mp-table-shell {
      flex: 1;
      background: #ffffff;
      border-radius: 14px;
      overflow: hidden;
      border: 1.5px solid #9ab4be;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .mp-op-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    .mp-op-table thead tr {
      background: #196474;
      color: #ffffff;
      border-bottom: 3px solid #8ab833;
    }
    .mp-op-table th {
      padding: 4px 5px;
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.25px;
      text-align: center;
      line-height: 1.15;
      border-right: 1px solid rgba(255, 255, 255, 0.25);
      vertical-align: middle;
    }
    .mp-op-table th:last-child { border-right: none; }
    .mp-op-table tbody tr {
      background: #ffffff;
      border-bottom: 1px solid #9bbac4;
    }
    .mp-op-table tbody tr.mp-row-stripe { background: #d7eaf0; }
    .mp-op-table tbody tr:last-child { border-bottom: none; }
    .mp-op-table td {
      border-right: 1px solid rgba(25, 100, 116, 0.14);
      vertical-align: middle;
      padding: 0 5px;
      line-height: 1;
    }
    .mp-op-table td:last-child { border-right: none; }

    .mp-op-name-td {
      text-align: left;
      overflow: hidden;
    }
    .mp-op-name-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    .mp-op-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
      display: block;
    }
    .mp-op-name-text {
      font-weight: 800;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.1;
    }
    .mp-num-cell {
      text-align: center;
      font-weight: 800;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      line-height: 1;
    }
    .mp-text-danger {
      color: #dc2626 !important;
      font-weight: 900 !important;
    }
    .mp-op-bars-cell {
      vertical-align: middle;
    }
    .mp-svg-cell-center {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: flex-start;
    }

    /* ================= RODAPÉ CONSOLIDADO OPERADORES / EVOLUÇÃO ================= */
    .mp-op-footer-bar {
      background: #174957;
      height: 56px;
      border-radius: 10px;
      padding: 0 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      color: #ffffff;
      flex-shrink: 0;
    }
    .mp-footer-composed {
      height: 54px;
    }
    .mp-op-footer-title {
      font-size: 15.5px;
      font-weight: 900;
      letter-spacing: 0.35px;
      white-space: nowrap;
      line-height: 1;
    }
    .mp-op-footer-pills {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1;
      justify-content: center;
    }
    .mp-fpill {
      height: 40px;
      border-radius: 8px;
      padding: 0 13px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 116px;
    }
    .mp-footer-composed .mp-fpill {
      height: 38px;
      min-width: 106px;
      padding: 0 11px;
    }
    .mp-fpill-lbl {
      font-size: 9px;
      font-weight: 800;
      opacity: 0.92;
      letter-spacing: 0.25px;
      line-height: 1;
    }
    .mp-fpill-val {
      font-size: 14.5px;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }
    .mp-fpill-blue { background: #26679d; }
    .mp-fpill-purple { background: #7b3e82; }
    .mp-fpill-amber { background: #d48216; }
    .mp-fpill-red { background: #c5382e; }
    .mp-fpill-green { background: #4a8c32; }

    .mp-op-footer-rate {
      font-size: 15.5px;
      font-weight: 900;
      white-space: nowrap;
      letter-spacing: 0.25px;
      line-height: 1;
    }

    /* ================= PARADAS DE MÁQUINA (MODELO 3) ================= */
    .mp-stops-kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 18px;
      flex-shrink: 0;
    }
    .mp-stop-kpi {
      position: relative;
      height: 118px;
      border-radius: 14px;
      padding: 17px 22px 15px 22px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: flex-start;
      overflow: hidden;
      box-shadow: 0 3px 8px rgba(15, 23, 42, 0.08);
    }
    .mp-stop-kpi-top {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 7px;
    }
    .mp-stop-kpi-label {
      font-size: 14.5px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      line-height: 1;
    }
    .mp-stop-kpi-pct {
      font-size: 38px;
      font-weight: 900;
      line-height: 1;
      font-variant-numeric: tabular-nums;
    }
    .mp-stop-kpi-sub {
      font-size: 13.5px;
      font-weight: 600;
      color: #1e293b;
      line-height: 1;
    }

    .mp-stop-kpi-red { background: #fce9eb; border: 1.5px solid #f0b6bc; }
    .mp-stop-kpi-red .mp-stop-kpi-top { background: #df3e4a; }
    .mp-stop-kpi-red .mp-stop-kpi-pct { color: #dc3545; }

    .mp-stop-kpi-amber { background: #fdf1dc; border: 1.5px solid #f0cf95; }
    .mp-stop-kpi-amber .mp-stop-kpi-top { background: #e99817; }
    .mp-stop-kpi-amber .mp-stop-kpi-pct { color: #e28d0e; }

    .mp-stop-kpi-gray { background: #e7edf0; border: 1.5px solid #c3d0d7; }
    .mp-stop-kpi-gray .mp-stop-kpi-top { background: #64748b; }
    .mp-stop-kpi-gray .mp-stop-kpi-pct { color: #5f7180; }

    .mp-stops-subrow {
      height: 26px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-shrink: 0;
    }
    .mp-composed-subrow {
      height: 22px;
    }
    .mp-stops-section-title {
      font-size: 16px;
      font-weight: 900;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      display: flex;
      align-items: center;
      gap: 8px;
      line-height: 1;
    }
    .mp-stops-legend {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .mp-stops-leg-item {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 700;
      color: #1e293b;
      line-height: 1;
    }
    .mp-sq {
      width: 13px;
      height: 13px;
      border-radius: 3px;
      display: inline-block;
      flex-shrink: 0;
    }

    .mp-stops-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    .mp-stops-table thead tr {
      background: #196474;
      color: #ffffff;
      border-bottom: 3px solid #8ab833;
    }
    .mp-stops-table th {
      padding: 6px 8px;
      font-size: 13px;
      font-weight: 800;
      text-align: center;
      line-height: 1.15;
      border-right: 1px solid rgba(255, 255, 255, 0.28);
      vertical-align: middle;
    }
    .mp-stops-table th:last-child { border-right: none; }
    .mp-stops-table tbody tr {
      background: #ffffff;
      border-bottom: 2px solid #2b6e7d;
    }
    .mp-stops-table tbody tr.mp-row-stripe { background: #d7eaf0; }
    .mp-stops-table tbody tr:last-child { border-bottom: none; }
    .mp-stops-table td {
      border-right: 1px solid rgba(25, 100, 116, 0.14);
      vertical-align: middle;
      line-height: 1;
    }
    .mp-stops-table td:last-child { border-right: none; }
    .mp-stop-name-cell {
      text-align: left;
      padding: 0 16px;
      font-weight: 900;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .mp-stop-num-cell {
      text-align: center;
      padding: 0 8px;
      font-weight: 800;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .mp-stop-bar-cell {
      padding: 0 14px;
    }

    .mp-stops-footer-bar {
      background: #174957;
      height: 52px;
      border-radius: 10px;
      padding: 0 22px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      color: #ffffff;
      font-size: 15.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      flex-shrink: 0;
      white-space: nowrap;
      line-height: 1;
    }
    .mp-stops-footer-bar strong {
      font-weight: 900;
      color: #ffffff;
    }
    .mp-footer-pipe {
      color: rgba(255, 255, 255, 0.45);
      font-weight: 400;
    }
  `;
}

/**
 * Função de exportação para PDF em Formato A4 Paisagem (297 x 210 mm)
 * Utiliza o motor nativo do navegador (html-to-image) para alinhamento 100% fiel
 * com fallback seguro para html2canvas
 */
export async function downloadChartAsLandscapePDF(details: LandscapeChartExportDetails): Promise<boolean> {
  const { title } = details;

  const safeLogoDataUrl = await resolveLogoToSafeDataUrl(details.chartLogoImage);

  const outerHost = document.createElement('div');
  outerHost.style.position = 'fixed';
  outerHost.style.left = '-12000px';
  outerHost.style.top = '0';
  outerHost.style.width = '1123px';
  outerHost.style.height = '794px';
  outerHost.style.overflow = 'hidden';
  outerHost.style.pointerEvents = 'none';
  outerHost.style.zIndex = '-9999';

  outerHost.innerHTML = buildCompanyIndustrialPosterHtml(details, safeLogoDataUrl);
  document.body.appendChild(outerHost);

  const posterEl = outerHost.querySelector('#company-pdf-root') as HTMLElement | null;

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    // Aguarda decodificação de eventuais imagens (logo customizada)
    const imgs = Array.from(outerHost.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((res) => {
              img.onload = () => res();
              img.onerror = () => res();
              setTimeout(res, 1500);
            })
      )
    );

    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)))
    );

    let imgDataUrl: string | null = null;
    let imgFormat: 'PNG' | 'JPEG' = 'PNG';

    // 1. Motor primário: html-to-image (renderização exata do Chromium — zero deslocamento vertical!)
    if (posterEl) {
      try {
        const pngData = await toPng(posterEl, {
          width: 1123,
          height: 794,
          canvasWidth: 2246,
          canvasHeight: 1588,
          pixelRatio: 2,
          backgroundColor: '#dde7eb',
          skipFonts: true,
          cacheBust: false,
        });
        if (pngData && pngData.length > 5000) {
          imgDataUrl = pngData;
          imgFormat = 'PNG';
        }
      } catch (toPngErr) {
        console.warn('Fallback para html2canvas após aviso do html-to-image:', toPngErr);
      }
    }

    // 2. Fallback seguro: html2canvas
    if (!imgDataUrl) {
      const target = posterEl || outerHost;
      const canvas = await html2canvas(target, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#dde7eb',
        width: 1123,
        height: 794,
        windowWidth: 1123,
        windowHeight: 794,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
      });
      imgDataUrl = canvas.toDataURL('image/jpeg', 0.98);
      imgFormat = 'JPEG';
    }

    const pdf = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    // 100% da folha única A4 Paisagem (297mm x 210mm)
    pdf.addImage(imgDataUrl, imgFormat, 0, 0, 297, 210);

    const cleanTitle = (title || 'Relatorio_Grafico_ManuPackaging')
      .replace(/[^a-zA-Z0-9_\u00C0-\u00FF]/g, '_')
      .replace(/__+/g, '_');

    const filters = details.extraInfo?.filters;
    const periodSuffix =
      filters?.startDate && filters?.endDate
        ? `${filters.startDate}_a_${filters.endDate}`
        : details.period || 'Periodo';
    const fileName = `${cleanTitle}_${periodSuffix}.pdf`;

    pdf.save(fileName);
    return true;
  } catch (err) {
    console.error('Erro ao gerar PDF da empresa:', err);
    return false;
  } finally {
    if (outerHost.parentNode) {
      outerHost.parentNode.removeChild(outerHost);
    }
  }
}

/**
 * Alias de compatibilidade
 */
export const exportarGraficoParaPDF = downloadChartAsLandscapePDF;
