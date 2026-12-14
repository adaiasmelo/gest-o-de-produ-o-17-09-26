import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { isNewBonusRulesCycle } from './bonusRuleHelpers';

export interface ConsolidatedBonusPayrollRow {
  employee: {
    registration: string;
    name: string;
    role: string;
    sector: string;
    machine?: string;
    shift?: string;
  };
  baseAmount: number;
  totalDeductionPercent: number;
  deductionAmount: number;
  finalAmount: number;
  status: 'full' | 'partial' | 'zero';
  reasonsText: string;
}

export interface ConsolidatedBonusReportParams {
  rows: ConsolidatedBonusPayrollRow[];
  selectedCycle: string; // YYYY-MM
  effectiveWasteLimit: number;
  normalizeSector: (sector?: string | null, machine?: string | null) => string;
  emitterName?: string;
  activeFiltersSummary?: string;
}

const DEFAULT_COMPANY_LOGO =
  'https://static.wixstatic.com/media/765089_472b535780514937a09c07be49495392~mv2.png';

const getCompanyLogoSrc = (): string => {
  try {
    const stored = localStorage.getItem('manupackaging_system_logo');
    if (stored && stored.trim()) return stored.trim();
  } catch {}
  return DEFAULT_COMPANY_LOGO;
};

const preloadImageAsDataUrl = (
  src: string
): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' | 'WEBP' } | null> => {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    if (src.startsWith('data:image/')) {
      const fmt =
        src.includes('image/jpeg') || src.includes('image/jpg')
          ? 'JPEG'
          : src.includes('image/webp')
            ? 'WEBP'
            : 'PNG';
      resolve({ dataUrl: src, format: fmt });
      return;
    }
    const timer = setTimeout(() => resolve(null), 2500);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 128;
        canvas.height = img.naturalHeight || img.height || 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
};

const formatBRL = (val: number): string =>
  Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Gera o Relatório Consolidado PDF (Fechamento Mensal Completo da Folha de Bônus e Descontos)
 * seguindo integralmente o layout normativo oficial da Manupackaging (Fitasa & Amazônia)
 * utilizado no Manual Técnico de Gestão de Bônus de Produção.
 */
