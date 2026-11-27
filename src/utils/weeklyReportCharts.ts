/**
 * Motor de Renderização Gráfica de Alta Resolução (HTML5 Canvas 2D)
 * para o Relatório Semanal Completo (Segunda a Domingo) em PDF.
 *
 * Gera gráficos vetoriais rasterizados em alta definição (DPI 2x, 1120x460px)
 * sem dependência de DOM visível ou estilos CSS incompatíveis.
 */

export interface ChartDataPoint {
  label: string;
  value: number;
  color?: string;
  secondaryValue?: number;
}

const PALETTE = {
  navy: '#0f172a',
  slate: '#475569',
  muted: '#94a3b8',
  grid: '#e2e8f0',
  bg: '#ffffff',
  blue: '#2563eb',
  sky: '#0ea5e9',
  indigo: '#4f46e5',
  emerald: '#10b981',
  teal: '#0d9488',
  amber: '#f59e0b',
  orange: '#f97316',
  rose: '#e11d48',
  red: '#dc2626',
  violet: '#7c3aed',
  cyan: '#06b6d4',
};

const SERIES_COLORS = [
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#7c3aed',
  '#e11d48',
  '#06b6d4',
  '#f97316',
  '#0d9488',
];

function createCanvas(width = 1120, height = 460): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, width, height);
  // Subtle crisp frame border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);
  return { canvas, ctx, w: width, h: height };
}

function drawChartTitle(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  w: number
) {
  ctx.fillStyle = PALETTE.navy;
  ctx.font = 'bold 20px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 28, 34);

  if (subtitle) {
    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 13px Helvetica, Arial, sans-serif';
    ctx.fillText(subtitle, 28, 54);
  }

  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(28, 66);
  ctx.lineTo(w - 28, 66);
  ctx.stroke();
}

function drawLegend(
  ctx: CanvasRenderingContext2D,
  items: Array<{ label: string; color: string; type?: 'box' | 'line' }>,
  startX: number,
  y: number,
  alignRightWidth?: number
) {
  ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
  let x = startX;
  if (alignRightWidth) {
    const totalW = items.reduce((acc, it) => acc + ctx.measureText(it.label).width + 34, 0);
    x = Math.max(28, alignRightWidth - totalW);
  }
  items.forEach((it) => {
    if (it.type === 'line') {
      ctx.strokeStyle = it.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + 16, y - 4);
      ctx.stroke();
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(x + 8, y - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.roundRect(x, y - 11, 13, 13, 3);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.navy;
    ctx.textAlign = 'left';
    ctx.fillText(it.label, x + 19, y);
    x += ctx.measureText(it.label).width + 36;
  });
}

function formatCompact(val: number, unit = ''): string {
  if (!val || isNaN(val)) return `0${unit ? ' ' + unit : ''}`;
  if (Math.abs(val) >= 1000000) {
    return `${(val / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}M${unit ? ' ' + unit : ''}`;
  }
  if (Math.abs(val) >= 10000) {
    return `${(val / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k${unit ? ' ' + unit : ''}`;
  }
  return `${Math.round(val).toLocaleString('pt-BR')}${unit ? ' ' + unit : ''}`;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(t + '...').width > maxW) {
    t = t.slice(0, -1);
  }
  return t + '...';
}

