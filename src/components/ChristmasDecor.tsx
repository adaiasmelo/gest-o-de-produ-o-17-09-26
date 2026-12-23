import React, { useEffect, useRef, useState } from 'react';
import { Download, Sparkles, X } from 'lucide-react';
import cafeteriaTreeImg from '../assets/christmas/cafeteria-tree.png';
import pineGarlandImg from '../assets/christmas/pine-garland.png';
import tealBaubleImg from '../assets/christmas/teal-bauble.png';

interface SantaHatSvgProps {
  className?: string;
}

/**
 * Gorro de Natal desenhado em ângulo de quina (45°) dentro de 64x64,
 * com barra de pelúcia curva para encaixar exatamente sobre o arco arredondado
 * do canto superior direito do cardzinho da logomarca.
 */
export const SantaHatSvg: React.FC<SantaHatSvgProps> = ({ className = 'w-12 h-12' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)] no-print ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="santaHatVelvetCorner" x1="22" y1="8" x2="54" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="55%" stopColor="#dc2626" />
        <stop offset="100%" stopColor="#991b1b" />
      </linearGradient>
      <linearGradient id="santaHatFurCorner" x1="16" y1="22" x2="44" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#e2e8f0" />
      </linearGradient>
    </defs>

    {/* Corpo do gorro em veludo vermelho caindo para fora no canto superior direito */}
    <path
      d="M17 24C22 10 35 4 46 9C53 12.2 57 18.8 57 26.5C53 24.5 49.5 24.8 46.5 27C47.5 20.5 44.5 16 39 15.2C33.5 14.4 30.5 20.5 42.5 40.5L17 24Z"
      fill="url(#santaHatVelvetCorner)"
    />
    {/* Sombra da dobra do tecido */}
    <path
      d="M42 10.5C49 13 54 19 56.2 25.5C52.5 24.2 49.2 24.8 46.5 27C47 20.2 44.2 15.5 39 14.8C40 12.6 41 11.2 42 10.5Z"
      fill="#7f1d1d"
      opacity="0.35"
    />

    {/* Pompom na ponta pendurada à direita */}
    <circle cx="56.5" cy="28" r="5.2" fill="url(#santaHatFurCorner)" />
    <circle cx="55.2" cy="26.5" r="1.8" fill="#ffffff" opacity="0.92" />

    {/* Barra de pelúcia branca arqueada abraçando exatamente a curva superior direita do cardzinho */}
    <path
      d="M14.5 24.8C13.8 22.2 16 19.8 18.8 20.5C21.8 19.6 25.2 20.4 27.6 22.2C31.2 22.8 34.4 25.2 36.4 28.4C39.2 30.8 41.2 34.4 41.8 38.2C43.2 41 42.4 44.2 39.8 45.2C37.2 46.2 34.6 44.8 33.8 42.2C32.4 39.2 30.4 36.2 28 33.8C25.2 31.2 22 29.4 18.4 28.6C15.8 28.5 14.5 26.8 14.5 24.8Z"
      fill="url(#santaHatFurCorner)"
    />
  </svg>
);

/**
 * Caixas de presentes natalinos corporativos para dispor ao redor da base da árvore.
 */
const GiftClusterLeftSvg: React.FC<{ className?: string }> = ({
  className = 'w-16 sm:w-20 md:w-24 lg:w-28',
}) => (
  <svg
    viewBox="0 0 120 90"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`h-auto pointer-events-none select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="giftCyanBox" x1="12" y1="26" x2="62" y2="82" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0891b2" />
        <stop offset="100%" stopColor="#065266" />
      </linearGradient>
      <linearGradient id="giftRedBox" x1="54" y1="46" x2="108" y2="84" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="100%" stopColor="#991b1b" />
      </linearGradient>
      <linearGradient id="giftGoldRibbon" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fde68a" />
        <stop offset="100%" stopColor="#d97706" />
      </linearGradient>
    </defs>

    <ellipse cx="60" cy="83" rx="52" ry="6" fill="#000000" fillOpacity="0.45" />

    {/* Caixa maior azul-petróleo Manupackaging */}
    <rect x="14" y="34" width="48" height="46" rx="5" fill="url(#giftCyanBox)" />
    <rect x="33" y="34" width="10" height="46" fill="url(#giftGoldRibbon)" />
    <rect x="14" y="52" width="48" height="9" fill="url(#giftGoldRibbon)" />
    <rect x="10" y="24" width="56" height="12" rx="4" fill="#0e7490" />
    <rect x="33" y="24" width="10" height="12" fill="#fcd34d" />
    <path d="M38 24 C29 12, 18 16, 28 24 Z" fill="#fcd34d" />
    <path d="M38 24 C47 12, 58 16, 48 24 Z" fill="#f59e0b" />
    <circle cx="38" cy="23" r="3.5" fill="#fef08a" />

    {/* Caixa menor vermelha à frente */}
    <rect x="58" y="50" width="44" height="32" rx="4.5" fill="url(#giftRedBox)" />
    <rect x="75.5" y="50" width="9" height="32" fill="#fef3c7" />
    <rect x="58" y="62" width="44" height="8" fill="#fef3c7" />
    <rect x="55" y="43" width="50" height="9" rx="3.5" fill="#dc2626" />
    <rect x="75.5" y="43" width="9" height="9" fill="#fde68a" />
    <path d="M80 43 C72 33, 64 36, 72 43 Z" fill="#fde68a" />
    <path d="M80 43 C88 33, 96 36, 88 43 Z" fill="#fcd34d" />
    <circle cx="80" cy="42.5" r="3" fill="#ffffff" />
  </svg>
);

const GiftClusterRightSvg: React.FC<{ className?: string }> = ({
  className = 'w-14 sm:w-18 md:w-22 lg:w-26',
}) => (
  <svg
    viewBox="0 0 116 86"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`h-auto pointer-events-none select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)] ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="giftGoldBox" x1="16" y1="30" x2="72" y2="78" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fbbf24" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
      <linearGradient id="giftEmeraldBox" x1="60" y1="48" x2="104" y2="80" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#10b981" />
        <stop offset="100%" stopColor="#065f46" />
      </linearGradient>
    </defs>

    <ellipse cx="58" cy="79" rx="48" ry="6" fill="#000000" fillOpacity="0.45" />

    {/* Caixa dourada com fita vermelha */}
    <rect x="18" y="34" width="50" height="42" rx="5" fill="url(#giftGoldBox)" />
    <rect x="38.5" y="34" width="9" height="42" fill="#dc2626" />
    <rect x="18" y="51" width="50" height="8" fill="#dc2626" />
    <rect x="15" y="26" width="56" height="10" rx="3.5" fill="#f59e0b" />
    <rect x="38.5" y="26" width="9" height="10" fill="#ef4444" />
    <path d="M43 26 C34 15, 25 18, 34 26 Z" fill="#ef4444" />
    <path d="M43 26 C52 15, 61 18, 52 26 Z" fill="#b91c1c" />
    <circle cx="43" cy="25.5" r="3" fill="#fca5a5" />

    {/* Caixinha verde esmeralda com fita dourada */}
    <rect x="64" y="52" width="38" height="26" rx="4" fill="url(#giftEmeraldBox)" />
    <rect x="79.5" y="52" width="7" height="26" fill="#fde68a" />
    <rect x="64" y="61.5" width="38" height="6.5" fill="#fde68a" />
    <rect x="61" y="46" width="44" height="8" rx="3" fill="#059669" />
    <rect x="79.5" y="46" width="7" height="8" fill="#fcd34d" />
    <path d="M83 46 C76 38, 69 40, 76 46 Z" fill="#fde68a" />
    <path d="M83 46 C90 38, 97 40, 90 46 Z" fill="#f59e0b" />
    <circle cx="83" cy="45.5" r="2.6" fill="#fef9c3" />
  </svg>
);

