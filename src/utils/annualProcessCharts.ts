/**
 * Motor de Renderização Gráfica Corporativa (HTML5 Canvas 2D)
 * para o Relatório Anual de Processo (PDF) — Padrão Oficial Manupackaging.
 *
 * Paleta Oficial Manupackaging (Fitasa & Amazônia):
 * - Azul-Petróleo Institucional: #065266
 * - Azul-Ciano Técnico:        #5299B0
 * - Verde-Lima Corporativo:    #9DBB28
 * - Verde-Oliva Claro:         #C7D86D
 */

export const MANU_COLORS = {
  petrol: '#065266',
  petrolDark: '#043b49',
  cyan: '#5299B0',
  cyanLight: '#cee0e6',
  lime: '#9DBB28',
  olive: '#C7D86D',
  teal: '#0d9488',
  navy: '#0f172a',
  slate: '#334155',
  muted: '#64748b',
  grid: '#e2ecef',
  surface: '#f7fafb',
  bg: '#ffffff',
  amber: '#d97706',
  red: '#dc2626',
  violet: '#7c3aed',
  gray: '#94a3b8',
};

const SERIES_CORPORATE = [
  MANU_COLORS.petrol,
  MANU_COLORS.cyan,
  MANU_COLORS.lime,
  MANU_COLORS.olive,
  MANU_COLORS.teal,
  MANU_COLORS.amber,
  MANU_COLORS.violet,
  MANU_COLORS.gray,
];

function createCorpCanvas(width = 1120, height = 430): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = MANU_COLORS.bg;
  ctx.fillRect(0, 0, width, height);

  // Moldura externa sutil no padrão técnico Manupackaging
  ctx.strokeStyle = MANU_COLORS.cyanLight;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  // Filete superior bicolor (72% Petróleo + 28% Lima)
  ctx.fillStyle = MANU_COLORS.petrol;
  ctx.fillRect(1, 1, Math.round((width - 2) * 0.72), 5);
  ctx.fillStyle = MANU_COLORS.lime;
  ctx.fillRect(1 + Math.round((width - 2) * 0.72), 1, Math.ceil((width - 2) * 0.28), 5);

  return { canvas, ctx, w: width, h: height };
}

function drawCorpHeader(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  w: number
) {
  ctx.fillStyle = MANU_COLORS.petrol;
  ctx.font = 'bold 19px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 26, 36);

  if (subtitle) {
    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'normal 12.5px Helvetica, Arial, sans-serif';
    ctx.fillText(subtitle, 26, 55);
  }

  ctx.strokeStyle = MANU_COLORS.cyanLight;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(26, 66);
  ctx.lineTo(w - 26, 66);
  ctx.stroke();
}

function drawCorpLegend(
  ctx: CanvasRenderingContext2D,
  items: Array<{ label: string; color: string; type?: 'box' | 'line' | 'dashed' }>,
  startX: number,
  y: number,
  alignRightWidth?: number
) {
  ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
  let x = startX;
  if (alignRightWidth) {
    const totalW = items.reduce((acc, it) => acc + ctx.measureText(it.label).width + 34, 0);
    x = Math.max(26, alignRightWidth - totalW);
  }
  items.forEach((it) => {
    if (it.type === 'line' || it.type === 'dashed') {
      ctx.save();
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 3;
      if (it.type === 'dashed') ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 18, y - 4);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(x + 9, y - 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.roundRect(x, y - 10, 12, 12, 2.5);
      ctx.fill();
    }
    ctx.fillStyle = MANU_COLORS.navy;
    ctx.textAlign = 'left';
    ctx.fillText(it.label, x + 20, y);
    x += ctx.measureText(it.label).width + 34;
  });
}

function formatCompact(val: number, unit = ''): string {
  if (!val || isNaN(val)) return `0${unit ? ' ' + unit : ''}`;
  const abs = Math.abs(val);
  if (abs >= 1_000_000) {
    return `${(val / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}M${unit ? ' ' + unit : ''}`;
  }
  if (abs >= 10_000) {
    return `${(val / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k${unit ? ' ' + unit : ''}`;
  }
  return `${Math.round(val).toLocaleString('pt-BR')}${unit ? ' ' + unit : ''}`;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 3 && ctx.measureText(s + '...').width > maxW) {
    s = s.slice(0, -1);
  }
  return s + '...';
}

