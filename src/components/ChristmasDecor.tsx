import React, { useEffect, useState } from 'react';
import { Sparkles, X, Minimize2, Maximize2 } from 'lucide-react';

const CHRISTMAS_WIDGET_STORAGE_KEY = 'manupack_christmas_tree_minimized_2026';

interface SantaHatSvgProps {
  className?: string;
}

export const SantaHatSvg: React.FC<SantaHatSvgProps> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 64 56"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none drop-shadow-[0_3px_5px_rgba(0,0,0,0.4)] no-print ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="santaHatVelvet" x1="12" y1="8" x2="48" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="52%" stopColor="#dc2626" />
        <stop offset="100%" stopColor="#991b1b" />
      </linearGradient>
      <linearGradient id="santaHatFur" x1="8" y1="38" x2="54" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#e2e8f0" />
      </linearGradient>
    </defs>
    {/* Corpo do gorro dobrado */}
    <path
      d="M11 40C12 22 22 9 37 10C45 10.5 52 16 55 24C51 23 47 24 44 27C43 22 39 19 34 19C28 19 25 26 45 38L11 40Z"
      fill="url(#santaHatVelvet)"
    />
    {/* Dobrinha de sombra elegante */}
    <path
      d="M35 12C43 13 49 18 53 24C49 23.5 46 25 44 27C43 21 39 17 34 16.5C34.2 14.5 34.6 13 35 12Z"
      fill="#7f1d1d"
      opacity="0.35"
    />
    {/* Pompom fofo */}
    <circle cx="55.5" cy="25.5" r="5.5" fill="url(#santaHatFur)" />
    <circle cx="54" cy="24" r="2" fill="#ffffff" opacity="0.9" />
    {/* Barra de pelúcia branca */}
    <path
      d="M7.5 41.5C7.5 38.2 10.2 35.8 13.5 36.2C16.2 35.2 19.6 35.4 22.2 36.4C25.4 35.2 29.5 35.3 32.8 36.5C36.1 35.5 39.8 35.7 42.6 36.8C45.8 36.4 48.2 38.8 48.2 42.1C48.2 45.3 45.5 47.6 42.2 47.2C39.2 48.1 35.5 48.1 32.6 47.1C29.4 48.2 25.4 48.2 22.3 47.1C19.2 48.1 15.6 47.9 12.8 46.9C9.8 47.2 7.5 44.8 7.5 41.5Z"
      fill="url(#santaHatFur)"
    />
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
  showCaption?: boolean;
  compact?: boolean;
}

export const CafeteriaTreeVisual: React.FC<CafeteriaTreeVisualProps> = ({
  imgClassName = 'h-72 w-auto',
  compact = false,
}) => {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div className="flex flex-col items-center justify-center p-4 text-amber-300">
        <Sparkles className="w-8 h-8" />
      </div>
    );
  }

  return (
    <div className="relative inline-flex items-center justify-center select-none">
      {/* Aura luminosa quente + ciano institucional atrás dos rolos de stretch */}
      <div
        className="absolute inset-x-0 top-[8%] bottom-[4%] rounded-full blur-2xl pointer-events-none animate-christmas-aura"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(252, 211, 77, 0.38) 0%, rgba(6, 182, 212, 0.22) 52%, transparent 75%)',
        }}
      />
      {/* Halo suave na estrela dourada */}
      <div
        className="absolute -top-1 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full blur-xl pointer-events-none animate-christmas-twinkle"
        style={{
          background: 'radial-gradient(circle, rgba(254, 240, 138, 0.72) 0%, transparent 72%)',
        }}
      />

      <div className="relative inline-block">
        <img
          src="/assets/christmas/cafeteria-tree.png"
          alt="Árvore de Natal do Refeitório Manupackaging"
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={`relative z-10 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)] ${imgClassName}`}
        />

        {/* Pontos sutis de pisca-pisca sobre a árvore */}
        <div className="absolute inset-0 z-20 pointer-events-none" aria-hidden="true">
          {(compact ? TREE_TWINKLE_SPOTS.slice(0, 6) : TREE_TWINKLE_SPOTS).map((spot, idx) => {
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
};

interface CafeteriaTreeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CafeteriaTreeModal: React.FC<CafeteriaTreeModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100005] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Árvore de Natal do Refeitório Manupackaging"
    >
      <div
        className="relative w-full max-w-lg rounded-[2rem] bg-gradient-to-b from-[#0c1e33] via-[#081728] to-[#06111e] border border-amber-300/30 shadow-[0_25px_70px_rgba(0,0,0,0.85),0_0_45px_rgba(6,182,212,0.2)] overflow-hidden text-white px-6 py-7 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Guirlandas sutis nos cantos do modal */}
        <img
          src="/assets/christmas/pine-garland.png"
          alt=""
          referrerPolicy="no-referrer"
          className="absolute -top-4 -right-4 w-36 sm:w-44 h-auto opacity-85 pointer-events-none select-none"
        />
        <img
          src="/assets/christmas/pine-garland.png"
          alt=""
          referrerPolicy="no-referrer"
          className="absolute -top-4 -left-4 w-32 sm:w-40 h-auto opacity-70 scale-x-[-1] pointer-events-none select-none"
        />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Fechar visualização"
        >
          <X size={17} />
        </button>

        <div className="relative z-10 flex flex-col items-center text-center mt-2">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.22em] text-amber-300 mb-1">
            <Sparkles size={13} className="text-amber-300" />
            <span>Natal Manupackaging</span>
          </div>
          <h3 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white">
            Nossa Árvore do Refeitório
          </h3>
          <p className="text-[11px] sm:text-xs text-cyan-100/80 max-w-sm mt-1 leading-relaxed">
            Feita com rolos de filme stretch da nossa produção, união e dedicação de toda a equipe. Boas Festas!
          </p>

          <div className="my-5 flex items-center justify-center">
            <CafeteriaTreeVisual imgClassName="h-[290px] sm:h-[360px] w-auto" />
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#065266] to-cyan-700 hover:from-cyan-700 hover:to-cyan-600 border border-cyan-400/30 text-[11px] font-black uppercase tracking-widest text-white shadow-lg transition-all cursor-pointer"
          >
            Voltar ao Sistema
          </button>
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
}

