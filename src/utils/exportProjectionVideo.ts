import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { toPng } from 'html-to-image';
import html2canvas from 'html2canvas';

export type VideoResolutionPreset = '1080p' | '720p';

export interface CapturedVideoSlide {
  id: string;
  title: string;
  subtitle?: string;
  canvas: HTMLCanvasElement;
}

export interface VideoExportProgress {
  phase: 'capturing' | 'encoding' | 'finalizing';
  percent: number;
  message: string;
  detail?: string;
}

export interface GeneratedProjectionVideo {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  extension: 'mp4' | 'webm';
  encoderEngine: 'webcodecs-mp4' | 'mediarecorder-mp4' | 'mediarecorder-webm';
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
  slideCount: number;
  fileSizeBytes: number;
}

const RESOLUTION_DIMENSIONS: Record<VideoResolutionPreset, { width: number; height: number; bitrate: number }> = {
  '1080p': { width: 1920, height: 1080, bitrate: 4_800_000 },
  '720p': { width: 1280, height: 720, bitrate: 2_800_000 },
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Carrega uma DataURL como HTMLImageElement decodificada.
 */
function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

/**
 * Desenha uma imagem ou canvas de origem mantendo proporção perfeita dentro do quadro 16:9
 * com fundo institucional suave (#EBF3F7) e suavização de alta qualidade.
 */
function drawFittedToTargetCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = targetWidth;
  out.height = targetHeight;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.fillStyle = '#EBF3F7';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const srcW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

  if (srcW > 0 && srcH > 0) {
    const scale = Math.min(targetWidth / srcW, targetHeight / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const offsetX = Math.round((targetWidth - drawW) / 2);
    const offsetY = Math.round((targetHeight - drawH) / 2);
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  }

  return out;
}

/**
 * Captura o elemento DOM do slide atual da Gestão Visual em um canvas 16:9 nítido.
 * Motor primário: html-to-image (fidelidade nativa do navegador, SVG/Recharts perfeitos).
 * Motor secundário: html2canvas (fallback resiliente caso haja bloqueio CORS).
 */
export async function captureProjectionSlideElement(
  element: HTMLElement,
  resolution: VideoResolutionPreset
): Promise<HTMLCanvasElement> {
  const { width: targetWidth, height: targetHeight } = RESOLUTION_DIMENSIONS[resolution];
  const rect = element.getBoundingClientRect();
  const captureW = Math.max(1280, Math.round(rect.width || element.offsetWidth || 1600));
  const captureH = Math.max(720, Math.round(rect.height || element.offsetHeight || 900));
  const pixelRatio = Math.min(2, Math.max(1, targetWidth / captureW));

  // Garante fontes e imagens decodificadas
  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  } catch {}

  const imgs = Array.from(element.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
            setTimeout(res, 1200);
          })
    )
  );

  // 1. Motor primário: html-to-image
  try {
    const pngDataUrl = await toPng(element, {
      width: captureW,
      height: captureH,
      canvasWidth: targetWidth,
      canvasHeight: targetHeight,
      pixelRatio,
      backgroundColor: '#EBF3F7',
      skipFonts: true,
      cacheBust: false,
      filter: (node) => {
        if (node instanceof HTMLElement) {
          const tag = node.tagName.toUpperCase();
          if (tag === 'VIDEO' || tag === 'AUDIO') return false;
          if (node.dataset && node.dataset.videoExportIgnore === 'true') return false;
        }
        return true;
      },
    });

    if (pngDataUrl && pngDataUrl.length > 8000) {
      const img = await loadImageFromDataUrl(pngDataUrl);
      return drawFittedToTargetCanvas(img, targetWidth, targetHeight);
    }
  } catch (err) {
    console.warn('[VideoExport] html-to-image falhou, ativando fallback html2canvas:', err);
  }

  // 2. Fallback seguro: html2canvas
  const fallbackCanvas = await html2canvas(element, {
    scale: pixelRatio,
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#EBF3F7',
    width: captureW,
    height: captureH,
    windowWidth: captureW,
    windowHeight: captureH,
    scrollX: 0,
    scrollY: 0,
    logging: false,
    ignoreElements: (el) => {
      const tag = el.tagName?.toUpperCase();
      if (tag === 'VIDEO' || tag === 'AUDIO') return true;
      if (el instanceof HTMLElement && el.dataset?.videoExportIgnore === 'true') return true;
      return false;
    },
  });

  return drawFittedToTargetCanvas(fallbackCanvas, targetWidth, targetHeight);
}

