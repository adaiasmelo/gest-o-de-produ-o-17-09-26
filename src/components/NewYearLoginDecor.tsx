import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowRight } from 'lucide-react';
import newYearBackdropImg from '../assets/images/newyear_2027_backdrop_1798279128355.jpg';

interface GoldenEmber {
  left: string;
  size: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: string;
  tone: 'gold' | 'champagne' | 'cyan';
}

const LOGIN_GOLDEN_EMBERS: GoldenEmber[] = [
  { left: '6%', size: 'w-1.5 h-1.5', duration: '15s', delay: '-2s', drift: '14px', opacity: '0.72', tone: 'gold' },
  { left: '12%', size: 'w-1 h-1', duration: '19s', delay: '-9s', drift: '-12px', opacity: '0.55', tone: 'champagne' },
  { left: '19%', size: 'w-2 h-2', duration: '17s', delay: '-5s', drift: '18px', opacity: '0.62', tone: 'gold' },
  { left: '27%', size: 'w-1 h-1', duration: '21s', delay: '-14s', drift: '-10px', opacity: '0.48', tone: 'cyan' },
  { left: '35%', size: 'w-1.5 h-1.5', duration: '16s', delay: '-7s', drift: '12px', opacity: '0.58', tone: 'champagne' },
  { left: '44%', size: 'w-1 h-1', duration: '22s', delay: '-11s', drift: '-15px', opacity: '0.44', tone: 'gold' },
  { left: '53%', size: 'w-1.5 h-1.5', duration: '18s', delay: '-3s', drift: '16px', opacity: '0.52', tone: 'champagne' },
  { left: '62%', size: 'w-1 h-1', duration: '20s', delay: '-15s', drift: '-14px', opacity: '0.5', tone: 'cyan' },
  { left: '71%', size: 'w-2 h-2', duration: '16.5s', delay: '-6s', drift: '15px', opacity: '0.66', tone: 'gold' },
  { left: '79%', size: 'w-1.5 h-1.5', duration: '18.5s', delay: '-12s', drift: '-16px', opacity: '0.6', tone: 'champagne' },
  { left: '87%', size: 'w-1 h-1', duration: '15.5s', delay: '-4s', drift: '12px', opacity: '0.68', tone: 'gold' },
  { left: '94%', size: 'w-1.5 h-1.5', duration: '21.5s', delay: '-10s', drift: '-12px', opacity: '0.56', tone: 'champagne' },
];

const FireworkStarburstSvg: React.FC<{ className?: string }> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
    <g stroke="url(#nyGoldRay)" strokeLinecap="round">
      <line x1="60" y1="8" x2="60" y2="34" strokeWidth="1.2" opacity="0.85" />
      <line x1="60" y1="86" x2="60" y2="112" strokeWidth="1.2" opacity="0.85" />
      <line x1="8" y1="60" x2="34" y2="60" strokeWidth="1.2" opacity="0.85" />
      <line x1="86" y1="60" x2="112" y2="60" strokeWidth="1.2" opacity="0.85" />
      <line x1="23" y1="23" x2="41" y2="41" strokeWidth="1.1" opacity="0.72" />
      <line x1="79" y1="79" x2="97" y2="97" strokeWidth="1.1" opacity="0.72" />
      <line x1="97" y1="23" x2="79" y2="41" strokeWidth="1.1" opacity="0.72" />
      <line x1="41" y1="79" x2="23" y2="97" strokeWidth="1.1" opacity="0.72" />
      <line x1="39" y1="12" x2="50" y2="36" strokeWidth="0.8" opacity="0.55" />
      <line x1="81" y1="12" x2="70" y2="36" strokeWidth="0.8" opacity="0.55" />
      <line x1="12" y1="39" x2="36" y2="50" strokeWidth="0.8" opacity="0.55" />
      <line x1="108" y1="39" x2="84" y2="50" strokeWidth="0.8" opacity="0.55" />
      <line x1="12" y1="81" x2="36" y2="70" strokeWidth="0.8" opacity="0.55" />
      <line x1="108" y1="81" x2="84" y2="70" strokeWidth="0.8" opacity="0.55" />
      <line x1="39" y1="108" x2="50" y2="84" strokeWidth="0.8" opacity="0.55" />
      <line x1="81" y1="108" x2="70" y2="84" strokeWidth="0.8" opacity="0.55" />
    </g>
    <circle cx="60" cy="60" r="3.2" fill="#FEF3C7" opacity="0.92" />
    <circle cx="60" cy="60" r="10" fill="url(#nyCoreGlow)" opacity="0.5" />
    <defs>
      <linearGradient id="nyGoldRay" x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FEF3C7" />
        <stop offset="0.5" stopColor="#F5D061" />
        <stop offset="1" stopColor="#D4AF37" />
      </linearGradient>
      <radialGradient id="nyCoreGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(60 60) rotate(90) scale(10)">
        <stop stopColor="#FFFBEB" />
        <stop offset="1" stopColor="#F59E0B" stopOpacity="0" />
      </radialGradient>
    </defs>
  </svg>
);

