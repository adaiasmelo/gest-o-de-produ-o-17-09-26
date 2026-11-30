import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  DollarSign,
  Target,
  Users,
  Scale,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Printer,
  Download,
  ChevronRight,
  Info,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface BonusTechnicalManualModalProps {
  isOpen: boolean;
  onClose: () => void;
  effectiveWasteLimit?: number;
  baseBonusValues?: Record<string, number>;
}

type ManualSectionId =
  | 'bases'
  | 'metas_setores'
  | 'meta_proporcional'
  | 'auxiliares'
  | 'perdas_decimos'
  | 'ocorrencias_fechamento';

const SECTIONS: { id: ManualSectionId; number: string; title: string; subtitle: string; icon: React.ReactNode }[] = [
  {
    id: 'bases',
    number: '01',
    title: 'Bases de Bônus e Regra Geral',
    subtitle: 'Valores por cargo e limites do ciclo',
    icon: <DollarSign className="w-4 h-4" />,
  },
  {
    id: 'metas_setores',
    number: '02',
    title: 'Metas Diárias por Setor',
    subtitle: 'Extrusão, Reciclagem (Erema) e Fita',
    icon: <Target className="w-4 h-4" />,
  },
  {
    id: 'meta_proporcional',
    number: '03',
    title: 'Desconto Proporcional por Meta',
    subtitle: 'Cálculo quando falta produção no ciclo',
    icon: <Calculator className="w-4 h-4" />,
  },
  {
    id: 'auxiliares',
    number: '04',
    title: 'Regra para os Auxiliares',
    subtitle: 'Vínculo por Quadro de Pessoal, Máquina e Turno',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'perdas_decimos',
    number: '05',
    title: 'Perdas, Isenções e Décimos',
    subtitle: 'Eco A, Eco BP, Eco BM e desconto linear',
    icon: <Scale className="w-4 h-4" />,
  },
  {
    id: 'ocorrencias_fechamento',
    number: '06',
    title: 'Ocorrências e Fechamento Final',
    subtitle: 'Tabela de abatimentos e exemplo ponta a ponta',
    icon: <AlertTriangle className="w-4 h-4" />,
  },
];

const DEFAULT_COMPANY_LOGO =
  'https://static.wixstatic.com/media/765089_472b535780514937a09c07be49495392~mv2.png';

const getCompanyLogoSrc = (): string => {
  try {
    const stored = localStorage.getItem('manupackaging_system_logo');
    if (stored && stored.trim()) return stored.trim();
  } catch {}
  return DEFAULT_COMPANY_LOGO;
};

/**
 * Camada de Fundo Oficial Manupackaging (Fitasa & Amazônia) — z-index: 0
 * 1) Moldura Técnica Perimetral Dupla (#065266 / #5299B0) com espaçamento de 8mm no A4
 * 2) Faixas e linhas diagonais paralelas a 45° nos cantos superior direito e inferior esquerdo (#065266, #9DBB28, #C7D86D)
 * 3) Marca d'água central com o monograma oficial "M" estilizado da Manupackaging (opacity: 0.045 em #065266)
 */
const ManupackagingNormativeBackdrop: React.FC<{ isPrint?: boolean }> = ({ isPrint = false }) => {
  const cornerSize = isPrint ? 'w-[60mm] h-[60mm]' : 'w-44 h-44 sm:w-52 sm:h-52';
  const exactColorStyle: React.CSSProperties = {
    WebkitPrintColorAdjust: 'exact',
    printColorAdjust: 'exact',
  };

  return (
    <>
      {/* 1) Moldura Técnica Perimetral Dupla (8mm da borda no A4) */}
      <div
        aria-hidden="true"
        className="manual-a4-frame pointer-events-none"
        style={{
          position: 'absolute',
          inset: isPrint ? '8mm' : '12px',
          border: '1px solid rgba(6, 82, 102, 0.78)',
          zIndex: 0,
          ...exactColorStyle,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: isPrint ? '1.4mm' : '4px',
            border: '1px solid rgba(82, 153, 176, 0.45)',
          }}
        />
      </div>

      {/* 2A) Grafismo Diagonal 45° — Canto Superior Direito */}
      <svg
        viewBox="0 0 220 220"
        aria-hidden="true"
        className={`manual-a4-watermark-svg ${cornerSize}`}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          zIndex: 0,
          pointerEvents: 'none',
          ...exactColorStyle,
        }}
      >
        {/* Micro-detalhe técnico ciano próximo ao vértice */}
        <line x1="168" y1="0" x2="220" y2="52" stroke="#5299B0" strokeWidth="3.5" strokeOpacity="0.22" />
        {/* Faixa principal larga em Azul-Petróleo Institucional (#065266) */}
        <line x1="138" y1="0" x2="220" y2="82" stroke="#065266" strokeWidth="16" strokeOpacity="0.20" />
        {/* 4 linhas paralelas finas em Verde-Lima (#9DBB28) e Verde-Oliva Claro (#C7D86D) */}
        <line x1="112" y1="0" x2="220" y2="108" stroke="#9DBB28" strokeWidth="4.5" strokeOpacity="0.24" />
        <line x1="96" y1="0" x2="220" y2="124" stroke="#C7D86D" strokeWidth="2.8" strokeOpacity="0.25" />
        <line x1="82" y1="0" x2="220" y2="138" stroke="#9DBB28" strokeWidth="2.0" strokeOpacity="0.21" />
        <line x1="69" y1="0" x2="220" y2="151" stroke="#C7D86D" strokeWidth="1.5" strokeOpacity="0.23" />
      </svg>

      {/* 2B) Grafismo Diagonal 45° — Canto Inferior Esquerdo */}
      <svg
        viewBox="0 0 220 220"
        aria-hidden="true"
        className={`manual-a4-watermark-svg ${cornerSize}`}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          zIndex: 0,
          pointerEvents: 'none',
          ...exactColorStyle,
        }}
      >
        {/* Micro-detalhe técnico ciano próximo ao vértice */}
        <line x1="0" y1="168" x2="52" y2="220" stroke="#5299B0" strokeWidth="3.5" strokeOpacity="0.22" />
        {/* Faixa principal larga em Azul-Petróleo Institucional (#065266) */}
        <line x1="0" y1="138" x2="82" y2="220" stroke="#065266" strokeWidth="16" strokeOpacity="0.20" />
        {/* 4 linhas paralelas finas em Verde-Lima (#9DBB28) e Verde-Oliva Claro (#C7D86D) */}
        <line x1="0" y1="112" x2="108" y2="220" stroke="#9DBB28" strokeWidth="4.5" strokeOpacity="0.24" />
        <line x1="0" y1="96" x2="124" y2="220" stroke="#C7D86D" strokeWidth="2.8" strokeOpacity="0.25" />
        <line x1="0" y1="82" x2="138" y2="220" stroke="#9DBB28" strokeWidth="2.0" strokeOpacity="0.21" />
        <line x1="0" y1="69" x2="151" y2="220" stroke="#C7D86D" strokeWidth="1.5" strokeOpacity="0.23" />
      </svg>

      {/* 3) Marca d'Água Central — Monograma Oficial "M" Manupackaging (3 hastes, sem fundo/borda, opacity: 0.08) */}
      <svg
        viewBox="0 0 240 180"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="manual-a4-watermark-svg"
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '320px',
          height: 'auto',
          zIndex: 0,
          opacity: 0.08,
          pointerEvents: 'none',
          ...exactColorStyle,
        }}
      >
        {/* Haste 1 (Esquerda - com aba superior esquerda) */}
        <path
          d="M 10 15 L 62 15 C 76 15 84 23 84 37 L 84 165 L 44 165 L 44 58 C 44 51 40 48 33 48 L 10 48 Z"
          fill="#00637c"
        />
        {/* Haste 2 (Central) */}
        <path
          d="M 94 15 L 136 15 C 150 15 158 23 158 37 L 158 165 L 118 165 L 118 38 C 118 27 110 20 94 15 Z"
          fill="#00637c"
        />
        {/* Haste 3 (Direita - com aba inferior direita) */}
        <path
          d="M 168 15 L 204 15 C 218 15 226 23 226 37 L 226 128 C 226 135 230 138 236 138 L 238 138 L 238 165 L 204 165 C 192 165 186 158 186 146 L 186 38 C 186 27 178 20 168 15 Z"
          fill="#00637c"
        />
      </svg>
    </>
  );
};

