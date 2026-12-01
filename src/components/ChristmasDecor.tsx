import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';

interface SantaHatSvgProps {
  className?: string;
}

/**
 * Gorro de Natal desenhado com barra branca côncava na base para encaixar
 * rente na curva superior direita do cardzinho da logomarca.
 */
export const SantaHatSvg: React.FC<SantaHatSvgProps> = ({ className = 'w-10 h-9' }) => (
  <svg
    viewBox="0 0 64 54"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none drop-shadow-[0_3px_6px_rgba(0,0,0,0.42)] no-print ${className}`}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="santaHatVelvet" x1="14" y1="8" x2="50" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ef4444" />
        <stop offset="52%" stopColor="#dc2626" />
        <stop offset="100%" stopColor="#991b1b" />
      </linearGradient>
      <linearGradient id="santaHatFur" x1="8" y1="36" x2="52" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#e2e8f0" />
      </linearGradient>
    </defs>
    {/* Corpo do gorro dobrado para a direita */}
    <path
      d="M11 41C14 21 25 8 39 9.5C47.5 10.5 53.5 17 55.5 25.5C51.5 24 47.5 24.5 44.5 27.5C44 22 40 18.5 34.5 18.5C28.5 18.5 26 26.5 45.5 39.5L11 41Z"
      fill="url(#santaHatVelvet)"
    />
    {/* Dobra interna */}
    <path
      d="M36 11.5C44 12.8 50.2 18.2 53.6 24.5C49.5 23.8 46.5 25 44.5 27.5C43.5 21 39.8 17 34.8 16.5C35.1 14.4 35.5 12.8 36 11.5Z"
      fill="#7f1d1d"
      opacity="0.35"
    />
    {/* Pompom na ponta */}
    <circle cx="56" cy="27" r="5.3" fill="url(#santaHatFur)" />
    <circle cx="54.6" cy="25.5" r="1.9" fill="#ffffff" opacity="0.92" />
    {/* Barra de pelúcia branca arqueada para acompanhar exatamente a curva da quina do card */}
    <path
      d="M8.5 43.8C7.8 40.6 10.2 37.8 13.6 37.9C16.6 36.2 20.5 35.2 24.2 35.4C27.8 34.1 31.8 34.2 35.4 35.5C39 35.2 42.6 36.2 45.4 38C48.6 38 50.6 40.8 50 44C49.3 47 46.2 48.2 43.2 46.8C40 46 36.6 44.8 33.4 44.2C30 43.6 26.8 43.6 23.4 44.4C20.2 45.4 16.8 46.8 13.7 46.8C10.8 47.4 9 46.2 8.5 43.8Z"
      fill="url(#santaHatFur)"
    />
  </svg>
);

/**
 * Enfeite sutil e leve em arco/ondas engatadas pendurado na parte superior
 * do card da imagem de capa (Painel Industrial & Gestão Integrada).
 */
export const CoverBannerFestoonGarland: React.FC = () => (
  <div
    className="absolute top-0 inset-x-0 z-10 pointer-events-none select-none no-print"
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 1200 74"
      preserveAspectRatio="xMidYMin slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-11 sm:h-14 md:h-16 opacity-90 drop-shadow-[0_3px_8px_rgba(0,0,0,0.45)]"
    >
      <defs>
        <radialGradient id="bannerBaubleRed" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#fca5a5" />
          <stop offset="45%" stopColor="#dc2626" />
          <stop offset="100%" stopColor="#7f1d1d" />
        </radialGradient>
        <radialGradient id="bannerBaubleGold" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </radialGradient>
        <radialGradient id="bannerBaubleTeal" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="45%" stopColor="#065266" />
          <stop offset="100%" stopColor="#082f49" />
        </radialGradient>
      </defs>

      {/* Fio suave de festão em 4 ondas discretas engatadas no topo */}
      <path
        d="M-10 3 Q150 38 300 4 Q450 38 600 4 Q750 38 900 4 Q1050 38 1210 3"
        stroke="#064e3b"
        strokeWidth="7"
        strokeLinecap="round"
        strokeOpacity="0.82"
      />
      <path
        d="M-10 3 Q150 38 300 4 Q450 38 600 4 Q750 38 900 4 Q1050 38 1210 3"
        stroke="#10b981"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="4 3"
        strokeOpacity="0.65"
      />
      <path
        d="M-10 5 Q150 40 300 6 Q450 40 600 6 Q750 40 900 6 Q1050 40 1210 5"
        stroke="#fcd34d"
        strokeWidth="1.2"
        strokeOpacity="0.72"
      />

      {/* Micro luzinhas quentes ao longo do festão */}
      {[
        [75, 16], [150, 22], [225, 16],
        [375, 16], [450, 22], [525, 16],
        [675, 16], [750, 22], [825, 16],
        [975, 16], [1050, 22], [1125, 16],
      ].map(([cx, cy], idx) => (
        <g key={idx}>
          <circle cx={cx} cy={cy} r="4.5" fill="#fde047" fillOpacity="0.22" />
          <circle cx={cx} cy={cy} r="1.8" fill="#fef9c3" fillOpacity="0.9" />
        </g>
      ))}

      {/* Pequenos enfeites pendurados no meio de cada onda */}
      {/* Onda 1 */}
      <line x1="150" y1="22" x2="150" y2="39" stroke="#fcd34d" strokeWidth="1.1" strokeOpacity="0.85" />
      <circle cx="150" cy="45" r="6.5" fill="url(#bannerBaubleRed)" />
      <circle cx="148" cy="43" r="1.8" fill="#ffffff" fillOpacity="0.45" />

      {/* Onda 2 */}
      <line x1="450" y1="22" x2="450" y2="37" stroke="#fcd34d" strokeWidth="1.1" strokeOpacity="0.85" />
      <circle cx="450" cy="42.5" r="5.5" fill="url(#bannerBaubleGold)" />
      <circle cx="448.3" cy="40.8" r="1.5" fill="#ffffff" fillOpacity="0.45" />

      {/* Onda 3 */}
      <line x1="750" y1="22" x2="750" y2="37" stroke="#fcd34d" strokeWidth="1.1" strokeOpacity="0.85" />
      <circle cx="750" cy="42.5" r="5.5" fill="url(#bannerBaubleTeal)" />
      <circle cx="748.3" cy="40.8" r="1.5" fill="#ffffff" fillOpacity="0.45" />

      {/* Onda 4 */}
      <line x1="1050" y1="22" x2="1050" y2="39" stroke="#fcd34d" strokeWidth="1.1" strokeOpacity="0.85" />
      <circle cx="1050" cy="45" r="6.5" fill="url(#bannerBaubleRed)" />
      <circle cx="1048" cy="43" r="1.8" fill="#ffffff" fillOpacity="0.45" />

      {/* Lacinhos sutis nos pontos engatados e estrelinha no centro */}
      {[300, 600, 900].map((px) => (
        <g key={px} transform={`translate(${px}, 6)`}>
          <ellipse cx="-5.5" cy="0" rx="5.5" ry="2.8" transform="rotate(-14 -5.5 0)" fill="#dc2626" fillOpacity="0.9" />
          <ellipse cx="5.5" cy="0" rx="5.5" ry="2.8" transform="rotate(14 5.5 0)" fill="#dc2626" fillOpacity="0.9" />
          <circle cx="0" cy="0" r="2.4" fill="#fbbf24" />
        </g>
      ))}
      <line x1="600" y1="10" x2="600" y2="26" stroke="#fcd34d" strokeWidth="1.1" strokeOpacity="0.85" />
      <path
        d="M600 24 L602.5 29.5 L608.5 30.3 L604.2 34.4 L605.3 40.2 L600 37.4 L594.7 40.2 L595.8 34.4 L591.5 30.3 L597.5 29.5 Z"
        fill="#fbbf24"
        fillOpacity="0.95"
      />
    </svg>
  </div>
);

/**
 * Caixas de presentes natalinos corporativos para dispor ao redor da base da árvore.
 */
const GiftClusterLeftSvg: React.FC = () => (
  <svg
    viewBox="0 0 120 90"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-24 sm:w-28 lg:w-32 h-auto pointer-events-none select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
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

    {/* Sombra no chão */}
    <ellipse cx="60" cy="83" rx="52" ry="6" fill="#000000" fillOpacity="0.45" />

    {/* Caixa maior azul-petróleo Manupackaging */}
    <rect x="14" y="34" width="48" height="46" rx="5" fill="url(#giftCyanBox)" />
    <rect x="33" y="34" width="10" height="46" fill="url(#giftGoldRibbon)" />
    <rect x="14" y="52" width="48" height="9" fill="url(#giftGoldRibbon)" />
    {/* Tampa */}
    <rect x="10" y="24" width="56" height="12" rx="4" fill="#0e7490" />
    <rect x="33" y="24" width="10" height="12" fill="#fcd34d" />
    {/* Laço dourado */}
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

const GiftClusterRightSvg: React.FC = () => (
  <svg
    viewBox="0 0 116 86"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-22 sm:w-26 lg:w-28 h-auto pointer-events-none select-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.65)]"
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

    {/* Sombra */}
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
  imgClassName = 'h-72 w-auto',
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
          src="/assets/christmas/cafeteria-tree.png"
          alt="Árvore de Natal Manupackaging"
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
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
};

interface ChristmasMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChristmasMessageModal: React.FC<ChristmasMessageModalProps> = ({ isOpen, onClose }) => {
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
      aria-label="Mensagem de Natal Manupackaging"
    >
      <div
        className="relative w-full max-w-xl rounded-[2rem] bg-gradient-to-b from-[#0c1e33] via-[#081728] to-[#06111e] border border-amber-300/30 shadow-[0_25px_70px_rgba(0,0,0,0.85),0_0_45px_rgba(6,182,212,0.2)] overflow-hidden text-white px-6 py-7 sm:px-8 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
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
          aria-label="Fechar mensagem"
        >
          <X size={17} />
        </button>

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
              <GiftClusterLeftSvg />
            </div>
            <div className="relative z-10">
              <CafeteriaTreeVisual imgClassName="h-[235px] sm:h-[270px] w-auto" />
            </div>
            <div className="relative -ml-6 z-20 mb-1">
              <GiftClusterRightSvg />
            </div>
          </div>

          <div className="max-w-md space-y-2.5 text-xs sm:text-[13px] text-cyan-100/90 leading-relaxed mb-5">
            <p>
              Agradecemos a cada colaborador pelo empenho, dedicação e trabalho em equipe ao longo de todo este ano.
            </p>
            <p className="text-amber-200/95 font-medium">
              Assim como nossa árvore montada com o fruto do nosso próprio trabalho, cada conquista reflete a força da nossa união. Desejamos a você e à sua família um Natal iluminado e um Ano Novo repleto de saúde, paz e sucesso!
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#065266] to-cyan-700 hover:from-cyan-700 hover:to-cyan-600 border border-cyan-400/30 text-[11px] font-black uppercase tracking-widest text-white shadow-lg transition-all cursor-pointer"
          >
            Continuar para o Login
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
      {/* Desktop / Tablet: Árvore solta diretamente no cenário (sem card), rodeada de presentes */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ler a mensagem de Natal da Manupackaging"
        className="hidden md:flex flex-col items-center justify-end relative group cursor-pointer focus:outline-none no-print shrink-0 pt-4 pb-1"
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
          <div className="relative z-20 -mr-10 mb-0.5 transition-transform duration-300 group-hover:-translate-x-0.5">
            <GiftClusterLeftSvg />
          </div>

          {/* Árvore do refeitório iluminada */}
          <div className="relative z-10 transition-transform duration-500 group-hover:scale-[1.03]">
            <CafeteriaTreeVisual imgClassName="h-[340px] lg:h-[405px] w-auto" />
          </div>

          {/* Presentes à direita */}
          <div className="relative z-20 -ml-10 mb-0.5 transition-transform duration-300 group-hover:translate-x-0.5">
            <GiftClusterRightSvg />
          </div>
        </div>

        {/* Texto limpo apenas com "Boas Festas" sem card */}
        <span className="mt-2 inline-flex items-center gap-1.5 text-sm lg:text-base font-black uppercase tracking-[0.22em] text-amber-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] group-hover:text-amber-200 transition-colors">
          <Sparkles size={14} className="text-amber-300 shrink-0" />
          <span>Boas Festas</span>
          <Sparkles size={14} className="text-amber-300 shrink-0" />
        </span>
      </button>

      {/* Mobile: Árvore solta no canto inferior direito com apenas "Boas Festas" */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ler a mensagem de Natal da Manupackaging"
        className="md:hidden fixed bottom-2.5 right-3 z-20 flex flex-col items-center cursor-pointer active:scale-95 transition-transform no-print focus:outline-none"
      >
        <div className="relative flex items-end justify-center">
          <img
            src="/assets/christmas/cafeteria-tree.png"
            alt="Boas Festas Manupackaging"
            referrerPolicy="no-referrer"
            className="h-16 w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.8)]"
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