const FourPointStarSvg: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 1.5L14.2 9.8L22.5 12L14.2 14.2L12 22.5L9.8 14.2L1.5 12L9.8 9.8L12 1.5Z" />
  </svg>
);

export const LoginNewYearBackdrop: React.FC = () => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="absolute inset-0 z-[5] overflow-hidden pointer-events-none select-none no-print"
      aria-hidden="true"
    >
      {/* Céu noturno editorial azul-petróleo com fogos dourados nos cantos superiores */}
      {!imgFailed ? (
        <img
          src={newYearBackdropImg}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center opacity-78 mix-blend-screen"
        />
      ) : (
        <div
          className="w-full h-full opacity-70"
          style={{
            background:
              'radial-gradient(circle at 12% 14%, rgba(245, 208, 97, 0.22) 0%, transparent 40%), radial-gradient(circle at 88% 16%, rgba(251, 191, 36, 0.2) 0%, transparent 42%), radial-gradient(ellipse at 50% 100%, rgba(212, 175, 55, 0.16) 0%, transparent 55%)',
          }}
        />
      )}

      {/* Suavização central para máxima legibilidade do formulário de login */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(4, 15, 29, 0.42) 0%, rgba(4, 15, 29, 0.14) 55%, rgba(2, 10, 20, 0.36) 100%)',
        }}
      />

      {/* Fogos geométricos sutis cintilando nos cantos superiores */}
      <div className="hidden sm:block absolute top-4 left-6 lg:top-8 lg:left-14 animate-newyear-firework">
        <FireworkStarburstSvg className="w-24 h-24 lg:w-32 lg:h-32 opacity-70" />
      </div>
      <div
        className="hidden sm:block absolute top-8 right-8 lg:top-10 lg:right-16 animate-newyear-firework"
        style={{ animationDelay: '-2.6s' }}
      >
        <FireworkStarburstSvg className="w-28 h-28 lg:w-36 lg:h-36 opacity-65" />
      </div>
      <div
        className="hidden lg:block absolute top-32 left-32 animate-newyear-firework"
        style={{ animationDelay: '-4.2s' }}
      >
        <FireworkStarburstSvg className="w-16 h-16 opacity-50" />
      </div>

      {/* Partículas douradas e champanhe subindo suavemente */}
      {LOGIN_GOLDEN_EMBERS.map((ember, idx) => {
        const toneClass =
          ember.tone === 'gold'
            ? 'bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
            : ember.tone === 'champagne'
              ? 'bg-amber-100 shadow-[0_0_7px_rgba(254,243,199,0.7)]'
              : 'bg-cyan-300 shadow-[0_0_7px_rgba(34,211,238,0.6)]';

        return (
          <span
            key={idx}
            style={
              {
                left: ember.left,
                '--ember-duration': ember.duration,
                '--ember-drift': ember.drift,
                '--ember-opacity': ember.opacity,
                animationDelay: ember.delay,
              } as React.CSSProperties
            }
            className={`absolute -bottom-4 rounded-full animate-newyear-ember ${ember.size} ${toneClass}`}
          />
        );
      })}
    </div>
  );
};

interface CountdownParts {
  isNewYear: boolean;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
}