interface TwinkleSpot {
  top: string;
  left: string;
  delay: string;
  size: string;
  tone: 'gold' | 'warm' | 'emerald';
}

const TREE_TWINKLE_SPOTS: TwinkleSpot[] = [
  { top: '4.5%', left: '51%', delay: '0s', size: 'w-3 h-3', tone: 'gold' },
  { top: '21%', left: '43%', delay: '0.45s', size: 'w-2 h-2', tone: 'warm' },
  { top: '28%', left: '59%', delay: '1.1s', size: 'w-2 h-2', tone: 'gold' },
  { top: '38%', left: '38%', delay: '0.75s', size: 'w-2 h-2', tone: 'warm' },
  { top: '44%', left: '53%', delay: '1.5s', size: 'w-2.5 h-2.5', tone: 'gold' },
  { top: '56%', left: '34%', delay: '0.3s', size: 'w-2 h-2', tone: 'warm' },
  { top: '61%', left: '65%', delay: '1.8s', size: 'w-2 h-2', tone: 'gold' },
  { top: '72%', left: '42%', delay: '0.9s', size: 'w-2.5 h-2.5', tone: 'warm' },
  { top: '79%', left: '61%', delay: '1.35s', size: 'w-2 h-2', tone: 'emerald' },
  { top: '87%', left: '32%', delay: '0.6s', size: 'w-2 h-2', tone: 'gold' },
];

interface CafeteriaTreeVisualProps {
  imgClassName?: string;
}