/**
 * Desenha uma barra discreta de progresso de rotação no topo do quadro
 * (estilo Gestão Visual: Azul Manu -> Verde-Lima) para dar sensação viva de reprodução na TV.
 */
function drawSlideProgressBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  progress01: number
) {
  const barHeight = Math.max(4, Math.round(width / 320));
  const clamped = Math.max(0, Math.min(1, progress01));

  // Fundo sutil
  ctx.fillStyle = 'rgba(0, 62, 88, 0.22)';
  ctx.fillRect(0, 0, width, barHeight);

  // Preenchimento degradê institucional
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#005A7D');
  grad.addColorStop(0.55, '#0086B3');
  grad.addColorStop(1, '#C5F028');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, Math.round(width * clamped), barHeight);
}

/**
 * Seleciona o melhor perfil H.264 compatível com WebCodecs + TVs LG webOS / Samsung Tizen.
 */
async function findSupportedH264Config(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  // Perfis AVC1 (H.264) ordenados por maior compatibilidade com decodificadores de Smart TVs LG/Samsung
  const candidateCodecs =
    width >= 1920
      ? ['avc1.4d002a', 'avc1.420028', 'avc1.640028', 'avc1.4d0028', 'avc1.64002a']
      : ['avc1.4d001f', 'avc1.42001f', 'avc1.42E01E', 'avc1.64001f', 'avc1.4d002a'];

  const accelerations: HardwareAcceleration[] = ['prefer-hardware', 'no-preference', 'prefer-software'];

  for (const hardwareAcceleration of accelerations) {
    for (const codec of candidateCodecs) {
      const config: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        latencyMode: 'quality',
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) {
          return support.config || config;
        }
      } catch {
        // tenta próximo codec
      }
    }
  }

  return null;
}

/**
 * Cria um VideoFrame reaproveitando a memória GPU de um frame base (zero-copy)
 * quando suportado, ou gerando diretamente do canvas.
 */
function createTimestampedVideoFrame(
  baseFrame: VideoFrame | null,
  canvas: HTMLCanvasElement,
  timestampUs: number,
  durationUs: number
): VideoFrame {
  if (baseFrame) {
    try {
      return new VideoFrame(baseFrame, { timestamp: timestampUs, duration: durationUs });
    } catch {
      // fallback abaixo
    }
  }
  return new VideoFrame(canvas, { timestamp: timestampUs, duration: durationUs });
}

/**
 * Codifica os slides capturados em um arquivo MP4 (H.264) compatível com Pen Drive em Smart TVs
 * usando WebCodecs + mp4-muxer (rápido, fora de tempo real, fast-start para loop imediato).
 */