const getCountdownTo2027 = (): CountdownParts => {
  const target = new Date('2027-01-01T00:00:00').getTime();
  const diff = target - Date.now();
  if (diff <= 0) {
    return { isNewYear: true, days: '00', hours: '00', minutes: '00', seconds: '00' };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    isNewYear: false,
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
};

interface NewYearMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const NewYearMessageModal: React.FC<NewYearMessageModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="newyear-modal-title"
    >
      <div
        className="relative w-full max-w-md bg-[#07182a] border border-amber-300/35 rounded-3xl p-6 sm:p-8 text-white shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Linha dourada superior sutil */}
        <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/80 to-transparent" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar mensagem de Ano Novo"
          className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X size={18} />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-amber-200/85 uppercase">
            <span>2026</span>
            <ArrowRight size={13} className="text-amber-300" />
            <span className="text-amber-300 font-bold">2027</span>
          </div>

          <h3
            id="newyear-modal-title"
            className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent"
          >
            Feliz Ano Novo 2027
          </h3>

          <p className="mt-1 text-xs font-medium text-cyan-200/80 tracking-wide">
            Manupackaging Fitasa e Amazônia
          </p>

          <div className="w-16 h-px bg-gradient-to-r from-transparent via-amber-300/60 to-transparent my-5" />

          <div className="space-y-3 text-sm text-slate-200/95 leading-relaxed font-normal">
            <p>
              Encerramos 2026 com gratidão pelo empenho, pela dedicação diária e pela união de cada colaborador que construiu nossos resultados em cada turno.
            </p>
            <p>
              Que <strong className="text-amber-200 font-semibold">2027</strong> seja um ano próspero, repleto de saúde, segurança, evolução contínua e grandes conquistas para você e sua família.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-6 px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-amber-400 hover:from-amber-300 hover:to-amber-200 text-slate-950 font-bold text-xs tracking-wide transition-all cursor-pointer active:scale-95"
          >
            Próspero 2027
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const LoginNewYearShowcase: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdownTo2027());

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getCountdownTo2027());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      {/* Desktop / Tablet (sm+): Composição tipográfica escultórica da virada 2026 → 2027 */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ler a mensagem de Feliz Ano Novo 2027 da Manupackaging"
        className="hidden sm:flex flex-col items-center justify-center text-center relative group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 rounded-3xl px-4 py-6 lg:px-6 lg:py-8 no-print shrink-0 max-w-[290px] md:max-w-[340px] lg:max-w-[390px]"
      >
        {/* Aura dourada sutil atrás do número 2027 */}
        <div
          className="absolute inset-0 rounded-full blur-3xl opacity-55 group-hover:opacity-80 transition-opacity duration-500 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(245, 208, 97, 0.22) 0%, rgba(6, 182, 212, 0.1) 52%, transparent 74%)',
          }}
        />

        {/* Estrelas geométricas sutis flutuando ao redor */}
        <FourPointStarSvg className="w-4 h-4 text-amber-200/85 absolute top-5 right-8 animate-christmas-twinkle" />
        <FourPointStarSvg className="w-3 h-3 text-amber-300/70 absolute bottom-14 left-6 animate-christmas-twinkle" />

        {/* Transição de ano 2026 → 2027 */}
        <div className="relative z-10 flex items-center gap-2.5 text-xs md:text-sm font-semibold tracking-[0.22em] text-slate-300/80 tabular-nums">
          <span className="line-through decoration-amber-300/60 decoration-1 opacity-70">2026</span>
          <span className="w-8 h-px bg-gradient-to-r from-slate-400/50 via-amber-300 to-amber-200" />
          <span className="text-amber-200">Virada de Ano</span>
        </div>

        {/* Número 2027 monumental em ouro champanhe */}
        <div className="relative z-10 mt-1 select-none">
          <div className="relative inline-block overflow-hidden">
            <span
              className="block text-[4.5rem] md:text-[5.5rem] lg:text-[6.75rem] font-black leading-[0.94] tracking-[-0.04em] tabular-nums bg-gradient-to-b from-[#FFFDF2] via-[#F7D774] to-[#C89428] bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)] transition-transform duration-300 group-hover:scale-[1.02]"
              style={{ fontFamily: "'Montserrat', 'Barlow Condensed', sans-serif" }}
            >
              2027
            </span>
          </div>
        </div>

        {/* Linha divisória fina dourada */}
        <div className="relative z-10 w-24 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent my-3.5" />

        {/* Mensagem principal */}
        <h3 className="relative z-10 text-xl md:text-2xl lg:text-[1.75rem] font-extrabold text-white tracking-tight leading-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.75)] [text-wrap:balance]">
          Feliz Ano Novo
        </h3>

        <p className="relative z-10 mt-2 text-xs md:text-[13px] lg:text-sm font-medium text-amber-100/85 leading-relaxed max-w-[280px] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] [text-wrap:balance]">
          Um próspero 2027 de saúde, segurança e novas conquistas para toda a equipe.
        </p>

        {/* Contagem regressiva limpa em texto tabular sem caixas/pílulas */}
        <div className="relative z-10 mt-4 pt-3 border-t border-white/10 w-full flex flex-col items-center gap-1">
          {countdown.isNewYear ? (
            <span className="text-xs font-semibold tracking-wider text-amber-200">
              Bem-vindo, 2027 · Novo Ciclo Manupackaging
            </span>
          ) : (
            <div className="flex items-center gap-2 text-xs md:text-[13px] font-mono tabular-nums text-amber-200/95">
              <span>{countdown.days}d</span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span>{countdown.hours}h</span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span>{countdown.minutes}m</span>
              <span className="text-white/30" aria-hidden="true">·</span>
              <span>{countdown.seconds}s</span>
              <span className="text-[11px] font-sans text-slate-300/75 ml-1">para 2027</span>
            </div>
          )}

          <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300/90 group-hover:text-amber-200 transition-colors">
            <span>Ler mensagem de Ano Novo</span>
            <ArrowRight size={12} className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </div>
      </button>

      {/* Mobile (< 640px): Assinatura discreta no canto inferior direito sem atrapalhar o formulário */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        title="Clique para ler a mensagem de Feliz Ano Novo 2027"
        className="sm:hidden fixed bottom-2.5 right-3 z-30 flex flex-col items-end text-right cursor-pointer active:scale-95 transition-transform no-print focus-visible:outline-none"
      >
        <span
          className="text-xl font-black leading-none tracking-tight tabular-nums bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]"
          style={{ fontFamily: "'Montserrat', sans-serif" }}
        >
          2027
        </span>
        <span className="text-[9.5px] font-bold tracking-wider text-amber-200/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
          Feliz Ano Novo
        </span>
      </button>

      <NewYearMessageModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};

