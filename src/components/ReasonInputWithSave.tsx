import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Sparkles, ChevronDown, Check, X, Trash2, Plus, Wand2, Loader2, RotateCcw, AlertCircle } from 'lucide-react';
import {
  fetchReasonsByCategoryFromSupabase,
  saveReasonToSupabase,
  deleteReasonFromSupabase
} from '../lib/supabase';
import { improveJustificationLocally } from '../utils/localTextPolisher';

export interface AiImprovedOption {
  style: string;
  text: string;
}

export interface ReasonInputWithSaveProps {
  value: string;
  onChange: (value: string) => void;
  category: string;
  label?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  loggedUserName?: string;
  multiline?: boolean;
  rows?: number;
  hideLabel?: boolean;
  required?: boolean;
  enableAiImprove?: boolean;
  aiContext?: string;
}

const DEFAULT_PRESETS_BY_CATEGORY: Record<string, string[]> = {
  overtime: [
    'Atendimento emergencial de produção',
    'Manutenção corretiva de linha de extrusão',
    'Finalização de ordem de produção prioritária',
    'Cobertura de falta não programada de operador',
    'Setup e troca de matriz de alta complexidade',
    'Carregamento emergencial de expedição',
    'Auditoria de inventário e qualidade'
  ],
  extrusao_ecob: [
    'Troca de bobina / Refile de borda',
    'Acerto de espessura de filme',
    'Setup de matriz e anel de ar',
    'Quebra de balão durante passagem',
    'Oscilação de temperatura do cabeçote'
  ],
  extrusao_ecobp: [
    'Troca de bobina em fluxo contínuo',
    'Acerto de espessura durante produção',
    'Refile lateral fora da tolerância',
    'Variação de dosagem de resina'
  ],
  extrusao_ecobm: [
    'Setup mecânico e alinhamento',
    'Troca de rosca ou matriz Cast',
    'Aparamento em teste de manutenção',
    'Limpeza técnica pós-intervenção'
  ],
  extrusao_ecoa: [
    'Refugo limpo para reutilização na matriz',
    'Apara nobre de inicialização',
    'Envio para reprocessamento na sede Curitiba'
  ],
  extrusao_borra: [
    'Purga de limpeza de canhão',
    'Descontaminação por troca de polímero',
    'Troca de telas e filtros de cabeçote',
    'Inicialização térmica de extrusora'
  ],
  paradas_manutencao: [
    'Manutenção corretiva mecânica no enrolador',
    'Falha elétrica no inversor do canhão',
    'Troca de facas e lâminas de refile',
    'Vazamento hidráulico no cast',
    'Reparo no anel de resfriamento'
  ],
  paradas_processo: [
    'Acerto de espessura e largura de filme',
    'Limpeza de matriz e lábio de sopro',
    'Troca de rolo e tubetes',
    'Transição de formulação de resina',
    'Aquecimento e estabilização térmica'
  ],
  paradas_outros: [
    'Falta de matéria-prima ou aditivo',
    'Oscilação ou queda de energia da concessionária',
    'Treinamento e DDS operacional de equipe',
    'Pausa regulamentar de refeição / transição de turno'
  ],
  paradas_extrusao: [
    'Manutenção preventiva programada',
    'Troca de formato e lâminas',
    'Ajuste técnico de estiramento',
    'Falha elétrica ou de automação'
  ],
  paradas_fita: [
    'Troca de lâminas da cortadeira',
    'Abastecimento de tubetes e bobinas mãe',
    'Acerto de tensão do rebobinador',
    'Manutenção corretiva da esteira',
    'Limpeza periódica de navalhas'
  ]
};

// Função auxiliar reutilizável em qualquer componente para salvar motivos na relação (100% Supabase)
export const saveReasonToLibrary = async (category: string, reasonText: string, _userName = 'Sistema') => {
  const trimmed = reasonText.trim();
  if (!trimmed || !category) return;
  try {
    const cachedStr = localStorage.getItem(`reasons_cache_${category}`);
    const cached: Array<{ id?: string; reason: string }> = cachedStr ? JSON.parse(cachedStr) : [];
    if (!cached.some(c => c.reason.toLowerCase() === trimmed.toLowerCase())) {
      const next = [{ reason: trimmed }, ...cached];
      localStorage.setItem(`reasons_cache_${category}`, JSON.stringify(next));
    }
    await saveReasonToSupabase(category, trimmed);
  } catch (err) {
    console.warn(`Erro ao salvar motivo (${category}) no Supabase:`, err);
  }
};