export const generateConsolidatedBonusReportPDF = async (
  params: ConsolidatedBonusReportParams
): Promise<jsPDF> => {
  const {
    rows,
    selectedCycle,
    effectiveWasteLimit,
    normalizeSector,
    emitterName,
    activeFiltersSummary,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const marginX = 16;
  const contentW = pageW - marginX * 2; // 178mm estritos dentro da moldura de 8mm + 1.4mm

  const sanitizePdf = (txt: string): string =>
    String(txt || '')
      .replace(/\u2212/g, '-')
      .replace(/\u2013/g, '-')
      .replace(/\u2014/g, '-')
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/→/g, '->')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'");

  const logoSrc = getCompanyLogoSrc();
  const loadedLogo = await preloadImageAsDataUrl(logoSrc);

  const isNewRulesCycle = isNewBonusRulesCycle(selectedCycle);
  const wasteLimitStr = Number(effectiveWasteLimit || 8.0)
    .toFixed(1)
    .replace('.', ',');
  const issuedDateStr = new Date().toLocaleDateString('pt-BR');
  const issuedTimeStr = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Paleta Oficial Manupackaging (Fitasa & Amazônia)
  const COL_PETROL: [number, number, number] = [6, 82, 102]; // #065266
  const COL_LIME: [number, number, number] = [157, 187, 40]; // #9DBB28
  const COL_OLIVE: [number, number, number] = [199, 216, 109]; // #C7D86D
  const COL_CYAN: [number, number, number] = [82, 153, 176]; // #5299B0

  // Camada de fundo oficial (moldura dupla 8mm, faixas 45° nos cantos e monograma central "M")
  const watermarkedPages = new Set<number>();
  const ensureNormativeBackground = () => {
    const currentPage = doc.getCurrentPageInfo().pageNumber;
    if (watermarkedPages.has(currentPage)) return;
    watermarkedPages.add(currentPage);

    let hasGState = false;
    try {
      doc.saveGraphicsState();
      hasGState = typeof (doc as any).GState === 'function';
    } catch {
      hasGState = false;
    }

    // 1) Marca d'Água Central — Monograma Oficial "M" Manupackaging (opacity: 0.08 em #00637c)
    const cx = pageW / 2;
    const cy = pageH / 2;
    const monoW = 85;
    const scale = monoW / 240;
    const monoH = 180 * scale;
    const ox = cx - monoW / 2;
    const oy = cy - monoH / 2;
    const px = (x: number) => ox + x * scale;
    const py = (yCoord: number) => oy + yCoord * scale;

    try {
      if (hasGState) {
        doc.setGState(new (doc as any).GState({ opacity: 0.08 }));
        doc.setFillColor(0, 99, 124); // #00637c
      } else {
        doc.setFillColor(235, 243, 245);
      }

      // Haste 1
      doc.moveTo(px(10), py(15));
      doc.lineTo(px(62), py(15));
      doc.curveTo(px(76), py(15), px(84), py(23), px(84), py(37));
      doc.lineTo(px(84), py(165));
      doc.lineTo(px(44), py(165));
      doc.lineTo(px(44), py(58));
      doc.curveTo(px(44), py(51), px(40), py(48), px(33), py(48));
      doc.lineTo(px(10), py(48));
      doc.close();
      doc.fill();

      // Haste 2
      doc.moveTo(px(94), py(15));
      doc.lineTo(px(136), py(15));
      doc.curveTo(px(150), py(15), px(158), py(23), px(158), py(37));
      doc.lineTo(px(158), py(165));
      doc.lineTo(px(118), py(165));
      doc.lineTo(px(118), py(38));
      doc.curveTo(px(118), py(27), px(110), py(20), px(94), py(15));
      doc.close();
      doc.fill();

      // Haste 3
      doc.moveTo(px(168), py(15));
      doc.lineTo(px(204), py(15));
      doc.curveTo(px(218), py(15), px(226), py(23), px(226), py(37));
      doc.lineTo(px(226), py(128));
      doc.curveTo(px(226), py(135), px(230), py(138), px(236), py(138));
      doc.lineTo(px(238), py(138));
      doc.lineTo(px(238), py(165));
      doc.lineTo(px(204), py(165));
      doc.curveTo(px(192), py(165), px(186), py(158), px(186), py(146));
      doc.lineTo(px(186), py(38));
      doc.curveTo(px(186), py(27), px(178), py(20), px(168), py(15));
      doc.close();
      doc.fill();
    } catch {}

    // 2) Grafismos Diagonais nos Cantos (45° paralelos — Superior Direito e Inferior Esquerdo)
    const diagStripes: {
      offsetMm: number;
      widthMm: number;
      color: [number, number, number];
      softFallback: [number, number, number];
      opacity: number;
    }[] = [
      { offsetMm: 14, widthMm: 1.0, color: COL_CYAN, softFallback: [216, 232, 237], opacity: 0.22 },
      { offsetMm: 22, widthMm: 4.4, color: COL_PETROL, softFallback: [204, 219, 224], opacity: 0.2 },
      { offsetMm: 29, widthMm: 1.3, color: COL_LIME, softFallback: [232, 239, 203], opacity: 0.24 },
      { offsetMm: 33.5, widthMm: 0.85, color: COL_OLIVE, softFallback: [241, 245, 219], opacity: 0.25 },
      { offsetMm: 37.5, widthMm: 0.65, color: COL_LIME, softFallback: [236, 241, 212], opacity: 0.21 },
      { offsetMm: 41.2, widthMm: 0.5, color: COL_OLIVE, softFallback: [243, 246, 225], opacity: 0.23 },
    ];

    diagStripes.forEach((s) => {
      if (hasGState) {
        try {
          doc.setGState(new (doc as any).GState({ opacity: s.opacity }));
          doc.setDrawColor(s.color[0], s.color[1], s.color[2]);
        } catch {
          doc.setDrawColor(s.softFallback[0], s.softFallback[1], s.softFallback[2]);
        }
      } else {
        doc.setDrawColor(s.softFallback[0], s.softFallback[1], s.softFallback[2]);
      }

      doc.setLineWidth(s.widthMm);
      doc.line(pageW - s.offsetMm, 0, pageW, s.offsetMm);
      doc.line(0, pageH - s.offsetMm, s.offsetMm, pageH);
    });

    // 3) Moldura Técnica Perimetral Dupla (8mm e 9.4mm da borda A4)
    try {
      if (hasGState) {
        doc.setGState(new (doc as any).GState({ opacity: 0.85 }));
      }
    } catch {}
    doc.setDrawColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.setLineWidth(0.32);
    doc.rect(8, 8, pageW - 16, pageH - 16);

    try {
      if (hasGState) {
        doc.setGState(new (doc as any).GState({ opacity: 0.55 }));
      }
    } catch {}
    doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.setLineWidth(0.18);
    doc.rect(9.4, 9.4, pageW - 18.8, pageH - 18.8);

    doc.setLineDashPattern([], 0);
    try {
      doc.restoreGraphicsState();
    } catch {}
  };

  const drawNormativeHeader = () => {
    // Barra superior institucional: Azul-Petróleo (#065266) + Verde-Lima (#9DBB28)
    doc.setFillColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.rect(marginX, 12.5, contentW * 0.72, 3.2, 'F');
    doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.rect(marginX + contentW * 0.72, 12.5, contentW * 0.28, 3.2, 'F');

    // Identificação Institucional à esquerda
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text('MANUPACKAGING', marginX, 23);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.text(sanitizePdf('FITASA & AMAZÔNIA'), marginX, 27.8);

    // Lado direito: Título do Relatório + Logo da Empresa
    const logoSize = 12.5;
    const logoX = pageW - marginX - logoSize;
    const logoY = 17;
    const rightTextX = logoX - 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.0);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text(sanitizePdf('RELATÓRIO CONSOLIDADO — BÔNUS DE PRODUÇÃO'), rightTextX, 22.8, {
      align: 'right',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.text(
      sanitizePdf(
        `FECHAMENTO MENSAL DE BÔNUS · CICLO ${selectedCycle} · ${isNewRulesCycle ? 'MATRIZ 100% (VIG. 01/11/2026+)' : 'REGRA HISTÓRICA PRÉ-NOV/2026'}`
      ),
      rightTextX,
      27.6,
      { align: 'right' }
    );

    if (loadedLogo) {
      try {
        doc.addImage(loadedLogo.dataUrl, loadedLogo.format, logoX, logoY, logoSize, logoSize);
      } catch {}
    } else if (logoSrc) {
      try {
        doc.addImage(logoSrc, 'PNG', logoX, logoY, logoSize, logoSize);
      } catch {}
    }

    // Linha divisória inferior do cabeçalho com acento Verde-Lima + Azul-Ciano
    doc.setDrawColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.setLineWidth(0.7);
    doc.line(marginX, 32, marginX + 42, 32);
    doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.setLineWidth(0.35);
    doc.line(marginX + 42, 32, pageW - marginX, 32);
  };

  ensureNormativeBackground();

  let y = 40;

  const addNewPage = () => {
    doc.addPage();
    ensureNormativeBackground();
    y = 40;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > 272) {
      addNewPage();
    }
  };

  const addParagraph = (
    text: string,
    fontSize = 8.4,
    color: [number, number, number] = [51, 65, 85],
    indent = 0
  ) => {
    const safe = sanitizePdf(text);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const maxW = contentW - indent;
    const lines: string[] = doc.splitTextToSize(safe, maxW);
    const lineH = fontSize * 0.48 + 0.55;
    ensureSpace(lines.length * lineH + 3);
    lines.forEach((line) => {
      if (y + lineH > 272) {
        addNewPage();
      }
      doc.text(line, marginX + indent, y);
      y += lineH;
    });
    y += 2.2;
  };

  const addChapterHeader = (kicker: string, title: string, intro?: string) => {
    ensureSpace(46);
    y += 1.2;

    // Filete lateral Verde-Lima Corporativo (#9DBB28)
    doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.rect(marginX, y - 3.6, 1.5, 14.5, 'F');

    // Kicker em Azul-Ciano Técnico (#5299B0)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.2);
    doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.text(sanitizePdf(kicker), marginX + 4.2, y);
    y += 6.2;

    // Título principal em Azul-Petróleo Institucional (#065266)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.8);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    const titleLines: string[] = doc.splitTextToSize(sanitizePdf(title), contentW - 4.2);
    titleLines.forEach((tl) => {
      doc.text(tl, marginX + 4.2, y);
      y += 6.0;
    });
    y += 2.5;

    if (intro) {
      addParagraph(intro, 8.4, [60, 74, 92]);
    }
    y += 1.5;
  };

  const addSubHeading = (title: string, rightTag?: string) => {
    ensureSpace(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.0);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    const titleMaxW = rightTag ? contentW - 38 : contentW;
    const tLines: string[] = doc.splitTextToSize(sanitizePdf(title), titleMaxW);
    if (rightTag) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
      doc.text(sanitizePdf(rightTag), pageW - marginX, y, { align: 'right' });
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.0);
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    tLines.forEach((tl) => {
      doc.text(tl, marginX, y);
      y += 5.0;
    });
    y += 0.6;
  };

  const addCalloutBox = (
    title: string,
    linesText: string[],
    bgColor: [number, number, number] = [247, 250, 251],
    borderColor: [number, number, number] = [206, 224, 230],
    titleColor: [number, number, number] = COL_PETROL
  ) => {
    const boxPadX = 6;
    const innerW = contentW - boxPadX - 4.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    const titleLines: string[] = doc.splitTextToSize(sanitizePdf(title), innerW);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    const wrappedRows: string[][] = linesText.map((lt) =>
      doc.splitTextToSize(sanitizePdf(lt), innerW)
    );
    const totalWrappedLines = wrappedRows.reduce((s, r) => s + r.length, 0);
    const titleBlockH = titleLines.length * 4.3;
    const bodyLineH = 4.15;
    const boxH = 5.0 + titleBlockH + 1.6 + totalWrappedLines * bodyLineH + 3.2;

    ensureSpace(boxH + 4);

    doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
    doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentW, boxH, 1.8, 1.8, 'FD');

    // Filete esquerdo em Verde-Lima Corporativo (#9DBB28)
    doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.rect(marginX, y + 1.2, 1.4, boxH - 2.4, 'F');

    let cy = y + 5.4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(titleColor[0], titleColor[1], titleColor[2]);
    titleLines.forEach((tl) => {
      doc.text(tl, marginX + boxPadX, cy);
      cy += 4.3;
    });
    cy += 1.0;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(51, 65, 85);
    wrappedRows.forEach((rowLines) => {
      rowLines.forEach((rl) => {
        doc.text(rl, marginX + boxPadX, cy);
        cy += bodyLineH;
      });
    });

    y += boxH + 4.0;
  };

  const drawDivider = () => {
    ensureSpace(10);
    y += 1.5;
    doc.setDrawColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
    doc.setLineWidth(0.6);
    doc.line(marginX, y, marginX + 26, y);
    doc.setDrawColor(214, 226, 231);
    doc.setLineWidth(0.3);
    doc.line(marginX + 26, y, pageW - marginX, y);
    y += 6.5;
  };

  const commonTableMargin = { top: 40, bottom: 22, left: marginX, right: marginX };

  // ==================== CÁLCULOS CONSOLIDADOS ====================
  const totalCount = rows.length;
  const fullRows = rows.filter((r) => r.status === 'full');
  const partialRows = rows.filter((r) => r.status === 'partial');
  const zeroRows = rows.filter((r) => r.status === 'zero');

  const totalBase = rows.reduce((s, r) => s + r.baseAmount, 0);
  const totalDeduction = rows.reduce((s, r) => s + r.deductionAmount, 0);
  const totalFinal = rows.reduce((s, r) => s + r.finalAmount, 0);
  const attainmentPct = totalBase > 0 ? (totalFinal / totalBase) * 100 : 100;

  const fullFinalTotal = fullRows.reduce((s, r) => s + r.finalAmount, 0);
  const partialFinalTotal = partialRows.reduce((s, r) => s + r.finalAmount, 0);

  const pctShare = (count: number) =>
    totalCount > 0 ? `${((count / totalCount) * 100).toFixed(1).replace('.', ',')}%` : '0,0%';

  // Breakdown por Setor
  const sectorBuckets: Record<
    string,
    { count: number; base: number; ded: number; final: number }
  > = {};
  rows.forEach((r) => {
    const sec = normalizeSector(r.employee.sector, r.employee.machine) || r.employee.sector || 'Outros';
    if (!sectorBuckets[sec]) {
      sectorBuckets[sec] = { count: 0, base: 0, ded: 0, final: 0 };
    }
    sectorBuckets[sec].count += 1;
    sectorBuckets[sec].base += r.baseAmount;
    sectorBuckets[sec].ded += r.deductionAmount;
    sectorBuckets[sec].final += r.finalAmount;
  });

  const sectorLines = Object.entries(sectorBuckets).map(([sec, b]) => {
    const secAtt = b.base > 0 ? ((b.final / b.base) * 100).toFixed(1).replace('.', ',') : '100,0';
    return `• ${sec} (${b.count} colab.): Base ${formatBRL(b.base)} | Descontos -${formatBRL(b.ded)} | Líquido a Pagar ${formatBRL(b.final)} (${secAtt}%)`;
  });

  // =========================================================
  // CAPÍTULO 01 — RESUMO EXECUTIVO DO FECHAMENTO MENSAL
  // =========================================================
  addChapterHeader(
    'Capítulo 01',
    'Fechamento Mensal da Folha de Bônus de Produção',
    isNewRulesCycle
      ? `Documento consolidado com a apuração integral de bonificação pelos 8 Critérios Oficiais (100% · Vigência: a partir de 01/11/2026 — Ciclo Novembro/2026 em diante), contemplando Eco A e Eco B separados (isento até ${wasteLimitStr}%, teto de 10% cada), Paradas de Máquina (0,5%/min >30m até 20%), RH (10%), Segurança (10%), Qualidade (20%), Erro Operacional (10%) e Mau Preenchimento (10%).${activeFiltersSummary ? ` Escopo aplicado: ${activeFiltersSummary}.` : ''}`
      : `Documento consolidado com a apuração mensal de bonificação pelas regras vigentes antes de 01/11/2026 (Ciclos anteriores a Novembro/2026), contemplando Desconto Linear combinado de refugo acima de ${wasteLimitStr}% (R$ 5,00 por décimo excedente), meta proporcional de produção e ocorrências registradas.${activeFiltersSummary ? ` Escopo aplicado: ${activeFiltersSummary}.` : ''}`
  );

  addSubHeading('Resumo Financeiro e Elegibilidade no Ciclo', `Emissão: ${issuedDateStr} ${issuedTimeStr}`);
  autoTable(doc, {
    startY: y,
    head: [['Situação / Indicador de Fechamento', 'Colab.', 'Participação', 'Valor Consolidado']],
    body: [
      ['Bônus Integral (100% da Meta · Sem Abatimentos)', String(fullRows.length), pctShare(fullRows.length), formatBRL(fullFinalTotal)],
      ['Bônus Parcial (Com Descontos Proporcionais / Ocorrências)', String(partialRows.length), pctShare(partialRows.length), formatBRL(partialFinalTotal)],
      ['Sem Bônus (Abatimento Total >= 100%)', String(zeroRows.length), pctShare(zeroRows.length), 'R$ 0,00'],
      ['Orçamento Base Total Previsto (100%)', String(totalCount), '100,0%', formatBRL(totalBase)],
      ['Total de Descontos / Abatimentos Apurados', '-', totalBase > 0 ? `${((totalDeduction / totalBase) * 100).toFixed(1).replace('.', ',')}%` : '0,0%', `- ${formatBRL(totalDeduction)}`],
      ['VALOR LÍQUIDO TOTAL A PAGAR NO CICLO', String(totalCount), `${attainmentPct.toFixed(1).replace('.', ',')}%`, formatBRL(totalFinal)],
    ],
    theme: 'grid',
    headStyles: { fillColor: COL_PETROL, textColor: [255, 255, 255], fontSize: 7.9, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 250, 251] },
    styles: { fontSize: 7.8, cellPadding: 2.3, lineColor: [214, 226, 231], lineWidth: 0.2, textColor: [30, 41, 59] },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 98 },
      1: { halign: 'center', cellWidth: 18 },
      2: { halign: 'right', cellWidth: 26 },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 36 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 5) {
        data.cell.styles.fillColor = [233, 244, 247];
        data.cell.styles.textColor = COL_PETROL;
        data.cell.styles.fontStyle = 'bold';
      } else if (data.section === 'body' && data.row.index === 4 && data.column.index === 3) {
        data.cell.styles.textColor = [185, 28, 28];
      }
    },
    margin: commonTableMargin,
    willDrawPage: () => ensureNormativeBackground(),
  });
  // @ts-ignore
  y = (doc as any).lastAutoTable.finalY + 4.5;

  addCalloutBox(
    isNewRulesCycle
      ? 'Consolidado por Setor Produtivo & Critérios Normativos (Matriz 100% · Vigência: 01/11/2026+)'
      : 'Consolidado por Setor Produtivo & Regra Aplicada ao Ciclo (Pré-Nov/2026)',
    isNewRulesCycle
      ? [
          ...(sectorLines.length > 0 ? sectorLines : ['• Nenhum colaborador listado para os filtros selecionados.']),
          `Vigência Oficial: a partir de 01/11/2026 (Ciclo Novembro/2026 em diante). Ciclos anteriores a novembro/2026 preservam automaticamente o modelo histórico anterior.`,
          `Matriz dos 8 Critérios (Soma = 100%): RH (10%) + Refugo Eco A (${wasteLimitStr}%->10%, teto 10%) + Refugo Eco B (${wasteLimitStr}%->10%, teto 10%) + Paradas de Máquina (>30m 0,5%/min, teto 20%) + Segurança (10%) + Qualidade (20%) + Erro Operacional (10%) + Mau Preenchimento (10%).`,
          `Regra Eliminatória (-100%): Faltas, atestados, atrasos não justificados, faltas graves de segurança ou medidas disciplinares perdem 100% do bônus.`,
        ]
      : [
          ...(sectorLines.length > 0 ? sectorLines : ['• Nenhum colaborador listado para os filtros selecionados.']),
          `Regra Linear Histórica (Pré-Novembro/2026): Refugo combinado acima de ${wasteLimitStr}% apurado a R$ 5,00 por décimo excedente (0,10%) sobre a referência de R$ 300,00, somado às ocorrências individuais e meta proporcional.`,
          `Nota de Vigência: A nova matriz de 8 critérios (100%) e as regras atualizadas de ocorrências aplicam-se exclusivamente a partir de 01/11/2026 (Ciclo Novembro/2026 em diante).`,
        ]
  );

  drawDivider();

  // =========================================================
  // CAPÍTULO 02 — FOLHA CONSOLIDADA POR COLABORADOR
  // =========================================================
  addChapterHeader(
    'Capítulo 02 · Folha Nominal de Pagamento e Descontos',
    'Relação Consolidada por Colaborador',
    'Detalhamento individual de cargo, alocação operacional (setor, máquina e turno), valor base, percentual e valor abatido, saldo final a receber e situação de fechamento.'
  );

  const payrollTableBody =
    rows.length > 0
      ? rows.map((d) => [
          sanitizePdf(d.employee.registration || '-'),
          sanitizePdf(d.employee.name || '-'),
          sanitizePdf(d.employee.role || '-'),
          sanitizePdf(normalizeSector(d.employee.sector, d.employee.machine) || d.employee.sector || '-'),
          sanitizePdf(d.employee.machine || '-'),
          sanitizePdf(d.employee.shift || '-'),
          formatBRL(d.baseAmount),
          `${d.totalDeductionPercent.toFixed(1).replace('.', ',')}%`,
          `- ${formatBRL(d.deductionAmount)}`,
          formatBRL(d.finalAmount),
          d.status === 'full' ? 'Integral' : d.status === 'partial' ? 'Parcial' : 'Sem Bônus',
        ])
      : [['-', 'Nenhum colaborador encontrado no fechamento selecionado', '-', '-', '-', '-', 'R$ 0,00', '0,0%', 'R$ 0,00', 'R$ 0,00', '-']];

  if (rows.length > 0) {
    const avgDedPct = totalBase > 0 ? (totalDeduction / totalBase) * 100 : 0;
    payrollTableBody.push([
      '',
      `TOTAL GERAL (${totalCount} colaboradores)`,
      '',
      '',
      '',
      '',
      formatBRL(totalBase),
      `${avgDedPct.toFixed(1).replace('.', ',')}%`,
      `- ${formatBRL(totalDeduction)}`,
      formatBRL(totalFinal),
      `${attainmentPct.toFixed(0)}%`,
    ]);
  }

  autoTable(doc, {
    startY: y,
    head: [[
      'Mat.',
      'Colaborador',
      'Cargo',
      'Setor',
      'Máq.',
      'Turno',
      'Base',
      'Desc %',
      'Desc R$',
      'Final R$',
      'Situação',
    ]],
    body: payrollTableBody,
    theme: 'grid',
    headStyles: {
      fillColor: COL_PETROL,
      textColor: [255, 255, 255],
      fontSize: 6.7,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.8,
    },
    alternateRowStyles: { fillColor: [247, 250, 251] },
    styles: {
      fontSize: 6.5,
      cellPadding: 1.6,
      lineColor: [214, 226, 231],
      lineWidth: 0.18,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 34, fontStyle: 'bold', halign: 'left' },
      2: { cellWidth: 21, halign: 'left' },
      3: { cellWidth: 16, halign: 'left' },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 13, halign: 'center' },
      6: { cellWidth: 15, halign: 'right' },
      7: { cellWidth: 12, halign: 'right' },
      8: { cellWidth: 15, halign: 'right' },
      9: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
      10: { cellWidth: 13, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const isTotalRow = rows.length > 0 && data.row.index === payrollTableBody.length - 1;
      if (isTotalRow) {
        data.cell.styles.fillColor = [233, 244, 247];
        data.cell.styles.textColor = COL_PETROL;
        data.cell.styles.fontStyle = 'bold';
        return;
      }
      if (data.column.index === 10) {
        const val = String(data.cell.raw || '');
        if (val === 'Integral') data.cell.styles.textColor = [5, 150, 105];
        else if (val === 'Parcial') data.cell.styles.textColor = [180, 83, 9];
        else if (val === 'Sem Bônus') data.cell.styles.textColor = [185, 28, 28];
      }
      if (data.column.index === 8 && String(data.cell.raw || '').startsWith('- R$') && !String(data.cell.raw).endsWith('0,00')) {
        data.cell.styles.textColor = [185, 28, 28];
      }
    },
    margin: commonTableMargin,
    willDrawPage: () => ensureNormativeBackground(),
  });
  // @ts-ignore
  y = (doc as any).lastAutoTable.finalY + 5;

  drawDivider();

  // =========================================================
  // CAPÍTULO 03 — AUDITORIA DE DESCONTOS E OCORRÊNCIAS
  // =========================================================
  addChapterHeader(
    'Capítulo 03 · Auditoria de Descontos e Ocorrências',
    'Memória de Abatimentos Aplicados no Ciclo',
    'Relação dos colaboradores que sofreram descontos parciais ou integrais no fechamento, discriminando metas não atingidas, excedentes de refugo e ocorrências disciplinares.'
  );

  const discountedRows = rows.filter((r) => r.totalDeductionPercent > 0 || r.deductionAmount > 0);
  if (discountedRows.length === 0) {
    addCalloutBox('Conformidade Integral (100%)', [
      '• Nenhum colaborador listado apresentou ocorrências, déficit de meta proporcional ou excesso de perdas neste ciclo de fechamento.',
      '• Todos os colaboradores mantiveram 100% do valor base estipulado.',
    ]);
  } else {
    const auditBody = discountedRows.map((d) => {
      const sec = normalizeSector(d.employee.sector, d.employee.machine) || d.employee.sector || '-';
      const loc = `${sec}${d.employee.machine ? ` · ${d.employee.machine}` : ''}${d.employee.shift ? ` (${d.employee.shift})` : ''}`;
      return [
        sanitizePdf(`${d.employee.registration ? `${d.employee.registration} · ` : ''}${d.employee.name}`),
        sanitizePdf(loc),
        `-${d.totalDeductionPercent.toFixed(1).replace('.', ',')}%\n(- ${formatBRL(d.deductionAmount)})`,
        sanitizePdf(d.reasonsText || 'Abatimento aplicado'),
      ];
    });

    autoTable(doc, {
      startY: y,
      head: [['Matrícula / Colaborador', 'Setor / Máquina / Turno', 'Desconto', 'Motivos e Ocorrências Detalhadas']],
      body: auditBody,
      theme: 'grid',
      headStyles: {
        fillColor: COL_PETROL,
        textColor: [255, 255, 255],
        fontSize: 7.4,
        fontStyle: 'bold',
        cellPadding: 2.0,
      },
      alternateRowStyles: { fillColor: [247, 250, 251] },
      styles: {
        fontSize: 7.0,
        cellPadding: 1.9,
        lineColor: [214, 226, 231],
        lineWidth: 0.18,
        textColor: [30, 41, 59],
        valign: 'top',
      },
      columnStyles: {
        0: { cellWidth: 42, fontStyle: 'bold' },
        1: { cellWidth: 34 },
        2: { cellWidth: 24, halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
        3: { cellWidth: 78 },
      },
      margin: commonTableMargin,
      willDrawPage: () => ensureNormativeBackground(),
    });
    // @ts-ignore
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  // Bloco de Validação e Assinaturas
  ensureSpace(28);
  y += 2;
  doc.setFillColor(247, 250, 251);
  doc.setDrawColor(206, 224, 230);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentW, 24, 1.8, 1.8, 'FD');
  doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
  doc.rect(marginX, y + 1.2, 1.4, 21.6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
  doc.text(sanitizePdf('Validação Oficial do Fechamento Mensal'), marginX + 6, y + 5.5);

  const sigWidth = 46;
  const sigPositions = [marginX + 8, marginX + 66, marginX + 124];
  const sigLabels = ['Gestão de Produção', 'Recursos Humanos (RH)', 'Diretoria Industrial'];
  doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
  doc.setLineWidth(0.28);
  sigPositions.forEach((sx, idx) => {
    doc.line(sx, y + 16.5, sx + sigWidth, y + 16.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdf(sigLabels[idx]), sx + sigWidth / 2, y + 20.5, { align: 'center' });
  });

  // Cabeçalho e Rodapé Normativo Manupackaging (Fitasa & Amazônia) em todas as páginas
  const emitter = sanitizePdf(emitterName || 'Gestão Industrial / RH');
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawNormativeHeader();
    doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.setLineWidth(0.3);
    doc.line(marginX, 281.5, pageW - marginX, 281.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
    doc.text(
      sanitizePdf(
        `Manupackaging (Fitasa & Amazônia) · Fechamento Consolidado de Bônus (${selectedCycle}) · Emitido por: ${emitter}`
      ),
      marginX,
      285.8
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
    doc.text(`Página ${p} de ${totalPages}`, pageW - marginX, 285.8, { align: 'right' });
  }

  return doc;
};