/* ============================================================================
   Decoração Ano Novo 2026 → 2027 para Sistema Principal e Gestão Visual (TV)
   ============================================================================ */

/**
 * Estrela dourada de 4 pontas minimalista para o canto superior direito das logos
 * (substitui o gorro natalino sem alterar o layout).
 */
export const NewYearStarCrestSvg: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
    <path
      d="M18 2L21.1 14.9L34 18L21.1 21.1L18 34L14.9 21.1L2 18L14.9 14.9L18 2Z"
      fill="url(#nyCrestGold)"
      stroke="#FEF3C7"
      strokeWidth="0.9"
    />
    <path
      d="M28.5 5.5L29.6 9.4L33.5 10.5L29.6 11.6L28.5 15.5L27.4 11.6L23.5 10.5L27.4 9.4L28.5 5.5Z"
      fill="#FDE68A"
      opacity="0.92"
    />
    <circle cx="18" cy="18" r="2.2" fill="#FFFDF5" />
    <defs>
      <linearGradient id="nyCrestGold" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFBEB" />
        <stop offset="0.5" stopColor="#F5D061" />
        <stop offset="1" stopColor="#D4AF37" />
      </linearGradient>
    </defs>
  </svg>
);

/**
 * Emblema sutil de fogos/estrelas douradas para títulos temáticos (substitui o azevinho de Natal).
 */
export const NewYearSparkEmblemSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 32 32" fill="none" className={`pointer-events-none select-none ${className}`} aria-hidden="true">
    <path
      d="M12.5 3L14.8 11.2L23 13.5L14.8 15.8L12.5 24L10.2 15.8L2 13.5L10.2 11.2L12.5 3Z"
      fill="url(#nySparkGold)"
    />
    <path
      d="M24 15L25.4 19.6L30 21L25.4 22.4L24 27L22.6 22.4L18 21L22.6 19.6L24 15Z"
      fill="#FDE68A"
    />
    <circle cx="24" cy="7.5" r="1.5" fill="#FEF3C7" />
    <defs>
      <linearGradient id="nySparkGold" x1="3" y1="3" x2="22" y2="23" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFFBEB" />
        <stop offset="0.55" stopColor="#F5D061" />
        <stop offset="1" stopColor="#C89428" />
      </linearGradient>
    </defs>
  </svg>
);

/**
 * Acabamento dourado discreto fixado sob o cabeçalho principal do sistema logado.
 */
export const HeaderBottomNewYearDecor: React.FC = () => (
  <div className="pointer-events-none select-none no-print" aria-hidden="true">
    {/* Filete dourado champanhe & azul-petróleo sob a barra superior */}
    <div className="absolute top-full inset-x-0 h-[2px] bg-gradient-to-r from-[#005A7D]/45 via-amber-400/80 to-[#005A7D]/45 pointer-events-none" />

    {/* Fogos geométricos sutis no canto superior direito logo abaixo da barra */}
    <div className="hidden md:block absolute top-full right-3 lg:right-6 -mt-2 opacity-65 animate-newyear-firework">
      <FireworkStarburstSvg className="w-16 h-16 lg:w-20 lg:h-20" />
    </div>
    <div
      className="hidden lg:block absolute top-full right-24 mt-0.5 opacity-45 animate-newyear-firework"
      style={{ animationDelay: '-3.1s' }}
    >
      <FireworkStarburstSvg className="w-11 h-11" />
    </div>
  </div>
);

