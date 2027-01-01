import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { 
  Factory, 
  BarChart3, 
  Users, 
  Wrench, 
  Tv, 
  ChevronDown, 
  ChevronLeft,
  LayoutDashboard, 
  TrendingUp, 
  Layers, 
  FileDown, 
  FileSpreadsheet, 
  Target, 
  FileText, 
  Download, 
  Calendar, 
  Clock, 
  ShieldCheck, 
  Palmtree, 
  AlertCircle,
  ChevronRight,
  Utensils,
  Award,
  Package,
  ShoppingBag,
  ClipboardCheck,
  ClipboardList,
  Boxes
} from 'lucide-react';
import { UserPermissions } from '../types';

export interface TopNavbarProps {
  activeTab: string;
  extrusionSubTab: string;
  dashboardSubTab: string;
  ribbonSubTab: string;
  ribbonDashboardSubTab: string;
  personnelSubView: string;
  maintenanceSubTab: string;
  onNavigateHome: () => void;
  onNavigateExtrusion: (subTab: string, dashSubTab?: string) => void;
  onNavigateRibbon: (subTab: string, dashSubTab?: string) => void;
  onNavigatePersonnel: (subView: string) => void;
  onNavigateMaintenance: (subTab: string) => void;
  onNavigateQuality?: () => void;
  onNavigateStock?: () => void;
  onNavigatePcp?: () => void;
  onNavigateProjection: () => void;
  onOpenRibbonGoals?: () => void;
  onExportRibbonPDF?: () => void;
  onExportRibbonExcel?: () => void;
  onOpenPersonnelFerias?: () => void;
  isAdmin: boolean;
  canViewHome: boolean;
  userPerms: UserPermissions;
  isReadOnlyAccount: boolean;
  totalFerias?: number;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  activeTab,
  extrusionSubTab,
  dashboardSubTab,
  ribbonSubTab,
  ribbonDashboardSubTab,
  personnelSubView,
  maintenanceSubTab,
  onNavigateHome: _onNavigateHome,
  onNavigateExtrusion,
  onNavigateRibbon,
  onNavigatePersonnel,
  onNavigateMaintenance,
  onNavigateQuality,
  onNavigateStock,
  onNavigatePcp,
  onNavigateProjection,
  onOpenRibbonGoals,
  onExportRibbonPDF,
  onExportRibbonExcel,
  onOpenPersonnelFerias,
  isAdmin,
  canViewHome,
  userPerms,
  isReadOnlyAccount,
  totalFerias = 0,
}) => {
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [dropdownHeight, setDropdownHeight] = useState<number>(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const dropdownPortalRef = useRef<HTMLDivElement>(null);
  const autoScrollVelocityRef = useRef<number>(0);
  const autoScrollRafRef = useRef<number | null>(null);

  // Atualiza indicadores de overflow horizontal (esquerda / direita)
  const updateScrollBounds = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll > 2 && el.scrollLeft < maxScroll - 2);
  }, []);

  const stopAutoScroll = useCallback(() => {
    autoScrollVelocityRef.current = 0;
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  const startAutoScrollLoop = useCallback(() => {
    if (autoScrollRafRef.current !== null) return;
    const step = () => {
      const el = scrollContainerRef.current;
      const velocity = autoScrollVelocityRef.current;
      if (!el || Math.abs(velocity) < 0.1) {
        autoScrollRafRef.current = null;
        return;
      }
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const next = Math.max(0, Math.min(maxScroll, el.scrollLeft + velocity));
      if (Math.abs(next - el.scrollLeft) < 0.05) {
        updateScrollBounds();
        autoScrollVelocityRef.current = 0;
        autoScrollRafRef.current = null;
        return;
      }
      el.scrollLeft = next;
      updateScrollBounds();
      autoScrollRafRef.current = requestAnimationFrame(step);
    };
    autoScrollRafRef.current = requestAnimationFrame(step);
  }, [updateScrollBounds]);

  // Observa redimensionamento para manter indicadores precisos
  useEffect(() => {
    updateScrollBounds();
    const el = scrollContainerRef.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollBounds) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', updateScrollBounds);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateScrollBounds);
      stopAutoScroll();
    };
  }, [updateScrollBounds, stopAutoScroll]);

  // Para auto-scroll se algum dropdown for aberto
  useEffect(() => {
    if (openDropdown) stopAutoScroll();
  }, [openDropdown, stopAutoScroll]);

  const handleNavMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (openDropdown) {
      stopAutoScroll();
      return;
    }
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) {
      stopAutoScroll();
      return;
    }

    const rect = el.getBoundingClientRect();
    const relX = event.clientX - rect.left;
    // Zona sensível nas extremidades: quando o mouse chega ao último botão cortado na direita
    // ou retorna para a borda esquerda, a barra desliza automaticamente
    const edgeZone = Math.min(165, Math.max(90, rect.width * 0.18));

    if (relX >= rect.width - edgeZone && el.scrollLeft < maxScroll - 1) {
      const intensity = Math.min(1, Math.max(0.15, (relX - (rect.width - edgeZone)) / edgeZone));
      autoScrollVelocityRef.current = 3.5 + intensity * 8.5; // Rola botões para a esquerda (revelando a direita)
      startAutoScrollLoop();
    } else if (relX <= edgeZone && el.scrollLeft > 1) {
      const intensity = Math.min(1, Math.max(0.15, (edgeZone - relX) / edgeZone));
      autoScrollVelocityRef.current = -(3.5 + intensity * 8.5); // Rola botões de volta para a direita (revelando a esquerda)
      startAutoScrollLoop();
    } else {
      stopAutoScroll();
    }
  };

  const handleNavWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 2) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      el.scrollLeft += event.deltaY;
      updateScrollBounds();
    }
  };

  const nudgeScroll = (direction: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const step = Math.max(220, el.clientWidth * 0.45);
    el.scrollBy({ left: direction === 'right' ? step : -step, behavior: 'smooth' });
  };

  // Fecha o dropdown ao clicar fora ou pressionar ESC
  useEffect(() => {
    if (!openDropdown) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target) return;

      if (navRef.current && navRef.current.contains(target)) {
        return;
      }
      const portalEl = document.getElementById('top-navbar-dropdown-portal');
      if (portalEl && portalEl.contains(target)) {
        return; // Permite rolar a lista de opções interna do dropdown
      }
      setOpenDropdown(null);
      setAnchorRect(null);
      setDropdownHeight(0);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenDropdown(null);
        setAnchorRect(null);
        setDropdownHeight(0);
      }
    };

    const handleScrollOrResize = (event: Event) => {
      const target = event.target instanceof Node ? event.target : null;
      const portalEl = document.getElementById('top-navbar-dropdown-portal');
      if (portalEl && target && portalEl.contains(target)) {
        return; // Permite rolar a lista de opções interna do dropdown
      }
      setOpenDropdown(null);
      setAnchorRect(null);
      setDropdownHeight(0);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [openDropdown]);

  // Medição precisa da altura real do dropdown para ajuste dinâmico
  useEffect(() => {
    if (openDropdown && dropdownPortalRef.current) {
      const measured = dropdownPortalRef.current.offsetHeight;
      if (measured > 0 && Math.abs(measured - dropdownHeight) > 4) {
        setDropdownHeight(measured);
      }
    }
  }, [openDropdown, anchorRect]);

  const toggleDropdown = (name: string, event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (openDropdown === name) {
      setOpenDropdown(null);
      setAnchorRect(null);
      setDropdownHeight(0);
    } else {
      const rect = event.currentTarget.getBoundingClientRect();
      setAnchorRect(rect);
      setOpenDropdown(name);
      setDropdownHeight(0);
    }
  };

  const handleSelectOption = (action: () => void) => {
    setOpenDropdown(null);
    setAnchorRect(null);
    setDropdownHeight(0);
    action();
  };

  // Altura aproximada estimada por menu para pré-decisão antes da medição de DOM
  const getApproxMenuHeight = (name: string | null): number => {
    switch (name) {
      case 'personnel': return 520;
      case 'ribbon': return 460;
      case 'extrusion': return 350;
      case 'maintenance': return 220;
      default: return 320;
    }
  };

  // Posicionamento inteligente bidirecional:
  // Se estiver no limite da tela de baixo, abre para CIMA, em primeiro plano absoluto (zIndex 99999)
  const getDropdownPlacement = (): { isUpwards: boolean; style: React.CSSProperties } => {
    if (!anchorRect) return { isUpwards: false, style: { display: 'none' } };
    
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

    const width = Math.min(310, viewportWidth - 24);
    let left = anchorRect.left;
    
    if (left + width > viewportWidth - 12) {
      left = Math.max(12, viewportWidth - width - 12);
    }
    if (left < 12) {
      left = 12;
    }

    const spaceBelow = viewportHeight - anchorRect.bottom - 16;
    const spaceAbove = anchorRect.top - 16;
    const targetHeight = dropdownHeight > 0 ? dropdownHeight : getApproxMenuHeight(openDropdown);

    // Se o conteúdo atingir o limite inferior da tela (espaço insuficiente) e houver mais espaço acima,
    // ou se o espaço abaixo for menor que 280px e acima for favorável: inverte para CIMA!
    const isUpwards = (spaceBelow < targetHeight && spaceAbove > spaceBelow) || (spaceBelow < 260 && spaceAbove > 180);

    if (isUpwards) {
      const maxHeight = Math.max(180, Math.min(spaceAbove, 650));
      return {
        isUpwards: true,
        style: {
          position: 'fixed',
          bottom: `${viewportHeight - anchorRect.top + 8}px`,
          left: `${left}px`,
          width: `${width}px`,
          maxHeight: `${maxHeight}px`,
          zIndex: 99999, // Super primeiro plano sobre qualquer imagem ou elemento
        }
      };
    } else {
      const maxHeight = Math.max(180, Math.min(spaceBelow, 650));
      return {
        isUpwards: false,
        style: {
          position: 'fixed',
          top: `${anchorRect.bottom + 8}px`,
          left: `${left}px`,
          width: `${width}px`,
          maxHeight: `${maxHeight}px`,
          zIndex: 99999, // Super primeiro plano sobre qualquer imagem ou elemento
        }
      };
    }
  };

  const hasExtrusionAccess = isAdmin || !!userPerms.extrusion?.enabled || !!userPerms.extrusion?.summary || !!userPerms.extrusion?.charts || !!userPerms.extrusion?.comparison || !!userPerms.extrusion?.reports || !!userPerms.extrusion?.stock;
  const hasRibbonAccess = isAdmin || !!userPerms.ribbon?.enabled || !!userPerms.ribbon?.summary || !!userPerms.ribbon?.charts || !!userPerms.ribbon?.comparison || !!userPerms.ribbon?.reports || !!userPerms.ribbon?.goals || !!userPerms.ribbon?.monthlyReport || !!userPerms.ribbon?.exportExcel || !!userPerms.ribbon?.productivity;
  const hasPersonnelAccess = isAdmin || !!userPerms.personnel?.enabled || !!userPerms.personnel?.board || !!userPerms.personnel?.vacations || !!userPerms.personnel?.lunch || !!userPerms.personnel?.overtime || !!userPerms.personnel?.overtimeEntries || !!userPerms.personnel?.evaluations || !!userPerms.personnel?.bonus;
  const hasMaintenanceAccess = isAdmin || !!userPerms.maintenance?.enabled || !!userPerms.maintenance?.requests || !!userPerms.maintenance?.analytics || !!userPerms.maintenance?.inventory || !!userPerms.maintenance?.counter || !!userPerms.maintenance?.newRequest || !!userPerms.maintenance?.machineStops || !!userPerms.maintenance?.exportPdf || !!userPerms.maintenance?.sendOutlook;
  const hasQualityAccess = isAdmin || !!userPerms.quality?.enabled || !!userPerms.quality?.view || !!userPerms.quality?.newEntry || !!userPerms.quality?.editEntry || !!userPerms.quality?.deleteEntry || !!userPerms.quality?.exportExcel;
  const hasStockAccess = isAdmin || !!userPerms.stockManagement?.enabled || !!userPerms.stockManagement?.view || !!userPerms.stockManagement?.manageCatalog || !!userPerms.stockManagement?.manageEntries || !!userPerms.stockManagement?.closeDay;
  const hasPcpAccess = hasStockAccess || hasExtrusionAccess || hasRibbonAccess;
  const hasProjectionAccess = isAdmin || !!userPerms.projection?.enabled;

  return (
    <nav 
      ref={navRef}
      className="relative z-40 w-full mb-3 select-none"
      aria-label="Navegação Superior Principal"
    >
      {/* 
        Barra de Botões:
        - Centralizada automaticamente quando todos os botões cabem (mx-auto w-max)
        - Quando há overflow horizontal (ex.: Gestão de Estoque / Gestão Visual à direita),
          passar o mouse próximo ao botão cortado na direita rola suavemente para a esquerda,
          e retornar o mouse para a esquerda rola suavemente de volta para a direita.
        - Sem barra de rolagem visível ([scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden)
      */}
      <div
        className="relative w-full"
        onMouseMove={handleNavMouseMove}
        onMouseLeave={stopAutoScroll}
      >
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => nudgeScroll('left')}
            aria-label="Rolar barra de módulos para a esquerda"
            className="hidden sm:flex items-center justify-start pl-1 absolute left-0 top-0 bottom-0 w-10 z-20 bg-gradient-to-r from-slate-50 via-slate-50/85 to-transparent text-[#005A7D] hover:text-blue-700 transition-opacity cursor-pointer"
          >
            <span className="w-6 h-6 rounded-full bg-white/95 border border-slate-200/90 shadow-sm flex items-center justify-center">
              <ChevronLeft size={14} />
            </span>
          </button>
        )}

        {canScrollRight && (
          <button
            type="button"
            onClick={() => nudgeScroll('right')}
            aria-label="Rolar barra de módulos para a direita"
            className="hidden sm:flex items-center justify-end pr-1 absolute right-0 top-0 bottom-0 w-10 z-20 bg-gradient-to-l from-slate-50 via-slate-50/85 to-transparent text-[#005A7D] hover:text-blue-700 transition-opacity cursor-pointer"
          >
            <span className="w-6 h-6 rounded-full bg-white/95 border border-slate-200/90 shadow-sm flex items-center justify-center">
              <ChevronRight size={14} />
            </span>
          </button>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={updateScrollBounds}
          onWheel={handleNavWheel}
          className="w-full overflow-x-auto py-1 px-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="mx-auto w-max flex items-center justify-start gap-2 sm:gap-2.5 flex-nowrap px-2">
          
          {/* 1. EXTRUSÃO */}
          {hasExtrusionAccess && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={(e) => toggleDropdown('extrusion', e)}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 ${
                  activeTab === 'extrusion'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] text-white shadow-md shadow-[#005A7D]/25 border border-[#A8D419]/70 scale-[1.02]'
                    : 'bg-white hover:bg-[#F3F9FB] text-slate-700 hover:text-[#003E58] border border-slate-200/90 hover:border-[#005A7D]/45 hover:shadow-md hover:shadow-[#005A7D]/10 hover:-translate-y-0.5'
                }`}
                title="Módulo de Extrusão"
                aria-expanded={openDropdown === 'extrusion'}
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'extrusion' 
                    ? 'bg-white/15 text-[#C5F028]' 
                    : 'bg-[#E7F3F8] text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <Factory size={15} />
                </div>
                <span>Extrusão</span>
                <ChevronDown 
                  size={14} 
                  className={`transition-transform duration-300 ${
                    openDropdown === 'extrusion' 
                      ? 'rotate-180 text-[#A8D419]' 
                      : activeTab === 'extrusion' ? 'text-[#C5F028]' : 'text-slate-400 group-hover:text-[#005A7D]'
                  }`} 
                />
              </button>
            </div>
          )}

          {/* 2. CORTE DE FITA */}
          {hasRibbonAccess && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={(e) => toggleDropdown('ribbon', e)}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 ${
                  activeTab === 'ribbon'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] text-white shadow-md shadow-[#005A7D]/25 border border-[#A8D419]/70 scale-[1.02]'
                    : 'bg-white hover:bg-[#F3F9FB] text-slate-700 hover:text-[#003E58] border border-slate-200/90 hover:border-[#005A7D]/45 hover:shadow-md hover:shadow-[#005A7D]/10 hover:-translate-y-0.5'
                }`}
                title="Módulo de Corte de Fita"
                aria-expanded={openDropdown === 'ribbon'}
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'ribbon' 
                    ? 'bg-white/15 text-[#C5F028]' 
                    : 'bg-[#E7F3F8] text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <BarChart3 size={15} />
                </div>
                <span>Corte de Fita</span>
                <ChevronDown 
                  size={14} 
                  className={`transition-transform duration-300 ${
                    openDropdown === 'ribbon' 
                      ? 'rotate-180 text-[#A8D419]' 
                      : activeTab === 'ribbon' ? 'text-[#C5F028]' : 'text-slate-400 group-hover:text-[#005A7D]'
                  }`} 
                />
              </button>
            </div>
          )}

          {/* 3. GESTÃO DE PESSOAL */}
          {hasPersonnelAccess && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={(e) => toggleDropdown('personnel', e)}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 ${
                  activeTab === 'personnel'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] text-white shadow-md shadow-[#005A7D]/25 border border-[#A8D419]/70 scale-[1.02]'
                    : 'bg-white hover:bg-[#F3F9FB] text-slate-700 hover:text-[#003E58] border border-slate-200/90 hover:border-[#005A7D]/45 hover:shadow-md hover:shadow-[#005A7D]/10 hover:-translate-y-0.5'
                }`}
                title="Módulo de Gestão de Pessoal"
                aria-expanded={openDropdown === 'personnel'}
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'personnel' 
                    ? 'bg-white/15 text-[#C5F028]' 
                    : 'bg-[#E7F3F8] text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <Users size={15} />
                </div>
                <span>Gestão de Pessoal</span>
                {totalFerias > 0 && (
                  <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-black bg-[#A8D419] text-[#003E58] shadow-xs">
                    <Palmtree size={10} />
                    <span>{totalFerias}</span>
                  </span>
                )}
                <ChevronDown 
                  size={14} 
                  className={`transition-transform duration-300 ${
                    openDropdown === 'personnel' 
                      ? 'rotate-180 text-[#A8D419]' 
                      : activeTab === 'personnel' ? 'text-[#C5F028]' : 'text-slate-400 group-hover:text-[#005A7D]'
                  }`} 
                />
              </button>
            </div>
          )}

          {/* 4. MANUTENÇÃO INDUSTRIAL */}
          {hasMaintenanceAccess && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={(e) => toggleDropdown('maintenance', e)}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 ${
                  activeTab === 'maintenance'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] text-white shadow-md shadow-[#005A7D]/25 border border-[#A8D419]/70 scale-[1.02]'
                    : 'bg-white hover:bg-[#F3F9FB] text-slate-700 hover:text-[#003E58] border border-slate-200/90 hover:border-[#005A7D]/45 hover:shadow-md hover:shadow-[#005A7D]/10 hover:-translate-y-0.5'
                }`}
                title="Módulo de Manutenção Industrial"
                aria-expanded={openDropdown === 'maintenance'}
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'maintenance' 
                    ? 'bg-white/15 text-[#C5F028]' 
                    : 'bg-[#E7F3F8] text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <Wrench size={15} />
                </div>
                <span>Manutenção Industrial</span>
                <ChevronDown 
                  size={14} 
                  className={`transition-transform duration-300 ${
                    openDropdown === 'maintenance' 
                      ? 'rotate-180 text-[#A8D419]' 
                      : activeTab === 'maintenance' ? 'text-[#C5F028]' : 'text-slate-400 group-hover:text-[#005A7D]'
                  }`} 
                />
              </button>
            </div>
          )}

          {/* 5. GESTÃO DE QUALIDADE */}
          {hasQualityAccess && onNavigateQuality && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setAnchorRect(null);
                  onNavigateQuality();
                }}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap ${
                  activeTab === 'quality'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] text-white shadow-md shadow-[#005A7D]/25 border border-[#A8D419]/70 scale-[1.02]'
                    : 'bg-white hover:bg-[#F3F9FB] text-slate-700 hover:text-[#003E58] border border-slate-200/90 hover:border-[#005A7D]/45 hover:shadow-md hover:shadow-[#005A7D]/10 hover:-translate-y-0.5'
                }`}
                title="Módulo de Gestão de Qualidade"
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'quality'
                    ? 'bg-white/15 text-[#C5F028]'
                    : 'bg-[#E7F3F8] text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <ClipboardCheck size={15} />
                </div>
                <span>Gestão de Qualidade</span>
              </button>
            </div>
          )}

          {/* 5B. GESTÃO DE ESTOQUE */}
          {hasStockAccess && onNavigateStock && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setAnchorRect(null);
                  onNavigateStock();
                }}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap ${
                  activeTab === 'stock'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-cyan-700 text-white shadow-lg shadow-cyan-700/30 border border-cyan-400/50 scale-[1.02]'
                    : 'bg-white hover:bg-slate-50 text-slate-700 hover:text-[#005A7D] border border-slate-200/90 hover:border-[#005A7D] hover:shadow-lg hover:shadow-cyan-700/15 hover:-translate-y-0.5'
                }`}
                title="Módulo de Gestão de Estoque — Ciclo Contínuo Fechado"
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'stock'
                    ? 'bg-white/20 text-[#C5F028]'
                    : 'bg-cyan-50 text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <Boxes size={15} />
                </div>
                <span>Gestão de Estoque</span>
              </button>
            </div>
          )}

          {/* 5C. PCP */}
          {hasPcpAccess && onNavigatePcp && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setAnchorRect(null);
                  onNavigatePcp();
                }}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap ${
                  activeTab === 'pcp'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-sky-700 text-white shadow-lg shadow-cyan-700/30 border border-cyan-400/50 scale-[1.02]'
                    : 'bg-white hover:bg-slate-50 text-slate-700 hover:text-[#005A7D] border border-slate-200/90 hover:border-[#005A7D] hover:shadow-lg hover:shadow-cyan-700/15 hover:-translate-y-0.5'
                }`}
                title="PCP — Planejamento de Materiais e Requisição à Logística"
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'pcp'
                    ? 'bg-white/20 text-[#C5F028]'
                    : 'bg-cyan-50 text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-white'
                }`}>
                  <ClipboardList size={15} />
                </div>
                <span>PCP</span>
              </button>
            </div>
          )}

          {/* 6. GESTÃO VISUAL */}
          {hasProjectionAccess && (
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setAnchorRect(null);
                  onNavigateProjection();
                }}
                className={`group flex items-center gap-2 sm:gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-200 cursor-pointer active:scale-95 whitespace-nowrap ${
                  activeTab === 'projection'
                    ? 'bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] text-[#C5F028] shadow-lg shadow-[#005A7D]/25 border border-[#A8D419] scale-[1.02]'
                    : 'bg-white hover:bg-[#E7F3F8] text-[#005A7D] hover:text-[#003E58] border border-[#005A7D]/25 hover:border-[#A8D419] hover:shadow-md hover:-translate-y-0.5'
                }`}
                title="Abrir Gestão Visual (Painel Industrial / Smart TV)"
              >
                <div className={`p-1 rounded-lg transition-colors ${
                  activeTab === 'projection' 
                    ? 'bg-[#A8D419] text-[#003E58]' 
                    : 'bg-[#E7F3F8] text-[#005A7D] group-hover:bg-[#005A7D] group-hover:text-[#C5F028]'
                }`}>
                  <Tv size={15} />
                </div>
                <span>Gestão Visual</span>
              </button>
            </div>
          )}

          </div>
        </div>
      </div>

      {/* 
        CAIXA FLUTUANTE DE OPÇÕES (DROPDOWN) VIA PORTAL:
        - Abre exatamente alinhada abaixo do botão clicado
        - Não é cortada pelo scroll horizontal nem empurra layout
        - Visual tecnológico glassmorphism elegante
      */}
      {(() => {
        if (!openDropdown || !anchorRect || typeof document === 'undefined') return null;
        const placement = getDropdownPlacement();
        return createPortal(
          <div 
            id="top-navbar-dropdown-portal"
            ref={dropdownPortalRef}
            style={placement.style}
            className={`bg-white/95 backdrop-blur-2xl rounded-2xl shadow-2xl shadow-slate-900/30 border border-slate-200/90 p-2 z-[99999] animate-in fade-in zoom-in-95 ${
              placement.isUpwards ? 'slide-in-from-bottom-2' : 'slide-in-from-top-2'
            } duration-150 ease-out overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden`}
          >
          {/* OPÇÕES: EXTRUSÃO */}
          {openDropdown === 'extrusion' && (
            <div>
              <div className="px-3 py-1.5 mb-1.5 border-b border-slate-100 flex items-center justify-between text-[10px] font-black uppercase text-slate-400 tracking-wider">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                  <span>Setor de Extrusão</span>
                </div>
                <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">Módulo</span>
              </div>

              <div className="space-y-1">
                {(isAdmin || userPerms.extrusion.summary) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateExtrusion('dashboard', 'summary'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'extrusion' && extrusionSubTab === 'dashboard' && dashboardSubTab === 'summary'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'extrusion' && extrusionSubTab === 'dashboard' && dashboardSubTab === 'summary'
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white'
                      }`}>
                        <LayoutDashboard size={14} />
                      </div>
                      <span>Visão Geral</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-600" />
                  </button>
                )}

                {(isAdmin || userPerms.extrusion.charts) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateExtrusion('dashboard', 'charts'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'extrusion' && extrusionSubTab === 'dashboard' && dashboardSubTab === 'charts'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'extrusion' && extrusionSubTab === 'dashboard' && dashboardSubTab === 'charts'
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white'
                      }`}>
                        <TrendingUp size={14} />
                      </div>
                      <span>Gráficos</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-indigo-600" />
                  </button>
                )}

                {(isAdmin || userPerms.extrusion.comparison) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateExtrusion('dashboard', 'comparison'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'extrusion' && extrusionSubTab === 'dashboard' && dashboardSubTab === 'comparison'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'extrusion' && extrusionSubTab === 'dashboard' && dashboardSubTab === 'comparison'
                          ? 'bg-white/20 text-white'
                          : 'bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white'
                      }`}>
                        <Layers size={14} />
                      </div>
                      <span>Comparativo BI</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-purple-600" />
                  </button>
                )}

                {(isAdmin || userPerms.extrusion.reports) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateExtrusion('reports'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'extrusion' && extrusionSubTab === 'reports'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'extrusion' && extrusionSubTab === 'reports'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white'
                      }`}>
                        <FileDown size={14} />
                      </div>
                      <span>Relatórios</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600" />
                  </button>
                )}

                {(isAdmin || userPerms.extrusion.stock) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateExtrusion('stock'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'extrusion' && extrusionSubTab === 'stock'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'extrusion' && extrusionSubTab === 'stock'
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white'
                      }`}>
                        <FileSpreadsheet size={14} />
                      </div>
                      <span>Estoque</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-amber-600" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* OPÇÕES: CORTE DE FITA */}
          {openDropdown === 'ribbon' && (
            <div>
              <div className="px-3 py-1.5 mb-1.5 border-b border-slate-100 flex items-center justify-between text-[10px] font-black uppercase text-slate-400 tracking-wider">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                  <span>Setor Corte de Fita</span>
                </div>
                <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">Módulo</span>
              </div>

              <div className="space-y-1">
                {(isAdmin || userPerms.ribbon.summary) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateRibbon('dashboard', 'summary'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'ribbon' && ribbonSubTab === 'dashboard' && ribbonDashboardSubTab === 'summary'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'ribbon' && ribbonSubTab === 'dashboard' && ribbonDashboardSubTab === 'summary'
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white'
                      }`}>
                        <LayoutDashboard size={14} />
                      </div>
                      <span>Visão Geral</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-600" />
                  </button>
                )}

                {(isAdmin || userPerms.ribbon.charts) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateRibbon('dashboard', 'charts'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'ribbon' && ribbonSubTab === 'dashboard' && ribbonDashboardSubTab === 'charts'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'ribbon' && ribbonSubTab === 'dashboard' && ribbonDashboardSubTab === 'charts'
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white'
                      }`}>
                        <TrendingUp size={14} />
                      </div>
                      <span>Gráficos</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-indigo-600" />
                  </button>
                )}

                {(isAdmin || userPerms.ribbon.comparison) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateRibbon('dashboard', 'comparison'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'ribbon' && ribbonSubTab === 'dashboard' && ribbonDashboardSubTab === 'comparison'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'ribbon' && ribbonSubTab === 'dashboard' && ribbonDashboardSubTab === 'comparison'
                          ? 'bg-white/20 text-white'
                          : 'bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white'
                      }`}>
                        <Layers size={14} />
                      </div>
                      <span>Comparativo BI</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-purple-600" />
                  </button>
                )}

                {(isAdmin || userPerms.ribbon.reports) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateRibbon('reports'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'ribbon' && ribbonSubTab === 'reports'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'ribbon' && ribbonSubTab === 'reports'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white'
                      }`}>
                        <FileDown size={14} />
                      </div>
                      <span>Relatórios</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600" />
                  </button>
                )}

                {/* Sub-ações de Metas e Relatórios Rápidos */}
                {(isAdmin || !!userPerms.ribbon?.goals) && onOpenRibbonGoals && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(onOpenRibbonGoals)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer text-indigo-700 hover:bg-indigo-50 hover:translate-x-1 group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 group-hover:bg-indigo-600 group-hover:text-white text-indigo-600 flex items-center justify-center shrink-0 transition-colors">
                        <Target size={14} />
                      </div>
                      <span>Definir Metas</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-indigo-600" />
                  </button>
                )}

                {(isAdmin || !!userPerms.ribbon?.monthlyReport) && onExportRibbonPDF && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(onExportRibbonPDF)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer text-blue-700 hover:bg-blue-50 hover:translate-x-1 group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-blue-50 group-hover:bg-blue-600 group-hover:text-white text-blue-600 flex items-center justify-center shrink-0 transition-colors">
                        <FileText size={14} />
                      </div>
                      <span>Relatório Mensal (PDF)</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-600" />
                  </button>
                )}

                {(isAdmin || !!userPerms.ribbon?.exportExcel) && onExportRibbonExcel && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(onExportRibbonExcel)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer text-emerald-700 hover:bg-emerald-50 hover:translate-x-1 group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-emerald-50 group-hover:bg-emerald-600 group-hover:text-white text-emerald-600 flex items-center justify-center shrink-0 transition-colors">
                        <Download size={14} />
                      </div>
                      <span>Exportar Excel</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-600" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* OPÇÕES: GESTÃO DE PESSOAL */}
          {openDropdown === 'personnel' && (
            <div>
              <div className="px-3 py-1.5 mb-1.5 border-b border-slate-100 flex items-center justify-between text-[10px] font-black uppercase text-slate-400 tracking-wider">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                  <span>Gestão de Pessoas</span>
                </div>
                <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">Módulo</span>
              </div>

              <div className="space-y-1">
                {(isAdmin || userPerms.personnel.board) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigatePersonnel('board'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'personnel' && personnelSubView === 'board'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'personnel' && personnelSubView === 'board'
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white'
                      }`}>
                        <Users size={14} />
                      </div>
                      <span>Quadro Geral de Pessoal</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-600" />
                  </button>
                )}

                {/* CONTROLE DE FÉRIAS E RETORNO */}
                {(isAdmin || !!userPerms.personnel?.vacations) && onOpenPersonnelFerias && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(onOpenPersonnelFerias)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer text-amber-800 hover:bg-amber-50/80 hover:translate-x-1 group border border-amber-200/50 bg-amber-50/30"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-amber-100 group-hover:bg-amber-600 group-hover:text-white text-amber-700 flex items-center justify-center shrink-0 transition-colors">
                        <Palmtree size={14} />
                      </div>
                      <div>
                        <span className="font-black text-amber-900">Controle de Férias & Retorno</span>
                        <p className="text-[9.5px] text-amber-600/80 font-normal">Quem está de férias, datas e substitutos</p>
                      </div>
                    </div>
                    {totalFerias > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white shadow-xs">
                        {totalFerias} {totalFerias === 1 ? 'pessoa' : 'pessoas'}
                      </span>
                    )}
                  </button>
                )}

                {(isAdmin || userPerms.personnel.lunch) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigatePersonnel('lunch'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'personnel' && personnelSubView === 'lunch'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'personnel' && personnelSubView === 'lunch'
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white'
                      }`}>
                        <Utensils size={14} />
                      </div>
                      <span>Escala de Almoço</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-amber-600" />
                  </button>
                )}

                {(isAdmin || userPerms.personnel.overtime) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigatePersonnel('overtime'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'personnel' && personnelSubView === 'overtime'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'personnel' && personnelSubView === 'overtime'
                          ? 'bg-white/20 text-white'
                          : 'bg-orange-50 text-orange-600 group-hover:bg-orange-600 group-hover:text-white'
                      }`}>
                        <Clock size={14} />
                      </div>
                      <span>Solicitação de Horas Extras</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-orange-600" />
                  </button>
                )}

                {(isAdmin || userPerms.personnel.overtimeEntries) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigatePersonnel('overtime_entries'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'personnel' && personnelSubView === 'overtime_entries'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'personnel' && personnelSubView === 'overtime_entries'
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white'
                      }`}>
                        <Clock size={14} />
                      </div>
                      <span>Lançamento de Horas Extras</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-600" />
                  </button>
                )}

                {(isAdmin || userPerms.personnel.evaluations) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigatePersonnel('evaluations'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'personnel' && personnelSubView === 'evaluations'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'personnel' && personnelSubView === 'evaluations'
                          ? 'bg-white/20 text-white'
                          : 'bg-teal-50 text-teal-600 group-hover:bg-teal-600 group-hover:text-white'
                      }`}>
                        <ShieldCheck size={14} />
                      </div>
                      <span>Avaliação de Desempenho</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-teal-600" />
                  </button>
                )}

                {(isAdmin || !!userPerms.personnel?.bonus) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigatePersonnel('bonus'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'personnel' && personnelSubView === 'bonus'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'personnel' && personnelSubView === 'bonus'
                          ? 'bg-white/20 text-white'
                          : 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white'
                      }`}>
                        <Award size={14} />
                      </div>
                      <span>Gestão de Bônus de Produção</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-amber-600" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* OPÇÕES: MANUTENÇÃO INDUSTRIAL */}
          {openDropdown === 'maintenance' && (
            <div>
              <div className="px-3 py-1.5 mb-1.5 border-b border-slate-100 flex items-center justify-between text-[10px] font-black uppercase text-slate-400 tracking-wider">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                  <span>Setor Manutenção</span>
                </div>
                <span className="text-[9px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">Módulo</span>
              </div>

              <div className="space-y-1">
                {(isAdmin || !!userPerms.maintenance?.requests || !!userPerms.maintenance?.newRequest || !!userPerms.maintenance?.machineStops || !!userPerms.maintenance?.exportPdf || !!userPerms.maintenance?.sendOutlook) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateMaintenance('causes'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'maintenance' && maintenanceSubTab === 'causes'
                        ? 'bg-blue-600 text-white font-black shadow-sm shadow-blue-500/30'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-50/50 hover:text-blue-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'maintenance' && maintenanceSubTab === 'causes'
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white'
                      }`}>
                        <Wrench size={14} />
                      </div>
                      <span>Solicitações de Manutenção</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-blue-600" />
                  </button>
                )}

                {(isAdmin || !!userPerms.maintenance?.inventory) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateMaintenance('inventory'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'maintenance' && maintenanceSubTab === 'inventory'
                        ? 'bg-cyan-600 text-white font-black shadow-sm'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-cyan-50 hover:to-blue-50/50 hover:text-cyan-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'maintenance' && maintenanceSubTab === 'inventory'
                          ? 'bg-white/20 text-white'
                          : 'bg-cyan-50 text-cyan-600 group-hover:bg-cyan-600 group-hover:text-white'
                      }`}>
                        <Package size={14} />
                      </div>
                      <span>Estoque &amp; Almoxarifado</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-cyan-600" />
                  </button>
                )}

                {!!userPerms.maintenance?.counter && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateMaintenance('counter'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'maintenance' && maintenanceSubTab === 'counter'
                        ? 'bg-indigo-600 text-white font-black shadow-sm'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-indigo-50 hover:to-blue-50/50 hover:text-indigo-600 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'maintenance' && maintenanceSubTab === 'counter'
                          ? 'bg-white/20 text-white'
                          : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white'
                      }`}>
                        <ShoppingBag size={14} />
                      </div>
                      <span>Balcão &amp; Bancada Operacional</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-indigo-600" />
                  </button>
                )}

                {(isAdmin || !!userPerms.maintenance?.analytics) && (
                  <button
                    type="button"
                    onClick={() => handleSelectOption(() => onNavigateMaintenance('analytics'))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer group ${
                      activeTab === 'maintenance' && maintenanceSubTab === 'analytics'
                        ? 'bg-slate-900 text-white font-black shadow-sm'
                        : 'text-slate-700 hover:bg-gradient-to-r hover:from-slate-50 hover:to-blue-50/50 hover:text-slate-900 hover:translate-x-1'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        activeTab === 'maintenance' && maintenanceSubTab === 'analytics'
                          ? 'bg-white/20 text-white'
                          : 'bg-emerald-50 text-emerald-600 group-hover:bg-slate-900 group-hover:text-white'
                      }`}>
                        <BarChart3 size={14} />
                      </div>
                      <span>Paradas &amp; Disponibilidade</span>
                    </div>
                    <ChevronRight size={13} className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-700" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>,
        document.body
        );
      })()}
    </nav>
  );
};

export default TopNavbar;