export const CafeteriaTreeVisual: React.FC<CafeteriaTreeVisualProps> = ({
  imgClassName = 'h-72 w-[128px]',
}) => (
  <div className="relative inline-flex items-center justify-center select-none">
    {/* Aura luminosa quente + ciano institucional */}
    <div
      className="absolute inset-x-0 top-[8%] bottom-[4%] rounded-full blur-2xl pointer-events-none animate-christmas-aura"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(252, 211, 77, 0.36) 0%, rgba(6, 182, 212, 0.2) 54%, transparent 76%)',
      }}
    />
    {/* Halo suave na estrela dourada */}
    <div
      className="absolute -top-2 left-1/2 -translate-x-1/2 w-16 h-16 rounded-full blur-xl pointer-events-none animate-christmas-twinkle"
      style={{
        background: 'radial-gradient(circle, rgba(254, 240, 138, 0.78) 0%, transparent 72%)',
      }}
    />

    <div className="relative inline-block">
      <img
        src={cafeteriaTreeImg}
        alt="Árvore de Natal Manupackaging"
        referrerPolicy="no-referrer"
        className={`relative z-10 object-contain drop-shadow-[0_14px_28px_rgba(0,0,0,0.58)] ${imgClassName}`}
      />

      {/* Pisca-pisca sutil sobre a árvore */}
      <div className="absolute inset-0 z-20 pointer-events-none" aria-hidden="true">
        {TREE_TWINKLE_SPOTS.map((spot, idx) => {
          const bgColor =
            spot.tone === 'gold'
              ? 'bg-amber-200 shadow-[0_0_10px_rgba(253,224,71,0.95)]'
              : spot.tone === 'emerald'
                ? 'bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]'
                : 'bg-yellow-100 shadow-[0_0_9px_rgba(254,249,195,0.95)]';
          return (
            <span
              key={idx}
              style={{ top: spot.top, left: spot.left, animationDelay: spot.delay }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${spot.size} ${bgColor} animate-christmas-twinkle`}
            />
          );
        })}
      </div>
    </div>
  </div>
);

interface ChristmasMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChristmasMessageModal: React.FC<ChristmasMessageModalProps> = ({ isOpen, onClose }) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isCapturingCard, setIsCapturingCard] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDownloading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose, isDownloading]);

  const handleDownloadCard = async () => {
    if (isDownloading || !cardRef.current) return;
    setIsDownloading(true);
    setIsCapturingCard(true);

    try {
      // Aguarda a remoção visual do botão X e dos botões inferiores antes da captura
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 70)))
      );

      const el = cardRef.current;
      if (!el) return;

      const imgs = Array.from(el.querySelectorAll('img')) as HTMLImageElement[];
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

      let dataUrl: string | null = null;
      try {
        const { toPng } = await import('html-to-image');
        try {
          dataUrl = await toPng(el, {
            pixelRatio: 3,
            cacheBust: false,
            skipFonts: false,
          });
        } catch {
          dataUrl = await toPng(el, {
            pixelRatio: 3,
            cacheBust: false,
            skipFonts: true,
          });
        }
      } catch (err2) {
        console.warn('Fallback para html2canvas ao exportar cartão de Natal:', err2);
      }

      if (!dataUrl || dataUrl.length < 1000) {
        const { default: html2canvas } = await import('html2canvas');
        const canvas = await html2canvas(el, {
          scale: 3,
          useCORS: true,
          allowTaint: true,
          backgroundColor: null,
          scrollX: 0,
          scrollY: 0,
        });
        dataUrl = canvas.toDataURL('image/png', 1.0);
      }

      if (dataUrl) {
        const link = document.createElement('a');
        link.download = `Cartao_Natal_Manupackaging_${new Date().getFullYear()}.png`;
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (err) {
      console.error('Erro ao baixar cartão de Natal:', err);
    } finally {
      setIsCapturingCard(false);
      setIsDownloading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100005] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 no-print"
      onClick={() => {
        if (!isDownloading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Mensagem de Natal Manupackaging"
    >
      <div
        ref={cardRef}
        className="relative w-full max-w-xl rounded-[2rem] bg-gradient-to-b from-[#0c1e33] via-[#081728] to-[#06111e] border border-amber-300/30 shadow-[0_25px_70px_rgba(0,0,0,0.85),0_0_45px_rgba(6,182,212,0.2)] overflow-hidden text-white px-6 py-7 sm:px-8 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={pineGarlandImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute -top-4 -right-4 w-36 sm:w-44 h-auto opacity-85 pointer-events-none select-none"
        />
        <img
          src={pineGarlandImg}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute -top-4 -left-4 w-32 sm:w-40 h-auto opacity-70 scale-x-[-1] pointer-events-none select-none"
        />

        {!isCapturingCard && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Fechar mensagem"
          >
            <X size={17} />
          </button>
        )}

        <div className="relative z-10 flex flex-col items-center text-center mt-2">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.22em] text-amber-300 mb-1">
            <Sparkles size={13} className="text-amber-300" />
            <span>Manupackaging Fitasa &amp; Amazônia</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
            Feliz Natal e Boas Festas!
          </h3>

          <div className="my-4 relative flex items-end justify-center">
            <div className="relative -mr-6 z-20 mb-1">
              <GiftClusterLeftSvg className="w-20 sm:w-24" />
            </div>
            <div className="relative z-10">
              <CafeteriaTreeVisual imgClassName="h-[235px] sm:h-[265px] w-[106px] sm:w-[120px]" />
            </div>
            <div className="relative -ml-6 z-20 mb-1">
              <GiftClusterRightSvg className="w-18 sm:w-22" />
            </div>
          </div>

          <div className="max-w-md space-y-2.5 text-xs sm:text-[13px] text-cyan-100/90 leading-relaxed">
            <p>
              Agradecemos a cada colaborador pelo empenho, dedicação e trabalho em equipe ao longo de todo este ano.
            </p>
            <p className="text-amber-200/95 font-medium">
              Assim como nossa árvore montada com o fruto do nosso próprio trabalho, cada conquista reflete a força da nossa união. Desejamos a você e à sua família um Natal iluminado e um Ano Novo repleto de saúde, paz e sucesso!
            </p>
          </div>

          {!isCapturingCard && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadCard}
                disabled={isDownloading}
                className="px-5 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/45 text-[11px] font-black uppercase tracking-widest text-amber-200 shadow-lg transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60"
              >
                <Download size={14} className="text-amber-300 shrink-0" />
                <span>{isDownloading ? 'Gerando Imagem...' : 'Baixar Cartão'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#065266] to-cyan-700 hover:from-cyan-700 hover:to-cyan-600 border border-cyan-400/30 text-[11px] font-black uppercase tracking-widest text-white shadow-lg transition-all cursor-pointer"
              >
                Continuar para o Login
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SnowFlake {
  left: string;
  size: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: string;
  variant?: 'snow' | 'red' | 'gold';
}

const LOGIN_SNOW_FLAKES: SnowFlake[] = [
  { left: '6%', size: 'w-1.5 h-1.5', duration: '15s', delay: '-2s', drift: '14px', opacity: '0.45' },
  { left: '14%', size: 'w-1 h-1', duration: '19s', delay: '-8s', drift: '-10px', opacity: '0.35' },
  { left: '22%', size: 'w-2 h-2', duration: '17s', delay: '-4s', drift: '18px', opacity: '0.5' },
  { left: '31%', size: 'w-1 h-1', duration: '21s', delay: '-11s', drift: '-14px', opacity: '0.32' },
  { left: '42%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-6s', drift: '12px', opacity: '0.4' },
  { left: '53%', size: 'w-1 h-1', duration: '20s', delay: '-14s', drift: '-12px', opacity: '0.32' },
  { left: '64%', size: 'w-2 h-2', duration: '18s', delay: '-3s', drift: '16px', opacity: '0.46' },
  { left: '74%', size: 'w-1.5 h-1.5', duration: '14s', delay: '-9s', drift: '-16px', opacity: '0.42' },
  { left: '84%', size: 'w-1 h-1', duration: '22s', delay: '-5s', drift: '10px', opacity: '0.35' },
  { left: '93%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-12s', drift: '-12px', opacity: '0.42' },
  { left: '18%', size: 'w-1 h-1', duration: '23s', delay: '-16s', drift: '20px', opacity: '0.3' },
  { left: '69%', size: 'w-1.5 h-1.5', duration: '17.5s', delay: '-1s', drift: '14px', opacity: '0.38' },
];

export const LoginChristmasBackdrop: React.FC = () => (
  <div className="absolute inset-0 z-[5] overflow-hidden pointer-events-none select-none no-print" aria-hidden="true">
    {/* Neve sutil e elegante ao fundo */}
    {LOGIN_SNOW_FLAKES.map((flake, idx) => (
      <span
        key={idx}
        style={
          {
            left: flake.left,
            '--snow-duration': flake.duration,
            '--snow-drift': flake.drift,
            '--snow-opacity': flake.opacity,
            animationDelay: flake.delay,
          } as React.CSSProperties
        }
        className={`absolute -top-4 rounded-full bg-white/90 shadow-[0_0_6px_rgba(255,255,255,0.65)] animate-christmas-snow ${flake.size}`}
      />
    ))}

    {/* Arranjo de pinheiro e luzes no canto superior direito */}
    <img
      src={pineGarlandImg}
      alt=""
      referrerPolicy="no-referrer"
      className="absolute -top-5 -right-6 w-44 sm:w-56 lg:w-72 h-auto opacity-85 drop-shadow-[0_10px_24px_rgba(0,0,0,0.6)]"
    />

    {/* Arranjo espelhado discreto no canto superior esquerdo */}
    <img
      src={pineGarlandImg}
      alt=""
      referrerPolicy="no-referrer"
      className="hidden sm:block absolute -top-5 -left-6 w-40 lg:w-60 h-auto scale-x-[-1] opacity-75 drop-shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
    />

    {/* Enfeite pendente azul-petróleo e dourado balançando suavemente */}
    <div className="hidden md:block absolute top-0 left-10 lg:left-20 animate-christmas-sway">
      <img
        src={tealBaubleImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-16 lg:w-20 h-auto drop-shadow-[0_12px_20px_rgba(0,0,0,0.6)] opacity-90"
      />
    </div>
  </div>
);

export const LoginCafeteriaTreeShowcase: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      {/* Desktop / Tablet / Split Preview (sm+): Árvore solta diretamente no cenário, rodeada de presentes */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ler a mensagem de Natal da Manupackaging"
        className="hidden sm:flex flex-col items-center justify-end relative group cursor-pointer focus:outline-none no-print shrink-0 pt-2 pb-1"
      >
        <div className="relative flex items-end justify-center">
          {/* Halo de luz suave no chão sob a árvore e presentes */}
          <div
            className="absolute -bottom-2 inset-x-4 h-10 rounded-full blur-xl pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(251, 191, 36, 0.28) 0%, rgba(6, 182, 212, 0.16) 55%, transparent 80%)',
            }}
          />

          {/* Presentes à esquerda */}
          <div className="relative z-20 -mr-7 md:-mr-8 lg:-mr-9 mb-0.5 transition-transform duration-300 group-hover:-translate-x-0.5">
            <GiftClusterLeftSvg />
          </div>

          {/* Árvore do refeitório iluminada */}
          <div className="relative z-10 transition-transform duration-500 group-hover:scale-[1.03]">
            <CafeteriaTreeVisual imgClassName="h-[255px] md:h-[325px] lg:h-[395px] w-[113px] md:w-[144px] lg:w-[175px]" />
          </div>

          {/* Presentes à direita */}
          <div className="relative z-20 -ml-7 md:-ml-8 lg:-ml-9 mb-0.5 transition-transform duration-300 group-hover:translate-x-0.5">
            <GiftClusterRightSvg />
          </div>
        </div>

        {/* Texto limpo apenas com "Boas Festas" sem card */}
        <span className="mt-2 inline-flex items-center gap-1.5 text-xs md:text-sm lg:text-base font-black uppercase tracking-[0.22em] text-amber-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] group-hover:text-amber-200 transition-colors">
          <Sparkles size={14} className="text-amber-300 shrink-0" />
          <span>Boas Festas</span>
          <Sparkles size={14} className="text-amber-300 shrink-0" />
        </span>
      </button>

      {/* Mobile (< 640px): Árvore solta no canto inferior direito com apenas "Boas Festas" */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ler a mensagem de Natal da Manupackaging"
        className="sm:hidden fixed bottom-2.5 right-3 z-30 flex flex-col items-center cursor-pointer active:scale-95 transition-transform no-print focus:outline-none"
      >
        <div className="relative flex items-end justify-center">
          <img
            src={cafeteriaTreeImg}
            alt="Boas Festas Manupackaging"
            referrerPolicy="no-referrer"
            className="h-16 w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
          />
        </div>
        <span className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] -mt-0.5 flex items-center gap-0.5">
          <Sparkles size={9} /> Boas Festas
        </span>
      </button>

      <ChristmasMessageModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};

const APP_SNOW_PARTICLES: SnowFlake[] = [
  { left: '4%', size: 'w-2 h-2', duration: '14s', delay: '-2s', drift: '18px', opacity: '0.68', variant: 'snow' },
  { left: '10%', size: 'w-1.5 h-1.5', duration: '18s', delay: '-9s', drift: '-12px', opacity: '0.52', variant: 'red' },
  { left: '17%', size: 'w-2.5 h-2.5', duration: '16s', delay: '-5s', drift: '22px', opacity: '0.65', variant: 'snow' },
  { left: '24%', size: 'w-1.5 h-1.5', duration: '21s', delay: '-13s', drift: '-16px', opacity: '0.58', variant: 'gold' },
  { left: '31%', size: 'w-2 h-2', duration: '15s', delay: '-1s', drift: '14px', opacity: '0.65', variant: 'snow' },
  { left: '39%', size: 'w-1.5 h-1.5', duration: '19s', delay: '-11s', drift: '-18px', opacity: '0.52', variant: 'red' },
  { left: '46%', size: 'w-2 h-2', duration: '17s', delay: '-7s', drift: '16px', opacity: '0.62', variant: 'snow' },
  { left: '54%', size: 'w-1.5 h-1.5', duration: '22s', delay: '-15s', drift: '-14px', opacity: '0.54', variant: 'gold' },
  { left: '61%', size: 'w-2.5 h-2.5', duration: '15.5s', delay: '-3s', drift: '20px', opacity: '0.68', variant: 'snow' },
  { left: '68%', size: 'w-1.5 h-1.5', duration: '18.5s', delay: '-10s', drift: '-15px', opacity: '0.54', variant: 'red' },
  { left: '76%', size: 'w-2 h-2', duration: '16.5s', delay: '-6s', drift: '12px', opacity: '0.65', variant: 'snow' },
  { left: '83%', size: 'w-1.5 h-1.5', duration: '20s', delay: '-14s', drift: '-16px', opacity: '0.55', variant: 'gold' },
  { left: '90%', size: 'w-2 h-2', duration: '14.5s', delay: '-4s', drift: '14px', opacity: '0.65', variant: 'snow' },
  { left: '96%', size: 'w-1.5 h-1.5', duration: '17.5s', delay: '-8s', drift: '-10px', opacity: '0.5', variant: 'red' },
];

export const ChristmasHollySvg: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none ${className}`}
    aria-hidden="true"
  >
    {/* Folhas de azevinho */}
    <path
      d="M31 32 C22 25, 13 24, 8 28 C12 31, 12 36, 9 40 C15 41, 22 39, 31 32 Z"
      fill="#15803d"
      stroke="#14532d"
      strokeWidth="1.5"
    />
    <path
      d="M33 32 C42 25, 51 24, 56 28 C52 31, 52 36, 55 40 C49 41, 42 39, 33 32 Z"
      fill="#16a34a"
      stroke="#14532d"
      strokeWidth="1.5"
    />
    <path
      d="M32 30 C26 20, 26 12, 32 7 C34 12, 37 13, 39 11 C39 17, 37 24, 32 30 Z"
      fill="#22c55e"
      stroke="#14532d"
      strokeWidth="1.5"
    />
    {/* Frutinhas vermelhas */}
    <circle cx="29" cy="34" r="4.2" fill="#dc2626" />
    <circle cx="35" cy="34" r="4.2" fill="#b91c1c" />
    <circle cx="32" cy="29.5" r="4.4" fill="#ef4444" />
    <circle cx="28" cy="32.5" r="1.2" fill="#fecaca" />
    <circle cx="34" cy="32.5" r="1.2" fill="#fecaca" />
    <circle cx="31" cy="28" r="1.3" fill="#fecaca" />
  </svg>
);

/**
 * Enfeites travados na barra superior (<header>):
 * - Fita sutil natalina (vermelho/dourado) na borda inferior do cabeçalho
 * - Ramo de pinheiro natalino e bolinha com laço vermelho balançando no canto superior direito
 */
export const HeaderBottomChristmasDecor: React.FC = () => (
  <div className="pointer-events-none select-none no-print" aria-hidden="true">
    {/* Fita natalina discreta vermelho e dourado colada sob a barra superior */}
    <div className="absolute top-full inset-x-0 h-[2px] bg-gradient-to-r from-red-600/45 via-amber-400/60 to-emerald-600/45 pointer-events-none" />

    {/* Ramo natalino discreto travado no canto superior direito logo abaixo da barra */}
    <div className="hidden md:block absolute top-full right-0 w-28 lg:w-36 h-28 overflow-hidden pointer-events-none">
      <img
        src={pineGarlandImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-auto translate-x-3 -translate-y-1 opacity-80 drop-shadow-[0_6px_12px_rgba(0,0,0,0.2)]"
      />
    </div>

    {/* Bolinha natalina com laço vermelho pendurada e balançando travada na barra superior */}
    <div className="hidden sm:block absolute top-full right-4 md:right-7 pointer-events-none animate-christmas-sway">
      <img
        src={tealBaubleImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-10 md:w-12 h-auto opacity-95 drop-shadow-[0_8px_14px_rgba(6,82,102,0.32)]"
      />
    </div>
  </div>
);

/**
 * Efeito ambiente leve de neve e flocos vermelhos/dourados caindo suavemente no sistema aberto.
 */
export const AppSnowfallOverlay: React.FC = () => (
  <div className="fixed inset-0 z-10 overflow-hidden pointer-events-none select-none no-print" aria-hidden="true">
    {APP_SNOW_PARTICLES.map((flake, idx) => {
      const toneClass =
        flake.variant === 'red'
          ? 'bg-red-500/50 shadow-[0_0_8px_rgba(220,38,38,0.4)]'
          : flake.variant === 'gold'
            ? 'bg-amber-400/60 shadow-[0_0_8px_rgba(245,158,11,0.45)]'
            : 'bg-sky-200/80 ring-1 ring-white/90 shadow-[0_0_7px_rgba(56,189,248,0.4)]';
      return (
        <span
          key={idx}
          style={
            {
              left: flake.left,
              '--snow-duration': flake.duration,
              '--snow-drift': flake.drift,
              '--snow-opacity': flake.opacity,
              animationDelay: flake.delay,
            } as React.CSSProperties
          }
          className={`absolute -top-4 rounded-full animate-christmas-snow ${flake.size} ${toneClass}`}
        />
      );
    })}
  </div>
);

const PROJECTION_SNOW_FLAKES: SnowFlake[] = [
  { left: '7%', size: 'w-1.5 h-1.5', duration: '18s', delay: '-3s', drift: '14px', opacity: '0.32', variant: 'snow' },
  { left: '19%', size: 'w-1 h-1', duration: '22s', delay: '-9s', drift: '-12px', opacity: '0.28', variant: 'gold' },
  { left: '31%', size: 'w-1.5 h-1.5', duration: '19s', delay: '-5s', drift: '16px', opacity: '0.3', variant: 'snow' },
  { left: '44%', size: 'w-1 h-1', duration: '24s', delay: '-14s', drift: '-10px', opacity: '0.26', variant: 'snow' },
  { left: '57%', size: 'w-1.5 h-1.5', duration: '20s', delay: '-2s', drift: '12px', opacity: '0.3', variant: 'gold' },
  { left: '69%', size: 'w-1 h-1', duration: '23s', delay: '-11s', drift: '-14px', opacity: '0.28', variant: 'snow' },
  { left: '81%', size: 'w-1.5 h-1.5', duration: '17s', delay: '-7s', drift: '14px', opacity: '0.32', variant: 'snow' },
  { left: '92%', size: 'w-1 h-1', duration: '21s', delay: '-15s', drift: '-10px', opacity: '0.26', variant: 'gold' },
];

/**
 * Decoração natalina sutil para o cabeçalho da Gestão Visual (TV e Sistema):
 * - Ramos de pinheiro natalino nas extremidades (sem pontinhos piscando)
 * - Bolinha natalina discreta com laço vermelho no canto direito
 */
export const ProjectionHeaderChristmasDecor: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none no-print" aria-hidden="true">
    <img
      src={pineGarlandImg}
      alt=""
      referrerPolicy="no-referrer"
      className="hidden sm:block absolute -top-3 -right-3 w-28 md:w-36 h-auto opacity-55 drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)]"
    />
    <img
      src={pineGarlandImg}
      alt=""
      referrerPolicy="no-referrer"
      className="hidden lg:block absolute -top-3 left-48 w-28 h-auto scale-x-[-1] opacity-30"
    />
    <div className="hidden md:block absolute top-1 right-2 animate-christmas-sway opacity-75">
      <img
        src={tealBaubleImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-8 h-auto drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)]"
      />
    </div>
  </div>
);

/**
 * Enfeites natalinos para caracterizar por completo a tela de Avisos de RH na Gestão Visual.
 */
export const RhChristmasSlideDecor: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none no-print" aria-hidden="true">
    <img
      src={pineGarlandImg}
      alt=""
      referrerPolicy="no-referrer"
      className="absolute -top-4 -right-4 w-36 sm:w-44 md:w-52 h-auto opacity-70 drop-shadow-[0_8px_18px_rgba(0,0,0,0.5)]"
    />
    <img
      src={pineGarlandImg}
      alt=""
      referrerPolicy="no-referrer"
      className="hidden sm:block absolute -top-4 -left-4 w-32 md:w-44 h-auto scale-x-[-1] opacity-55 drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
    />
    <div className="hidden md:block absolute top-0 left-12 animate-christmas-sway">
      <img
        src={tealBaubleImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-11 lg:w-14 h-auto opacity-90 drop-shadow-[0_8px_14px_rgba(0,0,0,0.5)]"
      />
    </div>
    <div className="hidden lg:block absolute top-0 right-16 animate-christmas-sway" style={{ animationDelay: '-2.2s' }}>
      <img
        src={tealBaubleImg}
        alt=""
        referrerPolicy="no-referrer"
        className="w-10 lg:w-12 h-auto opacity-85 drop-shadow-[0_8px_14px_rgba(0,0,0,0.5)]"
      />
    </div>
  </div>
);

/**
 * Árvore de Natal animada com luzes e presentes (idêntica à tela de login) para exibição no slide de RH.
 */
export const RhChristmasTreeShowcase: React.FC<{ caption?: string }> = ({ caption }) => (
  <div className="relative w-full h-full flex flex-col items-center justify-center p-2.5 sm:p-3 overflow-hidden select-none">
    {/* Brilho ambiente natalino */}
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, rgba(251, 191, 36, 0.2) 0%, rgba(6, 182, 212, 0.14) 45%, rgba(4, 17, 30, 0.92) 85%)',
      }}
    />

    <div className="relative z-10 flex items-end justify-center my-auto">
      <div
        className="absolute -bottom-2 inset-x-4 h-10 rounded-full blur-xl pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(251, 191, 36, 0.35) 0%, rgba(6, 182, 212, 0.18) 55%, transparent 80%)',
        }}
      />
      <div className="relative z-20 -mr-6 sm:-mr-7 mb-0.5">
        <GiftClusterLeftSvg className="w-14 sm:w-18 md:w-20" />
      </div>
      <div className="relative z-10">
        <CafeteriaTreeVisual imgClassName="h-[165px] sm:h-[200px] md:h-[230px] xl:h-[275px] w-[73px] sm:w-[88px] md:w-[102px] xl:w-[122px]" />
      </div>
      <div className="relative z-20 -ml-6 sm:-ml-7 mb-0.5">
        <GiftClusterRightSvg className="w-12 sm:w-16 md:w-18" />
      </div>
    </div>

    <div className="relative z-20 mt-1.5 flex flex-col items-center gap-0.5 shrink-0">
      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm md:text-base font-black uppercase tracking-[0.22em] text-amber-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
        <Sparkles size={14} className="text-amber-300 shrink-0" />
        <span>Boas Festas</span>
        <Sparkles size={14} className="text-amber-300 shrink-0" />
      </span>
      {caption && (
        <span className="text-[10px] sm:text-[11px] font-bold text-cyan-100/80 text-center">
          {caption}
        </span>
      )}
    </div>
  </div>
);