const APP_NEWYEAR_EMBERS: GoldenEmber[] = [
  { left: '5%', size: 'w-1.5 h-1.5', duration: '18s', delay: '-3s', drift: '14px', opacity: '0.45', tone: 'gold' },
  { left: '14%', size: 'w-1 h-1', duration: '22s', delay: '-11s', drift: '-10px', opacity: '0.35', tone: 'champagne' },
  { left: '25%', size: 'w-1.5 h-1.5', duration: '19s', delay: '-6s', drift: '16px', opacity: '0.4', tone: 'cyan' },
  { left: '38%', size: 'w-1 h-1', duration: '24s', delay: '-15s', drift: '-12px', opacity: '0.34', tone: 'gold' },
  { left: '51%', size: 'w-1.5 h-1.5', duration: '20s', delay: '-2s', drift: '12px', opacity: '0.38', tone: 'champagne' },
  { left: '64%', size: 'w-1 h-1', duration: '23s', delay: '-13s', drift: '-14px', opacity: '0.36', tone: 'gold' },
  { left: '77%', size: 'w-1.5 h-1.5', duration: '17s', delay: '-8s', drift: '14px', opacity: '0.44', tone: 'cyan' },
  { left: '89%', size: 'w-1.5 h-1.5', duration: '21s', delay: '-5s', drift: '-12px', opacity: '0.42', tone: 'gold' },
];

/**
 * Efeito ambiente bem sutil de partículas douradas subindo no sistema logado
 * (sem atrapalhar leitura de tabelas ou formulários).
 */
export const AppNewYearEmbersOverlay: React.FC = () => (
  <div className="fixed inset-0 z-10 overflow-hidden pointer-events-none select-none no-print" aria-hidden="true">
    {APP_NEWYEAR_EMBERS.map((ember, idx) => {
      const toneClass =
        ember.tone === 'gold'
          ? 'bg-amber-400/65 shadow-[0_0_7px_rgba(245,158,11,0.45)]'
          : ember.tone === 'champagne'
            ? 'bg-amber-200/75 shadow-[0_0_6px_rgba(253,230,138,0.45)]'
            : 'bg-cyan-400/50 shadow-[0_0_6px_rgba(34,211,238,0.4)]';
      return (
        <span
          key={idx}
          style={
            {
              left: ember.left,
              '--ember-duration': ember.duration,
              '--ember-drift': ember.drift,
              '--ember-opacity': ember.opacity,
              animationDelay: ember.delay,
            } as React.CSSProperties
          }
          className={`absolute -bottom-4 rounded-full animate-newyear-ember ${ember.size} ${toneClass}`}
        />
      );
    })}
  </div>
);

/**
 * Decoração de Ano Novo 2027 para o cabeçalho da Gestão Visual (TV e Sistema).
 */
export const ProjectionHeaderNewYearDecor: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none no-print" aria-hidden="true">
    {/* Brilho dourado suave no topo direito */}
    <div
      className="absolute inset-0 opacity-60"
      style={{
        background:
          'radial-gradient(ellipse at 86% 20%, rgba(245, 208, 97, 0.22) 0%, transparent 45%), radial-gradient(ellipse at 22% 15%, rgba(253, 230, 138, 0.14) 0%, transparent 38%)',
      }}
    />
    <div className="hidden sm:block absolute -top-5 right-36 md:right-44 animate-newyear-firework opacity-65">
      <FireworkStarburstSvg className="w-20 h-20 md:w-24 md:h-24" />
    </div>
    <div
      className="hidden lg:block absolute -top-6 left-1/2 -translate-x-1/2 animate-newyear-firework opacity-45"
      style={{ animationDelay: '-3.3s' }}
    >
      <FireworkStarburstSvg className="w-20 h-20" />
    </div>
    <FourPointStarSvg className="hidden md:block w-3.5 h-3.5 text-amber-200/80 absolute top-2 right-56 animate-christmas-twinkle" />
    <FourPointStarSvg className="hidden xl:block w-3 h-3 text-amber-300/75 absolute bottom-2 left-[42%] animate-christmas-twinkle" />
  </div>
);

/**
 * Selo premium centralizado "Feliz Ano Novo · 2027" para o cabeçalho da Gestão Visual (TV),
 * com brilho metálico, fogos dourados animados e destaque tipográfico para 2027.
 */