export const ReasonInputWithSave: React.FC<ReasonInputWithSaveProps> = ({
  value,
  onChange,
  category,
  label,
  placeholder = 'Digite a justificativa / motivo...',
  className = '',
  inputClassName = '',
  loggedUserName = 'Sistema',
  multiline = false,
  rows = 2,
  hideLabel = false,
  required = false,
  enableAiImprove = true,
  aiContext
}) => {
  const [savedReasons, setSavedReasons] = useState<Array<{ id?: string; reason: string }>>(() => {
    try {
      const cached = localStorage.getItem(`reasons_cache_${category}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      // ignore
    }
    const defaults = DEFAULT_PRESETS_BY_CATEGORY[category] || [];
    return defaults.map((r) => ({ reason: r }));
  });

  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Estados do Melhorador de Texto com IA
  const [isImprovingAI, setIsImprovingAI] = useState(false);
  const [aiOptions, setAiOptions] = useState<AiImprovedOption[]>([]);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [originalTextBeforeAI, setOriginalTextBeforeAI] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<'gemini' | 'local' | null>(null);
  const [aiFallbackReason, setAiFallbackReason] = useState<string | null>(null);
  const [localVariationSeed, setLocalVariationSeed] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);

  // Escuta em tempo real no Supabase para a categoria
  useEffect(() => {
    if (!category) return;
    let mounted = true;

    const loadReasons = async () => {
      try {
        const list = await fetchReasonsByCategoryFromSupabase(category);
        if (!mounted) return;

        // Se o banco ainda tiver registros para essa categoria, sincroniza e deduplica
        if (list.length > 0) {
          const uniqueMap = new Map<string, { id?: string; reason: string }>();
          list.forEach((item) => {
            const key = item.reason.toLowerCase();
            if (!uniqueMap.has(key)) {
              uniqueMap.set(key, { id: item.id, reason: item.reason });
            }
          });
          const uniqueList = Array.from(uniqueMap.values());
          setSavedReasons(uniqueList);
          try {
            localStorage.setItem(`reasons_cache_${category}`, JSON.stringify(uniqueList));
          } catch {}
        }
      } catch (err) {
        console.warn(`Erro ao sincronizar reasons_library (${category}) no Supabase:`, err);
      }
    };

    loadReasons();

    return () => {
      mounted = false;
    };
  }, [category]);

  // Fechar dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const trimmedValue = (value || '').trim();

  // Verifica se o texto digitado já existe exatamente na lista
  const isReasonNew = useMemo(() => {
    if (!trimmedValue) return false;
    const lower = trimmedValue.toLowerCase();
    return !savedReasons.some((item) => item.reason.toLowerCase() === lower);
  }, [trimmedValue, savedReasons]);

  // Filtra as sugestões conforme o que está digitado
  const filteredSuggestions = useMemo(() => {
    if (!trimmedValue) return savedReasons;
    const lower = trimmedValue.toLowerCase();
    return savedReasons.filter((item) => item.reason.toLowerCase().includes(lower));
  }, [savedReasons, trimmedValue]);

  // Função para salvar nova justificativa na relação
  const handleSaveToDatabase = async () => {
    if (!trimmedValue || isSaving) return;
    setIsSaving(true);
    try {
      const savedId = await saveReasonToSupabase(category, trimmedValue);
      const newItem = { id: savedId || undefined, reason: trimmedValue };
      setSavedReasons((prev) => {
        const next = [newItem, ...prev.filter((i) => i.reason.toLowerCase() !== trimmedValue.toLowerCase())];
        try {
          localStorage.setItem(`reasons_cache_${category}`, JSON.stringify(next));
        } catch {}
        return next;
      });

      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);
    } catch (err) {
      console.error('Erro ao salvar motivo na biblioteca (Supabase):', err);
    } finally {
      setIsSaving(false);
    }
  };

  // Excluir motivo salvo da relação
  const handleDeleteSavedReason = async (e: React.MouseEvent, item: { id?: string; reason: string }) => {
    e.stopPropagation();
    try {
      setSavedReasons((prev) => {
        const next = prev.filter((i) => i.reason.toLowerCase() !== item.reason.toLowerCase());
        try {
          localStorage.setItem(`reasons_cache_${category}`, JSON.stringify(next));
        } catch {}
        return next;
      });

      if (item.id) {
        await deleteReasonFromSupabase(item.id);
      }
    } catch (err) {
      console.warn('Erro ao deletar motivo (Supabase):', err);
    }
  };

  // Melhorar justificativa com IA (gera pelo menos 3 opções e aplica a principal na caixa)
  const handleImproveWithAI = async (useOriginalSource = false) => {
    const isUsingAnAiOption = aiOptions.some(o => o.text.trim() === trimmedValue);
    const sourceText = useOriginalSource && originalTextBeforeAI
      ? originalTextBeforeAI
      : (isUsingAnAiOption && originalTextBeforeAI ? originalTextBeforeAI : trimmedValue);

    if (!sourceText || sourceText.length < 3 || isImprovingAI) return;

    if (!isUsingAnAiOption) {
      setOriginalTextBeforeAI(trimmedValue);
    }

    setIsImprovingAI(true);
    setAiError(null);
    setIsOpen(false);

    try {
      const response = await fetch('/api/improve-justification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText,
          category,
          context: aiContext || label || ''
        })
      });

      const rawBody = await response.text();
      let data: any = null;
      let isJson = false;
      if (rawBody) {
        try {
          data = JSON.parse(rawBody);
          isJson = true;
        } catch {
          isJson = false;
        }
      }

      if (!response.ok) {
        if (response.status === 405) {
          throw new Error(
            'Não foi possível melhorar o texto com IA (HTTP 405 — método POST indisponível neste servidor). Verifique se o backend Node ou Cloudflare Pages Functions (/api/improve-justification) está ativo.'
          );
        }
        throw new Error(
          (isJson && typeof data?.error === 'string' && data.error) ||
          `Não foi possível melhorar o texto com IA no momento (HTTP ${response.status}).`
        );
      }

      if (!isJson || !data) {
        throw new Error('O servidor retornou uma resposta inesperada. Recarregue a página e tente novamente.');
      }

      if (typeof data.error === 'string' && data.error) {
        throw new Error(data.error);
      }

      const rawOptions = Array.isArray(data.options) ? data.options : [];
      const options: AiImprovedOption[] = rawOptions
        .map((opt: any, idx: number): AiImprovedOption | null => {
          if (typeof opt === 'string' && opt.trim().length > 0) {
            return { style: `Opção ${idx + 1}`, text: opt.trim() };
          }
          if (opt && typeof opt.text === 'string' && opt.text.trim().length > 0) {
            return {
              style: typeof opt.style === 'string' && opt.style.trim() ? opt.style.trim() : `Opção ${idx + 1}`,
              text: opt.text.trim()
            };
          }
          return null;
        })
        .filter((opt: AiImprovedOption | null): opt is AiImprovedOption => Boolean(opt));

      if (options.length === 0) {
        throw new Error('A IA não retornou opções válidas. Tente novamente.');
      }

      setAiOptions(options);
      setAiSource('gemini');
      setAiFallbackReason(null);
      setShowAiPanel(true);
      onChange(options[0].text);
    } catch (err: any) {
      const reason = typeof err?.message === 'string' && err.message.trim()
        ? err.message.trim()
        : 'Serviço de IA Gemini indisponível neste servidor.';
      console.warn('Serviço Gemini indisponível, utilizando corretor integrado do sistema:', reason);
      const nextSeed = useOriginalSource ? localVariationSeed + 1 : 0;
      const localOptions = improveJustificationLocally(
        sourceText,
        category,
        aiContext || label || '',
        nextSeed
      );
      setLocalVariationSeed(nextSeed);
      setAiOptions(localOptions);
      setAiSource('local');
      setAiFallbackReason(reason);
      setAiError(null);
      setShowAiPanel(true);
      if (localOptions.length > 0) {
        onChange(localOptions[0].text);
      }
    } finally {
      setIsImprovingAI(false);
    }
  };

  const handleRestoreOriginal = () => {
    if (originalTextBeforeAI !== null) {
      onChange(originalTextBeforeAI);
      setShowAiPanel(false);
    }
  };

  const shouldUseTextarea = multiline || showAiPanel || (value && (value.length > 72 || value.includes('\n')));
  const computedRows = multiline
    ? Math.max(rows, value && value.length > 150 ? 4 : rows)
    : (value && value.length > 160 ? 4 : 3);

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      {!hideLabel && label && (
        <div className="flex items-center justify-between">
          <label className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
            <span>{label}</span>
            {required && <span className="text-red-500">*</span>}
          </label>
          {savedReasons.length > 0 && (
            <span className="text-[10px] font-bold text-slate-400">
              {savedReasons.length} {savedReasons.length === 1 ? 'salvo' : 'salvos'} na relação
            </span>
          )}
        </div>
      )}

      {/* Caixa do Input com botões integrados */}
      <div className={`relative flex ${shouldUseTextarea ? 'items-start' : 'items-center'}`}>
        {shouldUseTextarea ? (
          <textarea
            rows={computedRows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setIsOpen(true)}
            placeholder={placeholder}
            className={`w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 pr-16 transition-all resize-y leading-relaxed ${inputClassName}`}
          />
        ) : (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setIsOpen(true)}
            placeholder={placeholder}
            className={`w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 pr-16 transition-all ${inputClassName}`}
          />
        )}

        <div className={`absolute right-2 flex items-center gap-1 ${shouldUseTextarea ? 'top-2' : ''}`}>
          {trimmedValue.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsOpen(false);
                setAiOptions([]);
                setShowAiPanel(false);
                setOriginalTextBeforeAI(null);
                setAiError(null);
                setAiSource(null);
                setAiFallbackReason(null);
                setLocalVariationSeed(0);
              }}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-200/60 transition-colors cursor-pointer"
              title="Limpar texto"
            >
              <X size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
              isOpen
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-200 shadow-2xs'
            }`}
            title="Ver relação de justificativas salvas"
          >
            <ChevronDown
              size={14}
              className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Barra do Assistente de IA: Melhorar texto com IA (gera 3 opções) */}
      {enableAiImprove && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleImproveWithAI(false)}
              disabled={isImprovingAI || trimmedValue.length < 3}
              title={trimmedValue.length < 3 ? 'Digite primeiro o motivo para melhorar o texto com IA' : 'Gerar 3 versões melhoradas com IA e aplicar na caixa'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide border transition-all ${
                isImprovingAI
                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300 cursor-wait'
                  : trimmedValue.length >= 3
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white border-indigo-700 shadow-xs active:scale-95 cursor-pointer'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
              }`}
            >
              {isImprovingAI ? (
                <>
                  <Loader2 size={12} className="animate-spin" />
                  <span>Melhorando com IA...</span>
                </>
              ) : (
                <>
                  <Wand2 size={12} />
                  <span>Melhorar texto com IA</span>
                </>
              )}
            </button>

            {aiOptions.length > 0 && !showAiPanel && (
              <button
                type="button"
                onClick={() => setShowAiPanel(true)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors cursor-pointer"
              >
                <Sparkles size={11} />
                <span>Ver {aiOptions.length} opções da IA</span>
              </button>
            )}
          </div>

          {originalTextBeforeAI !== null && originalTextBeforeAI !== trimmedValue && (
            <button
              type="button"
              onClick={handleRestoreOriginal}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
              title="Voltar para o texto original digitado"
            >
              <RotateCcw size={10} />
              <span>Texto original</span>
            </button>
          )}
        </div>
      )}

      {/* Erro de IA */}
      {aiError && (
        <div className="p-2 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-2 text-[11px] text-rose-800 animate-in fade-in duration-150">
          <div className="flex items-start gap-1.5">
            <AlertCircle size={13} className="text-rose-600 shrink-0 mt-0.5" />
            <span className="font-semibold leading-snug">{aiError}</span>
          </div>
          <button
            type="button"
            onClick={() => setAiError(null)}
            className="text-rose-400 hover:text-rose-700 p-0.5 cursor-pointer"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Painel com as 3 opções melhoradas geradas pela IA */}
      {showAiPanel && aiOptions.length > 0 && (
        <div className="p-2.5 bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/80 border border-indigo-200 rounded-2xl space-y-2 shadow-sm animate-in fade-in duration-150">
          <div className="flex items-center justify-between gap-2 border-b border-indigo-100 pb-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-indigo-950 font-black text-[10px] uppercase tracking-wider">
              <Sparkles size={13} className="text-indigo-600 shrink-0" />
              <span>
                {aiSource === 'local'
                  ? `Corretor ortográfico alternativo (${aiOptions.length}) — clique para usar`
                  : `Opções geradas pela IA Gemini (${aiOptions.length}) — clique para usar`}
              </span>
              {aiSource === 'gemini' && (
                <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase tracking-wide">
                  IA Gemini
                </span>
              )}
              {aiSource === 'local' && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9px] font-black uppercase tracking-wide">
                  Alternativa Local
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleImproveWithAI(true)}
                disabled={isImprovingAI}
                className="px-2 py-0.5 rounded-md text-[9px] font-black uppercase bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors cursor-pointer disabled:opacity-50"
                title={aiSource === 'local' ? 'Tentar novamente com a IA Gemini' : 'Gerar novas variações a partir do texto original'}
              >
                {aiSource === 'local' ? 'Tentar IA novamente' : 'Gerar novas'}
              </button>
              <button
                type="button"
                onClick={() => setShowAiPanel(false)}
                className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                title="Ocultar painel de opções"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {aiSource === 'local' && aiFallbackReason && (
            <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[10px] text-amber-900 flex items-start gap-1.5 leading-snug">
              <AlertCircle size={12} className="text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>IA Gemini indisponível neste servidor:</strong> {aiFallbackReason} Enquanto isso, o corretor ortográfico local gerou as opções abaixo.
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            {aiOptions.map((opt, idx) => {
              const isSelected = trimmedValue === opt.text.trim();
              return (
                <button
                  key={`${idx}-${opt.style}`}
                  type="button"
                  onClick={() => onChange(opt.text)}
                  className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer space-y-1 ${
                    isSelected
                      ? 'bg-indigo-600/10 border-indigo-500 ring-1 ring-indigo-500/30 shadow-2xs'
                      : 'bg-white hover:bg-indigo-50/60 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}>
                      Opção {idx + 1} • {opt.style}
                    </span>
                    <span className={`text-[9px] font-black flex items-center gap-0.5 ${
                      isSelected ? 'text-indigo-700' : 'text-slate-400'
                    }`}>
                      {isSelected ? (
                        <>
                          <Check size={11} />
                          <span>Em uso na caixa</span>
                        </>
                      ) : (
                        <span>Usar esta opção</span>
                      )}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {opt.text}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Banner de "Salvar na Relação" quando o usuário digitou uma justificativa nova */}
      {isReasonNew && trimmedValue.length > 0 && (
        <div className="p-2.5 bg-amber-50/90 border border-amber-200/80 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-900 animate-in fade-in duration-150">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles size={14} className="text-amber-600 shrink-0" />
            <span className="truncate text-[11px]">
              <strong>Nova justificativa:</strong> Deseja gravar na relação para as próximas vezes?
            </span>
          </div>
          <button
            type="button"
            onClick={handleSaveToDatabase}
            disabled={isSaving || justSaved}
            className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0 transition-all cursor-pointer shadow-xs flex items-center gap-1 ${
              justSaved
                ? 'bg-emerald-600 text-white'
                : 'bg-amber-600 hover:bg-amber-700 active:scale-95 text-white'
            }`}
          >
            {justSaved ? (
              <>
                <Check size={12} />
                <span>Salvo na Relação!</span>
              </>
            ) : (
              <>
                <Plus size={12} />
                <span>Salvar na Relação</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Dropdown com a lista de justificativas salvas */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-56 overflow-y-auto z-30 py-1 divide-y divide-slate-100 custom-scrollbar">
          {/* Opção rápida de usar novo texto digitado */}
          {isReasonNew && trimmedValue.length > 0 && (
            <div className="p-2.5 bg-amber-50/80 hover:bg-amber-100/70 flex items-center justify-between gap-2 transition-colors border-b border-amber-100">
              <div className="min-w-0 flex items-center gap-2">
                <Sparkles size={14} className="text-amber-600 shrink-0" />
                <div className="truncate">
                  <div className="text-xs font-bold text-amber-900 truncate">
                    Usar: "{trimmedValue}"
                  </div>
                  <div className="text-[10px] text-amber-700">Opção ainda não salva na relação</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSaveToDatabase}
                disabled={isSaving || justSaved}
                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 transition-all cursor-pointer"
              >
                {justSaved ? '✓ Salvo' : 'Salvar'}
              </button>
            </div>
          )}

          {/* Lista de motivos cadastrados */}
          {filteredSuggestions.length > 0 ? (
            filteredSuggestions.map((item) => {
              const isSelected = item.reason.toLowerCase() === trimmedValue.toLowerCase();
              return (
                <div
                  key={item.id || item.reason}
                  onClick={() => {
                    onChange(item.reason);
                    setIsOpen(false);
                  }}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50 text-blue-900 font-bold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isSelected ? 'bg-blue-600' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="truncate leading-snug font-medium">{item.reason}</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                      Salvo
                    </span>
                    {isSelected && <Check size={14} className="text-blue-600" />}
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSavedReason(e, item)}
                      className="p-1 text-slate-300 hover:text-red-600 rounded hover:bg-red-50 transition-colors"
                      title="Excluir este motivo da relação"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="px-4 py-3 text-center text-xs text-slate-400">
              {trimmedValue ? (
                <span>Nenhuma justificativa salva coincide com a busca. Digite e clique em "Salvar na Relação".</span>
              ) : (
                <span>Nenhuma justificativa salva nesta categoria ainda. Digite acima para cadastrar.</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ReasonInputWithSave;