/**
 * Flocos discretos de neve e brilho dourado no painel de Gestão Visual,
 * preservando 100% da legibilidade dos gráficos e indicadores na TV.
 */
export const ProjectionSnowfallOverlay: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none no-print" aria-hidden="true">
    {PROJECTION_SNOW_FLAKES.map((flake, idx) => {
      const toneClass =
        flake.variant === 'gold'
          ? 'bg-amber-300/65 shadow-[0_0_6px_rgba(251,191,36,0.45)]'
          : 'bg-sky-200/75 ring-1 ring-white/80 shadow-[0_0_6px_rgba(125,211,252,0.45)]';
      return (
        <span
          key={idx}
          style={
            {
              left: flake.left,
              '--snow-duration': flake.duration,
              '--snow-drift': flake.drift,
              '--snow-opacity': flake.opacity,
              animationDelay: flake.delay,
            } as React.CSSProperties
          }
          className={`absolute -top-4 rounded-full animate-christmas-snow ${flake.size} ${toneClass}`}
        />
      );
    })}
  </div>
);

const PARADE_SPRITE_URL = '/assets/bonequinhos-parade-sprite.webp';
const PARADE_SPRITE_COLS = 10;
const PARADE_SPRITE_ROWS = 6;
const PARADE_TOTAL_CHARACTERS = 60;