export const ProjectionHeaderNewYearBadge: React.FC = () => (
  <div className="hidden lg:flex flex-1 items-center justify-center min-w-0 px-3 relative z-10 select-none">
    <div className="relative inline-flex items-center gap-3 xl:gap-4 px-5 xl:px-7 py-1.5 xl:py-2 rounded-xl bg-gradient-to-r from-[#022435]/92 via-[#063A52]/95 to-[#022435]/92 border border-amber-300/65 shadow-[0_0_24px_rgba(251,191,36,0.22),inset_0_1px_0_rgba(254,243,199,0.4)] overflow-hidden max-w-full">
      {/* Filete dourado superior e lima-dourado inferior */}
      <div className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-200/90 to-transparent" />
      <div className="pointer-events-none absolute inset-x-6 bottom-0 h-[1px] bg-gradient-to-r from-transparent via-[#A8D419]/75 to-transparent" />

      {/* Feixe de brilho metálico deslizando suavemente */}
      <div className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-amber-200/22 to-transparent animate-logo-shimmer" />

      {/* Fogos dourados animados nas extremidades internas */}
      <div className="pointer-events-none absolute -left-3 -top-3 opacity-80 animate-newyear-firework">
        <FireworkStarburstSvg className="w-12 h-12 xl:w-14 xl:h-14" />
      </div>
      <div
        className="pointer-events-none absolute -right-3 -bottom-3 opacity-80 animate-newyear-firework"
        style={{ animationDelay: '-2.8s' }}
      >
        <FireworkStarburstSvg className="w-12 h-12 xl:w-14 xl:h-14" />
      </div>

      {/* Centelhas cintilantes */}
      <span className="pointer-events-none absolute top-1.5 left-12 w-1 h-1 rounded-full bg-amber-200 shadow-[0_0_6px_#fde68a] animate-christmas-twinkle" />
      <span
        className="pointer-events-none absolute bottom-1.5 right-14 w-1 h-1 rounded-full bg-[#C5F028] shadow-[0_0_6px_#c5f028] animate-christmas-twinkle"
        style={{ animationDelay: '-1.3s' }}
      />

      {/* Emblema esquerdo */}
      <NewYearSparkEmblemSvg className="relative z-10 w-5 h-5 xl:w-6 xl:h-6 shrink-0 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)] animate-christmas-twinkle" />

      {/* Texto principal encorpado */}
      <div className="relative z-10 flex items-center gap-2.5 xl:gap-3.5 min-w-0">
        <span className="text-xs lg:text-sm xl:text-base 2xl:text-lg font-black uppercase tracking-[0.22em] bg-gradient-to-b from-[#FFFDF2] via-[#FDE68A] to-[#D4AF37] bg-clip-text text-transparent whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
          Feliz Ano Novo
        </span>

        <span className="w-[1.5px] h-5 xl:h-6 bg-gradient-to-b from-transparent via-amber-300/85 to-transparent shrink-0" />

        <span className="text-base lg:text-lg xl:text-2xl 2xl:text-[26px] font-black font-mono tabular-nums tracking-[0.12em] bg-gradient-to-b from-[#FFFFFF] via-[#FEF3C7] to-[#F5C542] bg-clip-text text-transparent leading-none drop-shadow-[0_0_10px_rgba(251,191,36,0.65)] whitespace-nowrap">
          2027
        </span>
      </div>

      {/* Emblema direito */}
      <NewYearSparkEmblemSvg className="relative z-10 w-5 h-5 xl:w-6 xl:h-6 shrink-0 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)] animate-christmas-twinkle" />
    </div>
  </div>
);

const PROJECTION_NEWYEAR_EMBERS: GoldenEmber[] = [
  { left: '8%', size: 'w-1.5 h-1.5', duration: '19s', delay: '-3s', drift: '12px', opacity: '0.32', tone: 'gold' },
  { left: '21%', size: 'w-1 h-1', duration: '23s', delay: '-9s', drift: '-10px', opacity: '0.28', tone: 'champagne' },
  { left: '36%', size: 'w-1.5 h-1.5', duration: '20s', delay: '-5s', drift: '14px', opacity: '0.3', tone: 'gold' },
  { left: '52%', size: 'w-1 h-1', duration: '24s', delay: '-14s', drift: '-10px', opacity: '0.26', tone: 'cyan' },
  { left: '68%', size: 'w-1.5 h-1.5', duration: '21s', delay: '-2s', drift: '12px', opacity: '0.3', tone: 'champagne' },
  { left: '82%', size: 'w-1 h-1', duration: '22s', delay: '-11s', drift: '-12px', opacity: '0.28', tone: 'gold' },
  { left: '93%', size: 'w-1.5 h-1.5', duration: '18s', delay: '-7s', drift: '10px', opacity: '0.32', tone: 'gold' },
];