function drawEmptyState(ctx: CanvasRenderingContext2D, w: number, h: number, message: string) {
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(40, 90, w - 80, h - 130, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = 'bold 16px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(message, w / 2, h / 2 + 20);
}

/**
 * 1. GRÁFICO DE BARRAS AGRUPADAS + LINHA DE META (PRODUÇÃO DIÁRIA SEG–DOM)
 */
export function renderGroupedBarComboChart(params: {
  title: string;
  subtitle: string;
  labels: string[];
  series: Array<{ name: string; color: string; values: number[] }>;
  targetLineValue?: number;
  targetLineLabel?: string;
  unit: string;
}): string {
  const { title, subtitle, labels, series, targetLineValue, targetLineLabel, unit } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 440);
  drawChartTitle(ctx, title, subtitle, w);

  const legendItems = series.map((s) => ({ label: s.name, color: s.color, type: 'box' as const }));
  if (targetLineValue && targetLineValue > 0) {
    legendItems.push({ label: targetLineLabel || 'Meta Diária', color: PALETTE.rose, type: 'line' as any });
  }
  drawLegend(ctx, legendItems, 28, 88, w - 28);

  const pad = { left: 82, right: 34, top: 112, bottom: 56 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const allVals = series.flatMap((s) => s.values);
  if (targetLineValue && targetLineValue > 0) allVals.push(targetLineValue);
  const maxVal = Math.max(10, ...allVals) * 1.18;

  // Gridlines
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const val = (maxVal / steps) * i;
    const y = pad.top + plotH - (val / maxVal) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val, unit), pad.left - 10, y + 4);
  }

  const groupW = plotW / Math.max(1, labels.length);
  const barGap = 5;
  const innerGroupW = groupW * 0.72;
  const barW = Math.min(34, Math.max(10, (innerGroupW - barGap * (series.length - 1)) / Math.max(1, series.length)));
  const actualGroupW = barW * series.length + barGap * (series.length - 1);

  labels.forEach((lbl, idx) => {
    const groupCenterX = pad.left + idx * groupW + groupW / 2;
    const startX = groupCenterX - actualGroupW / 2;

    series.forEach((s, sIdx) => {
      const val = s.values[idx] || 0;
      const barH = (val / maxVal) * plotH;
      const bx = startX + sIdx * (barW + barGap);
      const by = pad.top + plotH - barH;

      if (barH > 0) {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, [4, 4, 0, 0]);
        ctx.fill();

        if (val > 0) {
          ctx.fillStyle = PALETTE.navy;
          ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(formatCompact(val), bx + barW / 2, Math.max(pad.top + 10, by - 5));
        }
      }
    });

    // X-axis label
    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, groupCenterX, h - pad.bottom + 22);
  });

  // Target dashed line
  if (targetLineValue && targetLineValue > 0) {
    const ty = pad.top + plotH - (targetLineValue / maxVal) * plotH;
    ctx.save();
    ctx.strokeStyle = PALETTE.rose;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(pad.left, ty);
    ctx.lineTo(w - pad.right, ty);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = PALETTE.rose;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Meta: ${formatCompact(targetLineValue, unit)}`, w - pad.right - 6, ty - 7);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 2. GRÁFICO DE ÁREA / LINHA TEMPORAL (EVOLUÇÃO DIÁRIA E COMPARATIVO SEMANAL)
 */
export function renderAreaLineTrendChart(params: {
  title: string;
  subtitle: string;
  labels: string[];
  lines: Array<{
    name: string;
    color: string;
    values: number[];
    dashed?: boolean;
    fillArea?: boolean;
  }>;
  unit: string;
}): string {
  const { title, subtitle, labels, lines, unit } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 420);
  drawChartTitle(ctx, title, subtitle, w);
  drawLegend(
    ctx,
    lines.map((l) => ({ label: l.name, color: l.color, type: 'line' as const })),
    28,
    88,
    w - 28
  );

  const pad = { left: 82, right: 38, top: 112, bottom: 52 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxVal = Math.max(10, ...lines.flatMap((l) => l.values)) * 1.18;

  for (let i = 0; i <= 5; i++) {
    const val = (maxVal / 5) * i;
    const y = pad.top + plotH - (val / maxVal) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val, unit), pad.left - 10, y + 4);
  }

  const n = Math.max(1, labels.length);
  const stepX = n > 1 ? plotW / (n - 1) : plotW / 2;

  labels.forEach((lbl, i) => {
    const x = n > 1 ? pad.left + i * stepX : pad.left + plotW / 2;
    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, x, h - pad.bottom + 22);
  });

  lines.forEach((line) => {
    const pts = labels.map((_, i) => ({
      x: n > 1 ? pad.left + i * stepX : pad.left + plotW / 2,
      y: pad.top + plotH - ((line.values[i] || 0) / maxVal) * plotH,
      val: line.values[i] || 0,
    }));

    if (line.fillArea && pts.length > 1) {
      ctx.save();
      ctx.fillStyle = line.color + '22';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pad.top + plotH);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, pad.top + plotH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 3.2;
    if (line.dashed) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();

    pts.forEach((p, idx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = line.color;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (!line.dashed && p.val > 0) {
        ctx.fillStyle = line.color;
        ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
        ctx.textAlign = idx === 0 ? 'left' : idx === pts.length - 1 ? 'right' : 'center';
        ctx.fillText(formatCompact(p.val), p.x, Math.max(pad.top + 12, p.y - 10));
      }
    });
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 3. GRÁFICO DUPLO DE ROSCA / PIZZA (DONUT & PIE CHARTS)
 */
export function renderDualDonutChart(params: {
  title: string;
  subtitle: string;
  leftTitle: string;
  leftItems: Array<{ label: string; value: number; color?: string }>;
  leftUnit: string;
  rightTitle: string;
  rightItems: Array<{ label: string; value: number; color?: string }>;
  rightUnit: string;
}): string {
  const {
    title,
    subtitle,
    leftTitle,
    leftItems,
    leftUnit,
    rightTitle,
    rightItems,
    rightUnit,
  } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 440);
  drawChartTitle(ctx, title, subtitle, w);

  const drawSingleDonut = (
    cx: number,
    cy: number,
    panelX: number,
    panelW: number,
    panelTitle: string,
    items: Array<{ label: string; value: number; color?: string }>,
    unit: string
  ) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(panelX, 82, panelW, h - 102, 14);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 15px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(panelTitle, panelX + panelW / 2, 108);

    const valid = items.filter((it) => it.value > 0);
    const total = valid.reduce((a, b) => a + b.value, 0);

    if (total <= 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
      ctx.fillText('Sem registros no período', panelX + panelW / 2, cy + 10);
      return;
    }

    const rOuter = 94;
    const rInner = 52;
    let angle = -Math.PI / 2;

    valid.forEach((it, idx) => {
      const slice = (it.value / total) * Math.PI * 2;
      const color = it.color || SERIES_COLORS[idx % SERIES_COLORS.length];

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter, angle, angle + slice);
      ctx.arc(cx, cy, rInner, angle + slice, angle, true);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      angle += slice;
    });

    // Center total
    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TOTAL', cx, cy - 6);
    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
    ctx.fillText(formatCompact(total, unit), cx, cy + 12);

    // Legend to the right of donut
    const legX = cx + rOuter + 24;
    const maxLegW = panelX + panelW - legX - 12;
    let legY = 148;
    valid.slice(0, 8).forEach((it, idx) => {
      const color = it.color || SERIES_COLORS[idx % SERIES_COLORS.length];
      const pct = ((it.value / total) * 100).toFixed(1);

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(legX, legY - 10, 12, 12, 3);
      ctx.fill();

      ctx.fillStyle = PALETTE.navy;
      ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(truncateText(ctx, `${it.label}`, maxLegW), legX + 18, legY);

      ctx.fillStyle = PALETTE.slate;
      ctx.font = 'normal 11px Helvetica, Arial, sans-serif';
      ctx.fillText(`${formatCompact(it.value, unit)} (${pct}%)`, legX + 18, legY + 14);

      legY += 32;
    });
  };

  drawSingleDonut(150, 260, 28, 518, leftTitle, leftItems, leftUnit);
  drawSingleDonut(696, 260, 574, 518, rightTitle, rightItems, rightUnit);

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 4. GRÁFICO DE BARRAS EMPILHADAS (STACKED BAR CHART)
 */
export function renderStackedBarChart(params: {
  title: string;
  subtitle: string;
  labels: string[];
  segments: Array<{ name: string; color: string; values: number[] }>;
  unit: string;
}): string {
  const { title, subtitle, labels, segments, unit } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 420);
  drawChartTitle(ctx, title, subtitle, w);
  drawLegend(
    ctx,
    segments.map((s) => ({ label: s.name, color: s.color, type: 'box' as const })),
    28,
    88,
    w - 28
  );

  if (labels.length === 0) {
    drawEmptyState(ctx, w, h, 'Sem dados para composição empilhada na semana.');
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const pad = { left: 82, right: 34, top: 112, bottom: 54 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const totals = labels.map((_, i) => segments.reduce((sum, seg) => sum + (seg.values[i] || 0), 0));
  const maxVal = Math.max(10, ...totals) * 1.18;

  for (let i = 0; i <= 5; i++) {
    const val = (maxVal / 5) * i;
    const y = pad.top + plotH - (val / maxVal) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val, unit), pad.left - 10, y + 4);
  }

  const slotW = plotW / labels.length;
  const barW = Math.min(72, slotW * 0.56);

  labels.forEach((lbl, idx) => {
    const bx = pad.left + idx * slotW + (slotW - barW) / 2;
    let currY = pad.top + plotH;

    segments.forEach((seg) => {
      const val = seg.values[idx] || 0;
      if (val <= 0) return;
      const segH = (val / maxVal) * plotH;
      currY -= segH;
      ctx.fillStyle = seg.color;
      ctx.fillRect(bx, currY, barW, segH);

      if (segH >= 18) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(formatCompact(val), bx + barW / 2, currY + segH / 2 + 4);
      }
    });

    const tot = totals[idx];
    if (tot > 0) {
      ctx.fillStyle = PALETTE.navy;
      ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(formatCompact(tot, unit), bx + barW / 2, Math.max(pad.top + 12, currY - 6));
    }

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(truncateText(ctx, lbl, slotW - 6), bx + barW / 2, h - pad.bottom + 22);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 5. GRÁFICO PARETO (BARRAS DECRESCENTES + CURVA ACUMULADA %)
 */
export function renderParetoChart(params: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; value: number; count?: number }>;
  unit: string;
  barColor?: string;
}): string {
  const { title, subtitle, items, unit, barColor = PALETTE.rose } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 440);
  drawChartTitle(ctx, title, subtitle, w);
  drawLegend(
    ctx,
    [
      { label: `Tempo / Volume (${unit})`, color: barColor, type: 'box' },
      { label: '% Acumulada (Curva ABC)', color: PALETTE.navy, type: 'line' },
    ],
    28,
    88,
    w - 28
  );

  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
  if (sorted.length === 0) {
    drawEmptyState(ctx, w, h, 'Nenhuma parada ou ocorrência registrada no período selecionado.');
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const pad = { left: 76, right: 64, top: 112, bottom: 74 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const totalSum = sorted.reduce((a, b) => a + b.value, 0);
  const maxVal = Math.max(10, sorted[0].value) * 1.18;

  for (let i = 0; i <= 5; i++) {
    const val = (maxVal / 5) * i;
    const pct = i * 20;
    const y = pad.top + plotH - (val / maxVal) * plotH;

    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = i === 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val, unit), pad.left - 8, y + 4);

    ctx.textAlign = 'left';
    ctx.fillText(`${pct}%`, w - pad.right + 8, y + 4);
  }

  // 80% Pareto threshold line
  const y80 = pad.top + plotH * 0.2;
  ctx.save();
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(pad.left, y80);
  ctx.lineTo(w - pad.right, y80);
  ctx.stroke();
  ctx.restore();

  const slotW = plotW / sorted.length;
  const barW = Math.min(62, slotW * 0.6);

  let cum = 0;
  const linePts: Array<{ x: number; y: number; pct: number }> = [];

  sorted.forEach((it, idx) => {
    const bx = pad.left + idx * slotW + (slotW - barW) / 2;
    const bh = (it.value / maxVal) * plotH;
    const by = pad.top + plotH - bh;

    ctx.fillStyle = barColor;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, bh, [4, 4, 0, 0]);
    ctx.fill();

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(formatCompact(it.value, unit), bx + barW / 2, by - 5);

    cum += it.value;
    const cumPct = totalSum > 0 ? (cum / totalSum) * 100 : 0;
    linePts.push({
      x: bx + barW / 2,
      y: pad.top + plotH - (cumPct / 100) * plotH,
      pct: cumPct,
    });

    // Multi-line wrapped label
    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
    const labelStr = truncateText(ctx, it.label, slotW + 10);
    ctx.save();
    ctx.translate(bx + barW / 2, h - pad.bottom + 14);
    ctx.rotate(-0.22);
    ctx.textAlign = 'right';
    ctx.fillText(labelStr, 10, 8);
    ctx.restore();
  });

  // Cumulative line
  ctx.strokeStyle = PALETTE.navy;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  linePts.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  linePts.forEach((p) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.navy;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 9.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${p.pct.toFixed(0)}%`, p.x, Math.max(pad.top + 10, p.y - 8));
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 6. GRÁFICO DE DISPERSÃO / BOLHAS (MATRIZ DE EFICIÊNCIA DE OPERADORES)
 */
