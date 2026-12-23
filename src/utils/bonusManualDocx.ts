import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  TextWrappingType,
  VerticalAlign,
  VerticalPositionAlign,
  VerticalPositionRelativeFrom,
  WidthType,
} from 'docx';

export interface BonusManualDocxOptions {
  effectiveWasteLimit?: number;
  baseBonusValues?: Record<string, number>;
}

const DEFAULT_COMPANY_LOGO =
  'https://static.wixstatic.com/media/765089_472b535780514937a09c07be49495392~mv2.png';

// Largura útil exata A4 (11906 twips) - margens esq/dir (907 + 907 twips) = 10092 twips
const CONTENT_WIDTH_DXA = 10092;

// Paleta Oficial Manupackaging (Fitasa & Amazônia)
const COL_PETROL = '065266'; // Azul-Petróleo Institucional
const COL_LIME = '9DBB28'; // Verde-Lima Corporativo
const COL_CYAN = '5299B0'; // Azul-Ciano Técnico
const COL_SOFT_BG = 'F4F8F9'; // Sombreamento suave para quadros de fórmulas e exemplos
const COL_ALT_ROW = 'F2F7F8'; // Zebra striping suave nas linhas pares das tabelas
const COL_TEXT = '1E293B';
const COL_MUTED = '475569';
const COL_WHITE = 'FFFFFF';
const COL_ROSE = 'BE123C';
const COL_AMBER = 'B45309';

const FONT_MAIN = 'Calibri';
const FONT_MONO = 'Consolas';

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'auto' };

const getCompanyLogoSrc = (): string => {
  try {
    const stored = localStorage.getItem('manupackaging_system_logo');
    if (stored && stored.trim()) return stored.trim();
  } catch {}
  return DEFAULT_COMPANY_LOGO;
};

const canvasToPngArrayBuffer = (canvas: HTMLCanvasElement): Promise<ArrayBuffer | null> =>
  new Promise((resolve) => {
    try {
      canvas.toBlob(async (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        try {
          resolve(await blob.arrayBuffer());
        } catch {
          resolve(null);
        }
      }, 'image/png');
    } catch {
      resolve(null);
    }
  });

/**
 * Desenha via HTML5 <canvas> a logo completa da Manupackaging (Fitasa & Amazônia) em PNG nítido.
 * Tenta incorporar a imagem configurada no sistema via Canvas (se permitida por CORS) e,
 * em qualquer falha de rede/CORS, desenha vetorialmente em alta definição o emblema oficial.
 */