/**
 * Brilho ambiente leve de partículas douradas subindo na Gestão Visual (preserva 100% da leitura na TV).
 */
export const ProjectionNewYearOverlay: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none no-print" aria-hidden="true">
    {PROJECTION_NEWYEAR_EMBERS.map((ember, idx) => {
      const toneClass =
        ember.tone === 'gold'
          ? 'bg-amber-300/70 shadow-[0_0_6px_rgba(251,191,36,0.45)]'
          : ember.tone === 'champagne'
            ? 'bg-amber-100/80 shadow-[0_0_6px_rgba(254,243,199,0.5)]'
            : 'bg-cyan-300/60 shadow-[0_0_6px_rgba(34,211,238,0.4)]';
      return (
        <span
          key={idx}
          style={
            {
              left: ember.left,
              '--ember-duration': ember.duration,
              '--ember-drift': ember.drift,
              '--ember-opacity': ember.opacity,
              animationDelay: ember.delay,
            } as React.CSSProperties
          }
          className={`absolute -bottom-4 rounded-full animate-newyear-ember ${ember.size} ${toneClass}`}
        />
      );
    })}
  </div>
);

/**
 * Moldura e fogos sutis para caracterizar o slide de Avisos de RH (Ano Novo 2027).
 */
export const RhNewYearSlideDecor: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none no-print" aria-hidden="true">
    <div
      className="absolute inset-0 opacity-55"
      style={{
        background:
          'radial-gradient(circle at 92% 10%, rgba(245, 208, 97, 0.22) 0%, transparent 42%), radial-gradient(circle at 8% 12%, rgba(251, 191, 36, 0.14) 0%, transparent 36%)',
      }}
    />
    <div className="absolute -top-6 -right-6 animate-newyear-firework opacity-65">
      <FireworkStarburstSvg className="w-32 h-32 md:w-44 md:h-44" />
    </div>
    <div
      className="hidden sm:block absolute -top-6 -left-6 animate-newyear-firework opacity-45"
      style={{ animationDelay: '-2.8s' }}
    >
      <FireworkStarburstSvg className="w-28 h-28 md:w-36 md:h-36" />
    </div>
    <div className="absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent" />
  </div>
);

/**
 * Painel visual comemorativo da Virada 2026 → 2027 para a coluna direita do slide de RH na Gestão Visual.
 */
export const RhNewYear2027Showcase: React.FC<{ caption?: string }> = ({ caption }) => {
  const [countdown, setCountdown] = useState<CountdownParts>(() => getCountdownTo2027());
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown(getCountdownTo2027());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-4 sm:p-5 overflow-hidden select-none text-center bg-[#041222]">
      {!imgFailed ? (
        <img
          src={newYearBackdropImg}
          alt="Fogos de Ano Novo 2027"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-75"
        />
      ) : null}

      {/* Scrim equilibrado para alto contraste do 2027 na TV */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(4, 18, 34, 0.35) 0%, rgba(4, 15, 29, 0.82) 85%)',
        }}
      />

      <div className="absolute top-3 right-4 animate-newyear-firework opacity-70 pointer-events-none">
        <FireworkStarburstSvg className="w-16 h-16 lg:w-20 lg:h-20" />
      </div>
      <div
        className="absolute top-4 left-4 animate-newyear-firework opacity-55 pointer-events-none"
        style={{ animationDelay: '-3.1s' }}
      >
        <FireworkStarburstSvg className="w-14 h-14 lg:w-16 lg:h-16" />
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center my-auto">
        <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold uppercase tracking-[0.22em] text-amber-200/85 tabular-nums">
          <span className="line-through decoration-amber-300/60 opacity-70">2026</span>
          <span className="w-6 h-px bg-amber-300/75" />
          <span>Virada de Ano</span>
        </div>

        <span
          className="mt-1 block text-6xl sm:text-7xl xl:text-[5.5rem] font-black leading-[0.94] tracking-[-0.04em] tabular-nums bg-gradient-to-b from-[#FFFDF2] via-[#F7D774] to-[#C89428] bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(0,0,0,0.75)]"
          style={{ fontFamily: "'Montserrat', 'Barlow Condensed', sans-serif" }}
        >
          2027
        </span>

        <div className="w-20 h-px bg-gradient-to-r from-transparent via-amber-300/80 to-transparent my-3" />

        <span className="text-base sm:text-lg xl:text-2xl font-black uppercase tracking-[0.16em] text-white drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]">
          Feliz Ano Novo
        </span>

        <span className="mt-1 text-xs sm:text-sm font-semibold text-amber-200/90">
          Próspero 2027 · Manupackaging
        </span>

        <div className="mt-3 pt-2.5 border-t border-amber-300/20 text-xs sm:text-[13px] font-mono tabular-nums text-amber-100/95">
          {countdown.isNewYear ? (
            <span className="font-sans font-semibold text-amber-200">Bem-vindo, 2027 · Novo Ciclo</span>
          ) : (
            <div className="flex items-center gap-1.5">
              <span>{countdown.days}d</span>
              <span className="text-white/35">·</span>
              <span>{countdown.hours}h</span>
              <span className="text-white/35">·</span>
              <span>{countdown.minutes}m</span>
              <span className="text-white/35">·</span>
              <span>{countdown.seconds}s</span>
              <span className="font-sans text-[11px] text-cyan-100/80 ml-1">para 2027</span>
            </div>
          )}
        </div>
      </div>

      {caption && (
        <div className="relative z-10 mt-2 text-[10px] sm:text-[11px] font-bold text-cyan-100/80 text-center truncate max-w-full">
          {caption}
        </div>
      )}
    </div>
  );
};