async function encodeSlidesWithWebCodecsMp4(
  slides: CapturedVideoSlide[],
  options: {
    width: number;
    height: number;
    fps: number;
    bitrate: number;
    secondsPerSlide: number;
    transitionSeconds: number;
    showProgressBar: boolean;
    encoderConfig: VideoEncoderConfig;
    onProgress?: (progress: VideoExportProgress) => void;
    shouldCancel?: () => boolean;
  }
): Promise<Blob> {
  const {
    width,
    height,
    fps,
    secondsPerSlide,
    transitionSeconds,
    showProgressBar,
    encoderConfig,
    onProgress,
    shouldCancel,
  } = options;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
      frameRate: fps,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encodeError: Error | null = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (err) {
        encodeError = err instanceof Error ? err : new Error(String(err));
      }
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure(encoderConfig);

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = width;
  stageCanvas.height = height;
  const ctx = stageCanvas.getContext('2d', { alpha: false });
  if (!ctx) {
    encoder.close();
    throw new Error('Não foi possível inicializar o contexto gráfico 2D para codificação.');
  }

  const transitionFrames = slides.length > 1 ? Math.max(0, Math.round(transitionSeconds * fps)) : 0;
  const totalSlideFrames = Math.max(fps, Math.round(secondsPerSlide * fps));
  const holdFrames = Math.max(fps, totalSlideFrames - transitionFrames);
  const totalFrames = slides.length * (holdFrames + transitionFrames);
  const frameDurationUs = Math.round(1_000_000 / fps);
  const keyFrameInterval = fps * 2; // Keyframe a cada 2s (excelente para seek e loop contínuo em TVs LG)
  const progressBarTickFrames = Math.max(1, Math.round(fps / 2)); // Atualiza barra a cada 0.5s (12 frames reusados zero-copy!)

  let globalFrameIndex = 0;

  const waitForQueueDrain = async () => {
    while (encoder.encodeQueueSize > 8) {
      if (encodeError) throw encodeError;
      if (shouldCancel?.()) throw new Error('CANCELLED');
      await sleep(8);
    }
  };

  try {
    for (let sIdx = 0; sIdx < slides.length; sIdx++) {
      if (encodeError) throw encodeError;
      if (shouldCancel?.()) throw new Error('CANCELLED');

      const currentSlide = slides[sIdx];
      const nextSlide = slides[(sIdx + 1) % slides.length];

      // 1) Fase de exibição estática do slide (com barra de progresso discreta atualizada a cada 0.5s)
      let f = 0;
      while (f < holdFrames) {
        if (encodeError) throw encodeError;
        if (shouldCancel?.()) throw new Error('CANCELLED');

        const progress01 = f / Math.max(1, holdFrames);
        ctx.globalAlpha = 1;
        ctx.drawImage(currentSlide.canvas, 0, 0, width, height);
        if (showProgressBar) {
          drawSlideProgressBar(ctx, width, progress01);
        }

        const chunkEnd = showProgressBar
          ? Math.min(holdFrames, f + progressBarTickFrames)
          : holdFrames;

        const baseFrame = new VideoFrame(stageCanvas, {
          timestamp: globalFrameIndex * frameDurationUs,
          duration: frameDurationUs,
        });

        try {
          for (let k = f; k < chunkEnd; k++) {
            if (encodeError) throw encodeError;
            if (shouldCancel?.()) throw new Error('CANCELLED');

            await waitForQueueDrain();

            const tsUs = globalFrameIndex * frameDurationUs;
            const isKeyFrame = k === 0 || globalFrameIndex % keyFrameInterval === 0;
            const frame = createTimestampedVideoFrame(baseFrame, stageCanvas, tsUs, frameDurationUs);
            try {
              encoder.encode(frame, { keyFrame: isKeyFrame });
            } finally {
              frame.close();
            }

            globalFrameIndex++;
          }
        } finally {
          baseFrame.close();
        }

        f = chunkEnd;

        const pct = Math.min(96, Math.round((globalFrameIndex / Math.max(1, totalFrames)) * 100));
        onProgress?.({
          phase: 'encoding',
          percent: pct,
          message: `Codificando vídeo MP4 Full HD (${pct}%)...`,
          detail: `Slide ${sIdx + 1} de ${slides.length}: ${currentSlide.title}`,
        });

        // Cede controle brevemente ao navegador para manter UI responsiva
        await sleep(0);
      }

      // 2) Fase de transição suave (crossfade de 0.5s para o próximo slide — inclusive do último para o 1º para loop perfeito!)
      for (let t = 0; t < transitionFrames; t++) {
        if (encodeError) throw encodeError;
        if (shouldCancel?.()) throw new Error('CANCELLED');

        await waitForQueueDrain();

        const alpha = (t + 1) / (transitionFrames + 1);
        ctx.globalAlpha = 1;
        ctx.drawImage(currentSlide.canvas, 0, 0, width, height);
        ctx.globalAlpha = alpha;
        ctx.drawImage(nextSlide.canvas, 0, 0, width, height);
        ctx.globalAlpha = 1;
        if (showProgressBar) {
          drawSlideProgressBar(ctx, width, 1);
        }

        const tsUs = globalFrameIndex * frameDurationUs;
        const isKeyFrame = globalFrameIndex % keyFrameInterval === 0;
        const frame = new VideoFrame(stageCanvas, {
          timestamp: tsUs,
          duration: frameDurationUs,
        });
        try {
          encoder.encode(frame, { keyFrame: isKeyFrame });
        } finally {
          frame.close();
        }

        globalFrameIndex++;
      }
    }

    onProgress?.({
      phase: 'finalizing',
      percent: 98,
      message: 'Finalizando arquivo MP4 para Pen Drive da TV...',
      detail: 'Organizando índice Fast-Start para reprodução em loop contínuo',
    });

    await encoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();

    const buffer = target.buffer;
    return new Blob([buffer], { type: 'video/mp4' });
  } finally {
    try {
      if (encoder.state !== 'closed') {
        encoder.close();
      }
    } catch {}
  }
}

