import React, { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, XCircle } from 'lucide-react';

export function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  retries = 3
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await importer();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          const delayMs = 450 * (attempt + 1) + Math.floor(Math.random() * 250);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
    throw lastError;
  });
}

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  fallback?: ReactNode;
  inline?: boolean;
  onReset?: () => void;
  onClose?: () => void;
  silentAutoRecoverMs?: number;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  public props!: Props;
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };
  public setState!: (state: Partial<State> | ((prevState: State) => Partial<State>)) => void;

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  private autoRecoverTimer: ReturnType<typeof setTimeout> | null = null;

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, errorInfo);
    this.setState({ errorInfo });
    if (this.props.silentAutoRecoverMs && this.props.silentAutoRecoverMs > 0) {
      if (this.autoRecoverTimer) clearTimeout(this.autoRecoverTimer);
      this.autoRecoverTimer = setTimeout(() => {
        this.autoRecoverTimer = null;
        this.handleReset();
      }, this.props.silentAutoRecoverMs);
    }
  }

  componentWillUnmount() {
    if (this.autoRecoverTimer) {
      clearTimeout(this.autoRecoverTimer);
      this.autoRecoverTimer = null;
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleHardReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.update().catch(() => {})));
      }
    } catch {}
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback !== undefined) {
        return this.props.fallback;
      }

      if (this.props.inline) {
        return (
          <div className="bg-white rounded-2xl p-6 max-w-xl mx-auto my-4 shadow-sm border border-amber-200 text-center space-y-3">
            <div className="w-11 h-11 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center mx-auto">
              <AlertTriangle size={22} />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                {this.props.fallbackTitle || 'Módulo temporariamente indisponível'}
              </h3>
              <p className="text-xs text-slate-600 font-medium">
                Não foi possível carregar esta seção no momento. Você pode tentar novamente ou usar os menus superiores normalmente.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw size={14} />
                <span>Tentar Novamente</span>
              </button>
              <button
                type="button"
                onClick={this.handleHardReload}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
              >
                <RefreshCw size={14} />
                <span>Atualizar Página</span>
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-red-200 text-center space-y-4">
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <AlertTriangle size={28} />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-slate-800 uppercase tracking-tight">
                {this.props.fallbackTitle || 'Ocorreu um erro inesperado'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">
                Detectamos uma inconsistência temporária nos dados desta visualização. Os dados do sistema continuam protegidos e seguros.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 bg-red-50/80 border border-red-200 rounded-xl text-left text-[11px] text-red-800 font-mono break-words max-h-32 overflow-y-auto">
                <span className="font-bold">Detalhe técnico:</span> {this.state.error.message || String(this.state.error)}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {this.props.onClose && (
                <button
                  type="button"
                  onClick={this.props.onClose}
                  className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <XCircle size={15} />
                  <span>Fechar</span>
                </button>
              )}
              <button
                type="button"
                onClick={this.handleReset}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-blue-500/20 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RefreshCw size={15} />
                <span>Tentar Novamente</span>
              </button>
              <button
                type="button"
                onClick={this.handleHardReload}
                className="w-full px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RefreshCw size={13} />
                <span>Atualizar App e Limpar Cache</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