const FOOTER_NEWYEAR_ITEMS = [
  'FELIZ ANO NOVO',
  '2026 → 2027',
  'PRÓSPERO 2027',
  'SAÚDE · SEGURANÇA · UNIÃO',
  'MANUPACKAGING FITASA & AMAZÔNIA',
  'UM NOVO CICLO DE CONQUISTAS',
];

/**
 * Faixa comemorativa da Virada 2026 → 2027 no rodapé da Gestão Visual
 * (mantém exatamente a mesma altura compacta de 32px/35px sem alterar o layout das telas).
 */
export const FooterNewYearCelebration: React.FC = () => (
  <div
    className="relative w-full h-[32px] sm:h-[35px] overflow-hidden border-b border-amber-300/25 bg-gradient-to-r from-[#031321] via-[#062238] to-[#031321] pointer-events-none select-none no-print flex items-center"
    aria-hidden="true"
  >
    {/* Linha luminosa dourada sutil na base */}
    <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/70 to-transparent" />

    {/* Estrelas cadentes douradas discretas cruzando a faixa */}
    <span
      className="absolute top-[7px] left-0 w-16 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-amber-200 to-white opacity-80 animate-newyear-shooting-star"
      style={{ '--star-dur': '11s', animationDelay: '-2s' } as React.CSSProperties}
    />
    <span
      className="absolute bottom-[7px] left-0 w-12 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-cyan-200 to-amber-200 opacity-70 animate-newyear-shooting-star"
      style={{ '--star-dur': '14s', animationDelay: '-7s' } as React.CSSProperties}
    />

    {/* Fogos geométricos sutis nas extremidades */}
    <div className="hidden sm:block absolute left-3 top-1/2 -translate-y-1/2 opacity-75 animate-newyear-firework">
      <FireworkStarburstSvg className="w-7 h-7" />
    </div>
    <div
      className="hidden sm:block absolute right-3 top-1/2 -translate-y-1/2 opacity-75 animate-newyear-firework"
      style={{ animationDelay: '-3.2s' }}
    >
      <FireworkStarburstSvg className="w-7 h-7" />
    </div>

    {/* Faixa contínua elegante de mensagens de Virada 2026 → 2027 */}
    <div className="relative z-10 flex items-center whitespace-nowrap animate-newyear-marquee">
      {[0, 1].map((dup) => (
        <div key={dup} className="flex items-center shrink-0">
          {FOOTER_NEWYEAR_ITEMS.map((text, idx) => (
            <span
              key={`${dup}-${idx}`}
              className="inline-flex items-center gap-4 px-5 text-[10px] sm:text-[11px] font-black uppercase tracking-[0.22em] tabular-nums"
            >
              <span
                className={
                  text.includes('2027')
                    ? 'bg-gradient-to-r from-amber-100 via-amber-300 to-amber-200 bg-clip-text text-transparent'
                    : 'text-[#D6EFF8]/90'
                }
              >
                {text}
              </span>
              <FourPointStarSvg className="w-2.5 h-2.5 text-amber-300/85 shrink-0" />
            </span>
          ))}
        </div>
      ))}
    </div>
  </div>
);