/**
 * Fallback via MediaRecorder caso o navegador não possua WebCodecs H.264.
 */
async function encodeSlidesWithMediaRecorder(
  slides: CapturedVideoSlide[],
  options: {
    width: number;
    height: number;
    fps: number;
    bitrate: number;
    secondsPerSlide: number;
    transitionSeconds: number;
    showProgressBar: boolean;
    onProgress?: (progress: VideoExportProgress) => void;
    shouldCancel?: () => boolean;
  }
): Promise<{ blob: Blob; mimeType: string; extension: 'mp4' | 'webm' }> {
  const { width, height, fps, bitrate, secondsPerSlide, transitionSeconds, showProgressBar, onProgress, shouldCancel } = options;

  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];

  const chosen = candidates.find(
    (c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)
  );
  if (!chosen) {
    throw new Error('Seu navegador não suporta exportação de vídeo. Use Google Chrome ou Microsoft Edge atualizado.');
  }

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = width;
  stageCanvas.height = height;
  const ctx = stageCanvas.getContext('2d', { alpha: false });
  if (!ctx) {
    throw new Error('Contexto gráfico 2D indisponível.');
  }

  const stream = stageCanvas.captureStream(fps);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: bitrate,
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stoppedPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(500);

  const totalMs = slides.length * secondsPerSlide * 1000;
  const holdMs = Math.max(1000, (secondsPerSlide - (slides.length > 1 ? transitionSeconds : 0)) * 1000);
  const transMs = slides.length > 1 ? Math.round(transitionSeconds * 1000) : 0;
  let elapsedTotal = 0;

  try {
    for (let sIdx = 0; sIdx < slides.length; sIdx++) {
      const current = slides[sIdx];
      const next = slides[(sIdx + 1) % slides.length];

      const holdStepMs = 250;
      for (let t = 0; t < holdMs; t += holdStepMs) {
        if (shouldCancel?.()) throw new Error('CANCELLED');
        ctx.globalAlpha = 1;
        ctx.drawImage(current.canvas, 0, 0, width, height);
        if (showProgressBar) {
          drawSlideProgressBar(ctx, width, t / Math.max(1, holdMs));
        }
        const pct = Math.min(96, Math.round(((elapsedTotal + t) / Math.max(1, totalMs)) * 100));
        onProgress?.({
          phase: 'encoding',
          percent: pct,
          message: `Gravando vídeo em modo compatibilidade (${pct}%)...`,
          detail: `Slide ${sIdx + 1} de ${slides.length}: ${current.title}`,
        });
        await sleep(Math.min(holdStepMs, holdMs - t));
      }
      elapsedTotal += holdMs;

      if (transMs > 0) {
        const steps = Math.max(6, Math.round((transMs / 1000) * fps));
        const stepDelay = transMs / steps;
        for (let i = 1; i <= steps; i++) {
          if (shouldCancel?.()) throw new Error('CANCELLED');
          ctx.globalAlpha = 1;
          ctx.drawImage(current.canvas, 0, 0, width, height);
          ctx.globalAlpha = i / steps;
          ctx.drawImage(next.canvas, 0, 0, width, height);
          ctx.globalAlpha = 1;
          if (showProgressBar) drawSlideProgressBar(ctx, width, 1);
          await sleep(stepDelay);
        }
        elapsedTotal += transMs;
      }
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((tr) => tr.stop());
  }

  await stoppedPromise;

  const blob = new Blob(chunks, { type: chosen.mime });
  return { blob, mimeType: chosen.mime, extension: chosen.ext };
}