const SNOW_FLAKES: SnowFlake[] = [
  { left: '6%', size: 'w-1.5 h-1.5', duration: '15s', delay: '-2s', drift: '14px', opacity: '0.35' },
  { left: '14%', size: 'w-1 h-1', duration: '19s', delay: '-8s', drift: '-10px', opacity: '0.28' },
  { left: '22%', size: 'w-2 h-2', duration: '17s', delay: '-4s', drift: '18px', opacity: '0.42' },
  { left: '31%', size: 'w-1 h-1', duration: '21s', delay: '-11s', drift: '-14px', opacity: '0.25' },
  { left: '42%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-6s', drift: '12px', opacity: '0.32' },
  { left: '53%', size: 'w-1 h-1', duration: '20s', delay: '-14s', drift: '-12px', opacity: '0.26' },
  { left: '64%', size: 'w-2 h-2', duration: '18s', delay: '-3s', drift: '16px', opacity: '0.38' },
  { left: '74%', size: 'w-1.5 h-1.5', duration: '14s', delay: '-9s', drift: '-16px', opacity: '0.34' },
  { left: '84%', size: 'w-1 h-1', duration: '22s', delay: '-5s', drift: '10px', opacity: '0.28' },
  { left: '93%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-12s', drift: '-12px', opacity: '0.36' },
  { left: '18%', size: 'w-1 h-1', duration: '23s', delay: '-16s', drift: '20px', opacity: '0.22' },
  { left: '69%', size: 'w-1.5 h-1.5', duration: '17.5s', delay: '-1s', drift: '14px', opacity: '0.3' },
];

