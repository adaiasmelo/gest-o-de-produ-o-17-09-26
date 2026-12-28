import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

export interface StockInfoTooltipProps {
  title: string;
  description: string;
  calculation?: string;
  source?: string;
  interpretation?: string;
  align?: 'left' | 'right' | 'center';
  side?: 'top' | 'bottom';
  className?: string;
}

export const StockInfoTooltip: React.FC<StockInfoTooltipProps> = ({
  title,
  description,
  calculation,
  source,
  interpretation,
  align = 'right',
  side = 'bottom',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    placement: 'top' | 'bottom';
  } | null>(null);

  // Calcula coordenadas exatas garantindo que a tooltip nunca saia da viewport
  const updatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Largura alvo: 320px em telas largas, com margem de segurança de 12px de cada lado
    const margin = 12;
    const targetWidth = Math.min(320, viewportWidth - margin * 2);

    // Posição X inicial conforme alinhamento preferido
    let left = rect.left;
    if (align === 'right') {
      left = rect.right - targetWidth;
    } else if (align === 'center') {
      left = rect.left + rect.width / 2 - targetWidth / 2;
    }

    // CLAMPING HORIZONTAL ESTRITO: nunca sai da borda esquerda (< 12px) nem direita
    if (left < margin) {
      left = margin;
    }
    if (left + targetWidth > viewportWidth - margin) {
      left = Math.max(margin, viewportWidth - targetWidth - margin);
    }

    // Posição Y e verificação de espaço na viewport
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    let placement: 'top' | 'bottom' = side === 'top' ? 'top' : 'bottom';

    // Se preferir bottom mas o espaço abaixo for curto (< 230px) e acima tiver mais espaço
    if (side === 'bottom' && spaceBelow < 230 && spaceAbove > spaceBelow) {
      placement = 'top';
    } else if (side === 'top' && spaceAbove < 230 && spaceBelow > spaceAbove) {
      placement = 'bottom';
    }

    const top = placement === 'top' ? rect.top - 8 : rect.bottom + 8;

    setCoords({
      top,
      left,
      width: targetWidth,
      placement,
    });
  }, [align, side]);

  // Atualiza posição ao abrir e durante scroll/resize
  useEffect(() => {
    if (!isOpen) return;

    updatePosition();

    const handleScrollOrResize = () => {
      updatePosition();
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        buttonRef.current &&
        !buttonRef.current.contains(target) &&
        tooltipRef.current &&
        !tooltipRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updatePosition]);

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    updatePosition();
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 180);
  };

  return (
    <div
      className={`inline-flex items-center text-left ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Informações sobre ${title}`}
        onClick={(e) => {
          e.stopPropagation();
          if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
          updatePosition();
          setIsOpen((prev) => !prev);
        }}
        onFocus={() => {
          if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
          updatePosition();
          setIsOpen(true);
        }}
        onBlur={() => {
          closeTimerRef.current = setTimeout(() => setIsOpen(false), 200);
        }}
        className="p-1 rounded-full text-slate-400 hover:text-[#005A7D] hover:bg-slate-100 transition-colors focus:outline-none focus:ring-1 focus:ring-[#005A7D] cursor-pointer shrink-0"
        title="Ver explicação deste indicador (ⓘ)"
      >
        <Info size={13} className="shrink-0" />
      </button>

      {isOpen &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : 'none',
              maxHeight: 'calc(100vh - 32px)',
            }}
            className="z-[99999] p-3 rounded-xl bg-slate-900/98 text-slate-100 border border-slate-700/80 shadow-2xl backdrop-blur-md text-xs space-y-2 pointer-events-auto break-words whitespace-normal overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {/* Cabeçalho */}
            <div className="flex items-start justify-between gap-2 border-b border-slate-700/60 pb-1.5">
              <span className="font-black text-[11.5px] uppercase tracking-wide text-cyan-300 break-words leading-tight">
                {title}
              </span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer p-0.5 rounded shrink-0"
                title="Fechar"
              >
                <X size={12} />
              </button>
            </div>

            {/* O que é / Significado */}
            <p className="text-[11px] leading-relaxed text-slate-200 break-words">
              {description}
            </p>

            {/* Como é calculado */}
            {calculation && (
              <div className="bg-slate-800/90 border border-slate-700/70 rounded-lg p-2 text-[10.5px]">
                <span className="text-slate-400 font-bold block mb-0.5 uppercase tracking-wider text-[9.5px]">
                  Fórmula / Cálculo:
                </span>
                <div className="font-mono text-cyan-200 font-semibold leading-relaxed break-words">
                  {calculation}
                </div>
              </div>
            )}

            {/* Fonte / Período */}
            {source && (
              <div className="text-[10px] text-slate-300 flex items-baseline gap-1 break-words">
                <span className="text-slate-400 font-bold uppercase text-[9px] shrink-0">Fonte:</span>
                <span className="break-words">{source}</span>
              </div>
            )}

            {/* Como interpretar */}
            {interpretation && (
              <div className="pt-1.5 border-t border-slate-700/60 text-[10.5px] text-amber-200/90 leading-normal break-words">
                <span className="font-bold text-amber-300 mr-1">Como interpretar:</span>
                <span className="break-words">{interpretation}</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