/**
 * Orquestra a geração final do arquivo de vídeo a partir dos slides já capturados.
 */
export async function buildProjectionVideoFromSlides(
  slides: CapturedVideoSlide[],
  options: {
    resolution: VideoResolutionPreset;
    secondsPerSlide: number;
    showProgressBar?: boolean;
    filePrefix?: string;
    onProgress?: (progress: VideoExportProgress) => void;
    shouldCancel?: () => boolean;
  }
): Promise<GeneratedProjectionVideo> {
  if (!slides.length) {
    throw new Error('Nenhum slide foi capturado para gerar o vídeo.');
  }

  const { width, height, bitrate } = RESOLUTION_DIMENSIONS[options.resolution];
  const fps = 24;
  const transitionSeconds = slides.length > 1 ? 0.5 : 0;
  const showProgressBar = options.showProgressBar ?? true;

  const now = new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
  const baseName = `${options.filePrefix || 'Gestao_Visual_TV'}_${dateStamp}_${options.resolution}`;

  const h264Config = await findSupportedH264Config(width, height, fps, bitrate);

  let blob: Blob;
  let mimeType: string;
  let extension: 'mp4' | 'webm';
  let encoderEngine: GeneratedProjectionVideo['encoderEngine'];

  if (h264Config) {
    blob = await encodeSlidesWithWebCodecsMp4(slides, {
      width,
      height,
      fps,
      bitrate,
      secondsPerSlide: options.secondsPerSlide,
      transitionSeconds,
      showProgressBar,
      encoderConfig: h264Config,
      onProgress: options.onProgress,
      shouldCancel: options.shouldCancel,
    });
    mimeType = 'video/mp4';
    extension = 'mp4';
    encoderEngine = 'webcodecs-mp4';
  } else {
    const fallback = await encodeSlidesWithMediaRecorder(slides, {
      width,
      height,
      fps: 15,
      bitrate,
      secondsPerSlide: options.secondsPerSlide,
      transitionSeconds,
      showProgressBar,
      onProgress: options.onProgress,
      shouldCancel: options.shouldCancel,
    });
    blob = fallback.blob;
    mimeType = fallback.mimeType;
    extension = fallback.extension;
    encoderEngine = extension === 'mp4' ? 'mediarecorder-mp4' : 'mediarecorder-webm';
  }

  const filename = `${baseName}.${extension}`;
  const url = URL.createObjectURL(blob);

  return {
    blob,
    url,
    filename,
    mimeType,
    extension,
    encoderEngine,
    width,
    height,
    fps: h264Config ? fps : 15,
    durationSeconds: slides.length * options.secondsPerSlide,
    slideCount: slides.length,
    fileSizeBytes: blob.size,
  };
}

/**
 * Dispara o download direto do arquivo de vídeo gerado no navegador.
 */
export function triggerVideoDownload(video: GeneratedProjectionVideo) {
  const a = document.createElement('a');
  a.href = video.url;
  a.download = video.filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try {
      document.body.removeChild(a);
    } catch {}
  }, 200);
}

export function formatVideoBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatVideoDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  if (mins <= 0) return `${secs}s`;
  return `${mins}min ${String(secs).padStart(2, '0')}s`;
}