export interface AnnualMonthlyProdPoint {
  monthLabel: string; // 'Jan'..'Dez'
  cast1Kg: number;
  cast2Kg: number;
  goalKg: number;
  lossPct: number;
}

/**
 * Gráfico 1: Evolução Mensal da Extrusão (Cast 1 + Cast 2 vs Meta) & % Perda de Processo
 */
export function renderAnnualMonthlyProdAndLossChart(
  year: string,
  points: AnnualMonthlyProdPoint[],
  tolerancePct = 8.0
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 430);
  drawCorpHeader(
    ctx,
    `EVOLUÇÃO MENSAL DE PROCESSO — EXTRUSÃO (${year})`,
    `Produção Líquida Cast 1 & Cast 2 (Kg) vs. Meta Mensal e Índice de Perdas de Processo (%) — Tolerância: ${tolerancePct.toFixed(1).replace('.', ',')}%`,
    w
  );

  drawCorpLegend(
    ctx,
    [
      { label: 'Cast 1 (Kg)', color: MANU_COLORS.petrol },
      { label: 'Cast 2 (Kg)', color: MANU_COLORS.cyan },
      { label: 'Meta Mensal', color: MANU_COLORS.lime, type: 'dashed' },
      { label: '% Perda Proc.', color: MANU_COLORS.amber, type: 'line' },
    ],
    26,
    92,
    w - 26
  );

  const padL = 78;
  const padR = 64;
  const padT = 112;
  const padB = 52;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const maxProd = Math.max(
    ...points.map((p) => Math.max(p.cast1Kg + p.cast2Kg, p.goalKg)),
    1000
  );
  const yMax = Math.ceil((maxProd * 1.18) / 1000) * 1000;

  const maxLoss = Math.max(...points.map((p) => p.lossPct), tolerancePct * 1.4, 12);
  const yLossMax = Math.ceil(maxLoss / 2) * 2;

  // Grid lines
  for (let i = 0; i <= 5; i++) {
    const val = (yMax / 5) * i;
    const y = padT + chartH - (val / yMax) * chartH;
    ctx.strokeStyle = MANU_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();

    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val, 'kg'), padL - 8, y + 4);

    // Right axis (% Loss)
    const lossTick = (yLossMax / 5) * i;
    ctx.textAlign = 'left';
    ctx.fillStyle = MANU_COLORS.amber;
    ctx.fillText(`${lossTick.toFixed(0)}%`, w - padR + 8, y + 4);
  }

  // Tolerance horizontal dotted line on right axis
  const tolY = padT + chartH - (tolerancePct / yLossMax) * chartH;
  ctx.save();
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(padL, tolY);
  ctx.lineTo(w - padR, tolY);
  ctx.stroke();
  ctx.restore();

  const colW = chartW / Math.max(1, points.length);
  const barW = Math.min(34, colW * 0.56);

  // Stacked bars (Cast 1 + Cast 2)
  points.forEach((p, idx) => {
    const cx = padL + colW * idx + colW / 2;
    const bx = cx - barW / 2;
    const totalProd = p.cast1Kg + p.cast2Kg;

    const h1 = (p.cast1Kg / yMax) * chartH;
    const h2 = (p.cast2Kg / yMax) * chartH;
    const baseY = padT + chartH;

    if (p.cast1Kg > 0) {
      ctx.fillStyle = MANU_COLORS.petrol;
      ctx.fillRect(bx, baseY - h1, barW, h1);
    }
    if (p.cast2Kg > 0) {
      ctx.fillStyle = MANU_COLORS.cyan;
      ctx.beginPath();
      ctx.roundRect(bx, baseY - h1 - h2, barW, h2, [4, 4, 0, 0]);
      ctx.fill();
    }

    if (totalProd > 0) {
      ctx.fillStyle = MANU_COLORS.navy;
      ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(formatCompact(totalProd / 1000, 't'), cx, baseY - h1 - h2 - 6);
    }

    // X-axis label
    ctx.fillStyle = MANU_COLORS.slate;
    ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.monthLabel, cx, baseY + 18);
  });

  // Goal dashed polyline
  ctx.save();
  ctx.strokeStyle = MANU_COLORS.lime;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  let startedGoal = false;
  points.forEach((p, idx) => {
    if (p.goalKg <= 0) return;
    const cx = padL + colW * idx + colW / 2;
    const gy = padT + chartH - (p.goalKg / yMax) * chartH;
    if (!startedGoal) {
      ctx.moveTo(cx, gy);
      startedGoal = true;
    } else {
      ctx.lineTo(cx, gy);
    }
  });
  ctx.stroke();
  ctx.restore();

  // Loss % line + pill badges
  const lossCoords: Array<{ x: number; y: number; val: number; hasData: boolean }> = [];
  points.forEach((p, idx) => {
    const cx = padL + colW * idx + colW / 2;
    const hasData = p.cast1Kg + p.cast2Kg > 0 || p.lossPct > 0;
    const clampedLoss = Math.min(yLossMax, Math.max(0, p.lossPct));
    const ly = padT + chartH - (clampedLoss / yLossMax) * chartH;
    lossCoords.push({ x: cx, y: ly, val: p.lossPct, hasData });
  });

  ctx.strokeStyle = MANU_COLORS.amber;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  let startedLoss = false;
  lossCoords.forEach((pt) => {
    if (!pt.hasData) return;
    if (!startedLoss) {
      ctx.moveTo(pt.x, pt.y);
      startedLoss = true;
    } else {
      ctx.lineTo(pt.x, pt.y);
    }
  });
  ctx.stroke();

  lossCoords.forEach((pt) => {
    if (!pt.hasData) return;
    const isOver = pt.val > tolerancePct;
    ctx.fillStyle = isOver ? MANU_COLORS.red : MANU_COLORS.amber;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = isOver ? MANU_COLORS.red : '#92400e';
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${pt.val.toFixed(1).replace('.', ',')}%`, pt.x, pt.y - 9);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Gráfico 2: Balanço de Massa do Processo Anual (Extrusão)
 */
export function renderAnnualProcessMassBalanceChart(
  year: string,
  items: Array<{ label: string; kg: number; pctOfGross: number; color: string }>
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 390);
  drawCorpHeader(
    ctx,
    `BALANÇO DE MASSA DO PROCESSO — EXTRUSÃO (${year})`,
    'Fluxo mássico consolidado da matéria-prima processada: entrada bruta, entrega líquida e destinação de subprodutos (Kg e %)',
    w
  );

  const padL = 215;
  const padR = 145;
  const padT = 82;
  const padB = 28;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const maxKg = Math.max(...items.map((it) => it.kg), 1);
  const rowH = chartH / Math.max(1, items.length);
  const barH = Math.min(24, rowH * 0.62);

  items.forEach((it, idx) => {
    const cy = padT + rowH * idx + rowH / 2;
    const by = cy - barH / 2;

    if (idx % 2 === 0) {
      ctx.fillStyle = MANU_COLORS.surface;
      ctx.fillRect(24, padT + rowH * idx + 2, w - 48, rowH - 4);
    }

    ctx.fillStyle = MANU_COLORS.navy;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(truncateText(ctx, it.label, padL - 36), padL - 12, cy + 4);

    // Track
    ctx.fillStyle = '#e7eff2';
    ctx.beginPath();
    ctx.roundRect(padL, by, chartW, barH, 4);
    ctx.fill();

    const bw = Math.max(it.kg > 0 ? 5 : 0, (it.kg / maxKg) * chartW);
    if (bw > 0) {
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.roundRect(padL, by, bw, barH, 4);
      ctx.fill();
    }

    const kgTxt = `${Math.round(it.kg).toLocaleString('pt-BR')} kg`;
    const pctTxt = `${it.pctOfGross.toFixed(1).replace('.', ',')}%`;
    ctx.fillStyle = MANU_COLORS.navy;
    ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${kgTxt} (${pctTxt})`, padL + chartW + 10, cy + 4);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Gráfico 3: Painel Duplo Donut — Mix de Materiais Extrudados & Composição de Perdas
 */
export function renderAnnualMaterialAndWasteDonutChart(
  year: string,
  materials: Array<{ label: string; value: number }>,
  wastes: Array<{ label: string; kg: number; color: string }>
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 410);
  drawCorpHeader(
    ctx,
    `MIX DE MATERIAIS & COMPOSIÇÃO DAS PERDAS DE PROCESSO (${year})`,
    'Distribuição de volumes por resina/produto (esquerda) e abertura das perdas termoplásticas geradas no processo (direita)',
    w
  );

  // Divisor central
  ctx.strokeStyle = MANU_COLORS.cyanLight;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w / 2, 76);
  ctx.lineTo(w / 2, h - 20);
  ctx.stroke();

  const drawDonutPanel = (
    panelX: number,
    panelW: number,
    panelTitle: string,
    slices: Array<{ label: string; value: number; color: string }>,
    unit: string,
    centerSubtitle: string
  ) => {
    ctx.fillStyle = MANU_COLORS.petrol;
    ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(panelTitle, panelX + 24, 96);

    const total = slices.reduce((acc, s) => acc + s.value, 0);
    const cx = panelX + 135;
    const cy = 248;
    const rOuter = 104;
    const rInner = 58;

    if (total <= 0) {
      ctx.fillStyle = MANU_COLORS.grid;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = MANU_COLORS.muted;
      ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sem registros', cx, cy + 4);
    } else {
      let startAng = -Math.PI / 2;
      slices.forEach((s) => {
        if (s.value <= 0) return;
        const sweep = (s.value / total) * Math.PI * 2;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, rOuter, startAng, startAng + sweep);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        startAng += sweep;
      });
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = MANU_COLORS.navy;
      ctx.font = 'bold 16px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(formatCompact(total, unit), cx, cy + 2);
      ctx.fillStyle = MANU_COLORS.muted;
      ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
      ctx.fillText(centerSubtitle, cx, cy + 17);
    }

    // Legenda à direita do donut
    const legX = panelX + 265;
    const legMaxW = panelW - 285;
    let ly = 148;
    slices.slice(0, 7).forEach((s) => {
      const pct = total > 0 ? (s.value / total) * 100 : 0;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.roundRect(legX, ly - 10, 12, 12, 3);
      ctx.fill();

      ctx.fillStyle = MANU_COLORS.navy;
      ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(truncateText(ctx, s.label, legMaxW - 85), legX + 18, ly);

      ctx.fillStyle = MANU_COLORS.slate;
      ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${formatCompact(s.value, unit)} (${pct.toFixed(1).replace('.', ',')}%)`,
        panelX + panelW - 20,
        ly
      );

      ctx.fillStyle = MANU_COLORS.grid;
      ctx.fillRect(legX + 18, ly + 6, Math.max(40, legMaxW - 18), 3.5);
      ctx.fillStyle = s.color;
      ctx.fillRect(legX + 18, ly + 6, Math.max(0, (Math.max(40, legMaxW - 18) * pct) / 100), 3.5);

      ly += 34;
    });
  };

  const matSlices = materials.map((m, i) => ({
    label: m.label,
    value: m.value,
    color: SERIES_CORPORATE[i % SERIES_CORPORATE.length],
  }));

  drawDonutPanel(0, w / 2, 'MIX DE MATERIAIS (VOLUMES)', matSlices, 'vol', 'TOTAL VOLUMES');
  drawDonutPanel(
    w / 2,
    w / 2,
    'COMPOSIÇÃO DE PERDAS (KG)',
    wastes.map((ws) => ({ label: ws.label, value: ws.kg, color: ws.color })),
    'kg',
    'TOTAL RESÍDUOS'
  );

  return canvas.toDataURL('image/jpeg', 0.92);
}

export interface AnnualMonthlyStopsPoint {
  monthLabel: string;
  procHours: number;
  manutHours: number;
  outrosHours: number;
  noWorkHours: number;
}

/**
 * Gráfico 4: Evolução Mensal de Paradas da Planta por Categoria (Horas)
 */
export function renderAnnualProcessStopsTrendChart(
  year: string,
  points: AnnualMonthlyStopsPoint[]
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 415);
  drawCorpHeader(
    ctx,
    `HISTÓRICO ANUAL DE PARADAS POR CATEGORIA (${year})`,
    'Total mensal de horas paradas na planta fabril (Extrusão + Erema + Fita), com foco nas paradas de Processo vs. Manutenção e Outros',
    w
  );

  drawCorpLegend(
    ctx,
    [
      { label: 'Paradas de Processo (h)', color: MANU_COLORS.petrol },
      { label: 'Manutenção (h)', color: MANU_COLORS.red },
      { label: 'Outros Motivos (h)', color: MANU_COLORS.cyan },
      { label: 'Sem Trabalho / Prog. (h)', color: MANU_COLORS.gray },
    ],
    26,
    92,
    w - 26
  );

  const padL = 72;
  const padR = 32;
  const padT = 112;
  const padB = 48;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const maxHrs = Math.max(
    ...points.map((p) => p.procHours + p.manutHours + p.outrosHours + p.noWorkHours),
    10
  );
  const yMax = Math.ceil((maxHrs * 1.18) / 10) * 10;

  for (let i = 0; i <= 5; i++) {
    const val = (yMax / 5) * i;
    const y = padT + chartH - (val / yMax) * chartH;
    ctx.strokeStyle = MANU_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();

    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(val)}h`, padL - 8, y + 4);
  }

  const colW = chartW / Math.max(1, points.length);
  const barW = Math.min(36, colW * 0.56);

  points.forEach((p, idx) => {
    const cx = padL + colW * idx + colW / 2;
    const bx = cx - barW / 2;
    const baseY = padT + chartH;

    const segments = [
      { val: p.procHours, color: MANU_COLORS.petrol },
      { val: p.manutHours, color: MANU_COLORS.red },
      { val: p.outrosHours, color: MANU_COLORS.cyan },
      { val: p.noWorkHours, color: MANU_COLORS.gray },
    ];

    let curY = baseY;
    const activeSegs = segments.filter((s) => s.val > 0);
    activeSegs.forEach((seg, sIdx) => {
      const sh = (seg.val / yMax) * chartH;
      const isTop = sIdx === activeSegs.length - 1;
      ctx.fillStyle = seg.color;
      if (isTop) {
        ctx.beginPath();
        ctx.roundRect(bx, curY - sh, barW, sh, [4, 4, 0, 0]);
        ctx.fill();
      } else {
        ctx.fillRect(bx, curY - sh, barW, sh);
      }
      curY -= sh;
    });

    const tot = p.procHours + p.manutHours + p.outrosHours + p.noWorkHours;
    if (tot > 0) {
      ctx.fillStyle = MANU_COLORS.navy;
      ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${tot.toFixed(1).replace('.', ',')}h`, cx, curY - 6);
    }

    ctx.fillStyle = MANU_COLORS.slate;
    ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.monthLabel, cx, baseY + 18);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Gráfico 5: Diagrama de Pareto — Top Causas de Paradas de Processo (Horas & % Acumulada)
 */
export function renderAnnualProcessParetoChart(
  year: string,
  causes: Array<{ label: string; sector: string; hours: number; count: number }>
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 420);
  drawCorpHeader(
    ctx,
    `PARETO DE CAUSAS DE PARADAS DE PROCESSO (${year})`,
    'Principais gargalos operacionais de processo classificados por impacto acumulado em horas paradas (Barras = Horas · Linha = % Acumulada)',
    w
  );

  const items = causes.slice(0, 10);
  if (items.length === 0) {
    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Nenhuma parada de processo registrada no ano de ${year}.`, w / 2, h / 2 + 12);
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  drawCorpLegend(
    ctx,
    [
      { label: 'Horas de Processo', color: MANU_COLORS.petrol },
      { label: '% Acumulada (Pareto)', color: MANU_COLORS.lime, type: 'line' },
    ],
    26,
    92,
    w - 26
  );

  const padL = 70;
  const padR = 58;
  const padT = 112;
  const padB = 72;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;

  const totalHours = Math.max(0.01, items.reduce((acc, it) => acc + it.hours, 0));
  const maxHrs = Math.max(...items.map((it) => it.hours), 1);
  const yMax = Math.ceil((maxHrs * 1.2) / 5) * 5;

  for (let i = 0; i <= 5; i++) {
    const val = (yMax / 5) * i;
    const y = padT + chartH - (val / yMax) * chartH;
    ctx.strokeStyle = MANU_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();

    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${val.toFixed(0)}h`, padL - 8, y + 4);

    const pctTick = i * 20;
    ctx.textAlign = 'left';
    ctx.fillStyle = MANU_COLORS.petrol;
    ctx.fillText(`${pctTick}%`, w - padR + 8, y + 4);
  }

  const colW = chartW / items.length;
  const barW = Math.min(48, colW * 0.62);
  let cumHours = 0;
  const cumPts: Array<{ x: number; y: number; pct: number }> = [];

  items.forEach((it, idx) => {
    const cx = padL + colW * idx + colW / 2;
    const bx = cx - barW / 2;
    const bh = (it.hours / yMax) * chartH;
    const by = padT + chartH - bh;

    ctx.fillStyle = idx < 3 ? MANU_COLORS.petrol : MANU_COLORS.cyan;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, bh, [4, 4, 0, 0]);
    ctx.fill();

    ctx.fillStyle = MANU_COLORS.navy;
    ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${it.hours.toFixed(1).replace('.', ',')}h`, cx, by - 5);

    cumHours += it.hours;
    const cumPct = Math.min(100, (cumHours / totalHours) * 100);
    cumPts.push({
      x: cx,
      y: padT + chartH - (cumPct / 100) * chartH,
      pct: cumPct,
    });

    // Two-line truncated X-label
    const cleanLbl = it.label.trim();
    const words = cleanLbl.split(/\s+/);
    let l1 = cleanLbl;
    let l2 = '';
    if (words.length >= 2 && ctx.measureText(cleanLbl).width > colW - 8) {
      const mid = Math.ceil(words.length / 2);
      l1 = words.slice(0, mid).join(' ');
      l2 = words.slice(mid).join(' ');
    }
    ctx.fillStyle = MANU_COLORS.slate;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.fillText(truncateText(ctx, l1, colW - 6), cx, padT + chartH + 16);
    if (l2) {
      ctx.fillText(truncateText(ctx, l2, colW - 6), cx, padT + chartH + 29);
    }
    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'normal 9.5px Helvetica, Arial, sans-serif';
    ctx.fillText(`${it.count}x`, cx, padT + chartH + (l2 ? 43 : 31));
  });

  // Cumulative curve
  ctx.strokeStyle = MANU_COLORS.lime;
  ctx.lineWidth = 3;
  ctx.beginPath();
  cumPts.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.stroke();

  cumPts.forEach((pt) => {
    ctx.fillStyle = MANU_COLORS.lime;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = MANU_COLORS.petrolDark;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = MANU_COLORS.petrolDark;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(pt.pct)}%`, pt.x, Math.max(padT + 12, pt.y - 9));
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

export interface AnnualEremaRibbonMonthPoint {
  monthLabel: string;
  eremaProducedKg: number;
  eremaConsumedInCastKg: number;
  ribbonProducedM2: number;
  ribbonRejectedM2: number;
}

/**
 * Gráfico 6: Painel Duplo — Circularidade Erema (Kg) & Desempenho Corte de Fita (m²)
 */
export function renderAnnualEremaAndRibbonChart(
  year: string,
  points: AnnualEremaRibbonMonthPoint[]
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 405);
  drawCorpHeader(
    ctx,
    `PROCESSOS DE RECICLAGEM (EREMA) & CORTE DE FITA (${year})`,
    'Esquerda: Reprocessamento Erema vs. Consumo de Reciclado na Extrusão (Kg) · Direita: Produção Líquida e Refugo no Corte de Fita (m²)',
    w
  );

  // Center vertical split
  ctx.strokeStyle = MANU_COLORS.cyanLight;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w / 2, 74);
  ctx.lineTo(w / 2, h - 16);
  ctx.stroke();

  // LEFT: Erema
  const lPadL = 62;
  const lPadR = w / 2 - 20;
  const padT = 114;
  const padB = 46;
  const lChartW = lPadR - lPadL;
  const chartH = h - padT - padB;

  ctx.fillStyle = MANU_COLORS.petrol;
  ctx.font = 'bold 13px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('RECICLAGEM EREMA (KG)', 26, 90);
  drawCorpLegend(
    ctx,
    [
      { label: 'Prod. Erema', color: MANU_COLORS.teal },
      { label: 'Cons. Cast', color: MANU_COLORS.lime },
    ],
    220,
    90
  );

  const maxErema = Math.max(
    ...points.map((p) => Math.max(p.eremaProducedKg, p.eremaConsumedInCastKg)),
    500
  );
  const yEremaMax = Math.ceil((maxErema * 1.18) / 500) * 500;

  for (let i = 0; i <= 4; i++) {
    const val = (yEremaMax / 4) * i;
    const y = padT + chartH - (val / yEremaMax) * chartH;
    ctx.strokeStyle = MANU_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lPadL, y);
    ctx.lineTo(lPadR, y);
    ctx.stroke();
    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val), lPadL - 6, y + 3);
  }

  const lColW = lChartW / Math.max(1, points.length);
  const lBarW = Math.min(13, lColW * 0.34);
  points.forEach((p, idx) => {
    const cx = lPadL + lColW * idx + lColW / 2;
    const baseY = padT + chartH;
    const h1 = (p.eremaProducedKg / yEremaMax) * chartH;
    const h2 = (p.eremaConsumedInCastKg / yEremaMax) * chartH;

    if (h1 > 0) {
      ctx.fillStyle = MANU_COLORS.teal;
      ctx.beginPath();
      ctx.roundRect(cx - lBarW - 1, baseY - h1, lBarW, h1, [3, 3, 0, 0]);
      ctx.fill();
    }
    if (h2 > 0) {
      ctx.fillStyle = MANU_COLORS.lime;
      ctx.beginPath();
      ctx.roundRect(cx + 1, baseY - h2, lBarW, h2, [3, 3, 0, 0]);
      ctx.fill();
    }
    ctx.fillStyle = MANU_COLORS.slate;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.monthLabel, cx, baseY + 17);
  });

  // RIGHT: Corte de Fita
  const rBaseX = w / 2;
  const rPadL = rBaseX + 64;
  const rPadR = w - 24;
  const rChartW = rPadR - rPadL;

  ctx.fillStyle = MANU_COLORS.petrol;
  ctx.font = 'bold 13px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CORTE DE FITA (M²)', rBaseX + 22, 90);
  drawCorpLegend(
    ctx,
    [
      { label: 'Líquido (m²)', color: MANU_COLORS.petrol },
      { label: 'Não Conf. (m²)', color: MANU_COLORS.amber },
    ],
    rBaseX + 195,
    90
  );

  const maxRib = Math.max(...points.map((p) => p.ribbonProducedM2 + p.ribbonRejectedM2), 1000);
  const yRibMax = Math.ceil((maxRib * 1.18) / 1000) * 1000;

  for (let i = 0; i <= 4; i++) {
    const val = (yRibMax / 4) * i;
    const y = padT + chartH - (val / yRibMax) * chartH;
    ctx.strokeStyle = MANU_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rPadL, y);
    ctx.lineTo(rPadR, y);
    ctx.stroke();
    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val), rPadL - 6, y + 3);
  }

  const rColW = rChartW / Math.max(1, points.length);
  const rBarW = Math.min(20, rColW * 0.56);
  points.forEach((p, idx) => {
    const cx = rPadL + rColW * idx + rColW / 2;
    const baseY = padT + chartH;
    const hNet = (p.ribbonProducedM2 / yRibMax) * chartH;
    const hRej = (p.ribbonRejectedM2 / yRibMax) * chartH;

    if (hNet > 0) {
      ctx.fillStyle = MANU_COLORS.petrol;
      ctx.fillRect(cx - rBarW / 2, baseY - hNet, rBarW, hNet);
    }
    if (hRej > 0) {
      ctx.fillStyle = MANU_COLORS.amber;
      ctx.beginPath();
      ctx.roundRect(cx - rBarW / 2, baseY - hNet - hRej, rBarW, hRej, [3, 3, 0, 0]);
      ctx.fill();
    }
    const tot = p.ribbonProducedM2 + p.ribbonRejectedM2;
    if (tot > 0) {
      ctx.fillStyle = MANU_COLORS.navy;
      ctx.font = 'bold 9.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(formatCompact(p.ribbonProducedM2), cx, baseY - hNet - hRej - 5);
    }
    ctx.fillStyle = MANU_COLORS.slate;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.monthLabel, cx, baseY + 17);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * Gráfico 7: OEE, Disponibilidade, Performance e Qualidade Anuais por Equipamento
 */
export function renderAnnualOeeCorporateChart(
  year: string,
  machines: Array<{
    name: string;
    availabilityPct: number;
    performancePct: number;
    qualityPct: number;
    oeePct: number;
  }>
): string {
  const { canvas, ctx, w, h } = createCorpCanvas(1120, 410);
  drawCorpHeader(
    ctx,
    `EFICIÊNCIA GLOBAL DE PROCESSO — OEE ANUAL POR EQUIPAMENTO (${year})`,
    'Comparativo dos três pilares TPM (Disponibilidade × Performance × Qualidade = OEE%) em todas as linhas produtivas',
    w
  );

  drawCorpLegend(
    ctx,
    [
      { label: 'Disponibilidade (%)', color: MANU_COLORS.petrol },
      { label: 'Performance (%)', color: MANU_COLORS.cyan },
      { label: 'Qualidade (%)', color: MANU_COLORS.lime },
      { label: 'OEE Final (%)', color: MANU_COLORS.navy },
    ],
    26,
    92,
    w - 26
  );

  const padL = 64;
  const padR = 30;
  const padT = 114;
  const padB = 48;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const yMax = 100;

  for (let i = 0; i <= 5; i++) {
    const val = i * 20;
    const y = padT + chartH - (val / yMax) * chartH;
    ctx.strokeStyle = MANU_COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
    ctx.fillStyle = MANU_COLORS.muted;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${val}%`, padL - 8, y + 4);
  }

  // World-class OEE 85% dashed guide
  const wcY = padT + chartH - (85 / yMax) * chartH;
  ctx.save();
  ctx.strokeStyle = 'rgba(157, 187, 40, 0.7)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(padL, wcY);
  ctx.lineTo(w - padR, wcY);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#5f7412';
  ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Ref. 85%', w - padR - 4, wcY - 4);

  const colW = chartW / Math.max(1, machines.length);
  const subW = Math.min(20, (colW * 0.72) / 4);
  const gap = 3;

  machines.forEach((m, idx) => {
    const cx = padL + colW * idx + colW / 2;
    const groupW = subW * 4 + gap * 3;
    const startX = cx - groupW / 2;
    const baseY = padT + chartH;

    const bars = [
      { val: Math.min(100, m.availabilityPct), color: MANU_COLORS.petrol },
      { val: Math.min(100, m.performancePct), color: MANU_COLORS.cyan },
      { val: Math.min(100, m.qualityPct), color: MANU_COLORS.lime },
      { val: Math.min(100, m.oeePct), color: MANU_COLORS.navy },
    ];

    bars.forEach((b, bIdx) => {
      const bx = startX + bIdx * (subW + gap);
      const bh = (Math.max(0, b.val) / yMax) * chartH;
      if (bh > 0) {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(bx, baseY - bh, subW, bh, [3, 3, 0, 0]);
        ctx.fill();
      }
      ctx.fillStyle = bIdx === 3 ? MANU_COLORS.navy : MANU_COLORS.slate;
      ctx.font = 'bold 9.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(b.val)}%`, bx + subW / 2, baseY - bh - 5);
    });

    ctx.fillStyle = MANU_COLORS.petrolDark;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(m.name, cx, baseY + 19);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}
