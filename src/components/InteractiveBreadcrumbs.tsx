import React from 'react';
import {
  ChevronRight,
  Home,
  Factory,
  Scissors,
  Users,
  Award,
  Wrench,
  Tv,
  Calendar,
  Clock,
  FileText,
  Activity,
  Layers,
  Calculator,
  BarChart3,
  Package,
  ShoppingBag,
  ClipboardCheck,
  ClipboardList,
  Boxes
} from 'lucide-react';

export interface InteractiveBreadcrumbsProps {
  activeTab: 'home' | 'extrusion' | 'ribbon' | 'personnel' | 'evaluations' | 'maintenance' | 'quality' | 'stock' | 'pcp' | 'projection';
  extrusionSubTab?: string;
  dashboardSubTab?: string;
  ribbonSubTab?: string;
  ribbonDashboardSubTab?: string;
  personnelSubView?: string;
  maintenanceSubTab?: string;
  onNavigateTab: (
    tab: 'home' | 'extrusion' | 'ribbon' | 'personnel' | 'evaluations' | 'maintenance' | 'quality' | 'stock' | 'pcp' | 'projection',
    subTab?: string,
    subSubTab?: string
  ) => void;
}

interface CrumbItem {
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  isCurrent?: boolean;
}

export const InteractiveBreadcrumbs: React.FC<InteractiveBreadcrumbsProps> = ({
  activeTab,
  extrusionSubTab = 'dashboard',
  dashboardSubTab = 'summary',
  ribbonSubTab = 'dashboard',
  ribbonDashboardSubTab = 'summary',
  personnelSubView = 'board',
  maintenanceSubTab = 'causes',
  onNavigateTab
}) => {
  const crumbs: CrumbItem[] = [
    {
      label: 'Início',
      icon: <Home size={13} className="text-slate-500 group-hover:text-blue-600 transition-colors" />,
      onClick: () => onNavigateTab('home'),
      isCurrent: activeTab === 'home'
    }
  ];

  if (activeTab === 'extrusion') {
    crumbs.push({
      label: 'Extrusão',
      icon: <Factory size={13} className="text-blue-600" />,
      onClick: () => onNavigateTab('extrusion', 'dashboard', 'summary'),
      isCurrent: !extrusionSubTab || extrusionSubTab === 'dashboard'
    });

    if (extrusionSubTab === 'dashboard') {
      const subLabels: Record<string, string> = {
        summary: 'Painel Resumo',
        comparison: 'Comparativo de Metas',
        shift: 'Produção por Turno',
        ranking: 'Ranking de Produtividade'
      };
      if (dashboardSubTab && dashboardSubTab !== 'summary') {
        crumbs.push({
          label: subLabels[dashboardSubTab] || dashboardSubTab,
          isCurrent: true
        });
      }
    } else if (extrusionSubTab === 'charts') {
      crumbs.push({ label: 'Gráficos de Produção', icon: <BarChart3 size={13} />, isCurrent: true });
    } else if (extrusionSubTab === 'stops') {
      crumbs.push({ label: 'Paradas de Máquina', icon: <Activity size={13} />, isCurrent: true });
    } else if (extrusionSubTab === 'entries') {
      crumbs.push({ label: 'Histórico de Apontamentos', icon: <Layers size={13} />, isCurrent: true });
    } else if (extrusionSubTab === 'calculator') {
      crumbs.push({ label: 'Calculadora CAST 1', icon: <Calculator size={13} />, isCurrent: true });
    }
  } else if (activeTab === 'ribbon') {
    crumbs.push({
      label: 'Corte de Fita',
      icon: <Scissors size={13} className="text-cyan-600" />,
      onClick: () => onNavigateTab('ribbon', 'dashboard', 'summary'),
      isCurrent: !ribbonSubTab || ribbonSubTab === 'dashboard'
    });

    if (ribbonSubTab === 'dashboard') {
      const ribbonSubLabels: Record<string, string> = {
        summary: 'Resumo Geral',
        comparison: 'Comparativo Máquinas',
        shift: 'Turnos',
        bi: 'Painel BI & Desempenho'
      };
      if (ribbonDashboardSubTab && ribbonDashboardSubTab !== 'summary') {
        crumbs.push({
          label: ribbonSubLabels[ribbonDashboardSubTab] || ribbonDashboardSubTab,
          isCurrent: true
        });
      }
    } else if (ribbonSubTab === 'productivity') {
      crumbs.push({ label: 'Produtividade Operador', isCurrent: true });
    } else if (ribbonSubTab === 'charts') {
      crumbs.push({ label: 'Gráficos & Métricas', isCurrent: true });
    } else if (ribbonSubTab === 'stops') {
      crumbs.push({ label: 'Paradas & Motivos', isCurrent: true });
    } else if (ribbonSubTab === 'entries') {
      crumbs.push({ label: 'Apontamentos Registrados', isCurrent: true });
    }
  } else if (activeTab === 'personnel') {
    crumbs.push({
      label: 'Pessoal',
      icon: <Users size={13} className="text-emerald-600" />,
      onClick: () => onNavigateTab('personnel', 'board'),
      isCurrent: personnelSubView === 'board'
    });

    const personnelLabels: Record<string, { label: string; icon: React.ReactNode }> = {
      vacations: { label: 'Programação de Férias', icon: <Calendar size={13} /> },
      training: { label: 'Treinamento Operacional', icon: <FileText size={13} /> },
      lunch: { label: 'Escala de Almoço', icon: <Clock size={13} /> },
      overtime: { label: 'Solicitação de Horas Extras (DOC 076)', icon: <Clock size={13} /> },
      overtime_entries: { label: 'Lançamento de Horas Extras', icon: <Clock size={13} /> },
      evaluations: { label: 'Avaliação de Desempenho', icon: <Award size={13} /> }
    };

    if (personnelSubView && personnelSubView !== 'board' && personnelLabels[personnelSubView]) {
      crumbs.push({
        label: personnelLabels[personnelSubView].label,
        icon: personnelLabels[personnelSubView].icon,
        isCurrent: true
      });
    }
  } else if (activeTab === 'evaluations') {
    crumbs.push({
      label: 'Avaliações de Desempenho',
      icon: <Award size={13} className="text-purple-600" />,
      isCurrent: true
    });
  } else if (activeTab === 'maintenance') {
    crumbs.push({
      label: 'Manutenção',
      icon: <Wrench size={13} className="text-orange-600" />,
      onClick: () => onNavigateTab('maintenance', 'causes'),
      isCurrent: false
    });

    if (maintenanceSubTab === 'analytics') {
      crumbs.push({
        label: 'Paradas & Disponibilidade',
        icon: <BarChart3 size={13} />,
        isCurrent: true
      });
    } else if (maintenanceSubTab === 'inventory') {
      crumbs.push({
        label: 'Estoque & Almoxarifado',
        icon: <Package size={13} />,
        isCurrent: true
      });
    } else if (maintenanceSubTab === 'counter') {
      crumbs.push({
        label: 'Balcão & Bancada Operacional',
        icon: <ShoppingBag size={13} />,
        isCurrent: true
      });
    } else {
      crumbs.push({
        label: 'Solicitações de Manutenção',
        icon: <Wrench size={13} />,
        isCurrent: true
      });
    }
  } else if (activeTab === 'quality') {
    crumbs.push({
      label: 'Gestão de Qualidade',
      icon: <ClipboardCheck size={13} className="text-teal-600" />,
      isCurrent: true
    });
  } else if (activeTab === 'stock') {
    crumbs.push({
      label: 'Gestão de Estoque',
      icon: <Boxes size={13} className="text-[#005A7D]" />,
      isCurrent: true
    });
  } else if (activeTab === 'pcp') {
    crumbs.push({
      label: 'PCP — Planejamento de Materiais',
      icon: <ClipboardList size={13} className="text-[#005A7D]" />,
      isCurrent: true
    });
  } else if (activeTab === 'projection') {
    crumbs.push({
      label: 'Gestão Visual',
      icon: <Tv size={13} className="text-[#005A7D]" />,
      isCurrent: true
    });
  }

  return (
    <nav
      aria-label="Trilha de Navegação"
      className="w-full flex items-center justify-between py-1 px-1 sm:px-1.5 text-xs select-none no-print overflow-visible mb-2"
    >
      <ol className="flex items-center flex-wrap gap-1.5 sm:gap-2 min-w-0">
        {crumbs.map((crumb, idx) => {
          const isLast = idx === crumbs.length - 1;
          const isHome = crumb.label === 'Início';
          return (
            <li key={idx} className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {idx > 0 && (
                <ChevronRight size={13} className="text-slate-400 shrink-0 select-none" />
              )}
              {isLast || !crumb.onClick ? (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider truncate ${
                    isLast
                      ? 'bg-blue-50 text-blue-800 border border-blue-200/90 shadow-2xs font-extrabold'
                      : 'text-slate-600 font-bold'
                  }`}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {isHome ? <Home size={14} className="text-blue-600 shrink-0" /> : crumb.icon}
                  <span className="truncate">{crumb.label}</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={crumb.onClick}
                  className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer truncate active:scale-95 ${
                    isHome
                      ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/25 border border-blue-500 hover:scale-[1.02]'
                      : 'bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/80 shadow-2xs'
                  }`}
                  title={isHome ? 'Voltar para o Início / Módulos Principais' : `Ir para ${crumb.label}`}
                >
                  {isHome ? <Home size={14} className="text-white shrink-0" /> : crumb.icon}
                  <span className="truncate">{crumb.label}</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex items-center gap-2 text-[10px] font-black text-slate-600 uppercase tracking-widest shrink-0 ml-3 bg-white/90 border border-slate-200/80 px-2.5 sm:px-3 py-1.5 rounded-xl shadow-2xs">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-sm shadow-emerald-500/50"></span>
        <span>Painel Conectado</span>
      </div>
    </nav>
  );
};