interface CharChoreography {
  anim: string;
  baseDur: number;
  ease: string;
  centerOrigin?: boolean;
  isMoonwalk?: boolean;
}

const CHAR_CHOREOGRAPHIES: CharChoreography[] = [
  { anim: 'char-march', baseDur: 0.92, ease: 'ease-in-out' },
  { anim: 'char-joy-hop', baseDur: 1.25, ease: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { anim: 'char-waddle', baseDur: 1.05, ease: 'ease-in-out' },
  { anim: 'char-pirouette', baseDur: 2.35, ease: 'ease-in-out' },
  { anim: 'char-samba', baseDur: 0.85, ease: 'ease-in-out' },
  { anim: 'char-cartwheel', baseDur: 2.6, ease: 'ease-in-out', centerOrigin: true },
  { anim: 'char-moonwalk', baseDur: 1.15, ease: 'ease-in-out', isMoonwalk: true },
  { anim: 'char-pogo', baseDur: 1.45, ease: 'cubic-bezier(0.28, 0.84, 0.42, 1)' },
  { anim: 'char-tiptoe', baseDur: 1.55, ease: 'ease-in-out' },
  { anim: 'char-sprint', baseDur: 0.72, ease: 'ease-in-out' },
  { anim: 'char-disco', baseDur: 1.32, ease: 'ease-in-out' },
  { anim: 'char-kangaroo', baseDur: 1.38, ease: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  { anim: 'char-jelly', baseDur: 0.98, ease: 'ease-in-out' },
  { anim: 'char-rock', baseDur: 1.18, ease: 'ease-in-out' },
  { anim: 'char-skate', baseDur: 1.75, ease: 'ease-in-out' },
  { anim: 'char-robot', baseDur: 1.65, ease: 'linear' },
  { anim: 'char-peekaboo', baseDur: 1.85, ease: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
  { anim: 'char-zigzag', baseDur: 1.08, ease: 'ease-in-out' },
  { anim: 'char-bow-spin', baseDur: 2.8, ease: 'ease-in-out' },
  { anim: 'char-celebrate', baseDur: 1.42, ease: 'ease-in-out' },
];

const TRAVEL_LANES = [
  { anim: 'parade-walk-ltr', rtl: false },
  { anim: 'parade-walk-rtl', rtl: true },
  { anim: 'parade-pause-ltr', rtl: false },
  { anim: 'parade-pause-rtl', rtl: true },
  { anim: 'parade-sprint-ltr', rtl: false },
  { anim: 'parade-hitch-rtl', rtl: true },
];

interface ParadeWalkerSpec {
  id: number;
  col: number;
  row: number;
  travelAnim: string;
  travelDur: string;
  travelDelay: string;
  flipX: boolean;
  moveAnim: string;
  moveDur: string;
  moveDelay: string;
  moveEase: string;
  centerOrigin: boolean;
  widthPx: number;
  heightPx: number;
  zIndex: number;
  hasSparkleAccent: boolean;
}

const PARADE_WALKERS: ParadeWalkerSpec[] = Array.from({ length: PARADE_TOTAL_CHARACTERS }, (_, idx) => {
  const choreo = CHAR_CHOREOGRAPHIES[idx % CHAR_CHOREOGRAPHIES.length];
  const waveTier = Math.floor(idx / CHAR_CHOREOGRAPHIES.length); // 0, 1, 2
  const lane = TRAVEL_LANES[(idx + waveTier * 2) % TRAVEL_LANES.length];

  const travelDurSec = 42 + ((idx * 7 + waveTier * 5) % 23);
  const phaseFraction = (idx * 0.61803398875) % 1;
  const travelDelaySec = -(phaseFraction * travelDurSec);

  const speedFactor = waveTier === 0 ? 1 : waveTier === 1 ? 0.84 : 1.18;
  const moveDurSec = +(choreo.baseDur * speedFactor).toFixed(2);
  const moveDelaySec = -(((idx * 0.37) % moveDurSec)).toFixed(2);

  const flipX = choreo.isMoonwalk ? !lane.rtl : lane.rtl;
  const heightPx = 24 + (idx % 4); // 24px a 27px (célula 64x96 com margem -> ~22px-25px reais)
  const widthPx = +((heightPx * 64) / 96).toFixed(2);

  return {
    id: idx + 1,
    col: idx % PARADE_SPRITE_COLS,
    row: Math.floor(idx / PARADE_SPRITE_COLS),
    travelAnim: lane.anim,
    travelDur: `${travelDurSec}s`,
    travelDelay: `${travelDelaySec.toFixed(2)}s`,
    flipX,
    moveAnim: choreo.anim,
    moveDur: `${moveDurSec}s`,
    moveDelay: `${moveDelaySec}s`,
    moveEase: choreo.ease,
    centerOrigin: Boolean(choreo.centerOrigin),
    widthPx,
    heightPx,
    zIndex: 10 + (idx % 5),
    hasSparkleAccent: idx % 5 === 0,
  };
});

/**
 * Desfile animado de natal no rodapé da Gestão Visual com todos os 60 bonequinhos
 * pequenininhos carregados em uma única sprite sheet otimizada (1 requisição HTTP).
 */
export const FooterChristmasParade: React.FC = () => (
  <div
    className="relative w-full h-[32px] sm:h-[35px] overflow-hidden border-b border-white/15 bg-gradient-to-b from-[#00283A]/75 via-[#003E58]/70 to-[#004E6E]/65 pointer-events-none select-none no-print"
    aria-hidden="true"
  >
    {/* Brilho sutil de neve / pista iluminada no chão do rodapé */}
    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-cyan-200/30 via-white/60 to-amber-200/35" />
    <div className="absolute inset-x-0 bottom-[3px] h-2 bg-gradient-to-t from-cyan-100/12 to-transparent" />

    {PARADE_WALKERS.map((walker) => {
      const bgPosX = ((walker.col / (PARADE_SPRITE_COLS - 1)) * 100).toFixed(4);
      const bgPosY = ((walker.row / (PARADE_SPRITE_ROWS - 1)) * 100).toFixed(4);
      return (
        <div
          key={walker.id}
          className="parade-lane absolute bottom-[2px] left-0 flex flex-col items-center"
          style={
            {
              '--parade-travel-anim': walker.travelAnim,
              '--parade-travel-dur': walker.travelDur,
              '--parade-travel-delay': walker.travelDelay,
              zIndex: walker.zIndex,
            } as React.CSSProperties
          }
        >
          <div
            style={{
              transform: walker.flipX ? 'scaleX(-1)' : 'scaleX(1)',
            }}
          >
            <div
              className={`parade-actor relative flex items-end justify-center ${
                walker.centerOrigin ? 'parade-actor-center-origin' : ''
              }`}
              style={
                {
                  '--char-move-anim': walker.moveAnim,
                  '--char-move-dur': walker.moveDur,
                  '--char-move-delay': walker.moveDelay,
                  '--char-move-ease': walker.moveEase,
                } as React.CSSProperties
              }
            >
              {walker.hasSparkleAccent && (
                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-300/90 shadow-[0_0_5px_rgba(253,224,71,0.95)] animate-christmas-twinkle" />
              )}
              <div
                className="parade-sprite-cell drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
                style={{
                  width: `${walker.widthPx}px`,
                  height: `${walker.heightPx}px`,
                  backgroundImage: `url('${PARADE_SPRITE_URL}')`,
                  backgroundSize: `${PARADE_SPRITE_COLS * 100}% ${PARADE_SPRITE_ROWS * 100}%`,
                  backgroundPosition: `${bgPosX}% ${bgPosY}%`,
                  backgroundRepeat: 'no-repeat',
                }}
              />
            </div>
          </div>
          {/* Sombrinha de contato no chão da pista */}
          <span className="-mt-[2px] w-3.5 h-[2.5px] rounded-full bg-slate-950/50 blur-[0.6px]" />
        </div>
      );
    })}
  </div>
);