export const LoginChristmasBackdrop: React.FC = () => (
  <div className="absolute inset-0 z-[5] overflow-hidden pointer-events-none select-none no-print" aria-hidden="true">
    {/* Neve sutil e elegante ao fundo */}
    {SNOW_FLAKES.map((flake, idx) => (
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
      src="/assets/christmas/pine-garland.png"
      alt=""
      referrerPolicy="no-referrer"
      className="absolute -top-5 -right-6 w-44 sm:w-56 lg:w-72 h-auto opacity-85 drop-shadow-[0_10px_24px_rgba(0,0,0,0.6)]"
    />

    {/* Arranjo espelhado discreto no canto superior esquerdo */}
    <img
      src="/assets/christmas/pine-garland.png"
      alt=""
      referrerPolicy="no-referrer"
      className="hidden sm:block absolute -top-5 -left-6 w-40 lg:w-60 h-auto scale-x-[-1] opacity-75 drop-shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
    />

    {/* Enfeite pendente azul-petróleo e dourado balançando suavemente */}
    <div className="hidden md:block absolute top-0 left-10 lg:left-20 animate-christmas-sway">
      <img
        src="/assets/christmas/teal-bauble.png"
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
      {/* Desktop / Tablet: Vitrine lateral equilibrada ao lado do card de login */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ampliar a Árvore de Natal do Refeitório"
        className="hidden md:flex flex-col items-center justify-center px-5 py-5 rounded-[2.25rem] bg-[#0c1a2e]/65 hover:bg-[#0c1a2e]/80 backdrop-blur-xl border border-amber-300/25 hover:border-amber-300/45 shadow-[0_0_50px_rgba(251,191,36,0.12),0_20px_50px_rgba(0,0,0,0.75)] transition-all duration-300 group cursor-pointer no-print shrink-0"
      >
        <div className="relative">
          <CafeteriaTreeVisual imgClassName="h-[300px] lg:h-[365px] w-auto transition-transform duration-500 group-hover:scale-[1.02]" />
        </div>
        <div className="mt-2.5 text-center border-t border-cyan-500/20 pt-2.5 w-full max-w-[200px]">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300 flex items-center justify-center gap-1">
            <Sparkles size={11} className="text-amber-300 shrink-0" />
            <span>Boas Festas</span>
          </p>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-white mt-0.5">
            Árvore do Refeitório
          </p>
          <p className="text-[9px] font-semibold uppercase tracking-widest text-cyan-300/75 mt-0.5">
            Toque para ampliar
          </p>
        </div>
      </button>

      {/* Mobile: Miniatura discreta no canto inferior direito da tela de login sem causar scroll */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Ver Árvore do Refeitório"
        className="md:hidden fixed bottom-3 right-3 z-20 flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-2xl bg-[#0c1a2e]/90 backdrop-blur-md border border-amber-300/35 shadow-[0_8px_24px_rgba(0,0,0,0.65)] text-left cursor-pointer active:scale-95 transition-transform no-print"
      >
        <img
          src="/assets/christmas/cafeteria-tree.png"
          alt="Árvore do Refeitório"
          referrerPolicy="no-referrer"
          className="h-11 w-auto object-contain drop-shadow"
        />
        <div className="leading-tight">
          <p className="text-[8px] font-black uppercase tracking-widest text-amber-300 flex items-center gap-1">
            <Sparkles size={9} /> Boas Festas
          </p>
          <p className="text-[9.5px] font-black uppercase tracking-tight text-white">
            Árvore do Refeitório
          </p>
        </div>
      </button>

      <CafeteriaTreeModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};

export const AppCornerChristmasWidget: React.FC = () => {
  const [isMinimized, setIsMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHRISTMAS_WIDGET_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isModalOpen, setIsModalOpen] = useState(false);

  const toggleMinimized = (next: boolean) => {
    setIsMinimized(next);
    try {
      localStorage.setItem(CHRISTMAS_WIDGET_STORAGE_KEY, String(next));
    } catch {
      // ignore storage failure
    }
  };

  return (
    <>
      {/* Enfeite sutil pendurado na borda direita abaixo do cabeçalho em telas grandes */}
      <div
        className="hidden xl:block fixed top-[68px] right-7 z-30 pointer-events-none select-none animate-christmas-sway no-print"
        aria-hidden="true"
      >
        <img
          src="/assets/christmas/teal-bauble.png"
          alt=""
          referrerPolicy="no-referrer"
          className="w-11 h-auto opacity-85 drop-shadow-[0_6px_12px_rgba(6,82,102,0.28)]"
        />
      </div>

      {/* Cantinho de Natal com a Árvore Oficial do Refeitório */}
      <div className="fixed bottom-20 right-3 md:bottom-5 md:right-5 z-30 no-print select-none">
        {isMinimized ? (
          <button
            type="button"
            onClick={() => toggleMinimized(false)}
            title="Mostrar Árvore de Natal do Refeitório"
            className="group relative flex items-center justify-center w-12 h-12 rounded-2xl bg-[#0c1a2e]/92 hover:bg-[#065266] backdrop-blur-md border border-amber-300/40 shadow-[0_8px_24px_rgba(12,26,46,0.35)] transition-all cursor-pointer active:scale-95"
          >
            <img
              src="/assets/christmas/cafeteria-tree.png"
              alt="Árvore do Refeitório"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain drop-shadow"
            />
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
              <Maximize2 size={9} />
            </span>
          </button>
        ) : (
          <div className="relative group flex flex-col items-center rounded-[1.5rem] bg-gradient-to-b from-[#0c1a2e]/92 via-[#091526]/94 to-[#065266]/90 backdrop-blur-xl border border-amber-300/35 px-3 pt-3 pb-2.5 shadow-[0_14px_34px_rgba(12,26,46,0.42),0_0_24px_rgba(251,191,36,0.14)]">
            <button
              type="button"
              onClick={() => toggleMinimized(true)}
              title="Recolher decoração natalina"
              aria-label="Recolher árvore de Natal"
              className="absolute top-1.5 right-1.5 z-30 w-6 h-6 rounded-full bg-slate-900/70 hover:bg-slate-800 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Minimize2 size={11} />
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              title="Clique para ampliar a Árvore de Natal do Refeitório"
              className="flex flex-col items-center cursor-pointer focus:outline-none"
            >
              <CafeteriaTreeVisual imgClassName="h-28 sm:h-36 md:h-40 w-auto transition-transform duration-300 group-hover:scale-[1.03]" compact />
              <div className="mt-1.5 text-center border-t border-white/15 pt-1.5 w-full">
                <p className="text-[8px] font-black uppercase tracking-[0.16em] text-amber-300 flex items-center justify-center gap-1">
                  <Sparkles size={9} /> Boas Festas
                </p>
                <p className="text-[9px] font-extrabold uppercase tracking-wide text-white leading-tight mt-0.5">
                  Árvore do Refeitório
                </p>
              </div>
            </button>
          </div>
        )}
      </div>

      <CafeteriaTreeModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};