export const BonusTechnicalManualModal: React.FC<BonusTechnicalManualModalProps> = ({
  isOpen,
  onClose,
  effectiveWasteLimit = 8.0,
  baseBonusValues,
}) => {
  const [activeSection, setActiveSection] = useState<ManualSectionId>('bases');

  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('bonus-manual-print-active');
    return () => {
      document.body.classList.remove('bonus-manual-print-active');
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const opBase = baseBonusValues?.['Operador'] ?? 300;
  const auxBase = baseBonusValues?.['Auxiliar'] ?? baseBonusValues?.['default'] ?? 250;
  const wasteLimitStr = effectiveWasteLimit.toFixed(1).replace('.', ',');
  const companyLogoUrl = getCompanyLogoSrc();

  const formatBRL = (val: number) =>
    val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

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

  const handleDownloadManualPDF = async () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const pageH = 297;
    const marginX = 16;
    const contentW = pageW - marginX * 2; // 178mm estritos dentro da moldura de 8mm + 1.4mm

    const sanitizePdf = (txt: string): string =>
      String(txt || '')
        .replace(/\u2212/g, '-')
        .replace(/\u2013/g, '-')
        .replace(/≥/g, '>=')
        .replace(/≤/g, '<=')
        .replace(/→/g, '->')
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'");

    const logoSrc = getCompanyLogoSrc();
    const loadedLogo = await preloadImageAsDataUrl(logoSrc);

    // Paleta Oficial Manupackaging (Fitasa & Amazônia)
    const COL_PETROL: [number, number, number] = [6, 82, 102]; // #065266
    const COL_LIME: [number, number, number] = [157, 187, 40]; // #9DBB28
    const COL_OLIVE: [number, number, number] = [199, 216, 109]; // #C7D86D
    const COL_CYAN: [number, number, number] = [82, 153, 176]; // #5299B0

    // Desenha todas as camadas de fundo (moldura dupla 8mm, faixas 45° dos cantos e marca d'água central) ANTES do conteúdo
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

      // 1) Marca d'Água Central — Monograma Oficial "M" Manupackaging (3 hastes, opacity: 0.08 em #00637c, sem fundo/borda)
      const cx = pageW / 2; // 105mm
      const cy = pageH / 2; // 148.5mm
      const monoW = 85; // ~320px em escala A4
      const scale = monoW / 240;
      const monoH = 180 * scale; // 63.75mm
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

        // Haste 1 (Esquerda - com aba superior esquerda)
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

        // Haste 2 (Central)
        doc.moveTo(px(94), py(15));
        doc.lineTo(px(136), py(15));
        doc.curveTo(px(150), py(15), px(158), py(23), px(158), py(37));
        doc.lineTo(px(158), py(165));
        doc.lineTo(px(118), py(165));
        doc.lineTo(px(118), py(38));
        doc.curveTo(px(118), py(27), px(110), py(20), px(94), py(15));
        doc.close();
        doc.fill();

        // Haste 3 (Direita - com aba inferior direita)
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

      // 2) Grafismos Diagonais nos Cantos (45° paralelos — Canto Superior Direito e Canto Inferior Esquerdo)
      const diagStripes: {
        offsetMm: number;
        widthMm: number;
        color: [number, number, number];
        softFallback: [number, number, number];
        opacity: number;
      }[] = [
        { offsetMm: 14, widthMm: 1.0, color: COL_CYAN, softFallback: [216, 232, 237], opacity: 0.22 },
        { offsetMm: 22, widthMm: 4.4, color: COL_PETROL, softFallback: [204, 219, 224], opacity: 0.20 },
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
        // Canto Superior Direito (45°)
        doc.line(pageW - s.offsetMm, 0, pageW, s.offsetMm);
        // Canto Inferior Esquerdo (45°)
        doc.line(0, pageH - s.offsetMm, s.offsetMm, pageH);
      });

      // 3) Moldura Técnica Perimetral Dupla (8mm da borda A4)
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
      doc.setFontSize(7.8);
      doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
      doc.text(sanitizePdf('FITASA & AMAZÔNIA · DOCUMENTO NORMATIVO OFICIAL'), marginX, 27.8);

      // Lado direito: Título do Manual + Logo da Empresa
      const logoSize = 12.5;
      const logoX = pageW - marginX - logoSize;
      const logoY = 17;
      const rightTextX = logoX - 4;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
      doc.text(sanitizePdf('MANUAL TÉCNICO — BÔNUS DE PRODUÇÃO'), rightTextX, 22.8, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
      doc.text(sanitizePdf('NORMAS, METAS E BASES OFICIAIS DE CÁLCULO'), rightTextX, 27.6, { align: 'right' });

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

    // Inicializa fundo normativo na Página 1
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
      fontSize = 8.6,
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
      y += 2.6;
    };

    const addChapterHeader = (kicker: string, title: string, intro?: string) => {
      ensureSpace(58);
      y += 1.5;

      // Filete lateral Verde-Lima Corporativo (#9DBB28)
      doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
      doc.rect(marginX, y - 3.6, 1.5, 15.5, 'F');

      // Kicker em Azul-Ciano Técnico (#5299B0)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.8);
      doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
      doc.text(sanitizePdf(kicker), marginX + 4.2, y);
      y += 6.8;

      // Título principal em Azul-Petróleo Institucional (#065266)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14.5);
      doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
      const titleLines: string[] = doc.splitTextToSize(sanitizePdf(title), contentW - 4.2);
      titleLines.forEach((tl) => {
        doc.text(tl, marginX + 4.2, y);
        y += 6.5;
      });
      y += 3.5;

      if (intro) {
        addParagraph(intro, 8.8, [60, 74, 92]);
      }
      y += 3;
    };

    const addSubHeading = (title: string, rightTag?: string) => {
      ensureSpace(26);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
      const titleMaxW = rightTag ? contentW - 30 : contentW;
      const tLines: string[] = doc.splitTextToSize(sanitizePdf(title), titleMaxW);
      if (rightTag) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
        doc.text(sanitizePdf(rightTag), pageW - marginX, y, { align: 'right' });
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
      tLines.forEach((tl) => {
        doc.text(tl, marginX, y);
        y += 5.4;
      });
      y += 0.8;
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
      doc.setFontSize(8.6);
      const titleLines: string[] = doc.splitTextToSize(sanitizePdf(title), innerW);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      const wrappedRows: string[][] = linesText.map((lt) =>
        doc.splitTextToSize(sanitizePdf(lt), innerW)
      );
      const totalWrappedLines = wrappedRows.reduce((s, r) => s + r.length, 0);
      const titleBlockH = titleLines.length * 4.5;
      const bodyLineH = 4.35;
      const boxH = 5.5 + titleBlockH + 1.8 + totalWrappedLines * bodyLineH + 3.5;

      ensureSpace(boxH + 4);

      doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.roundedRect(marginX, y, contentW, boxH, 1.8, 1.8, 'FD');

      // Filete esquerdo em Verde-Lima Corporativo (#9DBB28)
      doc.setFillColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
      doc.rect(marginX, y + 1.2, 1.4, boxH - 2.4, 'F');

      let cy = y + 5.8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.6);
      doc.setTextColor(titleColor[0], titleColor[1], titleColor[2]);
      titleLines.forEach((tl) => {
        doc.text(tl, marginX + boxPadX, cy);
        cy += 4.5;
      });
      cy += 1.2;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(51, 65, 85);
      wrappedRows.forEach((rowLines) => {
        rowLines.forEach((rl) => {
          doc.text(rl, marginX + boxPadX, cy);
          cy += bodyLineH;
        });
      });

      y += boxH + 4.2;
    };

    const drawDivider = () => {
      ensureSpace(12);
      y += 2;
      doc.setDrawColor(COL_LIME[0], COL_LIME[1], COL_LIME[2]);
      doc.setLineWidth(0.6);
      doc.line(marginX, y, marginX + 26, y);
      doc.setDrawColor(214, 226, 231);
      doc.setLineWidth(0.3);
      doc.line(marginX + 26, y, pageW - marginX, y);
      y += 8;
    };

    const commonTableMargin = { top: 40, bottom: 22, left: marginX, right: marginX };

    // =========================================================
    // CAPÍTULO 01 — BASES DE BÔNUS E REGRA GERAL
    // =========================================================
    addChapterHeader(
      'Capítulo 01 · Princípios e Valores Base',
      'Como funciona a Gestão do Bônus de Produção',
      'O Bônus de Produção premia mensalmente os colaboradores ativos vinculados aos setores fabris conforme assiduidade, cumprimento das metas proporcionais da máquina e controle de perdas (refugo). Todos os descontos são transparentes, calculados automaticamente com base nos apontamentos reais e limitados a 100% (o saldo nunca fica negativo).'
    );

    addSubHeading('Valores Base Mensais por Cargo (100% da Meta)');
    autoTable(doc, {
      startY: y,
      head: [['Grupo / Função no Sistema', 'Valor Base (100%)', 'Como é avaliado no ciclo']],
      body: [
        ['Operadores', formatBRL(opBase), 'Apontamentos diretos no nome + meta proporcional + perdas + ocorrências'],
        ['Auxiliares', formatBRL(auxBase), 'Vínculo automático pela Máquina e Turno do Quadro Geral de Pessoal + ocorrências'],
      ],
      theme: 'grid',
      headStyles: { fillColor: COL_PETROL, textColor: [255, 255, 255], fontSize: 8.2, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [247, 250, 251] },
      styles: { fontSize: 8.1, cellPadding: 2.8, lineColor: [214, 226, 231], lineWidth: 0.2 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 42 },
        1: { halign: 'right', fontStyle: 'bold', cellWidth: 32 },
      },
      margin: commonTableMargin,
      willDrawPage: () => ensureNormativeBackground(),
    });
    // @ts-ignore
    y = (doc as any).lastAutoTable.finalY + 5;

    addCalloutBox('Os 3 Pilares e Fórmula de Fechamento do Bônus', [
      '1. Meta Proporcional (Volume): Compara a produção realizada do mês contra a meta ajustada pelas paradas. Se atingir 100% ou mais, não há desconto de meta.',
      `2. Índice de Perdas (Refugo): Limite de isenção de ${wasteLimitStr}% na perda média do ciclo. Acima disso, desconta-se R$ 5,00 por cada 0,10% excedente.`,
      '3. Ocorrências e Disciplina: Faltas, atestados, saídas antecipadas, atrasos e limpezas acima de 30 min (Cast) aplicam descontos percentuais específicos.',
      'Fórmula de Fechamento: Desconto Total (%) = mín(100%, % Meta Não Batida + % Perdas Excedentes + % Ocorrências)',
      'Valor Final a Receber = Valor Base - (Valor Base × Desconto Total %)',
    ]);

    drawDivider();

    // =========================================================
    // CAPÍTULO 02 — METAS DIÁRIAS POR SETOR
    // =========================================================
    addChapterHeader(
      'Capítulo 02 · Apuração Diária de Paradas e Metas',
      'Como é calculada a Meta Proporcional de cada Setor',
      'A empresa não cobra do operador o tempo em que a máquina ficou parada por manutenção, falta de energia ou processo. Por isso, todo dia a Meta Nominal é transformada em Meta Ajustada conforme as horas realmente disponíveis para produzir.'
    );

    addSubHeading('1. Extrusão Primária (Cast 1 e Cast 2 · Jornada de 12 horas)', 'Unidade: Kg');
    addParagraph('Fórmula: Meta Ajustada = (kg/h do material × Horas Úteis) × (1 - Tolerância%) (tolerância padrão de refugo: 8%).');
    addParagraph(
      '• Paradas que abatem 100% da meta: Manutenção, queda de energia, aquecimento de água, outros — descontam integralmente os minutos das 12h.',
      8.2,
      [51, 65, 85],
      3
    );
    addParagraph(
      '• Regra especial da Limpeza (30 min): Cada parada individual de limpeza (matriz, verificação dos rolos, troca das facas e limpeza do setor) abate até 30 minutos da jornada. Se uma única limpeza passar de 30 min, o tempo excedente não abate da meta e gera ocorrência automática de -20% no bônus.',
      8.2,
      [51, 65, 85],
      3
    );
    addCalloutBox('Exemplo prático — Cast 1 (1.000 kg/h, tolerância 8%)', [
      '• Turno de 12h teve 60 min de manutenção + 25 min de limpeza (dentro dos 30 min).',
      '• Tempo abatido = 60 + 25 = 85 min (1,42h) -> Horas úteis = 12 - 1,42 = 10,58h.',
      '• Teórico útil = 1.000 × 10,58 = 10.583 kg -> Meta Ajustada = 10.583 × 0,92 = 9.736 kg.',
    ]);

    addSubHeading('2. Reciclagem (Erema 1 · Jornada de 12 horas)', 'Unidade: Kg');
    addParagraph('Fórmula: Meta Ajustada = Meta Base 12h × (1 - Total de Minutos Parados ÷ 720)');
    addParagraph('Na Erema, todas as paradas (Manutenção + Processo + Outros) descontam 100% da jornada de 12h (720 min). A regra de limite de 30 minutos para limpeza não se aplica à Erema.');
    addCalloutBox('Exemplo prático — Erema (Meta Base 12h = 6.000 kg)', [
      '• Turno teve 90 min totais parados (60 min manutenção + 30 min processo).',
      '• Abatimento = 6.000 × (90 ÷ 720) = 750 kg -> Meta Ajustada = 5.250 kg.',
    ]);

    addSubHeading('3. Corte de Fita (Ghezzi, Lintech e Wultec · Jornada de 8,8 horas)', 'Unidade: m²');
    addParagraph('Fórmula: Meta Ajustada (m²) = Meta Base Nominal (m²) × (Horas Úteis ÷ 8,8h)');
    addParagraph('Todas as paradas registradas (Manutenção, Processo e Outros) descontam 100% do turno de 8,8h (528 min). Quando há múltiplos jumbos diferentes no mesmo turno, o sistema pondera a meta proporcional de cada jumbo automaticamente.');
    addCalloutBox('Exemplo prático — Lintech (Meta Nominal = 40.000 m²)', [
      '• Turno de 8,8h teve 52,8 min parados (0,88h). Horas úteis = 7,92h (90% de disponibilidade).',
      '• Meta Ajustada = 40.000 × 0,90 = 36.000 m².',
    ]);

    drawDivider();

    // =========================================================
    // CAPÍTULO 03 — DESCONTO PROPORCIONAL POR META
    // =========================================================
    addChapterHeader(
      'Capítulo 03 · Regra de Déficit de Produção',
      'Desconto Proporcional quando a Meta não é Batida',
      'Além do controle de perdas, o bônus está diretamente ligado ao volume entregue. Sempre que a produção do ciclo ficar abaixo da meta proporcional estabelecida para a máquina, aplica-se um desconto exatamente proporcional ao percentual que faltou.'
    );

    addCalloutBox('Regras e Fórmula Passo a Passo', [
      '• Quando bate ou passa da meta: Se Produzido Total >= Meta Ajustada Total no ciclo, o desconto por meta é 0%.',
      '• Quando fica abaixo da meta: Calcula-se o déficit total (Meta - Produzido) e divide-se pela Meta Ajustada Total do ciclo.',
      '• Passo 1 (Saldo do Ciclo): Falta = Meta Total - Produzido Total',
      '• Passo 2 (% de Desconto): % Desc = (Falta ÷ Meta Total) × 100',
      '• Passo 3 (Valor Abatido): Abatimento = Base × % Desc',
    ]);

    addSubHeading('Exemplos Práticos de Cálculo');
    autoTable(doc, {
      startY: y,
      head: [['Cenário', 'Meta Ajustada', 'Produzido Real', 'O que Faltou', 'Desconto (%)', `Abate (${formatBRL(opBase)})`]],
      body: [
        ['Extrusão — Superou a meta', '200.000 kg', '204.500 kg', '0 kg (+4,5 t)', '0,0%', 'R$ 0,00'],
        ['Extrusão — Faltou 1,5 t (1.500 kg)', '150.000 kg', '148.500 kg', '1.500 kg', '1,0%', '- R$ 3,00'],
        ['Extrusão — Faltaram 12.000 kg', '120.000 kg', '108.000 kg', '12.000 kg', '10,0%', '- R$ 30,00'],
        ['Corte de Fita — Faltaram 30.000 m²', '600.000 m²', '570.000 m²', '30.000 m²', '5,0%', '- R$ 15,00'],
      ],
      theme: 'grid',
      headStyles: { fillColor: COL_PETROL, textColor: [255, 255, 255], fontSize: 7.5, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [247, 250, 251] },
      styles: { fontSize: 7.5, cellPadding: 2.4, lineColor: [214, 226, 231], lineWidth: 0.2 },
      columnStyles: {
        0: { cellWidth: 50 },
        1: { halign: 'right', cellWidth: 25 },
        2: { halign: 'right', cellWidth: 25 },
        3: { halign: 'right', cellWidth: 28 },
        4: { halign: 'right', fontStyle: 'bold', cellWidth: 22 },
        5: { halign: 'right', fontStyle: 'bold', cellWidth: 28 },
      },
      margin: commonTableMargin,
      willDrawPage: () => ensureNormativeBackground(),
    });
    // @ts-ignore
    y = (doc as any).lastAutoTable.finalY + 3.5;
    addParagraph('Nota: Caso um colaborador atue em setores com unidades mistas no mesmo mês (Kg e m²), o sistema calcula o percentual faltante de cada unidade e pondera pela quantidade de dias trabalhados em cada setor.', 7.9, [100, 116, 139]);

    drawDivider();

    // =========================================================
    // CAPÍTULO 04 — REGRA PARA OS AUXILIARES
    // =========================================================
    addChapterHeader(
      'Capítulo 04 · Critério Específico para Equipe de Apoio',
      'Como funciona o desconto para os Auxiliares',
      'O cálculo para os auxiliares usa como base exatamente o cadastro da Gestão de Pessoal / Quadro Geral de Pessoal, considerando a máquina e o turno em que cada auxiliar está alocado.'
    );

    addCalloutBox('1. Vínculo pela máquina e turno da equipe (Quadro Geral de Pessoal)', [
      'Primeiro o sistema verifica se existe algum lançamento diário com o nome da pessoa no campo de operador. Como nos apontamentos das máquinas normalmente só vai o nome do operador titular, quando o cargo é de Auxiliar e não há lançamentos em seu nome, o sistema puxa automaticamente todos os lançamentos do mês feitos na mesma máquina e no mesmo turno cadastrados para esse auxiliar no Quadro Geral de Pessoal.',
      '• Se o turno estiver em branco no cadastro do auxiliar, são considerados os turnos daquela máquina. Se a máquina estiver vazia ou marcada como "Geral"/"Todas", o vínculo automático não se aplica.',
    ]);

    addCalloutBox('2. Apuração da meta da máquina no ciclo', [
      'Para cada dia lançado nessa máquina e turno, calcula-se a meta proporcional ajustada (já descontando as paradas) e o total produzido (em Kg ou m²). Ao final do ciclo, somam-se todas as metas ajustadas e toda a produção realizada por aquela máquina/turno.',
    ]);

    addCalloutBox('3. Aplicação do desconto sobre o bônus base do auxiliar', [
      '• Se a soma da produção da máquina/turno atingir ou passar da meta proporcional do ciclo, o desconto por meta para o auxiliar é 0% (bônus mantido).',
      `• Se não bater a meta, calcula-se o percentual que faltou (quantidade que faltou ÷ meta proporcional total) e aplica-se esse mesmo percentual de desconto sobre o valor base do bônus do auxiliar (${formatBRL(auxBase)}), somando-se depois a eventuais ocorrências individuais, até o limite de 100%.`,
    ]);

    addCalloutBox('Exemplo Completo — Auxiliar alocado na Cast 2 · Turno Noturno', [
      `Cadastro: Auxiliar de Produção | Bônus Base: ${formatBRL(auxBase)} | Alocação: Cast 2 · Turno Noturno`,
      'Resultado da Cast 2 (Noturno) no mês: Meta Ajustada = 180.000 kg | Produção Realizada = 162.000 kg | Déficit: Faltaram 18.000 kg (10,0%)',
      '1) Percentual de Desconto = 18.000 ÷ 180.000 = 10,0%',
      `2) Desconto no Bônus do Auxiliar = ${formatBRL(auxBase)} × 10,0% = - ${formatBRL(auxBase * 0.1)}`,
      `3) Bônus Líquido (sem outras ocorrências) = ${formatBRL(auxBase)} - ${formatBRL(auxBase * 0.1)} = ${formatBRL(auxBase * 0.9)}`,
    ]);

    drawDivider();

    // =========================================================
    // CAPÍTULO 05 — PERDAS, ISENÇÕES E DÉCIMOS
    // =========================================================
    addChapterHeader(
      'Capítulo 05 · Controle de Refugo e Regra dos Décimos',
      'O que conta como Perda e como funciona o Desconto Linear',
      'O índice de perdas mede quanto de material foi descartado em relação ao volume total processado no mês. A empresa separa rigorosamente o que é perda de processo/operação daquilo que é perda de manutenção ou tolerância normal.'
    );

    addSubHeading('Classificação das Perdas na Extrusão');
    autoTable(doc, {
      startY: y,
      head: [['Tipo de Material / Refugo', 'Entra na conta do Operador?', 'Regra Aplicada']],
      body: [
        ['Eco A (Apara / Reprocesso)', 'Parcialmente (acima de 8%)', 'Até 8,0% da produção do turno é 100% isento. Só entra o peso que ultrapassar 8,0%.'],
        ['Eco BM (Manutenção)', 'NÃO (100% Isento)', 'Perda de manutenção nunca desconta do bônus nem entra no índice do operador.'],
        ['Eco BP (Produção)', 'Sim (quando marcado)', 'Contabilizado apenas quando marcado para desconto de bônus no apontamento.'],
        ['Borra Total', 'Sim (100%)', 'Todo o peso lançado em Borra Total entra na soma de perda do turno.'],
      ],
      theme: 'grid',
      headStyles: { fillColor: COL_PETROL, textColor: [255, 255, 255], fontSize: 7.9, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [247, 250, 251] },
      styles: { fontSize: 7.8, cellPadding: 2.5, lineColor: [214, 226, 231], lineWidth: 0.2 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 44 },
        1: { fontStyle: 'bold', cellWidth: 42 },
      },
      margin: commonTableMargin,
      willDrawPage: () => ensureNormativeBackground(),
    });
    // @ts-ignore
    y = (doc as any).lastAutoTable.finalY + 5;

    addCalloutBox(`Regra Linear por Décimo Excedente (Limite Oficial: ${wasteLimitStr}%) — Exemplo 8,60%`, [
      '• Índice de Perda Média (%) = Perdas Avaliadas ÷ (Produção Líquida + Perdas Avaliadas) × 100',
      `• Se Índice <= ${wasteLimitStr}%: Desconto é 0% (R$ 0,00) — totalmente isento dentro da meta.`,
      `• Se Índice > ${wasteLimitStr}%: Para cada 0,10% (1 décimo) que ultrapassar ${wasteLimitStr}%, desconta-se R$ 5,00 (referência de bônus de ${formatBRL(opBase)}).`,
      'Exemplo Passo a Passo — Índice de Perda de 8,60% no mês:',
      '1) Produção Líquida: 150.000 kg | Perdas Avaliadas (Borra + EcoBP + Exc. EcoA): 14.115 kg',
      '2) Índice de Perda = 14.115 ÷ (150.000 + 14.115) = 8,60%',
      `3) Excesso sobre ${wasteLimitStr}% = 8,60% - ${wasteLimitStr}% = 0,60% (6 décimos excedentes)`,
      `4) Desconto Linear = 6 × R$ 5,00 = - R$ 30,00 (10,0% sobre ${formatBRL(opBase)})`,
    ]);

    drawDivider();

    // =========================================================
    // CAPÍTULO 06 — OCORRÊNCIAS E EXEMPLO PONTA A PONTA
    // =========================================================
    addChapterHeader(
      'Capítulo 06 · Ocorrências e Exemplo Ponta a Ponta',
      'Tabela de Ocorrências e Simulação Completa de Fechamento',
      'Além do resultado produtivo e das perdas, registros disciplinares, atestados e paradas de limpeza excessiva (Cast > 30 min) impactam o fechamento individual do colaborador no ciclo.'
    );

    addSubHeading('Abatimentos por Tipo de Ocorrência');
    autoTable(doc, {
      startY: y,
      head: [['Tipo de Ocorrência', 'Desconto Padrão', 'Observação / Origem']],
      body: [
        ['Atestado Médico / Falta Injustificada / Falta Justificada', '-100%', 'Zera integralmente o bônus do mês de referência'],
        ['Informação Falsa / Fraude de Apontamento', '-100%', 'Perda integral imediata do bônus no ciclo'],
        ['Saída sem Avisar o Gestor', '-35%', 'Saída antecipada sem comunicação formal'],
        ['Limpeza Acima de 30 min (Extrusão Cast)', '-20%', 'Gerado automaticamente quando parada de limpeza > 30 min'],
        ['Limpeza Obrigatória Não Realizada', '-20%', 'Também aplica -50% de pontuação no ranking operacional'],
        ['Atraso Injustificado', '-20%', 'Lançamento manual no módulo de ocorrências'],
        ['Partida Demorada (> 45 min)', '-15%', 'Quando registrada ocorrência de partida demorada'],
        ['Saída Mais Cedo (Comunicada)', '-10%', 'Quando comunicada previamente ao gestor direto'],
        ['Atraso Justificado', '-5%', 'Atraso com justificativa aceita'],
      ],
      theme: 'grid',
      headStyles: { fillColor: COL_PETROL, textColor: [255, 255, 255], fontSize: 7.9, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [247, 250, 251] },
      styles: { fontSize: 7.8, cellPadding: 2.3, lineColor: [214, 226, 231], lineWidth: 0.2 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 76 },
        1: { halign: 'right', fontStyle: 'bold', cellWidth: 24 },
      },
      margin: commonTableMargin,
      willDrawPage: () => ensureNormativeBackground(),
    });
    // @ts-ignore
    y = (doc as any).lastAutoTable.finalY + 5;

    addCalloutBox(`Exemplo Completo de Ponta a Ponta — Operador (Base ${formatBRL(opBase)})`, [
      `Base Estipulada: ${formatBRL(opBase)}`,
      '1) Meta Proporcional do Ciclo: Meta Ajustada = 200.000 kg | Produzido = 190.000 kg (Faltaram 10.000 kg) -> Desconto = 10.000 ÷ 200.000 = 5,0% (- R$ 15,00)',
      '2) Perda Média do Mês: 8,40% -> Excesso = 0,40% = 4 décimos × R$ 5,00 = R$ 20,00 -> Desconto = 6,7% (- R$ 20,00)',
      '3) Ocorrência no Mês: 1 saída mais cedo comunicada -> Desconto = 10,0% (- R$ 30,00)',
      'Desconto Total Acumulado: 5,0% + 6,7% + 10,0% = 21,7% (- R$ 65,00)',
      `Valor Final a Receber = ${formatBRL(opBase)} - R$ 65,00 = ${formatBRL(opBase - 65)}`,
    ]);

    addParagraph('Onde auditar no sistema: Na aba Extrato de Colaboradores, clique no botão Extrato ou PDF de qualquer colaborador para conferir dia a dia todas as contas descritas neste manual.', 8, [71, 85, 105]);

    // Cabeçalho e Rodapé Normativo Manupackaging (Fitasa & Amazônia) em todas as páginas
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      drawNormativeHeader();
      doc.setDrawColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
      doc.setLineWidth(0.3);
      doc.line(marginX, 281.5, pageW - marginX, 281.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(COL_CYAN[0], COL_CYAN[1], COL_CYAN[2]);
      doc.text(
        sanitizePdf('Manupackaging (Fitasa & Amazônia) · Documento Normativo Oficial — Gestão de Bônus'),
        marginX,
        285.8
      );
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(COL_PETROL[0], COL_PETROL[1], COL_PETROL[2]);
      doc.text(`Página ${p} de ${totalPages}`, pageW - marginX, 285.8, { align: 'right' });
    }

    doc.save('Manual_Tecnico_Gestao_Bonus_Producao.pdf');
  };

  // =========================================================
  // RENDERIZADORES COMPARTILHADOS (TELA + IMPRESSÃO A4)
  // =========================================================
  const renderChapterContent = (sectionId: ManualSectionId, compactForPrint = false) => {
    const sectionGap = compactForPrint ? 'space-y-3' : 'space-y-6 max-w-4xl';
    const kickerCls = compactForPrint
      ? 'text-[11px] font-bold text-[#5299B0] mb-1'
      : 'text-sm font-bold text-[#5299B0] mb-1.5';
    const h3Cls = compactForPrint
      ? 'text-lg font-bold text-[#065266] tracking-tight'
      : 'text-2xl font-bold text-[#065266] tracking-tight';
    const introCls = compactForPrint
      ? 'text-[11px] text-slate-600 mt-1.5 leading-relaxed'
      : 'text-sm text-slate-600 mt-3.5 leading-relaxed';
    const cardPad = compactForPrint ? 'p-3 space-y-1.5' : 'p-5 space-y-3';
    const cellPad = compactForPrint ? 'py-1.5 px-3' : 'py-2.5 px-4';

    switch (sectionId) {
      case 'bases':
        return (
          <section className={sectionGap}>
            <div className="border-l-4 border-[#9DBB28] pl-3.5">
              <p className={kickerCls}>Capítulo 01 · Princípios e Valores Base</p>
              <h3 className={h3Cls}>Como funciona a Gestão do Bônus de Produção</h3>
              <p className={introCls}>
                O Bônus de Produção premia mensalmente os colaboradores ativos vinculados aos setores fabris conforme{' '}
                <strong>assiduidade</strong>, <strong>cumprimento das metas proporcionais da máquina</strong> e{' '}
                <strong>controle de perdas (refugo)</strong>. Todos os descontos são transparentes, calculados
                automaticamente com base nos apontamentos reais e limitados a 100% (o saldo nunca fica negativo).
              </p>
            </div>

            <div className="border border-[#5299B0]/35 rounded-xl overflow-hidden bg-white/95">
              <div className="px-4 py-2.5 bg-[#065266] text-white border-b-2 border-[#9DBB28]">
                <h4 className="text-xs sm:text-sm font-bold">
                  Valores Base Mensais por Cargo (100% da Meta)
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#065266]/5 border-b border-[#5299B0]/25 text-xs text-[#065266]">
                    <tr>
                      <th className={`${cellPad} font-bold`}>Grupo / Função no Sistema</th>
                      <th className={`${cellPad} font-bold text-right`}>Valor Base (100%)</th>
                      <th className={`${cellPad} font-bold`}>Como é avaliado no ciclo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr>
                      <td className={`${cellPad} font-semibold text-slate-900`}>Operadores</td>
                      <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-[#065266]`}>
                        {formatBRL(opBase)}
                      </td>
                      <td className={`${cellPad} text-xs text-slate-600`}>
                        Apontamentos diretos no nome + meta proporcional + perdas + ocorrências
                      </td>
                    </tr>
                    <tr className="bg-[#065266]/[0.03]">
                      <td className={`${cellPad} font-semibold text-slate-900`}>Auxiliares</td>
                      <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-[#065266]`}>
                        {formatBRL(auxBase)}
                      </td>
                      <td className={`${cellPad} text-xs text-slate-600`}>
                        Vínculo automático pela Máquina e Turno do Quadro Geral de Pessoal + ocorrências
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div className="p-3.5 rounded-xl border border-[#5299B0]/30 bg-[#065266]/[0.03] space-y-1">
                <div className="text-xs font-bold text-[#065266]">1. Meta Proporcional (Volume)</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Compara a produção realizada do mês contra a meta ajustada pelas paradas. Se atingir 100% ou mais, não há desconto de meta.
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-[#5299B0]/30 bg-[#065266]/[0.03] space-y-1">
                <div className="text-xs font-bold text-[#065266]">2. Índice de Perdas (Refugo)</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Limite de isenção de <strong>{wasteLimitStr}%</strong> na perda média do ciclo. Acima disso, desconta-se R$ 5,00 por cada 0,10% excedente.
                </p>
              </div>
              <div className="p-3.5 rounded-xl border border-[#5299B0]/30 bg-[#065266]/[0.03] space-y-1">
                <div className="text-xs font-bold text-[#065266]">3. Ocorrências e Disciplina</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Faltas, atestados, saídas antecipadas, atrasos e limpezas acima de 30 min (Cast) aplicam descontos percentuais específicos.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-[#5299B0]/35 border-l-4 border-l-[#9DBB28] bg-[#065266]/[0.03] text-xs text-slate-700 leading-relaxed">
              <strong className="text-[#065266]">Fórmula de Fechamento do Bônus:</strong>{' '}
              <span className="font-mono bg-white border border-[#5299B0]/30 px-2 py-0.5 rounded text-slate-900">
                Desconto Total (%) = mín(100%, % Meta Não Batida + % Perdas Excedentes + % Ocorrências)
              </span>
              <div className="mt-2 font-mono text-[#065266] font-semibold">
                Valor Final a Receber = Valor Base − (Valor Base × Desconto Total %)
              </div>
            </div>
          </section>
        );

      case 'metas_setores':
        return (
          <section className={sectionGap}>
            <div className="border-l-4 border-[#9DBB28] pl-3.5">
              <p className={kickerCls}>Capítulo 02 · Apuração Diária de Paradas e Metas</p>
              <h3 className={h3Cls}>Como é calculada a Meta Proporcional de cada Setor</h3>
              <p className={introCls}>
                A empresa não cobra do operador o tempo em que a máquina ficou parada por manutenção, falta de energia ou processo.
                Por isso, todo dia a <strong>Meta Nominal</strong> é transformada em <strong>Meta Ajustada</strong> conforme as horas realmente disponíveis para produzir.
              </p>
            </div>

            <div className={`border border-[#5299B0]/35 rounded-xl bg-white/95 ${cardPad}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm sm:text-base font-bold text-[#065266]">
                  1. Extrusão Primária (Cast 1 e Cast 2 · Jornada de 12 horas)
                </h4>
                <span className="text-[11px] font-mono font-bold text-[#065266] bg-[#C7D86D]/45 border border-[#9DBB28]/60 px-2 py-0.5 rounded">
                  Unidade: Kg
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>Fórmula:</strong>{' '}
                <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                  Meta Ajustada = (kg/h do material × Horas Úteis) × (1 − Tolerância%)
                </span>{' '}
                (tolerância padrão de refugo: 8%).
              </p>
              <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
                <li>
                  <strong>Paradas que abatem 100% da meta:</strong> Manutenção, queda de energia, aquecimento de água, outros — descontam integralmente os minutos das 12h.
                </li>
                <li>
                  <strong>Regra especial da Limpeza (30 min):</strong> Cada parada individual de limpeza (matriz, verificação dos rolos, troca das facas e limpeza do setor) abate <strong>até 30 minutos</strong> da jornada. Se uma única limpeza passar de 30 min, o tempo excedente <strong>não abate da meta</strong> e gera ocorrência automática de <strong>-20% no bônus</strong>.
                </li>
              </ul>
              <div className="p-3 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/30 border-l-4 border-l-[#9DBB28] text-xs text-slate-700 space-y-0.5">
                <div className="font-bold text-[#065266]">Exemplo prático — Cast 1 (1.000 kg/h, tolerância 8%):</div>
                <div>• Turno de 12h teve <strong>60 min</strong> de manutenção + <strong>25 min</strong> de limpeza (dentro dos 30 min).</div>
                <div>• Tempo abatido = <span className="font-mono tabular-nums">60 + 25 = 85 min (1,42h)</span> → Horas úteis = <span className="font-mono tabular-nums">12 − 1,42 = 10,58h</span>.</div>
                <div>• Teórico útil = <span className="font-mono tabular-nums">1.000 × 10,58 = 10.583 kg</span> → Meta Ajustada = <span className="font-mono tabular-nums font-bold text-[#065266]">10.583 × 0,92 = 9.736 kg</span>.</div>
              </div>
            </div>

            <div className={`border border-[#5299B0]/35 rounded-xl bg-white/95 ${cardPad}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm sm:text-base font-bold text-[#065266]">
                  2. Reciclagem (Erema 1 · Jornada de 12 horas)
                </h4>
                <span className="text-[11px] font-mono font-bold text-[#065266] bg-[#C7D86D]/45 border border-[#9DBB28]/60 px-2 py-0.5 rounded">
                  Unidade: Kg
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>Fórmula:</strong>{' '}
                <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                  Meta Ajustada = Meta Base 12h × (1 − Total de Minutos Parados ÷ 720)
                </span>
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                Na Erema, <strong>todas as paradas</strong> (Manutenção + Processo + Outros) descontam 100% da jornada de 12h (720 min). A regra de limite de 30 minutos para limpeza <strong>não se aplica</strong> à Erema.
              </p>
              <div className="p-3 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/30 border-l-4 border-l-[#9DBB28] text-xs text-slate-700 space-y-0.5">
                <div className="font-bold text-[#065266]">Exemplo prático — Erema (Meta Base 12h = 6.000 kg):</div>
                <div>• Turno teve <strong>90 min</strong> totais parados (60 min manutenção + 30 min processo).</div>
                <div>• Abatimento = <span className="font-mono tabular-nums">6.000 × (90 ÷ 720) = 750 kg</span> → Meta Ajustada = <span className="font-mono tabular-nums font-bold text-[#065266]">5.250 kg</span>.</div>
              </div>
            </div>

            <div className={`border border-[#5299B0]/35 rounded-xl bg-white/95 ${cardPad}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm sm:text-base font-bold text-[#065266]">
                  3. Corte de Fita (Ghezzi, Lintech e Wultec · Jornada de 8,8 horas)
                </h4>
                <span className="text-[11px] font-mono font-bold text-[#065266] bg-[#C7D86D]/45 border border-[#9DBB28]/60 px-2 py-0.5 rounded">
                  Unidade: m²
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                <strong>Fórmula:</strong>{' '}
                <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                  Meta Ajustada (m²) = Meta Base Nominal (m²) × (Horas Úteis ÷ 8,8h)
                </span>
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">
                Todas as paradas registradas (Manutenção, Processo e Outros) descontam 100% do turno de 8,8h (528 min). Quando há múltiplos jumbos diferentes no mesmo turno, o sistema pondera a meta proporcional de cada jumbo automaticamente.
              </p>
              <div className="p-3 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/30 border-l-4 border-l-[#9DBB28] text-xs text-slate-700 space-y-0.5">
                <div className="font-bold text-[#065266]">Exemplo prático — Lintech (Meta Nominal = 40.000 m²):</div>
                <div>• Turno de 8,8h teve <strong>52,8 min</strong> parados (<span className="font-mono tabular-nums">0,88h</span>). Horas úteis = <span className="font-mono tabular-nums">7,92h</span> (90% de disponibilidade).</div>
                <div>• Meta Ajustada = <span className="font-mono tabular-nums font-bold text-[#065266]">40.000 × 0,90 = 36.000 m²</span>.</div>
              </div>
            </div>
          </section>
        );

      case 'meta_proporcional':
        return (
          <section className={sectionGap}>
            <div className="border-l-4 border-[#9DBB28] pl-3.5">
              <p className={kickerCls}>Capítulo 03 · Regra de Déficit de Produção</p>
              <h3 className={h3Cls}>Desconto Proporcional quando a Meta não é Batida</h3>
              <p className={introCls}>
                Além do controle de perdas, o bônus está diretamente ligado ao volume entregue. Sempre que a produção do ciclo ficar abaixo da meta proporcional estabelecida para a máquina, aplica-se um desconto <strong>exatamente proporcional ao percentual que faltou</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl border border-[#9DBB28]/55 bg-[#C7D86D]/20 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#065266]">
                  <CheckCircle2 className="w-4 h-4 text-[#065266] shrink-0" />
                  <span>Quando bate ou passa da meta</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Se <strong>Produzido Total ≥ Meta Ajustada Total</strong> no ciclo, o desconto por meta é <strong>0%</strong>. Todo o bônus referente à entrega de volume fica 100% preservado.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/75 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-rose-900">
                  <Calculator className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>Quando fica abaixo da meta</span>
                </div>
                <p className="text-xs text-rose-900/85 leading-relaxed">
                  Calcula-se o déficit total (<span className="font-mono">Meta − Produzido</span>) e divide-se pela Meta Ajustada Total do ciclo. O percentual faltante é descontado do bônus.
                </p>
              </div>
            </div>

            <div className={`border border-[#5299B0]/35 rounded-xl bg-white/95 ${cardPad}`}>
              <h4 className="text-sm font-bold text-[#065266]">Fórmula Passo a Passo</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/25">
                  <div className="text-[#5299B0] font-semibold">Passo 1 · Saldo do Ciclo</div>
                  <div className="font-mono font-bold text-[#065266] mt-1">Falta = Meta Total − Produzido Total</div>
                </div>
                <div className="p-3 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/25">
                  <div className="text-[#5299B0] font-semibold">Passo 2 · % de Desconto</div>
                  <div className="font-mono font-bold text-[#065266] mt-1">% Desc = (Falta ÷ Meta Total) × 100</div>
                </div>
                <div className="p-3 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/25">
                  <div className="text-[#5299B0] font-semibold">Passo 3 · Valor Abatido (R$)</div>
                  <div className="font-mono font-bold text-[#065266] mt-1">Abatimento = Base × % Desc</div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-[#065266]">Exemplos Práticos de Cálculo</h4>
              <div className="border border-[#5299B0]/35 rounded-xl overflow-hidden bg-white/95">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#065266] text-white border-b-2 border-[#9DBB28]">
                    <tr>
                      <th className={`${cellPad} font-semibold`}>Cenário</th>
                      <th className={`${cellPad} font-semibold text-right`}>Meta Ajustada Ciclo</th>
                      <th className={`${cellPad} font-semibold text-right`}>Produzido Real</th>
                      <th className={`${cellPad} font-semibold text-right`}>O que Faltou</th>
                      <th className={`${cellPad} font-semibold text-right`}>Desconto (%)</th>
                      <th className={`${cellPad} font-semibold text-right`}>Abate (Base {formatBRL(opBase)})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-mono tabular-nums">
                    <tr>
                      <td className={`${cellPad} font-sans font-semibold text-slate-900`}>Extrusão — Superou a meta</td>
                      <td className={`${cellPad} text-right`}>200.000 kg</td>
                      <td className={`${cellPad} text-right text-emerald-700 font-bold`}>204.500 kg</td>
                      <td className={`${cellPad} text-right text-emerald-700`}>0 kg (+4,5 t)</td>
                      <td className={`${cellPad} text-right text-emerald-700 font-bold`}>0,0%</td>
                      <td className={`${cellPad} text-right text-emerald-700`}>R$ 0,00</td>
                    </tr>
                    <tr className="bg-[#065266]/[0.03]">
                      <td className={`${cellPad} font-sans font-semibold text-slate-900`}>Extrusão — Faltou 1,5 t (1.500 kg)</td>
                      <td className={`${cellPad} text-right`}>150.000 kg</td>
                      <td className={`${cellPad} text-right`}>148.500 kg</td>
                      <td className={`${cellPad} text-right text-rose-700 font-bold`}>1.500 kg</td>
                      <td className={`${cellPad} text-right text-rose-700 font-bold`}>1,0%</td>
                      <td className={`${cellPad} text-right text-rose-700`}>- R$ 3,00</td>
                    </tr>
                    <tr>
                      <td className={`${cellPad} font-sans font-semibold text-slate-900`}>Extrusão — Faltaram 12.000 kg</td>
                      <td className={`${cellPad} text-right`}>120.000 kg</td>
                      <td className={`${cellPad} text-right`}>108.000 kg</td>
                      <td className={`${cellPad} text-right text-rose-700 font-bold`}>12.000 kg</td>
                      <td className={`${cellPad} text-right text-rose-700 font-bold`}>10,0%</td>
                      <td className={`${cellPad} text-right text-rose-700`}>- R$ 30,00</td>
                    </tr>
                    <tr className="bg-[#065266]/[0.03]">
                      <td className={`${cellPad} font-sans font-semibold text-slate-900`}>Corte de Fita — Faltaram 30.000 m²</td>
                      <td className={`${cellPad} text-right`}>600.000 m²</td>
                      <td className={`${cellPad} text-right`}>570.000 m²</td>
                      <td className={`${cellPad} text-right text-rose-700 font-bold`}>30.000 m²</td>
                      <td className={`${cellPad} text-right text-rose-700 font-bold`}>5,0%</td>
                      <td className={`${cellPad} text-right text-rose-700`}>- R$ 15,00</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-[#5299B0]">
                Nota: Caso um colaborador atue em setores com unidades mistas no mesmo mês (Kg e m²), o sistema calcula o percentual faltante de cada unidade e pondera pela quantidade de dias trabalhados em cada setor.
              </p>
            </div>
          </section>
        );

      case 'auxiliares':
        return (
          <section className={sectionGap}>
            <div className="border-l-4 border-[#9DBB28] pl-3.5">
              <p className={kickerCls}>Capítulo 04 · Critério Específico para Equipe de Apoio</p>
              <h3 className={h3Cls}>Como funciona o desconto para os Auxiliares</h3>
              <p className={introCls}>
                O cálculo para os auxiliares usa como base exatamente o cadastro da{' '}
                <strong>Gestão de Pessoal / Quadro Geral de Pessoal</strong>, considerando a{' '}
                <strong>máquina</strong> e o <strong>turno</strong> em que cada auxiliar está alocado.
              </p>
            </div>

            <div className="space-y-3">
              <div className="p-4 rounded-xl border border-[#5299B0]/35 border-l-4 border-l-[#9DBB28] bg-white/95 space-y-1.5">
                <div className="text-sm font-bold text-[#065266]">
                  1. Vínculo pela máquina e turno da equipe (Quadro Geral de Pessoal)
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Primeiro o sistema verifica se existe algum lançamento diário com o nome da pessoa no campo de operador. Como nos apontamentos das máquinas normalmente só vai o nome do operador titular, quando o cargo é de <strong>Auxiliar</strong> e não há lançamentos em seu nome, o sistema puxa automaticamente todos os lançamentos do mês feitos na <strong>mesma máquina e no mesmo turno</strong> cadastrados para esse auxiliar no Quadro Geral de Pessoal.
                </p>
                <p className="text-xs text-[#5299B0] leading-relaxed pt-0.5">
                  • Se o turno estiver em branco no cadastro do auxiliar, são considerados os turnos daquela máquina. Se a máquina estiver vazia ou marcada como &ldquo;Geral&rdquo;/&ldquo;Todas&rdquo;, o vínculo automático não se aplica.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-[#5299B0]/35 border-l-4 border-l-[#9DBB28] bg-white/95 space-y-1.5">
                <div className="text-sm font-bold text-[#065266]">
                  2. Apuração da meta da máquina no ciclo
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Para cada dia lançado nessa máquina e turno, calcula-se a meta proporcional ajustada (já descontando as paradas) e o total produzido (em Kg ou m²). Ao final do ciclo, somam-se todas as metas ajustadas e toda a produção realizada por aquela máquina/turno.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-[#5299B0]/35 border-l-4 border-l-[#9DBB28] bg-white/95 space-y-1.5">
                <div className="text-sm font-bold text-[#065266]">
                  3. Aplicação do desconto sobre o bônus base do auxiliar
                </div>
                <ul className="text-xs text-slate-600 leading-relaxed space-y-1 list-disc pl-5">
                  <li>
                    Se a soma da produção da máquina/turno <strong>atingir ou passar</strong> da meta proporcional do ciclo, o desconto por meta para o auxiliar é <strong>0%</strong> (bônus mantido).
                  </li>
                  <li>
                    Se <strong>não bater</strong> a meta, calcula-se o percentual que faltou (<span className="font-mono">quantidade que faltou ÷ meta proporcional total</span>) e aplica-se esse mesmo percentual de desconto sobre o <strong>valor base do bônus do auxiliar ({formatBRL(auxBase)})</strong>, somando-se depois a eventuais ocorrências individuais, até o limite de 100%.
                  </li>
                </ul>
              </div>
            </div>

            <div className={`rounded-xl border border-[#5299B0]/35 border-l-4 border-l-[#065266] bg-[#065266]/[0.03] ${cardPad}`}>
              <h4 className="text-sm font-bold text-[#065266]">
                Exemplo Completo — Auxiliar alocado na Cast 2 · Turno Noturno
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                <div className="p-3 rounded-lg bg-white border border-[#5299B0]/25 space-y-1">
                  <div className="font-semibold text-[#5299B0]">Cadastro no Quadro Geral de Pessoal</div>
                  <div>• Colaborador: <strong>Auxiliar de Produção</strong></div>
                  <div>• Bônus Base: <strong className="font-mono tabular-nums text-[#065266]">{formatBRL(auxBase)}</strong></div>
                  <div>• Alocação: <strong>Cast 2 · Turno Noturno</strong></div>
                </div>
                <div className="p-3 rounded-lg bg-white border border-[#5299B0]/25 space-y-1">
                  <div className="font-semibold text-[#5299B0]">Resultado da Cast 2 (Noturno) no mês</div>
                  <div>• Meta Ajustada do Turno: <strong className="font-mono tabular-nums">180.000 kg</strong></div>
                  <div>• Produção Realizada: <strong className="font-mono tabular-nums">162.000 kg</strong></div>
                  <div>• Déficit: <strong className="font-mono tabular-nums text-rose-700">Faltaram 18.000 kg (10,0%)</strong></div>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-white border border-[#5299B0]/25 text-xs text-slate-800 space-y-1 font-mono tabular-nums">
                <div>1) Percentual de Desconto = 18.000 ÷ 180.000 = <strong>10,0%</strong></div>
                <div>2) Desconto no Bônus do Auxiliar = {formatBRL(auxBase)} × 10,0% = <strong className="text-rose-700">- {formatBRL(auxBase * 0.1)}</strong></div>
                <div>3) Bônus Líquido (sem outras ocorrências) = {formatBRL(auxBase)} − {formatBRL(auxBase * 0.1)} = <strong className="text-[#065266]">{formatBRL(auxBase * 0.9)}</strong></div>
              </div>
            </div>
          </section>
        );

      case 'perdas_decimos':
        return (
          <section className={sectionGap}>
            <div className="border-l-4 border-[#9DBB28] pl-3.5">
              <p className={kickerCls}>Capítulo 05 · Controle de Refugo e Regra dos Décimos</p>
              <h3 className={h3Cls}>O que conta como Perda e como funciona o Desconto Linear</h3>
              <p className={introCls}>
                O índice de perdas mede quanto de material foi descartado em relação ao volume total processado no mês. A empresa separa rigorosamente o que é perda de processo/operação daquilo que é perda de manutenção ou tolerância normal.
              </p>
            </div>

            <div className="border border-[#5299B0]/35 rounded-xl overflow-hidden bg-white/95">
              <div className="px-4 py-2.5 bg-[#065266] text-white border-b-2 border-[#9DBB28]">
                <h4 className="text-xs sm:text-sm font-bold">Classificação das Perdas na Extrusão</h4>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#065266]/5 border-b border-[#5299B0]/25 text-[#065266]">
                  <tr>
                    <th className={`${cellPad} font-bold`}>Tipo de Material / Refugo</th>
                    <th className={`${cellPad} font-bold`}>Entra na conta do Operador?</th>
                    <th className={`${cellPad} font-bold`}>Regra Aplicada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Eco A (Apara / Reprocesso)</td>
                    <td className={`${cellPad} font-semibold text-amber-700`}>Parcialmente (acima de 8%)</td>
                    <td className={cellPad}>Até <strong>8,0%</strong> da produção do turno é 100% isento. Só entra o peso que ultrapassar 8,0%.</td>
                  </tr>
                  <tr className="bg-[#065266]/[0.03]">
                    <td className={`${cellPad} font-semibold text-slate-900`}>Eco BM (Manutenção)</td>
                    <td className={`${cellPad} font-semibold text-[#065266]`}>NÃO (100% Isento)</td>
                    <td className={cellPad}>Perda de manutenção nunca desconta do bônus nem entra no índice do operador.</td>
                  </tr>
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Eco BP (Produção)</td>
                    <td className={`${cellPad} font-semibold text-rose-700`}>Sim (quando marcado)</td>
                    <td className={cellPad}>Contabilizado apenas quando marcado para desconto de bônus no apontamento.</td>
                  </tr>
                  <tr className="bg-[#065266]/[0.03]">
                    <td className={`${cellPad} font-semibold text-slate-900`}>Borra Total</td>
                    <td className={`${cellPad} font-semibold text-rose-700`}>Sim (100%)</td>
                    <td className={cellPad}>Todo o peso lançado em Borra Total entra na soma de perda do turno.</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className={`border border-[#5299B0]/35 rounded-xl bg-white/95 ${cardPad}`}>
              <h4 className="text-sm font-bold text-[#065266]">
                Regra Linear por Décimo Excedente (Limite Oficial: {wasteLimitStr}%)
              </h4>
              <div className="text-xs text-slate-700 space-y-2 leading-relaxed">
                <div>
                  • <strong>Índice de Perda Média (%)</strong> ={' '}
                  <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-900">
                    Perdas Avaliadas ÷ (Produção Líquida + Perdas Avaliadas) × 100
                  </span>
                </div>
                <div>
                  • <strong>Se Índice ≤ {wasteLimitStr}%:</strong> Desconto é <strong>0% (R$ 0,00)</strong> — totalmente isento dentro da meta.
                </div>
                <div>
                  • <strong>Se Índice &gt; {wasteLimitStr}%:</strong> Para cada <strong>0,10% (1 décimo)</strong> que ultrapassar {wasteLimitStr}%, desconta-se <strong>R$ 5,00</strong> (referência de bônus de {formatBRL(opBase)}).
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#065266]/[0.03] border border-[#5299B0]/30 border-l-4 border-l-[#9DBB28] text-xs text-slate-800 space-y-1.5">
                <div className="font-bold text-[#065266]">Exemplo Passo a Passo — Índice de Perda de 8,60% no mês:</div>
                <div className="font-mono tabular-nums space-y-1">
                  <div>1) Produção Líquida: 150.000 kg | Perdas Avaliadas (Borra + EcoBP + Exc. EcoA): 14.115 kg</div>
                  <div>2) Índice de Perda = 14.115 ÷ (150.000 + 14.115) = <strong>8,60%</strong></div>
                  <div>3) Excesso sobre {wasteLimitStr}% = 8,60% − {wasteLimitStr}% = <strong>0,60%</strong></div>
                  <div>4) Quantidade de décimos excedentes = 0,60 ÷ 0,10 = <strong>6 décimos</strong></div>
                  <div>5) Desconto Linear = 6 × R$ 5,00 = <strong className="text-rose-700">- R$ 30,00 (10,0% sobre {formatBRL(opBase)})</strong></div>
                </div>
              </div>
            </div>
          </section>
        );

      case 'ocorrencias_fechamento':
        return (
          <section className={sectionGap}>
            <div className="border-l-4 border-[#9DBB28] pl-3.5">
              <p className={kickerCls}>Capítulo 06 · Ocorrências e Exemplo Ponta a Ponta</p>
              <h3 className={h3Cls}>Tabela de Ocorrências e Simulação Completa de Fechamento</h3>
              <p className={introCls}>
                Além do resultado produtivo e das perdas, registros disciplinares, atestados e paradas de limpeza excessiva (Cast &gt; 30 min) impactam o fechamento individual do colaborador no ciclo.
              </p>
            </div>

            <div className="border border-[#5299B0]/35 rounded-xl overflow-hidden bg-white/95">
              <div className="px-4 py-2 bg-[#065266] text-white border-b-2 border-[#9DBB28]">
                <h4 className="text-xs sm:text-sm font-bold">Abatimentos por Tipo de Ocorrência</h4>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#065266]/5 border-b border-[#5299B0]/25 text-[#065266]">
                  <tr>
                    <th className={`${cellPad} font-bold`}>Tipo de Ocorrência</th>
                    <th className={`${cellPad} font-bold text-right`}>Desconto Padrão</th>
                    <th className={`${cellPad} font-bold`}>Observação / Origem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Atestado Médico / Falta Injustificada / Falta Justificada</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-rose-700`}>-100%</td>
                    <td className={cellPad}>Zera integralmente o bônus do mês de referência</td>
                  </tr>
                  <tr className="bg-[#065266]/[0.03]">
                    <td className={`${cellPad} font-semibold text-slate-900`}>Informação Falsa / Fraude de Apontamento</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-rose-700`}>-100%</td>
                    <td className={cellPad}>Perda integral imediata do bônus no ciclo</td>
                  </tr>
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Saída sem Avisar o Gestor</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-rose-700`}>-35%</td>
                    <td className={cellPad}>Saída antecipada sem comunicação formal</td>
                  </tr>
                  <tr className="bg-[#065266]/[0.03]">
                    <td className={`${cellPad} font-semibold text-slate-900`}>Limpeza Acima de 30 min (Extrusão Cast)</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-amber-700`}>-20%</td>
                    <td className={cellPad}>Gerado automaticamente quando parada de limpeza &gt; 30 min</td>
                  </tr>
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Limpeza Obrigatória Não Realizada</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-amber-700`}>-20%</td>
                    <td className={cellPad}>Também aplica -50% de pontuação no ranking operacional</td>
                  </tr>
                  <tr className="bg-[#065266]/[0.03]">
                    <td className={`${cellPad} font-semibold text-slate-900`}>Atraso Injustificado</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-amber-700`}>-20%</td>
                    <td className={cellPad}>Lançamento manual no módulo de ocorrências</td>
                  </tr>
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Partida Demorada (&gt; 45 min)</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-amber-700`}>-15%</td>
                    <td className={cellPad}>Quando registrada ocorrência de partida demorada</td>
                  </tr>
                  <tr className="bg-[#065266]/[0.03]">
                    <td className={`${cellPad} font-semibold text-slate-900`}>Saída Mais Cedo (Comunicada)</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-slate-700`}>-10%</td>
                    <td className={cellPad}>Quando comunicada previamente ao gestor direto</td>
                  </tr>
                  <tr>
                    <td className={`${cellPad} font-semibold text-slate-900`}>Atraso Justificado</td>
                    <td className={`${cellPad} text-right font-mono font-bold tabular-nums text-slate-700`}>-5%</td>
                    <td className={cellPad}>Atraso com justificativa aceita</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className={`border border-[#5299B0]/35 border-l-4 border-l-[#9DBB28] rounded-xl bg-[#065266]/[0.03] ${cardPad}`}>
              <h4 className="text-sm font-bold text-[#065266]">
                Exemplo Completo de Ponta a Ponta — Operador (Base {formatBRL(opBase)})
              </h4>
              <div className="space-y-1.5 text-xs text-slate-700 font-mono tabular-nums bg-white p-3.5 rounded-lg border border-[#5299B0]/25">
                <div>
                  <strong>Base Estipulada:</strong> {formatBRL(opBase)}
                </div>
                <div>
                  <strong>1) Meta Proporcional do Ciclo:</strong> Meta Ajustada = 200.000 kg | Produzido = 190.000 kg (Faltaram 10.000 kg) →{' '}
                  <span className="text-rose-700 font-bold">Desconto = 10.000 ÷ 200.000 = 5,0% (- R$ 15,00)</span>
                </div>
                <div>
                  <strong>2) Perda Média do Mês:</strong> 8,40% → Excesso = 0,40% = 4 décimos × R$ 5,00 = R$ 20,00 →{' '}
                  <span className="text-rose-700 font-bold">Desconto = 6,7% (- R$ 20,00)</span>
                </div>
                <div>
                  <strong>3) Ocorrência no Mês:</strong> 1 saída mais cedo comunicada →{' '}
                  <span className="text-rose-700 font-bold">Desconto = 10,0% (- R$ 30,00)</span>
                </div>
                <div className="pt-1.5 border-t border-slate-200">
                  <strong>Desconto Total Acumulado:</strong> 5,0% + 6,7% + 10,0% ={' '}
                  <span className="text-rose-700 font-bold">21,7% (- R$ 65,00)</span>
                </div>
                <div className="text-sm pt-0.5 text-[#065266] font-bold">
                  Valor Final a Receber = {formatBRL(opBase)} − R$ 65,00 = {formatBRL(opBase - 65)}
                </div>
              </div>
            </div>
          </section>
        );
    }
  };

  // =========================================================
  // PORTAL DE IMPRESSÃO A4 (@media print) — DOCUMENTO NORMATIVO OFICIAL
  // =========================================================
  const printPortal = createPortal(
    <div id="bonus-manual-print-portal" className="hidden print:block">
      {SECTIONS.map((sec, idx) => (
        <article
          key={sec.id}
          className="manual-a4-page"
          style={{
            position: 'relative',
            overflow: 'hidden',
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          {/* Camada 0: Moldura 8mm + Faixas Diagonais 45° + Marca d'Água Central */}
          <ManupackagingNormativeBackdrop isPrint />

          {/* Camada 1: Cabeçalho Normativo + Conteúdo */}
          <div className="manual-a4-content flex-1 flex flex-col" style={{ position: 'relative', zIndex: 1 }}>
            <header className="mb-3.5">
              <div className="flex h-1.5 w-full overflow-hidden rounded-xs mb-2">
                <div className="w-[72%] bg-[#065266]" />
                <div className="w-[28%] bg-[#9DBB28]" />
              </div>
              <div className="flex items-center justify-between gap-4 pb-2 border-b border-[#5299B0]/45">
                <div>
                  <div className="text-base font-extrabold tracking-tight text-[#065266]">
                    MANUPACKAGING
                  </div>
                  <div className="text-[9.5px] font-bold tracking-wide text-[#5299B0]">
                    FITASA &amp; AMAZÔNIA · DOCUMENTO NORMATIVO OFICIAL
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-xs font-bold text-[#065266]">
                      MANUAL TÉCNICO — BÔNUS DE PRODUÇÃO
                    </div>
                    <div className="text-[9.5px] text-[#5299B0]">
                      NORMAS, METAS E BASES OFICIAIS DE CÁLCULO
                    </div>
                  </div>
                  <img
                    src={companyLogoUrl}
                    alt="Logo Manupackaging"
                    className="w-10 h-10 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>
            </header>

            <div className="flex-1">{renderChapterContent(sec.id, true)}</div>
          </div>

          {/* Camada 1: Rodapé Normativo A4 */}
          <footer
            className="manual-a4-content pt-2 border-t border-[#5299B0]/40 flex items-center justify-between text-[9.5px] text-[#5299B0]"
            style={{ position: 'relative', zIndex: 1 }}
          >
            <span>Manupackaging (Fitasa &amp; Amazônia) · Documento Normativo Oficial — Gestão de Bônus</span>
            <span className="font-bold text-[#065266]">
              Página {idx + 1} de {SECTIONS.length}
            </span>
          </footer>
        </article>
      ))}
    </div>,
    document.body
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 no-print"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl border border-[#065266]/30 shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Modal Bar — Padrão Normativo Oficial Manupackaging (Fitasa & Amazônia) */}
          <div className="px-6 py-4 bg-[#065266] text-white flex items-center justify-between gap-4 shrink-0 border-b-4 border-[#9DBB28]">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white p-1.5 shadow-sm flex items-center justify-center shrink-0">
                <img
                  src={companyLogoUrl}
                  alt="Logo Manupackaging"
                  className="w-full h-full object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold tracking-wider uppercase text-[#C7D86D]">
                  <span>MANUPACKAGING · FITASA &amp; AMAZÔNIA</span>
                  <span className="px-1.5 py-0.5 rounded bg-[#9DBB28] text-[#065266] text-[10px] font-extrabold">
                    DOCUMENTO NORMATIVO
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight truncate text-white mt-0.5">
                  Manual Técnico de Gestão de Bônus de Produção
                </h2>
                <p className="text-xs text-[#C7D86D]/90 truncate">
                  Regras oficiais, bases de cálculo, metas proporcionais, regra dos auxiliares e exemplos numéricos
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl bg-white/12 hover:bg-white/22 text-white border border-[#5299B0]/60 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Imprimir ou Salvar PDF via layout normativo A4"
              >
                <Printer className="w-4 h-4 text-[#C7D86D]" />
                <span className="hidden sm:inline">Imprimir (A4)</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadManualPDF}
                className="px-3.5 py-2 rounded-xl bg-[#9DBB28] hover:bg-[#a9c82e] text-[#065266] text-xs font-extrabold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4 text-[#065266]" />
                <span>Baixar Manual (PDF)</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/12 hover:bg-white/22 text-white transition-colors cursor-pointer"
                title="Fechar manual"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body: Left Chapter Nav + Right Normative Sheet */}
          <div className="flex flex-1 min-h-0 flex-col lg:flex-row bg-slate-100">
            {/* Chapter Navigation */}
            <aside className="lg:w-72 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-3 sm:p-4 overflow-y-auto">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5299B0] px-2 mb-2">
                Capítulos do Manual
              </p>
              <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                {SECTIONS.map((sec) => {
                  const isActive = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setActiveSection(sec.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-[#065266] text-white border-[#065266] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-[#065266]/[0.04]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={`mt-0.5 shrink-0 ${
                            isActive ? 'text-[#9DBB28]' : 'text-[#5299B0]'
                          }`}
                        >
                          {sec.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-snug truncate">
                            {sec.number}. {sec.title}
                          </div>
                          <div
                            className={`text-[11px] truncate mt-0.5 ${
                              isActive ? 'text-[#C7D86D]' : 'text-slate-500'
                            }`}
                          >
                            {sec.subtitle}
                          </div>
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-[#9DBB28]' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
              </nav>

              <div className="mt-4 p-3 rounded-xl bg-[#065266]/[0.04] border border-[#5299B0]/30 text-xs text-slate-600 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-[#065266]">
                  <Info className="w-3.5 h-3.5 text-[#5299B0] shrink-0" />
                  <span>Onde auditar no sistema</span>
                </div>
                <p className="leading-relaxed text-[11px]">
                  Na aba <strong>Extrato de Colaboradores</strong>, clique no botão{' '}
                  <strong>Extrato</strong> ou <strong>PDF</strong> de qualquer colaborador para conferir dia a dia todas as contas descritas neste manual.
                </p>
              </div>
            </aside>

            {/* Main Reading Pane — Documento Normativo Oficial com Moldura, Grafismos 45° e Marca d'Água Central */}
            <main className="flex-1 overflow-y-auto p-4 sm:p-7">
              <div
                className="relative overflow-hidden bg-white rounded-2xl border border-[#5299B0]/30 shadow-sm p-7 sm:p-11 max-w-4xl mx-auto"
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  WebkitPrintColorAdjust: 'exact',
                  printColorAdjust: 'exact',
                }}
              >
                <ManupackagingNormativeBackdrop />
                <div className="relative z-10" style={{ position: 'relative', zIndex: 1 }}>
                  {renderChapterContent(activeSection, false)}
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>

      {printPortal}
    </>
  );
};