const buildHeaderLogoPngBuffer = async (
  src: string
): Promise<{ data: ArrayBuffer; width: number; height: number }> => {
  const tryLoadExternalViaCanvas = (): Promise<{ data: ArrayBuffer; width: number; height: number } | null> =>
    new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const timer = setTimeout(() => resolve(null), 2200);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = async () => {
        clearTimeout(timer);
        try {
          const natW = img.naturalWidth || img.width || 160;
          const natH = img.naturalHeight || img.height || 160;
          const targetH = 110;
          const ratio = natW / Math.max(1, natH);
          const drawLogoW = Math.round(targetH * ratio);

          // Compõe emblema + assinatura institucional Fitasa & Amazônia em PNG nítido
          const padX = 8;
          const textGap = 14;
          const totalW = Math.max(360, padX + drawLogoW + textGap + 230);
          const totalH = 120;

          const canvas = document.createElement('canvas');
          canvas.width = totalW * 2;
          canvas.height = totalH * 2;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.scale(2, 2);
          ctx.clearRect(0, 0, totalW, totalH);
          ctx.drawImage(img, padX, (totalH - targetH) / 2, drawLogoW, targetH);

          const textX = padX + drawLogoW + textGap;
          ctx.fillStyle = '#065266';
          ctx.font = '800 24px Arial, sans-serif';
          ctx.textBaseline = 'middle';
          ctx.fillText('MANUPACKAGING', textX, 44);

          ctx.fillStyle = '#9DBB28';
          ctx.fillRect(textX, 60, 175, 3.5);

          ctx.fillStyle = '#5299B0';
          ctx.font = '700 13px Arial, sans-serif';
          ctx.fillText('FITASA & AMAZÔNIA', textX, 79);

          const buf = await canvasToPngArrayBuffer(canvas);
          if (!buf) {
            resolve(null);
            return;
          }
          resolve({ data: buf, width: Math.round(totalW * 0.56), height: Math.round(totalH * 0.56) });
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

  const externalResult = await tryLoadExternalViaCanvas();
  if (externalResult) return externalResult;

  // Fallback vetorial nítido via <canvas> com o Monograma "M" + MANUPACKAGING (Fitasa & Amazônia)
  const w = 360;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.clearRect(0, 0, w, h);

  // Emblema "M" (3 hastes estilizadas em #065266)
  ctx.save();
  ctx.translate(6, 12);
  ctx.scale(0.36, 0.44);
  ctx.fillStyle = '#065266';

  ctx.beginPath();
  ctx.moveTo(10, 15);
  ctx.lineTo(62, 15);
  ctx.bezierCurveTo(76, 15, 84, 23, 84, 37);
  ctx.lineTo(84, 165);
  ctx.lineTo(44, 165);
  ctx.lineTo(44, 58);
  ctx.bezierCurveTo(44, 51, 40, 48, 33, 48);
  ctx.lineTo(10, 48);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(94, 15);
  ctx.lineTo(136, 15);
  ctx.bezierCurveTo(150, 15, 158, 23, 158, 37);
  ctx.lineTo(158, 165);
  ctx.lineTo(118, 165);
  ctx.lineTo(118, 38);
  ctx.bezierCurveTo(118, 27, 110, 20, 94, 15);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(168, 15);
  ctx.lineTo(204, 15);
  ctx.bezierCurveTo(218, 15, 226, 23, 226, 37);
  ctx.lineTo(226, 128);
  ctx.bezierCurveTo(226, 135, 230, 138, 236, 138);
  ctx.lineTo(238, 138);
  ctx.lineTo(238, 165);
  ctx.lineTo(204, 165);
  ctx.bezierCurveTo(192, 165, 186, 158, 186, 146);
  ctx.lineTo(186, 38);
  ctx.bezierCurveTo(186, 27, 178, 20, 168, 15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Faixa de acento verde-lima sob o emblema
  ctx.fillStyle = '#9DBB28';
  ctx.fillRect(10, 88, 86, 4);

  // Tipografia corporativa
  ctx.fillStyle = '#065266';
  ctx.font = '800 24px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('MANUPACKAGING', 108, 42);

  ctx.fillStyle = '#9DBB28';
  ctx.fillRect(108, 58, 198, 3.5);

  ctx.fillStyle = '#5299B0';
  ctx.font = '700 13.5px Arial, sans-serif';
  ctx.fillText('FITASA & AMAZÔNIA', 108, 77);

  const fallbackBuf = (await canvasToPngArrayBuffer(canvas)) || new ArrayBuffer(0);
  return { data: fallbackBuf, width: 196, height: 61 };
};

/**
 * Desenha via HTML5 <canvas> (1240 x 1754 px, fundo transparente) o plano de fundo A4 oficial:
 * 1) Moldura fina dupla nas bordas em azul-petróleo (#065266)
 * 2) Grafismos diagonais a 45° nos cantos superior direito e inferior esquerdo (#065266, #9DBB28, #C7D86D) a 22%
 * 3) Marca d'água central com o monograma "M" da Manupackaging em #00637c com opacidade de 8% (0.08)
 */
const buildA4BackgroundWatermarkPng = async (): Promise<ArrayBuffer | null> => {
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, W, H);

  // 1) Moldura fina nas bordas em azul-petróleo (#065266)
  ctx.save();
  ctx.strokeStyle = 'rgba(6, 82, 102, 0.78)';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(46, 46, W - 92, H - 92);

  ctx.strokeStyle = 'rgba(82, 153, 176, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(54, 54, W - 108, H - 108);
  ctx.restore();

  // 2) Grafismos diagonais a 45° nos cantos superior direito e inferior esquerdo (opacidade 22%)
  const diagStripes: { offset: number; width: number; color: string }[] = [
    { offset: 88, width: 5, color: '#5299B0' },
    { offset: 136, width: 26, color: '#065266' },
    { offset: 178, width: 7, color: '#9DBB28' },
    { offset: 204, width: 4.5, color: '#C7D86D' },
    { offset: 226, width: 3.5, color: '#9DBB28' },
    { offset: 246, width: 2.5, color: '#C7D86D' },
  ];

  diagStripes.forEach((s) => {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = 'butt';

    // Canto Superior Direito (45°)
    ctx.beginPath();
    ctx.moveTo(W - s.offset, 0);
    ctx.lineTo(W, s.offset);
    ctx.stroke();

    // Canto Inferior Esquerdo (45°)
    ctx.beginPath();
    ctx.moveTo(0, H - s.offset);
    ctx.lineTo(s.offset, H);
    ctx.stroke();
    ctx.restore();
  });

  // 3) Marca d'água central — Monograma "M" da Manupackaging (3 hastes estilizadas, #00637c, opacidade 8%)
  const monoW = 520; // ~88mm proporcional em A4 150 DPI
  const monoScale = monoW / 240;
  const monoH = 180 * monoScale; // 390px
  const ox = (W - monoW) / 2;
  const oy = (H - monoH) / 2;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(monoScale, monoScale);
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = '#00637c';

  // Haste 1 (Esquerda - com aba superior esquerda)
  ctx.beginPath();
  ctx.moveTo(10, 15);
  ctx.lineTo(62, 15);
  ctx.bezierCurveTo(76, 15, 84, 23, 84, 37);
  ctx.lineTo(84, 165);
  ctx.lineTo(44, 165);
  ctx.lineTo(44, 58);
  ctx.bezierCurveTo(44, 51, 40, 48, 33, 48);
  ctx.lineTo(10, 48);
  ctx.closePath();
  ctx.fill();

  // Haste 2 (Central)
  ctx.beginPath();
  ctx.moveTo(94, 15);
  ctx.lineTo(136, 15);
  ctx.bezierCurveTo(150, 15, 158, 23, 158, 37);
  ctx.lineTo(158, 165);
  ctx.lineTo(118, 165);
  ctx.lineTo(118, 38);
  ctx.bezierCurveTo(118, 27, 110, 20, 94, 15);
  ctx.closePath();
  ctx.fill();

  // Haste 3 (Direita - com aba inferior direita)
  ctx.beginPath();
  ctx.moveTo(168, 15);
  ctx.lineTo(204, 15);
  ctx.bezierCurveTo(218, 15, 226, 23, 226, 37);
  ctx.lineTo(226, 128);
  ctx.bezierCurveTo(226, 135, 230, 138, 236, 138);
  ctx.lineTo(238, 138);
  ctx.lineTo(238, 165);
  ctx.lineTo(204, 165);
  ctx.bezierCurveTo(192, 165, 186, 158, 186, 146);
  ctx.lineTo(186, 38);
  ctx.bezierCurveTo(186, 27, 178, 20, 168, 15);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  return canvasToPngArrayBuffer(canvas);
};

const formatBRL = (val: number) =>
  val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const splitColumnTwips = (percentages: number[]): number[] => {
  const widths = percentages.map((p) => Math.floor((CONTENT_WIDTH_DXA * p) / 100));
  const used = widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += CONTENT_WIDTH_DXA - used;
  return widths;
};

export const downloadBonusTechnicalManualDocx = async (
  options: BonusManualDocxOptions = {}
): Promise<void> => {
  const effectiveWasteLimit = options.effectiveWasteLimit ?? 8.0;
  const opBase = options.baseBonusValues?.['Operador'] ?? 300;
  const auxBase = options.baseBonusValues?.['Auxiliar'] ?? options.baseBonusValues?.['default'] ?? 250;
  const wasteLimitStr = effectiveWasteLimit.toFixed(1).replace('.', ',');

  const logoSrc = getCompanyLogoSrc();
  const [headerLogo, a4WatermarkBuf] = await Promise.all([
    buildHeaderLogoPngBuffer(logoSrc),
    buildA4BackgroundWatermarkPng(),
  ]);

  // =========================================================
  // HELPERS DE CONSTRUÇÃO NATIVA WORD (.DOCX)
  // =========================================================
  const spacer = (afterTwips = 100) =>
    new Paragraph({
      spacing: { before: 0, after: afterTwips },
      children: [],
    });

  // Títulos de Capítulos: fundo sólido azul-petróleo #065266, texto branco em negrito, borda inferior espessa verde-lima #9DBB28
  const makeChapterBanner = (kicker: string, title: string, intro: string): (Table | Paragraph)[] => {
    const banner = new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: [CONTENT_WIDTH_DXA],
      layout: TableLayoutType.FIXED,
      borders: {
        top: { style: BorderStyle.SINGLE, size: 6, color: COL_PETROL },
        right: { style: BorderStyle.SINGLE, size: 6, color: COL_PETROL },
        bottom: { style: BorderStyle.SINGLE, size: 24, color: COL_LIME },
        left: { style: BorderStyle.SINGLE, size: 24, color: COL_LIME },
        insideHorizontal: NO_BORDER,
        insideVertical: NO_BORDER,
      },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
              shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 6, color: COL_PETROL },
                right: { style: BorderStyle.SINGLE, size: 6, color: COL_PETROL },
                bottom: { style: BorderStyle.SINGLE, size: 24, color: COL_LIME },
                left: { style: BorderStyle.SINGLE, size: 24, color: COL_LIME },
              },
              margins: { top: 130, bottom: 130, left: 190, right: 170 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 45 },
                  keepNext: true,
                  shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
                  children: [
                    new TextRun({
                      text: kicker.toUpperCase(),
                      font: FONT_MAIN,
                      size: 18, // 9pt
                      bold: true,
                      color: 'C7D86D',
                    }),
                  ],
                }),
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  keepNext: true,
                  shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
                  children: [
                    new TextRun({
                      text: title,
                      font: FONT_MAIN,
                      size: 27, // 13.5pt
                      bold: true,
                      color: COL_WHITE,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

    const introPara = new Paragraph({
      spacing: { before: 120, after: 140, line: 276 },
      children: [
        new TextRun({
          text: intro,
          font: FONT_MAIN,
          size: 20, // 10pt
          color: COL_MUTED,
        }),
      ],
    });

    return [banner, introPara];
  };

  const makeSubHeading = (title: string, badge?: string): Paragraph => {
    const children: TextRun[] = [
      new TextRun({
        text: title,
        font: FONT_MAIN,
        size: 22, // 11pt
        bold: true,
        color: COL_PETROL,
      }),
    ];
    if (badge) {
      children.push(
        new TextRun({
          text: `   [${badge}]`,
          font: FONT_MONO,
          size: 18,
          bold: true,
          color: COL_CYAN,
        })
      );
    }
    return new Paragraph({
      spacing: { before: 140, after: 80 },
      keepNext: true,
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 8, color: COL_LIME, space: 3 },
      },
      children,
    });
  };

  const makeBodyPara = (
    runs: (string | { text: string; bold?: boolean; mono?: boolean; color?: string })[],
    opts?: { after?: number; leftIndent?: number }
  ) =>
    new Paragraph({
      spacing: { before: 0, after: opts?.after ?? 90, line: 272 },
      indent: opts?.leftIndent ? { left: opts.leftIndent } : undefined,
      children: runs.map((r) =>
        typeof r === 'string'
          ? new TextRun({ text: r, font: FONT_MAIN, size: 19.5, color: COL_TEXT })
          : new TextRun({
              text: r.text,
              font: r.mono ? FONT_MONO : FONT_MAIN,
              size: r.mono ? 18.5 : 19.5,
              bold: r.bold,
              color: r.color ?? COL_TEXT,
            })
      ),
    });

  // Quadros de Fórmulas e Exemplos Práticos: tabela de 1 célula, borda esquerda espessa (#9DBB28 ou #065266), fundo #F4F8F9, cantSplit: true
  const makeCalloutBox = (
    title: string,
    lines: (string | { text: string; bold?: boolean; mono?: boolean; color?: string })[][],
    accentColor: string = COL_LIME
  ): Table => {
    const boxParagraphs: Paragraph[] = [
      new Paragraph({
        spacing: { before: 0, after: 70 },
        keepNext: true,
        shading: { fill: COL_SOFT_BG, type: ShadingType.CLEAR, color: 'auto' },
        children: [
          new TextRun({
            text: title,
            font: FONT_MAIN,
            size: 20, // 10pt
            bold: true,
            color: COL_PETROL,
          }),
        ],
      }),
      ...lines.map(
        (lineRuns, idx) =>
          new Paragraph({
            spacing: {
              before: 0,
              after: idx === lines.length - 1 ? 0 : 55,
              line: 264,
            },
            shading: { fill: COL_SOFT_BG, type: ShadingType.CLEAR, color: 'auto' },
            children: lineRuns.map((r) =>
              typeof r === 'string'
                ? new TextRun({ text: r, font: FONT_MAIN, size: 18.5, color: COL_TEXT })
                : new TextRun({
                    text: r.text,
                    font: r.mono ? FONT_MONO : FONT_MAIN,
                    size: r.mono ? 18 : 18.5,
                    bold: r.bold,
                    color: r.color ?? COL_TEXT,
                  })
            ),
          })
      ),
    ];

    const thinCyanBorder = { style: BorderStyle.SINGLE, size: 4, color: COL_CYAN };
    const thickLeftBorder = { style: BorderStyle.SINGLE, size: 28, color: accentColor };

    return new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: [CONTENT_WIDTH_DXA],
      layout: TableLayoutType.FIXED,
      borders: {
        top: thinCyanBorder,
        bottom: thinCyanBorder,
        right: thinCyanBorder,
        left: thickLeftBorder,
        insideHorizontal: NO_BORDER,
        insideVertical: NO_BORDER,
      },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
              shading: { fill: COL_SOFT_BG, type: ShadingType.CLEAR, color: 'auto' },
              borders: {
                top: thinCyanBorder,
                bottom: thinCyanBorder,
                right: thinCyanBorder,
                left: thickLeftBorder,
              },
              margins: { top: 115, bottom: 115, left: 170, right: 150 },
              children: boxParagraphs,
            }),
          ],
        }),
      ],
    });
  };

  interface StyledCellInput {
    text: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    bold?: boolean;
    mono?: boolean;
    color?: string;
  }

  // Tabelas: cabeçalho #065266 com texto branco negrito, bordas #5299B0, zebra striping F2F7F8 nas linhas pares
  const makeStyledTable = (
    headers: StyledCellInput[],
    rowsData: StyledCellInput[][],
    colWidthsPct: number[]
  ): Table => {
    const colTwips = splitColumnTwips(colWidthsPct);
    const cyanBorder = { style: BorderStyle.SINGLE, size: 6, color: COL_CYAN };

    const headerRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: headers.map(
        (h, i) =>
          new TableCell({
            width: { size: colTwips[i], type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
            borders: {
              top: cyanBorder,
              left: cyanBorder,
              right: cyanBorder,
              bottom: { style: BorderStyle.SINGLE, size: 16, color: COL_LIME },
            },
            margins: { top: 100, bottom: 100, left: 115, right: 115 },
            children: [
              new Paragraph({
                alignment: h.align ?? AlignmentType.LEFT,
                spacing: { before: 0, after: 0 },
                shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
                children: [
                  new TextRun({
                    text: h.text,
                    font: FONT_MAIN,
                    size: 18,
                    bold: true,
                    color: COL_WHITE,
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const bodyRows = rowsData.map((row, rIdx) => {
      // Linhas pares (2ª, 4ª, 6ª... -> rIdx 1, 3, 5...) recebem sombreamento suave F2F7F8
      const isEvenRow = rIdx % 2 === 1;
      const rowFill = isEvenRow ? COL_ALT_ROW : COL_WHITE;

      return new TableRow({
        cantSplit: true,
        children: row.map(
          (cell, cIdx) =>
            new TableCell({
              width: { size: colTwips[cIdx], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              shading: { fill: rowFill, type: ShadingType.CLEAR, color: 'auto' },
              borders: {
                top: cyanBorder,
                bottom: cyanBorder,
                left: cyanBorder,
                right: cyanBorder,
              },
              margins: { top: 85, bottom: 85, left: 115, right: 115 },
              children: [
                new Paragraph({
                  alignment: cell.align ?? AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  shading: { fill: rowFill, type: ShadingType.CLEAR, color: 'auto' },
                  children: [
                    new TextRun({
                      text: cell.text,
                      font: cell.mono ? FONT_MONO : FONT_MAIN,
                      size: cell.mono ? 17.5 : 18,
                      bold: cell.bold,
                      color: cell.color ?? COL_TEXT,
                    }),
                  ],
                }),
              ],
            })
        ),
      });
    });

    return new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: colTwips,
      layout: TableLayoutType.FIXED,
      borders: {
        top: cyanBorder,
        bottom: cyanBorder,
        left: cyanBorder,
        right: cyanBorder,
        insideHorizontal: cyanBorder,
        insideVertical: cyanBorder,
      },
      rows: [headerRow, ...bodyRows],
    });
  };

  const makeLimeDivider = () =>
    new Paragraph({
      spacing: { before: 140, after: 140 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: COL_LIME, space: 1 },
      },
      children: [],
    });

  // =========================================================
  // CABEÇALHO DO WORD (LOGO VIA CANVAS + TÍTULO + MARCA D'ÁGUA A4 FLUTUANTE)
  // =========================================================
  const headerTopBarWidths = splitColumnTwips([72, 28]);
  const headerMainWidths = splitColumnTwips([46, 54]);

  const headerChildren: (Paragraph | Table)[] = [
    // Barra institucional superior (#065266 + #9DBB28)
    new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: headerTopBarWidths,
      layout: TableLayoutType.FIXED,
      borders: {
        top: NO_BORDER,
        bottom: NO_BORDER,
        left: NO_BORDER,
        right: NO_BORDER,
        insideHorizontal: NO_BORDER,
        insideVertical: NO_BORDER,
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: headerTopBarWidths[0], type: WidthType.DXA },
              shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
              borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
              margins: { top: 24, bottom: 24, left: 0, right: 0 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  shading: { fill: COL_PETROL, type: ShadingType.CLEAR, color: 'auto' },
                  children: [],
                }),
              ],
            }),
            new TableCell({
              width: { size: headerTopBarWidths[1], type: WidthType.DXA },
              shading: { fill: COL_LIME, type: ShadingType.CLEAR, color: 'auto' },
              borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
              margins: { top: 24, bottom: 24, left: 0, right: 0 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  shading: { fill: COL_LIME, type: ShadingType.CLEAR, color: 'auto' },
                  children: [],
                }),
              ],
            }),
          ],
        }),
      ],
    }),

    // Tabela sem bordas com a Logo (Canvas PNG) à esquerda e Título + Subtítulo à direita + linha divisória #9DBB28
    new Table({
      width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
      columnWidths: headerMainWidths,
      layout: TableLayoutType.FIXED,
      borders: {
        top: NO_BORDER,
        left: NO_BORDER,
        right: NO_BORDER,
        insideHorizontal: NO_BORDER,
        insideVertical: NO_BORDER,
        bottom: { style: BorderStyle.SINGLE, size: 14, color: COL_LIME },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: headerMainWidths[0], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: {
                top: NO_BORDER,
                left: NO_BORDER,
                right: NO_BORDER,
                bottom: { style: BorderStyle.SINGLE, size: 14, color: COL_LIME },
              },
              margins: { top: 60, bottom: 70, left: 0, right: 60 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [
                    new ImageRun({
                      data: headerLogo.data,
                      type: 'png',
                      transformation: {
                        width: headerLogo.width,
                        height: headerLogo.height,
                      },
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: headerMainWidths[1], type: WidthType.DXA },
              verticalAlign: VerticalAlign.CENTER,
              borders: {
                top: NO_BORDER,
                left: NO_BORDER,
                right: NO_BORDER,
                bottom: { style: BorderStyle.SINGLE, size: 14, color: COL_LIME },
              },
              margins: { top: 60, bottom: 70, left: 60, right: 0 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 0, after: 30 },
                  children: [
                    new TextRun({
                      text: 'MANUAL TÉCNICO - BÔNUS DE PRODUÇÃO',
                      font: FONT_MAIN,
                      size: 19.5,
                      bold: true,
                      color: COL_PETROL,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: 'DOCUMENTO NORMATIVO · VIGÊNCIA: A PARTIR DE 01/11/2026',
                      font: FONT_MAIN,
                      size: 15.5,
                      bold: true,
                      color: COL_CYAN,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  ];

  // Ancoragem da Marca d'Água A4 (1240 x 1754 px via Canvas) atrás do documento em todas as páginas
  if (a4WatermarkBuf) {
    headerChildren.push(
      new Paragraph({
        spacing: { before: 0, after: 0, line: 20 },
        children: [
          new ImageRun({
            data: a4WatermarkBuf,
            type: 'png',
            transformation: { width: 794, height: 1123 },
            floating: {
              horizontalPosition: {
                relative: HorizontalPositionRelativeFrom.PAGE,
                align: HorizontalPositionAlign.CENTER,
              },
              verticalPosition: {
                relative: VerticalPositionRelativeFrom.PAGE,
                align: VerticalPositionAlign.CENTER,
              },
              wrap: { type: TextWrappingType.NONE },
              behindDocument: true,
              allowOverlap: true,
              lockAnchor: true,
            },
          }),
        ],
      })
    );
  }

  const docHeader = new Header({ children: headerChildren });

  // =========================================================
  // RODAPÉ NATIVO DO WORD (NUMERAÇÃO DINÂMICA PÁGINA X DE Y)
  // =========================================================
  const footerWidths = splitColumnTwips([75, 25]);
  const docFooter = new Footer({
    children: [
      new Table({
        width: { size: CONTENT_WIDTH_DXA, type: WidthType.DXA },
        columnWidths: footerWidths,
        layout: TableLayoutType.FIXED,
        borders: {
          top: { style: BorderStyle.SINGLE, size: 8, color: COL_LIME },
          bottom: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          insideHorizontal: NO_BORDER,
          insideVertical: NO_BORDER,
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: footerWidths[0], type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 8, color: COL_LIME },
                  bottom: NO_BORDER,
                  left: NO_BORDER,
                  right: NO_BORDER,
                },
                margins: { top: 70, bottom: 0, left: 0, right: 40 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: 'Manupackaging (Fitasa & Amazônia) - Documento Normativo Oficial',
                        font: FONT_MAIN,
                        size: 16,
                        bold: true,
                        color: COL_CYAN,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: footerWidths[1], type: WidthType.DXA },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 8, color: COL_LIME },
                  bottom: NO_BORDER,
                  left: NO_BORDER,
                  right: NO_BORDER,
                },
                margins: { top: 70, bottom: 0, left: 40, right: 0 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: { before: 0, after: 0 },
                    children: [
                      new TextRun({
                        text: 'Página ',
                        font: FONT_MAIN,
                        size: 16.5,
                        bold: true,
                        color: COL_PETROL,
                      }),
                      new TextRun({
                        children: [PageNumber.CURRENT],
                        font: FONT_MAIN,
                        size: 16.5,
                        bold: true,
                        color: COL_PETROL,
                      }),
                      new TextRun({
                        text: ' de ',
                        font: FONT_MAIN,
                        size: 16.5,
                        bold: true,
                        color: COL_PETROL,
                      }),
                      new TextRun({
                        children: [PageNumber.TOTAL_PAGES],
                        font: FONT_MAIN,
                        size: 16.5,
                        bold: true,
                        color: COL_PETROL,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // =========================================================
  // CONTEÚDO COMPLETO DOS 6 CAPÍTULOS (100% EDITÁVEL)
  // =========================================================
  const bodyChildren: (Paragraph | Table)[] = [
    // CAPÍTULO 01
    ...makeChapterBanner(
      'Capítulo 01 · Princípios, Valores Base e Matriz 100%',
      'Como funciona a Gestão do Bônus de Produção',
      'O Bônus de Produção premia mensalmente os colaboradores ativos vinculados aos setores fabris segundo uma matriz oficial de 8 critérios que somam exatamente 100% (vigência oficial: a partir de 01/11/2026 — Ciclo Novembro/2026 em diante), combinada com a meta proporcional de entrega. Todos os descontos respeitam o teto máximo de cada critério e o limite global de 100%, mantendo ciclos anteriores a novembro no modelo histórico anterior.'
    ),
    makeSubHeading('Valores Base Mensais por Cargo (100% da Meta)'),
    makeStyledTable(
      [
        { text: 'Grupo / Função no Sistema' },
        { text: 'Valor Base (100%)', align: AlignmentType.RIGHT },
        { text: 'Como é avaliado no ciclo' },
      ],
      [
        [
          { text: 'Operadores', bold: true, color: COL_PETROL },
          { text: formatBRL(opBase), align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_PETROL },
          { text: 'Apontamentos diretos no nome + meta proporcional + 8 critérios com teto' },
        ],
        [
          { text: 'Auxiliares', bold: true, color: COL_PETROL },
          { text: formatBRL(auxBase), align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_PETROL },
          { text: 'Vínculo automático pela Máquina e Turno do Quadro Geral de Pessoal + 8 critérios' },
        ],
      ],
      [24, 20, 56]
    ),
    spacer(110),
    makeSubHeading('Matriz Oficial dos 8 Critérios de Avaliação (Peso Total = 100%)'),
    makeStyledTable(
      [
        { text: 'Critério de Avaliação' },
        { text: 'Regra de Apuração e Travamento no Teto' },
        { text: 'Peso Máx.', align: AlignmentType.CENTER },
      ],
      [
        [
          { text: '1. RH', bold: true, color: COL_PETROL },
          { text: 'Atendimento aos processos administrativos, saídas e atrasos justificados.' },
          { text: '10%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
        [
          { text: '2. Refugo Eco A', bold: true, color: COL_PETROL },
          { text: `Isento até ${wasteLimitStr}%. Entre ${wasteLimitStr}% e 10,0%: 0,5% por décimo; em ≥ 10% trava no teto.` },
          { text: '10%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
        [
          { text: '3. Refugo Eco B', bold: true, color: COL_PETROL },
          { text: `Eco BP + Borra (Eco BM isento). Isento até ${wasteLimitStr}%; 8% a 10% proporcional; em ≥ 10% trava.` },
          { text: '10%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
        [
          { text: '4. Paradas de Máquina', bold: true, color: COL_PETROL },
          { text: 'Limpeza até 30 min = isenta; acima de 30 min desconta 0,5% por min excedente até o teto.' },
          { text: '20%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_AMBER },
        ],
        [
          { text: '5. Segurança', bold: true, color: COL_PETROL },
          { text: 'Infrações de segurança, fumar em área proibida e não uso de EPIs (1ª até o teto; grave = 100%).' },
          { text: '10%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
        [
          { text: '6. Qualidade', bold: true, color: COL_PETROL },
          { text: 'Não conformidades técnicas, reclamações internas, matéria-prima molhada e retrabalho.' },
          { text: '20%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_AMBER },
        ],
        [
          { text: '7. Erro Operacional', bold: true, color: COL_PETROL },
          { text: 'Devoluções externas, desperdício ou falhas na operação.' },
          { text: '10%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
        [
          { text: '8. Mau Preenchimento', bold: true, color: COL_PETROL },
          { text: 'Erros, omissões ou rasuras no apontamento diário de produção.' },
          { text: '10%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
        [
          { text: 'TOTAL DA MATRIZ DE DESCONTOS', bold: true, color: COL_PETROL },
          { text: 'Soma máxima dos 8 critérios avaliados (cada critério trava ao atingir seu teto)', bold: true, color: COL_PETROL },
          { text: '100%', align: AlignmentType.CENTER, bold: true, mono: true, color: COL_PETROL },
        ],
      ],
      [25, 61, 14]
    ),
    spacer(110),
    makeCalloutBox(
      'ATENÇÃO — REGRA ELIMINATÓRIA (-100% DO BÔNUS)',
      [
        [
          {
            text: 'Faltas, atestados, atrasos não justificados, uso de celular durante o horário de trabalho (falta grave: perda de 100% da meta/bônus + advertência), bem como faltas graves de segurança ou medidas disciplinares perdem 100% do bônus no ciclo (a Cesta Básica de R$ 236,00 permanece preservada).',
            bold: true,
            color: COL_ROSE,
          },
        ],
      ],
      COL_ROSE
    ),
    spacer(90),
    makeCalloutBox(
      'Fórmula de Fechamento do Bônus no Sistema',
      [
        [
          { text: '• Vigência Oficial (01/11/2026+): ', bold: true, color: COL_PETROL },
          'A matriz de 8 critérios (100%) e as regras atualizadas aplicam-se a partir de 01/11/2026 (Ciclo Novembro/2026 em diante). Ciclos anteriores a novembro preservam o cálculo histórico.',
        ],
        [
          { text: '• Teto por Critério: ', bold: true, color: COL_PETROL },
          'Quando um critério atinge seu peso máximo (ex.: Eco A bateu 10%, Eco B bateu 10% ou Paradas bateu 20%), novos descontos daquele critério travam no teto.',
        ],
        [
          { text: '• Meta Proporcional: ', bold: true, color: COL_PETROL },
          'Compara a produção realizada do mês contra a meta ajustada pelas paradas.',
        ],
        [
          { text: 'Fórmula de Fechamento: ', bold: true, color: COL_PETROL },
          { text: 'Desconto Total (%) = mín(100%, Soma dos 8 Critérios com Teto + % Meta Não Batida) [ou 100% se Eliminatório]', mono: true },
        ],
        [
          { text: 'Valor Final a Receber = Valor Base − (Valor Base × Desconto Total %)', bold: true, mono: true, color: COL_PETROL },
        ],
      ],
      COL_LIME
    ),
    makeLimeDivider(),

    // CAPÍTULO 02
    ...makeChapterBanner(
      'Capítulo 02 · Apuração Diária de Paradas e Metas',
      'Como é calculada a Meta Proporcional de cada Setor',
      'A empresa não cobra do operador o tempo em que a máquina ficou parada por manutenção, falta de energia ou processo. Por isso, todo dia a Meta Nominal é transformada em Meta Ajustada conforme as horas realmente disponíveis para produzir.'
    ),
    makeSubHeading('1. Extrusão Primária (Cast 1 e Cast 2 · Jornada de 12 horas)', 'Unidade: Kg'),
    makeCalloutBox(
      'Fórmula Oficial — Extrusão Primária (Cast 1 e Cast 2)',
      [
        [
          { text: 'Meta Ajustada = (kg/h do material × Horas Úteis) × (1 − Tolerância%)', bold: true, mono: true, color: COL_PETROL },
          '  (tolerância padrão de refugo: 8%).',
        ],
      ],
      COL_PETROL
    ),
    spacer(80),
    makeBodyPara(
      [
        { text: '• Paradas que abatem 100% da meta: ', bold: true },
        'Manutenção, queda de energia, aquecimento de água, outros — descontam integralmente os minutos das 12h.',
      ],
      { leftIndent: 220 }
    ),
    makeBodyPara(
      [
        { text: '• Regra especial da Limpeza (30 min · Critério Paradas até 20%): ', bold: true },
        'Cada parada individual de limpeza abate até 30 minutos da jornada. Se passar de 30 min, o tempo excedente não abate da meta e desconta ',
        { text: '0,5% por minuto excedente até travar no teto máximo de 20%', bold: true, color: COL_ROSE },
        ' (31m = -0,5%, 50m = -10%, ≥ 70m = -20%).',
      ],
      { leftIndent: 220, after: 100 }
    ),
    makeCalloutBox(
      'Exemplo prático — Cast 1 (1.000 kg/h, tolerância 8%)',
      [
        ['• Turno de 12h teve 60 min de manutenção + 25 min de limpeza (dentro dos 30 min).'],
        [
          '• Tempo abatido = ',
          { text: '60 + 25 = 85 min (1,42h)', mono: true },
          ' → Horas úteis = ',
          { text: '12 − 1,42 = 10,58h', mono: true },
          '.',
        ],
        [
          '• Teórico útil = ',
          { text: '1.000 × 10,58 = 10.583 kg', mono: true },
          ' → Meta Ajustada = ',
          { text: '10.583 × 0,92 = 9.736 kg', bold: true, mono: true, color: COL_PETROL },
          '.',
        ],
      ],
      COL_LIME
    ),
    makeSubHeading('2. Reciclagem (Erema 1 · Jornada de 12 horas)', 'Unidade: Kg'),
    makeCalloutBox(
      'Fórmula Oficial — Reciclagem (Erema 1)',
      [
        [
          { text: 'Meta Ajustada = Meta Base 12h × (1 − Total de Minutos Parados ÷ 720)', bold: true, mono: true, color: COL_PETROL },
        ],
      ],
      COL_PETROL
    ),
    spacer(80),
    makeBodyPara([
      'Na Erema, ',
      { text: 'todas as paradas', bold: true },
      ' (Manutenção + Processo + Outros) descontam 100% da jornada de 12h (720 min). A regra de limite de 30 minutos para limpeza ',
      { text: 'não se aplica', bold: true },
      ' à Erema.',
    ]),
    makeCalloutBox(
      'Exemplo prático — Erema (Meta Base 12h = 6.000 kg)',
      [
        ['• Turno teve 90 min totais parados (60 min manutenção + 30 min processo).'],
        [
          '• Abatimento = ',
          { text: '6.000 × (90 ÷ 720) = 750 kg', mono: true },
          ' → Meta Ajustada = ',
          { text: '5.250 kg', bold: true, mono: true, color: COL_PETROL },
          '.',
        ],
      ],
      COL_LIME
    ),
    makeSubHeading('3. Corte de Fita (Ghezzi, Lintech e Wultec · Jornada de 8,8 horas)', 'Unidade: m²'),
    makeCalloutBox(
      'Fórmula Oficial — Corte de Fita (Ghezzi, Lintech e Wultec)',
      [
        [
          { text: 'Meta Ajustada (m²) = Meta Base Nominal (m²) × (Horas Úteis ÷ 8,8h)', bold: true, mono: true, color: COL_PETROL },
        ],
      ],
      COL_PETROL
    ),
    spacer(80),
    makeBodyPara([
      'Todas as paradas registradas (Manutenção, Processo e Outros) descontam 100% do turno de 8,8h (528 min). Quando há múltiplos jumbos diferentes no mesmo turno, o sistema pondera a meta proporcional de cada jumbo automaticamente.',
    ]),
    makeCalloutBox(
      'Exemplo prático — Lintech (Meta Nominal = 40.000 m²)',
      [
        [
          '• Turno de 8,8h teve 52,8 min parados (',
          { text: '0,88h', mono: true },
          '). Horas úteis = ',
          { text: '7,92h', mono: true },
          ' (90% de disponibilidade).',
        ],
        [
          '• Meta Ajustada = ',
          { text: '40.000 × 0,90 = 36.000 m²', bold: true, mono: true, color: COL_PETROL },
          '.',
        ],
      ],
      COL_LIME
    ),
    makeLimeDivider(),

    // CAPÍTULO 03
    ...makeChapterBanner(
      'Capítulo 03 · Regra de Déficit de Produção',
      'Desconto Proporcional quando a Meta não é Batida',
      'Além do controle de perdas, o bônus está diretamente ligado ao volume entregue. Sempre que a produção do ciclo ficar abaixo da meta proporcional estabelecida para a máquina, aplica-se um desconto exatamente proporcional ao percentual que faltou.'
    ),
    makeCalloutBox(
      'Regras e Fórmula Passo a Passo',
      [
        [
          { text: '• Quando bate ou passa da meta: ', bold: true, color: COL_PETROL },
          'Se Produzido Total ≥ Meta Ajustada Total no ciclo, o desconto por meta é 0%.',
        ],
        [
          { text: '• Quando fica abaixo da meta: ', bold: true, color: COL_ROSE },
          'Calcula-se o déficit total (Meta − Produzido) e divide-se pela Meta Ajustada Total do ciclo.',
        ],
        [
          { text: '• Passo 1 (Saldo do Ciclo): ', bold: true },
          { text: 'Falta = Meta Total − Produzido Total', mono: true },
        ],
        [
          { text: '• Passo 2 (% de Desconto): ', bold: true },
          { text: '% Desc = (Falta ÷ Meta Total) × 100', mono: true },
        ],
        [
          { text: '• Passo 3 (Valor Abatido): ', bold: true },
          { text: 'Abatimento = Base × % Desc', mono: true },
        ],
      ],
      COL_PETROL
    ),
    makeSubHeading('Exemplos Práticos de Cálculo'),
    makeStyledTable(
      [
        { text: 'Cenário' },
        { text: 'Meta Ajustada', align: AlignmentType.RIGHT },
        { text: 'Produzido Real', align: AlignmentType.RIGHT },
        { text: 'O que Faltou', align: AlignmentType.RIGHT },
        { text: 'Desconto (%)', align: AlignmentType.RIGHT },
        { text: `Abate (${formatBRL(opBase)})`, align: AlignmentType.RIGHT },
      ],
      [
        [
          { text: 'Extrusão — Superou a meta', bold: true },
          { text: '200.000 kg', align: AlignmentType.RIGHT, mono: true },
          { text: '204.500 kg', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_PETROL },
          { text: '0 kg (+4,5 t)', align: AlignmentType.RIGHT, mono: true, color: COL_PETROL },
          { text: '0,0%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_PETROL },
          { text: 'R$ 0,00', align: AlignmentType.RIGHT, mono: true, color: COL_PETROL },
        ],
        [
          { text: 'Extrusão — Faltou 1,5 t (1.500 kg)', bold: true },
          { text: '150.000 kg', align: AlignmentType.RIGHT, mono: true },
          { text: '148.500 kg', align: AlignmentType.RIGHT, mono: true },
          { text: '1.500 kg', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: '1,0%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: '- R$ 3,00', align: AlignmentType.RIGHT, mono: true, color: COL_ROSE },
        ],
        [
          { text: 'Extrusão — Faltaram 12.000 kg', bold: true },
          { text: '120.000 kg', align: AlignmentType.RIGHT, mono: true },
          { text: '108.000 kg', align: AlignmentType.RIGHT, mono: true },
          { text: '12.000 kg', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: '10,0%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: '- R$ 30,00', align: AlignmentType.RIGHT, mono: true, color: COL_ROSE },
        ],
        [
          { text: 'Corte de Fita — Faltaram 30.000 m²', bold: true },
          { text: '600.000 m²', align: AlignmentType.RIGHT, mono: true },
          { text: '570.000 m²', align: AlignmentType.RIGHT, mono: true },
          { text: '30.000 m²', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: '5,0%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: '- R$ 15,00', align: AlignmentType.RIGHT, mono: true, color: COL_ROSE },
        ],
      ],
      [29, 15, 15, 15, 12, 14]
    ),
    spacer(80),
    makeBodyPara([
      {
        text: 'Nota: Caso um colaborador atue em setores com unidades mistas no mesmo mês (Kg e m²), o sistema calcula o percentual faltante de cada unidade e pondera pela quantidade de dias trabalhados em cada setor.',
        color: COL_CYAN,
      },
    ]),
    makeLimeDivider(),

    // CAPÍTULO 04
    ...makeChapterBanner(
      'Capítulo 04 · Critério Específico para Equipe de Apoio',
      'Como funciona o desconto para os Auxiliares',
      'O cálculo para os auxiliares usa como base exatamente o cadastro da Gestão de Pessoal / Quadro Geral de Pessoal, considerando a máquina e o turno em que cada auxiliar está alocado.'
    ),
    makeCalloutBox(
      '1. Vínculo pela máquina e turno da equipe (Quadro Geral de Pessoal)',
      [
        [
          'Primeiro o sistema verifica se existe algum lançamento diário com o nome da pessoa no campo de operador. Como nos apontamentos das máquinas normalmente só vai o nome do operador titular, quando o cargo é de ',
          { text: 'Auxiliar', bold: true },
          ' e não há lançamentos em seu nome, o sistema puxa automaticamente todos os lançamentos do mês feitos na ',
          { text: 'mesma máquina e no mesmo turno', bold: true },
          ' cadastrados para esse auxiliar no Quadro Geral de Pessoal.',
        ],
        [
          {
            text: '• Se o turno estiver em branco no cadastro do auxiliar, são considerados os turnos daquela máquina. Se a máquina estiver vazia ou marcada como "Geral"/"Todas", o vínculo automático não se aplica.',
            color: COL_MUTED,
          },
        ],
      ],
      COL_PETROL
    ),
    spacer(90),
    makeCalloutBox(
      '2. Apuração da meta da máquina no ciclo',
      [
        [
          'Para cada dia lançado nessa máquina e turno, calcula-se a meta proporcional ajustada (já descontando as paradas) e o total produzido (em Kg ou m²). Ao final do ciclo, somam-se todas as metas ajustadas e toda a produção realizada por aquela máquina/turno.',
        ],
      ],
      COL_PETROL
    ),
    spacer(90),
    makeCalloutBox(
      '3. Aplicação do desconto sobre o bônus base do auxiliar',
      [
        [
          '• Se a soma da produção da máquina/turno atingir ou passar da meta proporcional do ciclo, o desconto por meta para o auxiliar é ',
          { text: '0% (bônus mantido)', bold: true, color: COL_PETROL },
          '.',
        ],
        [
          '• Se não bater a meta, calcula-se o percentual que faltou (',
          { text: 'quantidade que faltou ÷ meta proporcional total', mono: true },
          ') e aplica-se esse mesmo percentual de desconto sobre o ',
          { text: `valor base do bônus do auxiliar (${formatBRL(auxBase)})`, bold: true },
          ', somando-se depois a eventuais ocorrências individuais, até o limite de 100%.',
        ],
      ],
      COL_PETROL
    ),
    spacer(90),
    makeCalloutBox(
      'Exemplo Completo — Auxiliar alocado na Cast 2 · Turno Noturno',
      [
        [
          `Cadastro: Auxiliar de Produção | Bônus Base: ${formatBRL(auxBase)} | Alocação: Cast 2 · Turno Noturno`,
        ],
        [
          'Resultado da Cast 2 (Noturno) no mês: Meta Ajustada = 180.000 kg | Produção Realizada = 162.000 kg | Déficit: ',
          { text: 'Faltaram 18.000 kg (10,0%)', bold: true, color: COL_ROSE },
        ],
        [{ text: '1) Percentual de Desconto = 18.000 ÷ 180.000 = 10,0%', mono: true }],
        [
          { text: `2) Desconto no Bônus do Auxiliar = ${formatBRL(auxBase)} × 10,0% = `, mono: true },
          { text: `- ${formatBRL(auxBase * 0.1)}`, bold: true, mono: true, color: COL_ROSE },
        ],
        [
          { text: `3) Bônus Líquido (sem outras ocorrências) = ${formatBRL(auxBase)} − ${formatBRL(auxBase * 0.1)} = `, mono: true },
          { text: formatBRL(auxBase * 0.9), bold: true, mono: true, color: COL_PETROL },
        ],
      ],
      COL_LIME
    ),
    makeLimeDivider(),

    // CAPÍTULO 05
    ...makeChapterBanner(
      'Capítulo 05 · Controle de Refugo (Eco A 10% e Eco B 10%)',
      'Isenção até 8%, Desconto de 8% a 10% e Trava no Teto',
      'Vigência oficial: a partir de 01/11/2026 (Ciclo Novembro/2026 em diante). Os refugos são avaliados em dois critérios independentes da matriz de 100%: Refugo Eco A (peso máximo 10%) e Refugo Eco B (peso máximo 10%, somando Eco BP marcado e Borra Total). O Eco BM de manutenção segue 100% isento.'
    ),
    makeSubHeading('Classificação dos Critérios de Refugo na Extrusão'),
    makeStyledTable(
      [
        { text: 'Critério / Refugo' },
        { text: 'Peso Máximo', align: AlignmentType.CENTER },
        { text: 'Regra Aplicada' },
      ],
      [
        [
          { text: 'Critério 2: Eco A (Apara / Reprocesso)', bold: true },
          { text: 'Teto 10%', align: AlignmentType.CENTER, bold: true, color: COL_AMBER },
          { text: `Isento até ${wasteLimitStr}%. De ${wasteLimitStr}% a 10,0% desconta proporcionalmente (0,5%/décimo); bateu ≥ 10,0% trava em 10%.` },
        ],
        [
          { text: 'Critério 3: Eco B (Eco BP + Borra Total)', bold: true },
          { text: 'Teto 10%', align: AlignmentType.CENTER, bold: true, color: COL_ROSE },
          { text: `Eco BP marcado + Borra Total. Mesma regra: isento até ${wasteLimitStr}%; proporcional até 10,0%; bateu ≥ 10,0% trava em 10%.` },
        ],
        [
          { text: 'Eco BM (Manutenção)', bold: true },
          { text: '100% Isento', align: AlignmentType.CENTER, bold: true, color: COL_PETROL },
          { text: 'Perda mecânica ou elétrica nunca desconta do bônus nem entra no índice do Eco B.' },
        ],
      ],
      [30, 16, 54]
    ),
    spacer(110),
    makeCalloutBox(
      `Regra Proporcional de ${wasteLimitStr}% a 10,0% e Trava no Teto de 10%`,
      [
        [
          { text: '• Índice no Critério (%) = ', bold: true },
          { text: 'Perdas do Critério ÷ (Produção Líquida + Perdas do Critério) × 100', mono: true },
        ],
        [
          { text: `• Se Índice ≤ ${wasteLimitStr}%: `, bold: true, color: COL_PETROL },
          'Desconto é 0% (R$ 0,00) — totalmente isento dentro da meta.',
        ],
        [
          { text: `• Se Índice entre ${wasteLimitStr}% e 10,0%: `, bold: true, color: COL_AMBER },
          `Cada 0,10% (1 décimo) acima de ${wasteLimitStr}% desconta 0,50% do bônus (R$ 1,50/décimo em ${formatBRL(opBase)} ou R$ 1,25/décimo em ${formatBRL(auxBase)}).`,
        ],
        [
          { text: '• Se Índice ≥ 10,0%: ', bold: true, color: COL_ROSE },
          `Bateu 10,0% no critério, TRAVA no teto máximo de 10% (- R$ 30,00 em ${formatBRL(opBase)} / - R$ 25,00 em ${formatBRL(auxBase)}).`,
        ],
        [{ text: 'Exemplos Passo a Passo — Eco A e Eco B:', bold: true, color: COL_PETROL }],
        [
          {
            text: `• Faixa 8,60%: Excesso = 8,60% − ${wasteLimitStr}% = 0,60% (6 décimos) → 6 × 0,50% = -3,0% (- R$ 9,00 em ${formatBRL(opBase)})`,
            mono: true,
          },
        ],
        [
          {
            text: `• Acima do Teto (12,00%): Embora ultrapasse 10,0%, o desconto para no teto de -10,0% (- R$ 30,00 em ${formatBRL(opBase)})`,
            bold: true,
            mono: true,
            color: COL_ROSE,
          },
        ],
      ],
      COL_LIME
    ),
    makeLimeDivider(),

    // CAPÍTULO 06
    ...makeChapterBanner(
      'Capítulo 06 · Critérios, Ocorrências e Exemplo Ponta a Ponta',
      'Tabela Oficial de Abatimentos e Simulação Completa',
      'Vigência oficial: a partir de 01/11/2026 (Ciclo Novembro/2026 em diante). Cada ocorrência é classificada dentro do seu critério da matriz de 100% (respeitando o teto de cada categoria), enquanto infrações eliminatórias zeram 100% do bônus no ciclo.'
    ),
    makeSubHeading('Abatimentos por Critério e Tipo de Ocorrência'),
    makeStyledTable(
      [
        { text: 'Tipo de Ocorrência' },
        { text: 'Desconto Padrão', align: AlignmentType.RIGHT },
        { text: 'Critério na Matriz / Regra' },
      ],
      [
        [
          { text: 'Atestado / Falta / Atraso Não Justificado', bold: true },
          { text: '-100%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: 'Eliminatório (Regra Geral): zera integralmente o bônus do mês' },
        ],
        [
          { text: 'Uso de Celular no Horário de Trabalho (Falta Grave)', bold: true, color: COL_ROSE },
          { text: '-100% + Advertência', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: 'Eliminatório (Falta Grave): perda de 100% da meta/bônus + advertência formal', bold: true },
        ],
        [
          { text: 'Medida Disciplinar / Adv. / Falta Grave / Fraude', bold: true },
          { text: '-100%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: 'Eliminatório (Regra Geral): perda integral imediata do bônus' },
        ],
        [
          { text: 'Limpeza Acima de 30 min (Extrusão Cast)', bold: true },
          { text: '-0,5%/min (máx -20%)', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_AMBER },
          { text: 'Paradas de Máquina (Teto 20%): 31m=-0,5%, 50m=-10%, ≥70m=-20%' },
        ],
        [
          { text: 'Limpeza Obrigatória Não Realizada', bold: true },
          { text: '-20%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_AMBER },
          { text: 'Paradas de Máquina (Teto 20%) + -50% de pontuação no ranking' },
        ],
        [
          { text: 'Reclamação Interna / Matéria-Prima Molhada', bold: true },
          { text: '-20%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_ROSE },
          { text: 'Qualidade (Teto 20%): não conformidade técnica ou retrabalho' },
        ],
        [
          { text: 'Devolução Externa / Falha na Operação', bold: true },
          { text: '-10%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_AMBER },
          { text: 'Erro Operacional (Teto 10%): desperdício ou falhas operacionais' },
        ],
        [
          { text: 'Não Uso de EPIs / Fumar em Área Proibida (1ª vez)', bold: true },
          { text: '-10%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_AMBER },
          { text: 'Segurança (Teto 10%): falta grave ou reincidência zera 100%' },
        ],
        [
          { text: 'Mau Preenchimento de Apontamento', bold: true },
          { text: '-10%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_MUTED },
          { text: 'Mau Preenchimento (Teto 10%): erros, omissões ou rasuras' },
        ],
        [
          { text: 'Saída Antecipada / Pendência de Ponto (RH)', bold: true },
          { text: '-10%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_MUTED },
          { text: 'RH (Teto 10%): ocorrências administrativas travam até 10%' },
        ],
        [
          { text: 'Atraso Justificado', bold: true },
          { text: '-5%', align: AlignmentType.RIGHT, bold: true, mono: true, color: COL_MUTED },
          { text: 'RH (Teto 10%): ocorrência administrativa com justificativa aceita' },
        ],
      ],
      [38, 19, 43]
    ),
    spacer(110),
    makeCalloutBox(
      `Exemplo Completo de Ponta a Ponta — Operador (Base ${formatBRL(opBase)})`,
      [
        [{ text: `Base Estipulada: ${formatBRL(opBase)} (+ R$ 236,00 Cesta Básica intocável)`, bold: true, mono: true, color: COL_PETROL }],
        [
          {
            text: '1) Meta Proporcional do Ciclo: Meta Ajustada = 200.000 kg | Produzido = 190.000 kg (Faltaram 10.000 kg) → ',
            mono: true,
          },
          { text: 'Desconto = 5,0% (- R$ 15,00)', bold: true, mono: true, color: COL_ROSE },
        ],
        [
          {
            text: '2) Critério Refugo Eco A (Teto 10%): 8,40% → Excesso = 0,40% = 4 décimos × 0,50% → ',
            mono: true,
          },
          { text: 'Desconto = 2,0% (- R$ 6,00)', bold: true, mono: true, color: COL_ROSE },
        ],
        [
          { text: '3) Critério RH (Teto 10%): 1 saída comunicada → ', mono: true },
          { text: 'Desconto = 10,0% (- R$ 30,00)', bold: true, mono: true, color: COL_ROSE },
        ],
        [
          { text: 'Desconto Total Acumulado: 5,0% + 2,0% + 10,0% = ', bold: true, mono: true },
          { text: '17,0% (- R$ 51,00)', bold: true, mono: true, color: COL_ROSE },
        ],
        [
          {
            text: `Valor Final a Receber = ${formatBRL(opBase)} − R$ 51,00 = ${formatBRL(opBase - 51)} (Total no VR: ${formatBRL(opBase - 51 + 236)})`,
            bold: true,
            mono: true,
            color: COL_PETROL,
          },
        ],
      ],
      COL_LIME
    ),
    spacer(90),
    makeBodyPara([
      { text: 'Onde auditar no sistema: ', bold: true, color: COL_PETROL },
      'Na aba Extrato de Colaboradores, clique no botão Extrato ou PDF de qualquer colaborador para conferir dia a dia todas as contas descritas neste manual.',
    ]),
  ];

  const doc = new Document({
    title: 'Manual Técnico de Gestão de Bônus de Produção — Manupackaging',
    subject: 'Documento Normativo Oficial (Fitasa & Amazônia)',
    creator: 'Manupackaging — Sistema de Gestão e Controle de Produção',
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 210mm
              height: 16838, // A4 297mm
            },
            margin: {
              top: 1620,
              bottom: 1160,
              left: 907,
              right: 907,
              header: 480,
              footer: 480,
            },
          },
        },
        headers: {
          default: docHeader,
        },
        footers: {
          default: docFooter,
        },
        children: bodyChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Manual_Tecnico_Gestao_Bonus_Producao.docx';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
