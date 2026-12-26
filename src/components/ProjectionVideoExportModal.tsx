import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Film,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Monitor,
  HardDrive,
  RotateCcw,
  Check,
  Tv,
} from 'lucide-react';
import {
  GeneratedProjectionVideo,
  VideoExportProgress,
  VideoResolutionPreset,
  formatVideoBytes,
  formatVideoDuration,
  triggerVideoDownload,
} from '../utils/exportProjectionVideo';

export interface VideoExportSlideOption {
  slideId: number;
  title: string;
  extraCountLabel?: string;
  estimatedFramesCount: number;
}

export interface VideoExportStartConfig {
  selectedSlideIds: number[];
  secondsPerSlide: number;
  resolution: VideoResolutionPreset;
  showProgressBar: boolean;
}

interface ProjectionVideoExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableSlides: VideoExportSlideOption[];
  defaultSecondsPerSlide: number;
  isExporting: boolean;
  progress: VideoExportProgress | null;
  generatedVideo: GeneratedProjectionVideo | null;
  errorMessage: string | null;
  onStartExport: (config: VideoExportStartConfig) => void;
  onCancelExport: () => void;
  onResetResult: () => void;
}

const DURATION_OPTIONS = [10, 15, 20, 30, 45];

export const ProjectionVideoExportModal: React.FC<ProjectionVideoExportModalProps> = ({
  isOpen,
  onClose,
  availableSlides,
  defaultSecondsPerSlide,
  isExporting,
  progress,
  generatedVideo,
  errorMessage,
  onStartExport,
  onCancelExport,
  onResetResult,
}) => {
  const [selectedIds, setSelectedIds] = useState<number[]>(() =>
    availableSlides.map((s) => s.slideId)
  );
  const [secondsPerSlide, setSecondsPerSlide] = useState<number>(() =>
    DURATION_OPTIONS.includes(defaultSecondsPerSlide) ? defaultSecondsPerSlide : 20
  );
  const [resolution, setResolution] = useState<VideoResolutionPreset>('1080p');
  const [showProgressBar, setShowProgressBar] = useState<boolean>(true);

  useEffect(() => {
    if (isOpen && !isExporting && !generatedVideo) {
      setSelectedIds(availableSlides.map((s) => s.slideId));
    }
  }, [isOpen, availableSlides, isExporting, generatedVideo]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const totalCapturedScreens = useMemo(() => {
    return availableSlides
      .filter((s) => selectedSet.has(s.slideId))
      .reduce((acc, s) => acc + Math.max(1, s.estimatedFramesCount), 0);
  }, [availableSlides, selectedSet]);

  const estimatedTotalDuration = totalCapturedScreens * secondsPerSlide;

  if (!isOpen) return null;

  const toggleSlide = (slideId: number) => {
    setSelectedIds((prev) =>
      prev.includes(slideId) ? prev.filter((id) => id !== slideId) : [...prev, slideId]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === availableSlides.length) {
      setSelectedIds(availableSlides.length > 0 ? [availableSlides[0].slideId] : []);
    } else {
      setSelectedIds(availableSlides.map((s) => s.slideId));
    }
  };

  const handleStart = () => {
    const orderedSelection = availableSlides
      .map((s) => s.slideId)
      .filter((id) => selectedSet.has(id));
    if (orderedSelection.length === 0) return;
    onStartExport({
      selectedSlideIds: orderedSelection,
      secondsPerSlide,
      resolution,
      showProgressBar,
    });
  };

  const phaseStep =
    progress?.phase === 'finalizing'
      ? 3
      : progress?.phase === 'encoding'
      ? 2
      : 1;

  return (
    <div
      data-video-export-ignore="true"
      className={`fixed inset-0 z-[600] flex items-center justify-center p-3 sm:p-5 ${
        isExporting
          ? 'bg-[#00283B]/96 backdrop-blur-md'
          : 'bg-slate-950/70 backdrop-blur-sm'
      }`}
    >
      <div className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border-2 border-[#005A7D]/30 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#003E58] via-[#005A7D] to-[#007399] border-b-[3px] border-[#A8D419] px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#003247] border border-[#A8D419]/70 flex items-center justify-center text-[#C5F028] shrink-0 shadow-inner">
              <Film className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-white uppercase tracking-wide truncate">
                Gerar Vídeo da Gestão Visual (Pen Drive TV)
              </h2>
              <p className="text-[11px] font-semibold text-[#CBE7F2] truncate">
                Exporta as telas atualizadas em vídeo MP4 (H.264) pronto para rodar em loop contínuo na Smart TV
              </p>
            </div>
          </div>

          {!isExporting && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto custom-scrollbar flex-1 space-y-5 bg-[#F6FAFC]">
          {/* ESTADO 1: GERANDO / CODIFICANDO */}
          {isExporting && (
            <div className="py-6 px-3 flex flex-col items-center text-center space-y-5">
              <div className="relative w-20 h-20 rounded-2xl bg-[#003E58] border-2 border-[#A8D419] flex items-center justify-center shadow-lg">
                <Loader2 className="w-10 h-10 text-[#C5F028] animate-spin" />
              </div>

              <div className="space-y-1 max-w-lg">
                <h3 className="text-lg font-black text-[#003E58]">
                  {progress?.message || 'Preparando captura das telas...'}
                </h3>
                {progress?.detail && (
                  <p className="text-xs font-bold text-[#005A7D]">{progress.detail}</p>
                )}
                <p className="text-[11px] text-slate-500 pt-1">
                  Não feche esta aba enquanto o vídeo está sendo montado.
                </p>
              </div>

              {/* Barra de Progresso */}
              <div className="w-full max-w-lg space-y-2">
                <div className="flex items-center justify-between text-xs font-black text-[#005A7D]">
                  <span>Progresso Geral</span>
                  <span className="font-mono tabular-nums">{progress?.percent ?? 0}%</span>
                </div>
                <div className="w-full h-3.5 rounded-full bg-[#D7E8F0] overflow-hidden border border-[#005A7D]/20">
                  <div
                    className="h-full bg-gradient-to-r from-[#005A7D] via-[#0086B3] to-[#A8D419] transition-all duration-300 ease-out"
                    style={{ width: `${Math.max(3, progress?.percent ?? 3)}%` }}
                  />
                </div>
              </div>

              {/* Etapas */}
              <div className="grid grid-cols-3 gap-2 w-full max-w-lg pt-1">
                {[
                  { step: 1, label: 'Capturar Telas' },
                  { step: 2, label: 'Codificar MP4' },
                  { step: 3, label: 'Finalizar Arquivo' },
                ].map((item) => {
                  const isDone = phaseStep > item.step;
                  const isActive = phaseStep === item.step;
                  return (
                    <div
                      key={item.step}
                      className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                        isDone
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : isActive
                          ? 'bg-[#005A7D] border-[#003E58] text-[#C5F028]'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : <span>{item.step}.</span>}
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onCancelExport}
                className="px-4 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
              >
                Cancelar Geração
              </button>
            </div>
          )}

          {/* ESTADO 2: ERRO */}
          {!isExporting && errorMessage && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <p className="text-sm font-black text-rose-800">
                  Não foi possível gerar o vídeo
                </p>
                <p className="text-xs text-rose-700 font-medium">{errorMessage}</p>
              </div>
            </div>
          )}

          {/* ESTADO 3: PRONTO + PLAYER DE PRÉ-VISUALIZAÇÃO */}
          {!isExporting && generatedVideo && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-black text-emerald-900">
                      Vídeo pronto para o Pen Drive!
                    </p>
                    <p className="text-xs font-semibold text-emerald-700 truncate">
                      {generatedVideo.filename}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => triggerVideoDownload(generatedVideo)}
                  className="px-4 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-[#C5F028] text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-sm cursor-pointer transition-all active:scale-95"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Vídeo ({generatedVideo.extension.toUpperCase()})</span>
                </button>
              </div>

              {/* Pré-visualização real do vídeo gerado */}
              <div className="rounded-xl overflow-hidden border-2 border-[#005A7D]/30 bg-slate-950 shadow-md">
                <video
                  key={generatedVideo.url}
                  src={generatedVideo.url}
                  controls
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full aspect-video object-contain bg-black"
                />
              </div>

              {/* Resumo técnico */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-white rounded-xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Formato</span>
                  <span className="text-xs font-black text-[#003E58]">
                    {generatedVideo.extension.toUpperCase()} ({generatedVideo.encoderEngine === 'webcodecs-mp4' ? 'H.264 TV' : 'Compatível'})
                  </span>
                </div>
                <div className="bg-white rounded-xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Resolução</span>
                  <span className="text-xs font-black text-[#003E58] font-mono">
                    {generatedVideo.width}×{generatedVideo.height}
                  </span>
                </div>
                <div className="bg-white rounded-xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Duração do Ciclo</span>
                  <span className="text-xs font-black text-[#003E58]">
                    {formatVideoDuration(generatedVideo.durationSeconds)} ({generatedVideo.slideCount} telas)
                  </span>
                </div>
                <div className="bg-white rounded-xl p-3 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Tamanho</span>
                  <span className="text-xs font-black text-[#003E58] font-mono">
                    {formatVideoBytes(generatedVideo.fileSizeBytes)}
                  </span>
                </div>
              </div>

              {/* Instruções rápidas para a TV LG */}
              <div className="bg-white rounded-xl p-4 border border-[#005A7D]/20 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#005A7D]">
                  <Tv className="w-4 h-4 text-[#007399]" />
                  <span>Como colocar na TV da fábrica (sem proteção de tela)</span>
                </div>
                <ol className="text-xs text-slate-700 space-y-1.5 list-decimal list-inside font-medium">
                  <li>
                    Copie o arquivo <strong className="text-[#003E58]">{generatedVideo.filename}</strong> para o seu Pen Drive.
                  </li>
                  <li>
                    Conecte o Pen Drive na entrada USB da TV e abra pelo reprodutor nativo (<strong>Foto e Vídeo / Mídia</strong>).
                  </li>
                  <li>
                    Dê <strong>Play</strong> e ative o modo <strong>Repetir (Loop)</strong> no controle da TV — o vídeo rodará continuamente sem ativar o descanso de tela.
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* ESTADO 4: CONFIGURAÇÃO ANTES DE GERAR */}
          {!isExporting && !generatedVideo && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Tempo por slide */}
                <div className="bg-white rounded-xl p-4 border border-[#005A7D]/15 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#005A7D]">
                    <Clock className="w-4 h-4 text-[#007399]" />
                    <span>Tempo em cada tela</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {DURATION_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setSecondsPerSlide(sec)}
                        className={`py-2 rounded-lg text-xs font-black font-mono transition-all cursor-pointer border ${
                          secondsPerSlide === sec
                            ? 'bg-[#005A7D] text-[#C5F028] border-[#003E58] shadow-xs'
                            : 'bg-[#F6FAFC] text-slate-700 border-slate-200 hover:bg-[#E7F3F8]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Duração total do loop:{' '}
                    <strong className="text-[#003E58]">
                      {formatVideoDuration(estimatedTotalDuration)}
                    </strong>{' '}
                    ({totalCapturedScreens} {totalCapturedScreens === 1 ? 'tela' : 'telas'})
                  </p>
                </div>

                {/* Resolução */}
                <div className="bg-white rounded-xl p-4 border border-[#005A7D]/15 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#005A7D]">
                    <Monitor className="w-4 h-4 text-[#007399]" />
                    <span>Qualidade do Vídeo</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setResolution('1080p')}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        resolution === '1080p'
                          ? 'bg-[#005A7D] text-white border-[#003E58] shadow-xs'
                          : 'bg-[#F6FAFC] text-slate-700 border-slate-200 hover:bg-[#E7F3F8]'
                      }`}
                    >
                      <div className="text-xs font-black flex items-center justify-between">
                        <span>Full HD</span>
                        {resolution === '1080p' && (
                          <span className="text-[10px] text-[#C5F028]">1080p</span>
                        )}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          resolution === '1080p' ? 'text-[#CBE7F2]' : 'text-slate-500'
                        }`}
                      >
                        1920×1080 · Ideal para TVs
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResolution('720p')}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        resolution === '720p'
                          ? 'bg-[#005A7D] text-white border-[#003E58] shadow-xs'
                          : 'bg-[#F6FAFC] text-slate-700 border-slate-200 hover:bg-[#E7F3F8]'
                      }`}
                    >
                      <div className="text-xs font-black flex items-center justify-between">
                        <span>HD Rápido</span>
                        {resolution === '720p' && (
                          <span className="text-[10px] text-[#C5F028]">720p</span>
                        )}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          resolution === '720p' ? 'text-[#CBE7F2]' : 'text-slate-500'
                        }`}
                      >
                        1280×720 · Arquivo menor
                      </div>
                    </button>
                  </div>

                  <label className="flex items-center gap-2 pt-0.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showProgressBar}
                      onChange={(e) => setShowProgressBar(e.target.checked)}
                      className="rounded border-slate-300 text-[#005A7D] focus:ring-[#005A7D]"
                    />
                    <span className="text-[11px] font-semibold text-slate-600">
                      Exibir barra discreta de tempo no topo do vídeo
                    </span>
                  </label>
                </div>
              </div>

              {/* Seleção de Telas */}
              <div className="bg-white rounded-xl p-4 border border-[#005A7D]/15 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#005A7D]">
                    <HardDrive className="w-4 h-4 text-[#007399]" />
                    <span>Telas incluídas no vídeo ({selectedIds.length}/{availableSlides.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-[11px] font-black text-[#007399] hover:text-[#003E58] uppercase tracking-wider cursor-pointer"
                  >
                    {selectedIds.length === availableSlides.length ? 'Deixar só a 1ª' : 'Selecionar todas'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                  {availableSlides.map((slide, idx) => {
                    const checked = selectedSet.has(slide.slideId);
                    return (
                      <button
                        key={slide.slideId}
                        type="button"
                        onClick={() => toggleSlide(slide.slideId)}
                        className={`px-3 py-2 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#EBF5FA] border-[#005A7D]/45 text-[#003E58]'
                            : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-[#005A7D] border-[#005A7D] text-[#C5F028]'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold truncate">
                            <span className="font-mono text-[#007399] mr-1">{idx + 1}.</span>
                            {slide.title}
                          </div>
                          {slide.extraCountLabel && (
                            <div className="text-[10px] font-semibold text-slate-500 truncate">
                              {slide.extraCountLabel}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        {!isExporting && (
          <div className="bg-white border-t border-[#005A7D]/15 px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
            {generatedVideo ? (
              <>
                <button
                  type="button"
                  onClick={onResetResult}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Gerar Novamente</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerVideoDownload(generatedVideo)}
                    className="px-4 py-2 rounded-xl bg-[#005A7D] hover:bg-[#004460] text-[#C5F028] text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar MP4</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-[11px] font-semibold text-slate-500 hidden sm:block">
                  Geração rápida local (sem internet pesada) · Compatível com TVs LG / Samsung
                </p>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={handleStart}
                    className={`px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-sm transition-all ${
                      selectedIds.length === 0
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-gradient-to-r from-[#005A7D] to-[#007399] hover:from-[#004460] hover:to-[#005A7D] text-[#C5F028] cursor-pointer active:scale-95'
                    }`}
                  >
                    <Film className="w-4 h-4" />
                    <span>Gerar Vídeo MP4 para TV</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