export function renderOperatorScatterChart(params: {
  title: string;
  subtitle: string;
  points: Array<{
    name: string;
    xProd: number;
    yLossPct: number;
    stopMinutes: number;
  }>;
  xUnit: string;
}): string {
  const { title, subtitle, points, xUnit } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 440);
  drawChartTitle(ctx, title, subtitle, w);

  if (points.length === 0) {
    drawEmptyState(ctx, w, h, 'Sem dados suficientes de operadores para gerar matriz de dispersão.');
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const pad = { left: 82, right: 48, top: 105, bottom: 58 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxX = Math.max(100, ...points.map((p) => p.xProd)) * 1.15;
  const maxY = Math.max(5, ...points.map((p) => p.yLossPct)) * 1.22;
  const maxStops = Math.max(60, ...points.map((p) => p.stopMinutes));

  const avgX = points.reduce((a, b) => a + b.xProd, 0) / points.length;
  const avgY = points.reduce((a, b) => a + b.yLossPct, 0) / points.length;

  // Quadrant highlight (Ideal: High Prod + Low Loss -> bottom-right)
  const qx = pad.left + (avgX / maxX) * plotW;
  const qy = pad.top + plotH - (avgY / maxY) * plotH;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.07)';
  ctx.fillRect(qx, qy, pad.left + plotW - qx, pad.top + plotH - qy);

  ctx.fillStyle = PALETTE.emerald;
  ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('QUADRANTE IDEAL (Alta Produção + Baixa Perda)', pad.left + plotW - 10, pad.top + plotH - 10);

  // Grid
  for (let i = 0; i <= 5; i++) {
    const yVal = (maxY / 5) * i;
    const y = pad.top + plotH - (yVal / maxY) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${yVal.toFixed(1)}%`, pad.left - 8, y + 4);

    const xVal = (maxX / 5) * i;
    const x = pad.left + (xVal / maxX) * plotW;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillText(formatCompact(xVal, xUnit), x, pad.top + plotH + 20);
  }

  // Average crosshairs
  ctx.save();
  ctx.strokeStyle = '#64748b';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(qx, pad.top);
  ctx.lineTo(qx, pad.top + plotH);
  ctx.moveTo(pad.left, qy);
  ctx.lineTo(pad.left + plotW, qy);
  ctx.stroke();
  ctx.restore();

  // Axis labels
  ctx.fillStyle = PALETTE.navy;
  ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Produção Líquida (${xUnit}) →`, pad.left + plotW / 2, h - 14);

  ctx.save();
  ctx.translate(22, pad.top + plotH / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Taxa de Perda / Refugo (%) →', 0, 0);
  ctx.restore();

  points.forEach((pt, idx) => {
    const px = pad.left + (pt.xProd / maxX) * plotW;
    const py = pad.top + plotH - (pt.yLossPct / maxY) * plotH;
    const radius = 9 + (pt.stopMinutes / maxStops) * 16;
    const color = SERIES_COLORS[idx % SERIES_COLORS.length];

    ctx.fillStyle = color + 'bb';
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    const shortName = pt.name.split(' ').slice(0, 2).join(' ');
    ctx.fillText(shortName, px, Math.max(pad.top + 12, py - radius - 5));
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 7. GRÁFICO DE BARRAS HORIZONTAIS (RANKING DE OPERADORES / FORMATOS)
 */
export function renderHorizontalRankingChart(params: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; primary: number; secondary?: number; extraText?: string }>;
  primaryName: string;
  secondaryName?: string;
  primaryColor?: string;
  secondaryColor?: string;
  unit: string;
}): string {
  const {
    title,
    subtitle,
    items,
    primaryName,
    secondaryName,
    primaryColor = PALETTE.blue,
    secondaryColor = PALETTE.rose,
    unit,
  } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 440);
  drawChartTitle(ctx, title, subtitle, w);

  const legend = [{ label: primaryName, color: primaryColor, type: 'box' as const }];
  if (secondaryName) legend.push({ label: secondaryName, color: secondaryColor, type: 'box' });
  drawLegend(ctx, legend, 28, 88, w - 28);

  const list = items.slice(0, 10);
  if (list.length === 0) {
    drawEmptyState(ctx, w, h, 'Sem dados para ranking no período.');
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  const pad = { left: 190, right: 110, top: 108, bottom: 32 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxVal = Math.max(10, ...list.map((i) => i.primary + (i.secondary || 0))) * 1.1;
  const rowH = plotH / list.length;
  const barH = Math.min(22, rowH * 0.62);

  list.forEach((it, idx) => {
    const cy = pad.top + idx * rowH + rowH / 2;
    const by = cy - barH / 2;

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(truncateText(ctx, `${idx + 1}. ${it.label}`, pad.left - 16), pad.left - 10, cy + 4);

    // Track
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.roundRect(pad.left, by, plotW, barH, 4);
    ctx.fill();

    const w1 = (it.primary / maxVal) * plotW;
    const w2 = ((it.secondary || 0) / maxVal) * plotW;

    if (w1 > 0) {
      ctx.fillStyle = primaryColor;
      ctx.beginPath();
      ctx.roundRect(pad.left, by, w1, barH, w2 > 0 ? [4, 0, 0, 4] : 4);
      ctx.fill();
    }
    if (w2 > 0) {
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(pad.left + w1, by, w2, barH);
    }

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    const labelVal = it.extraText
      ? `${formatCompact(it.primary, unit)} • ${it.extraText}`
      : formatCompact(it.primary, unit);
    ctx.fillText(labelVal, pad.left + w1 + w2 + 8, cy + 4);
  });

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 8. GRÁFICO DE FLUXO / BALANÇO DE MASSA & CIRCULARIDADE (WATERFALL)
 */
export function renderMassBalanceWaterfallChart(params: {
  title: string;
  subtitle: string;
  grossKg: number;
  ecoAKg: number;
  ecoBPKg: number;
  ecoBMKg: number;
  borraKg: number;
  netCastKg: number;
  eremaRecycledKg: number;
}): string {
  const {
    title,
    subtitle,
    grossKg,
    ecoAKg,
    ecoBPKg,
    ecoBMKg,
    borraKg,
    netCastKg,
    eremaRecycledKg,
  } = params;

  const { canvas, ctx, w, h } = createCanvas(1120, 420);
  drawChartTitle(ctx, title, subtitle, w);

  const steps = [
    { label: 'Bruto\nExtrudado', val: grossKg, color: PALETTE.indigo },
    { label: 'Eco A\n(Rebob.)', val: ecoAKg, color: PALETTE.sky },
    { label: 'Eco B\nProdução', val: ecoBPKg, color: PALETTE.amber },
    { label: 'Eco B\nManutenção', val: ecoBMKg, color: PALETTE.orange },
    { label: 'Borra\nExtrusão', val: borraKg, color: PALETTE.rose },
    { label: 'Líquido\nCast 1+2', val: netCastKg, color: PALETTE.blue },
    { label: 'Pellets\nErema (Rec.)', val: eremaRecycledKg, color: PALETTE.emerald },
  ];

  const pad = { left: 82, right: 34, top: 102, bottom: 68 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const maxVal = Math.max(100, ...steps.map((s) => s.val)) * 1.18;

  for (let i = 0; i <= 5; i++) {
    const val = (maxVal / 5) * i;
    const y = pad.top + plotH - (val / maxVal) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatCompact(val, 'Kg'), pad.left - 8, y + 4);
  }

  const slotW = plotW / steps.length;
  const barW = Math.min(72, slotW * 0.58);

  steps.forEach((st, idx) => {
    const bx = pad.left + idx * slotW + (slotW - barW) / 2;
    const bh = (st.val / maxVal) * plotH;
    const by = pad.top + plotH - bh;

    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, bh, [6, 6, 0, 0]);
    ctx.fill();

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(formatCompact(st.val, 'Kg'), bx + barW / 2, Math.max(pad.top + 12, by - 7));

    const lines = st.label.split('\n');
    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    lines.forEach((l, li) => {
      ctx.fillText(l, bx + barW / 2, h - pad.bottom + 20 + li * 14);
    });
  });

  // Circularity callout pill
  const ecoBTotal = ecoBPKg + ecoBMKg;
  const circRate = ecoBTotal > 0 ? ((eremaRecycledKg / ecoBTotal) * 100).toFixed(1) : '0.0';
  ctx.fillStyle = '#ecfdf5';
  ctx.beginPath();
  ctx.roundRect(w - 360, 76, 330, 26, 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.emerald;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Taxa de Circularidade (Erema / Eco B): ${circRate}%`, w - 195, 93);

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 9. GRÁFICO MISTO OEE: BARRAS (A / P / Q / OEE) + RADAR DE EFICIÊNCIA POR MÁQUINA
 */
export function renderOeeBarsAndRadarChart(params: {
  title: string;
  subtitle: string;
  machines: Array<{
    name: string;
    availabilityPct: number;
    performancePct: number;
    qualityPct: number;
    oeePct: number;
  }>;
}): string {
  const { title, subtitle, machines } = params;
  const { canvas, ctx, w, h } = createCanvas(1120, 450);
  drawChartTitle(ctx, title, subtitle, w);

  // LEFT SIDE: Grouped bars A, P, Q, OEE
  const leftW = 650;
  const pad = { left: 60, right: 20, top: 112, bottom: 54 };
  const plotW = leftW - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  drawLegend(
    ctx,
    [
      { label: 'Disponibilidade (A%)', color: PALETTE.emerald, type: 'box' },
      { label: 'Desempenho (P%)', color: PALETTE.sky, type: 'box' },
      { label: 'Qualidade (Q%)', color: PALETTE.indigo, type: 'box' },
      { label: 'OEE Final (%)', color: PALETTE.amber, type: 'box' },
    ],
    28,
    88
  );

  for (let i = 0; i <= 5; i++) {
    const val = i * 20;
    const y = pad.top + plotH - (val / 100) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(leftW - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'normal 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${val}%`, pad.left - 8, y + 4);
  }

  // 85% World Class benchmark line
  const y85 = pad.top + plotH - 0.85 * plotH;
  ctx.save();
  ctx.strokeStyle = PALETTE.emerald;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad.left, y85);
  ctx.lineTo(leftW - pad.right, y85);
  ctx.stroke();
  ctx.restore();

  const slotW = plotW / Math.max(1, machines.length);
  const subBarW = Math.min(16, (slotW * 0.72) / 4);
  const groupW = subBarW * 4 + 6;

  machines.forEach((m, idx) => {
    const cx = pad.left + idx * slotW + slotW / 2;
    const sx = cx - groupW / 2;
    const vals = [
      { v: m.availabilityPct, c: PALETTE.emerald },
      { v: m.performancePct, c: PALETTE.sky },
      { v: m.qualityPct, c: PALETTE.indigo },
      { v: m.oeePct, c: PALETTE.amber },
    ];
    vals.forEach((item, vi) => {
      const bh = (Math.min(100, item.v) / 100) * plotH;
      const bx = sx + vi * (subBarW + 2);
      const by = pad.top + plotH - bh;
      ctx.fillStyle = item.c;
      ctx.beginPath();
      ctx.roundRect(bx, by, subBarW, bh, [3, 3, 0, 0]);
      ctx.fill();
    });

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 10px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${m.oeePct.toFixed(0)}%`, cx, pad.top + plotH - (Math.min(100, m.oeePct) / 100) * plotH - 6);

    ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
    ctx.fillText(m.name, cx, h - pad.bottom + 20);
  });

  // RIGHT SIDE: Radar / Spider Chart of OEE (%) across all machines
  const radarCx = 890;
  const radarCy = 272;
  const radarR = 122;

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(675, 102, 415, h - 122, 14);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = PALETTE.navy;
  ctx.font = 'bold 14px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RADAR OEE POR EQUIPAMENTO (%)', radarCx, 128);

  const count = Math.max(3, machines.length);
  const angleStep = (Math.PI * 2) / count;

  // Rings
  [25, 50, 75, 100].forEach((pct) => {
    const r = (pct / 100) * radarR;
    ctx.strokeStyle = pct === 75 ? '#cbd5e1' : '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= count; i++) {
      const a = -Math.PI / 2 + i * angleStep;
      const x = radarCx + Math.cos(a) * r;
      const y = radarCy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });

  // Spokes + Labels
  machines.forEach((m, i) => {
    const a = -Math.PI / 2 + i * angleStep;
    const x = radarCx + Math.cos(a) * radarR;
    const y = radarCy + Math.sin(a) * radarR;
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(radarCx, radarCy);
    ctx.lineTo(x, y);
    ctx.stroke();

    const lx = radarCx + Math.cos(a) * (radarR + 24);
    const ly = radarCy + Math.sin(a) * (radarR + 18);
    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${m.name} (${m.oeePct.toFixed(0)}%)`, lx, ly + 4);
  });

  // Availability Polygon (emerald)
  ctx.save();
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.strokeStyle = PALETTE.emerald;
  ctx.lineWidth = 2;
  ctx.beginPath();
  machines.forEach((m, i) => {
    const a = -Math.PI / 2 + i * angleStep;
    const r = (Math.min(100, m.availabilityPct) / 100) * radarR;
    const x = radarCx + Math.cos(a) * r;
    const y = radarCy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // OEE Polygon (blue)
  ctx.save();
  ctx.fillStyle = 'rgba(37, 99, 235, 0.25)';
  ctx.strokeStyle = PALETTE.blue;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  machines.forEach((m, i) => {
    const a = -Math.PI / 2 + i * angleStep;
    const r = (Math.min(100, m.oeePct) / 100) * radarR;
    const x = radarCx + Math.cos(a) * r;
    const y = radarCy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
}

/**
 * 10. GRÁFICO EXECUTIVO COMPACTO (DIRETORIA): META (%) VS OEE (%) POR EQUIPAMENTO
 * Dimensionado em 640x360 com tipografia ampliada para leitura nítida lado a lado em 1 página A4.
 */
export function renderExecutiveTargetVsOeeChart(params: {
  title: string;
  subtitle: string;
  items: Array<{ label: string; goalPct: number; oeePct: number }>;
}): string {
  const { title, subtitle, items } = params;
  const { canvas, ctx, w, h } = createCanvas(640, 380);

  // Header
  ctx.fillStyle = PALETTE.navy;
  ctx.font = 'bold 18px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 20, 30);

  ctx.fillStyle = PALETTE.slate;
  ctx.font = 'normal 12px Helvetica, Arial, sans-serif';
  ctx.fillText(subtitle, 20, 48);

  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 58);
  ctx.lineTo(w - 20, 58);
  ctx.stroke();

  // Legend
  drawLegend(
    ctx,
    [
      { label: 'Meta Semanal (%)', color: PALETTE.blue, type: 'box' },
      { label: 'OEE (%)', color: PALETTE.emerald, type: 'box' },
      { label: 'Alvo 100%', color: PALETTE.rose, type: 'line' },
    ],
    20,
    78
  );

  const pad = { left: 48, right: 18, top: 96, bottom: 44 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;

  const maxVal = Math.max(115, ...items.flatMap((i) => [i.goalPct, i.oeePct])) * 1.08;

  for (let i = 0; i <= 4; i++) {
    const val = Math.round((maxVal / 4) * i);
    const y = pad.top + plotH - (val / maxVal) * plotH;
    ctx.strokeStyle = i === 0 ? '#94a3b8' : PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();

    ctx.fillStyle = PALETTE.slate;
    ctx.font = 'bold 11px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${val}%`, pad.left - 6, y + 4);
  }

  // 100% target line
  const y100 = pad.top + plotH - (100 / maxVal) * plotH;
  ctx.save();
  ctx.strokeStyle = PALETTE.rose;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.left, y100);
  ctx.lineTo(w - pad.right, y100);
  ctx.stroke();
  ctx.restore();

  const slotW = plotW / Math.max(1, items.length);
  const barW = Math.min(26, slotW * 0.34);
  const gap = 4;

  items.forEach((it, idx) => {
    const cx = pad.left + idx * slotW + slotW / 2;
    const x1 = cx - barW - gap / 2;
    const x2 = cx + gap / 2;

    const h1 = (Math.max(0, it.goalPct) / maxVal) * plotH;
    const y1 = pad.top + plotH - h1;
    if (h1 > 0) {
      ctx.fillStyle = PALETTE.blue;
      ctx.beginPath();
      ctx.roundRect(x1, y1, barW, h1, [4, 4, 0, 0]);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${it.goalPct.toFixed(0)}%`, x1 + barW / 2, Math.max(pad.top + 10, y1 - 5));

    const h2 = (Math.max(0, it.oeePct) / maxVal) * plotH;
    const y2 = pad.top + plotH - h2;
    if (h2 > 0) {
      ctx.fillStyle = PALETTE.emerald;
      ctx.beginPath();
      ctx.roundRect(x2, y2, barW, h2, [4, 4, 0, 0]);
      ctx.fill();
    }
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${it.oeePct.toFixed(0)}%`, x2 + barW / 2, Math.max(pad.top + 10, y2 - 5));

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.fillText(it.label, cx, h - pad.bottom + 20);
  });

  return canvas.toDataURL('image/jpeg', 0.94);
}

/**
 * 11. GRÁFICO EXECUTIVO COMPACTO (DIRETORIA): PARADAS DA PLANTA & PRINCIPAIS GARGALOS
 */
export function renderExecutiveStoppagesSummaryChart(params: {
  title: string;
  subtitle: string;
  categories: Array<{ label: string; minutes: number; color: string }>;
  topMotives: Array<{ label: string; minutes: number; sector: string }>;
}): string {
  const { title, subtitle, categories, topMotives } = params;
  const { canvas, ctx, w, h } = createCanvas(640, 380);

  ctx.fillStyle = PALETTE.navy;
  ctx.font = 'bold 18px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 20, 30);

  ctx.fillStyle = PALETTE.slate;
  ctx.font = 'normal 12px Helvetica, Arial, sans-serif';
  ctx.fillText(subtitle, 20, 48);

  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 58);
  ctx.lineTo(w - 20, 58);
  ctx.stroke();

  const totalMin = categories.reduce((a, b) => a + b.minutes, 0);
  const padL = 135;
  const padR = 105;
  const plotW = w - padL - padR;

  if (totalMin <= 0) {
    drawEmptyState(ctx, w, h, 'Sem horas de parada registradas nesta semana');
    return canvas.toDataURL('image/jpeg', 0.94);
  }

  // Upper half: Stoppage categories horizontal bars
  const maxCatMin = Math.max(60, ...categories.map((c) => c.minutes));
  let y = 78;
  categories.forEach((cat) => {
    const barH = 22;
    const pct = totalMin > 0 ? (cat.minutes / totalMin) * 100 : 0;
    const hrs = (cat.minutes / 60).toFixed(1).replace('.', ',');

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(cat.label, padL - 10, y + 15);

    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.roundRect(padL, y, plotW, barH, 5);
    ctx.fill();

    const bw = Math.max(cat.minutes > 0 ? 6 : 0, (cat.minutes / maxCatMin) * plotW);
    if (bw > 0) {
      ctx.fillStyle = cat.color;
      ctx.beginPath();
      ctx.roundRect(padL, y, bw, barH, 5);
      ctx.fill();
    }

    ctx.fillStyle = PALETTE.navy;
    ctx.font = 'bold 11.5px Helvetica, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${hrs}h (${pct.toFixed(0)}%)`, padL + plotW + 10, y + 15);

    y += 32;
  });

  // Lower box: Top 3 Critical Bottlenecks
  const boxY = y + 10;
  const boxH = h - boxY - 18;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(20, boxY, w - 40, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = PALETTE.navy;
  ctx.font = 'bold 12.5px Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PRINCIPAIS CAUSAS DE PARADA DA SEMANA (TOP 4 GARGALOS)', 34, boxY + 22);

  if (topMotives.length === 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'italic 12px Helvetica, Arial, sans-serif';
    ctx.fillText('Nenhum motivo específico detalhado nos lançamentos da semana.', 34, boxY + 52);
  } else {
    let my = boxY + 46;
    topMotives.slice(0, 4).forEach((m, idx) => {
      const hrs = (m.minutes / 60).toFixed(1).replace('.', ',');
      const share = totalMin > 0 ? ((m.minutes / totalMin) * 100).toFixed(0) : '0';
      ctx.fillStyle = idx === 0 ? PALETTE.rose : PALETTE.amber;
      ctx.beginPath();
      ctx.roundRect(34, my - 11, 22, 16, 4);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10.5px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${idx + 1}º`, 45, my + 1);

      ctx.fillStyle = PALETTE.navy;
      ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'left';
      const lbl = truncateText(ctx, `${m.label} (${m.sector})`, w - 210);
      ctx.fillText(lbl, 66, my + 1);

      ctx.fillStyle = PALETTE.slate;
      ctx.font = 'bold 12px Helvetica, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${hrs}h · ${share}%`, w - 34, my + 1);

      my += 26;
    });
  }

  return canvas.toDataURL('image/jpeg', 0.94);
}

