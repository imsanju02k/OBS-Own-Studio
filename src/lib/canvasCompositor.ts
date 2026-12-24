import type { CSSProperties } from 'react';
import type {
  CaptionSettings,
  SourceMaskShape,
  StudioScene,
  StudioSource,
  TransitionConfig,
  TransitionEasing,
} from '../types/studio';
import { drawAnimatedSticker, drawStudioBackdrop } from './studioAssets';
import {
  buildCameraFilterCss,
  CAMERA_ANGLE_PRESETS,
} from './cameraPresets';
import { webcamSegmenter } from './webcamSegmenter';
import {
  buildCanvasFont,
  isKannadaText,
  type QuoteStyleConfig,
} from './studioFonts';

const angleLerpMap = new Map<
  string,
  { zoom: number; panX: number; panY: number; lastMs: number }
>();

function getSmoothedCameraFraming(
  src: StudioSource,
  nowMs: number
): { zoom: number; panX: number; panY: number } {
  const baseZoom = src.maskZoom ?? 1;
  const basePanX = src.maskPanX ?? 0;
  const basePanY = src.maskPanY ?? 0;

  if (!src.cameraSettings || !src.cameraSettings.enabled) {
    return { zoom: baseZoom, panX: basePanX, panY: basePanY };
  }

  const ptzActive = Boolean(src.cameraSettings.ptzEnabled);
  const preset =
    CAMERA_ANGLE_PRESETS.find((a) => a.id === src.cameraSettings?.angle) ||
    CAMERA_ANGLE_PRESETS[0];
  const targetZoom = ptzActive ? Math.min(3, baseZoom * preset.zoom) : baseZoom;
  const targetPanX = ptzActive ? basePanX + preset.panX : basePanX;
  const targetPanY = ptzActive ? basePanY + preset.panY : basePanY;

  const prev = angleLerpMap.get(src.id);
  if (!prev) {
    angleLerpMap.set(src.id, {
      zoom: targetZoom,
      panX: targetPanX,
      panY: targetPanY,
      lastMs: nowMs,
    });
    return { zoom: targetZoom, panX: targetPanX, panY: targetPanY };
  }

  const dt = Math.min(0.1, Math.max(0.001, (nowMs - prev.lastMs) / 1000));
  const k = 1 - Math.exp(-dt * 7.5); // smooth motorized PTZ glide (~350ms settle)
  prev.zoom += (targetZoom - prev.zoom) * k;
  prev.panX += (targetPanX - prev.panX) * k;
  prev.panY += (targetPanY - prev.panY) * k;
  prev.lastMs = nowMs;

  return { zoom: prev.zoom, panX: prev.panX, panY: prev.panY };
}

export interface MediaRegistry {
  videos: Map<string, HTMLVideoElement>;
  images: Map<string, HTMLImageElement>;
}

export function createMediaRegistry(): MediaRegistry {
  return {
    videos: new Map(),
    images: new Map(),
  };
}

export function applyEasing(t: number, easing: TransitionEasing): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === 'linear') return clamped;
  if (easing === 'ease-in-out') {
    return clamped < 0.5
      ? 4 * clamped * clamped * clamped
      : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
  }
  return 1 - Math.pow(1 - clamped, 3);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function traceMaskPath(
  ctx: CanvasRenderingContext2D,
  shape: SourceMaskShape | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  const mask = shape || (radius > 0 ? 'rounded' : 'none');
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.beginPath();
  switch (mask) {
    case 'circle': {
      const r = Math.min(w, h) / 2;
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.closePath();
      return;
    }
    case 'oval': {
      ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.closePath();
      return;
    }
    case 'squircle': {
      const s = Math.min(w, h) * 0.34;
      drawRoundedRectPath(ctx, x, y, w, h, Math.max(radius, s));
      return;
    }
    case 'hexagon': {
      const rx = w / 2;
      const ry = h / 2;
      const pts: Array<[number, number]> = [
        [cx, cy - ry],
        [cx + rx * 0.92, cy - ry * 0.48],
        [cx + rx * 0.92, cy + ry * 0.48],
        [cx, cy + ry],
        [cx - rx * 0.92, cy + ry * 0.48],
        [cx - rx * 0.92, cy - ry * 0.48],
      ];
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      return;
    }
    case 'diamond': {
      ctx.moveTo(cx, y);
      ctx.lineTo(x + w, cy);
      ctx.lineTo(cx, y + h);
      ctx.lineTo(x, cy);
      ctx.closePath();
      return;
    }
    case 'arch': {
      const r = Math.min(w / 2, h * 0.55);
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, cx, y, r);
      ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      return;
    }
    case 'rounded': {
      const r = radius > 0 ? radius : Math.min(w, h) * 0.08;
      drawRoundedRectPath(ctx, x, y, w, h, r);
      return;
    }
    default: {
      if (radius > 0) {
        drawRoundedRectPath(ctx, x, y, w, h, radius);
      } else {
        ctx.rect(x, y, w, h);
      }
      return;
    }
  }
}

/** Matching CSS clip-path / border-radius style for live DOM iframe overlays */
export function getMaskClipStyle(src: StudioSource): CSSProperties {
  const shape = src.maskShape || (src.borderRadius > 0 ? 'rounded' : 'none');
  const style: CSSProperties = { overflow: 'hidden' };

  switch (shape) {
    case 'circle':
      style.clipPath = 'circle(closest-side at 50% 50%)';
      break;
    case 'oval':
      style.borderRadius = '50%';
      break;
    case 'squircle':
      style.borderRadius = '28%';
      break;
    case 'hexagon':
      style.clipPath =
        'polygon(50% 0%, 96% 26%, 96% 74%, 50% 100%, 4% 74%, 4% 26%)';
      break;
    case 'diamond':
      style.clipPath = 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)';
      break;
    case 'arch':
      style.borderRadius = '50% 50% 0 0 / 42% 42% 0 0';
      break;
    case 'rounded':
      style.borderRadius = `${Math.max(12, src.borderRadius)}px`;
      break;
    default:
      style.borderRadius = src.borderRadius > 0 ? `${src.borderRadius}px` : '0px';
      break;
  }

  return style;
}

function drawFittedMedia(
  ctx: CanvasRenderingContext2D,
  el: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: 'cover' | 'contain' | 'stretch',
  zoom = 1,
  panX = 0,
  panY = 0
) {
  if (srcW <= 0 || srcH <= 0) return;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const z = Math.max(1, Math.min(3, zoom));

  if (fit === 'stretch') {
    const dw = w * z;
    const dh = h * z;
    const dx = x + (w - dw) / 2 + (panX / 100) * w;
    const dy = y + (h - dh) / 2 + (panY / 100) * h;
    ctx.drawImage(el, dx, dy, dw, dh);
    return;
  }

  const srcAspect = srcW / srcH;
  const dstAspect = w / h;

  if (fit === 'cover') {
    let baseW = w;
    let baseH = h;
    if (srcAspect > dstAspect) {
      baseH = h;
      baseW = h * srcAspect;
    } else {
      baseW = w;
      baseH = w / srcAspect;
    }
    const dw = baseW * z;
    const dh = baseH * z;
    const dx = x + (w - dw) / 2 + (panX / 100) * w;
    const dy = y + (h - dh) / 2 + (panY / 100) * h;
    ctx.drawImage(el, dx, dy, dw, dh);
  } else {
    let baseW = w;
    let baseH = h;
    if (srcAspect > dstAspect) {
      baseW = w;
      baseH = w / srcAspect;
    } else {
      baseH = h;
      baseW = h * srcAspect;
    }
    const dw = baseW * z;
    const dh = baseH * z;
    const dx = x + (w - dw) / 2 + (panX / 100) * w;
    const dy = y + (h - dh) / 2 + (panY / 100) * h;
    ctx.drawImage(el, dx, dy, dw, dh);
  }
}

function getOrLoadImage(
  registry: MediaRegistry,
  url: string
): HTMLImageElement | null {
  let img = registry.images.get(url);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    registry.images.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

function formatCountdown(secondsRemaining: number): string {
  const s = Math.max(0, Math.floor(secondsRemaining));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawOverlayWidget(
  ctx: CanvasRenderingContext2D,
  src: StudioSource,
  x: number,
  y: number,
  w: number,
  h: number,
  canvasH: number,
  nowMs: number,
  registry: MediaRegistry
) {
  const widget = src.overlayWidget || 'lower-third';
  const accent = src.accentColor || '#2563EB';
  const textColor = src.textColor || '#F8FAFC';
  const scale = canvasH / 1080;

  if (widget === 'lower-third') {
    ctx.fillStyle = 'rgba(12, 15, 22, 0.88)';
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.fill();

    ctx.fillStyle = accent;
    drawRoundedRectPath(ctx, x, y, Math.max(6 * scale, w * 0.018), h, 2 * scale);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = Math.max(1, scale);
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.stroke();

    const padX = Math.max(22 * scale, w * 0.06);
    ctx.fillStyle = textColor;
    ctx.font = buildCanvasFont(src.fontFamily, Math.min(h * 0.34, 42 * scale), '700');
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(src.text || 'Presenter Name', x + padX, y + h * 0.38, w - padX * 1.4);

    if (src.subText) {
      ctx.fillStyle = 'rgba(226,232,240,0.82)';
      ctx.font = buildCanvasFont(src.fontFamily || 'dm-sans', Math.min(h * 0.2, 22 * scale), '500');
      ctx.fillText(src.subText, x + padX, y + h * 0.7, w - padX * 1.4);
    }
    return;
  }

  if (widget === 'ticker') {
    ctx.fillStyle = 'rgba(11, 13, 18, 0.92)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, w, Math.max(2, 3 * scale));

    const labelW = Math.min(w * 0.14, 150 * scale);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, labelW, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(h * 0.34)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE', x + labelW / 2, y + h / 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + labelW, y, w - labelW, h);
    ctx.clip();

    const tickerText = (src.text || 'AirStage Studio Live Broadcast') + '    •    ';
    ctx.font = buildCanvasFont(src.fontFamily || 'dm-sans', h * 0.34, '500');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    const textWidth = Math.max(240, ctx.measureText(tickerText).width);
    const speedPxPerSec = 95 * scale;
    const offset = ((nowMs / 1000) * speedPxPerSec) % textWidth;
    let drawX = x + labelW + 24 * scale - offset;
    while (drawX < x + w) {
      ctx.fillText(tickerText, drawX, y + h / 2);
      drawX += textWidth;
    }
    ctx.restore();
    return;
  }

  if (widget === 'countdown') {
    ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = Math.max(1, scale);
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.stroke();

    const target = src.countdownTargetTs || nowMs + (src.countdownSeconds ?? 300) * 1000;
    const remaining = Math.max(0, (target - nowMs) / 1000);
    const label = formatCountdown(remaining);

    ctx.fillStyle = accent;
    ctx.font = `600 ${Math.round(h * 0.17)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(src.text || 'LIVE IN', x + w / 2, y + h * 0.28);

    ctx.fillStyle = textColor;
    ctx.font = `600 ${Math.round(h * 0.44)}px "JetBrains Mono", monospace`;
    ctx.fillText(label, x + w / 2, y + h * 0.66);
    return;
  }

  if (widget === 'live-badge') {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.84)';
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.fill();

    ctx.fillStyle = accent;
    const dotR = Math.max(5 * scale, h * 0.13);
    ctx.beginPath();
    ctx.arc(x + h * 0.45, y + h / 2, dotR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = textColor;
    ctx.font = `700 ${Math.round(h * 0.36)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(src.text || 'ON AIR', x + h * 0.72, y + h / 2, w - h * 0.9);
    return;
  }

  if (widget === 'browser-url') {
    // 1. If a live capture stream (tab/window/camera/direct video URL) is bound, draw real pixels!
    const video = registry.videos.get(src.id);
    if (video && video.readyState >= 2 && video.videoWidth > 0) {
      drawFittedMedia(
        ctx,
        video,
        video.videoWidth,
        video.videoHeight,
        x,
        y,
        w,
        h,
        src.fit || 'cover',
        src.maskZoom ?? 1,
        src.maskPanX ?? 0,
        src.maskPanY ?? 0
      );
      return;
    }

    // 2. If URL is a direct image / MJPEG feed, draw directly onto canvas
    if (
      src.overlayUrl &&
      /\.(png|jpe?g|webp|gif|mjpg|mjpeg)(\?|$)/i.test(src.overlayUrl)
    ) {
      const img = getOrLoadImage(registry, src.overlayUrl);
      if (img) {
        drawFittedMedia(
          ctx,
          img,
          img.naturalWidth,
          img.naturalHeight,
          x,
          y,
          w,
          h,
          src.fit || 'cover',
          src.maskZoom ?? 1,
          src.maskPanX ?? 0,
          src.maskPanY ?? 0
        );
        return;
      }
    }

    // 3. Otherwise stay clean dark/transparent — never burn instructional text into user videos
    ctx.fillStyle = 'rgba(10, 12, 16, 0.42)';
    ctx.fillRect(x, y, w, h);
  }
}

export function drawSource(
  ctx: CanvasRenderingContext2D,
  src: StudioSource,
  canvasW: number,
  canvasH: number,
  registry: MediaRegistry,
  nowMs: number,
  globalQuoteStyle?: Partial<QuoteStyleConfig>
) {
  if (!src.visible || src.opacity <= 0 || src.type === 'audio-input') return;

  const x = src.x * canvasW;
  const y = src.y * canvasH;
  const w = src.width * canvasW;
  const h = src.height * canvasH;
  const scale = canvasH / 1080;
  const radius = src.borderRadius * scale;
  const isBrowserOverlay =
    src.type === 'overlay' && src.overlayWidget === 'browser-url';
  const useMask =
    isBrowserOverlay || (src.type !== 'text' && src.type !== 'overlay');

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, src.opacity));

  if (src.shadow && useMask) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.52)';
    ctx.shadowBlur = 28 * scale;
    ctx.shadowOffsetY = 10 * scale;
    traceMaskPath(ctx, src.maskShape, x, y, w, h, radius);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  if (useMask) {
    traceMaskPath(ctx, src.maskShape, x, y, w, h, radius);
    ctx.clip();
  }

  const isWebcamSegmented =
    src.type === 'webcam' &&
    Boolean(src.cameraSettings?.enabled) &&
    src.cameraSettings?.bgMode !== 'none';

  if (src.mirror && !isWebcamSegmented) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.translate(-x, -y);
  }

  if (src.backdropId) {
    drawStudioBackdrop(ctx, src.backdropId, x, y, w, h, nowMs, src.text, {
      fontFamily: src.fontFamily || globalQuoteStyle?.fontFamily,
      textColor: src.quoteColor || globalQuoteStyle?.textColor,
      customQuote: src.quoteText || globalQuoteStyle?.customQuote,
      customAuthor: src.quoteAuthor || globalQuoteStyle?.customAuthor,
    });
  } else if (src.type === 'color') {
    const startColor = src.color || '#11141B';
    if (src.gradientEnd) {
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, startColor);
      grad.addColorStop(1, src.gradientEnd);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = startColor;
    }
    ctx.fillRect(x, y, w, h);
  } else if (src.type === 'image' && src.assetUrl) {
    const img = getOrLoadImage(registry, src.assetUrl);
    if (img) {
      drawFittedMedia(
        ctx,
        img,
        img.naturalWidth,
        img.naturalHeight,
        x,
        y,
        w,
        h,
        src.fit,
        src.maskZoom ?? 1,
        src.maskPanX ?? 0,
        src.maskPanY ?? 0
      );
    } else {
      ctx.fillStyle = '#151921';
      ctx.fillRect(x, y, w, h);
    }
  } else if (src.type === 'webcam' || src.type === 'screen' || src.type === 'video') {
    const video = registry.videos.get(src.id);
    if (video && video.readyState >= 2 && video.videoWidth > 0) {
      const cam = src.type === 'webcam' ? src.cameraSettings : undefined;
      const framing =
        src.type === 'webcam'
          ? getSmoothedCameraFraming(src, nowMs)
          : {
              zoom: src.maskZoom ?? 1,
              panX: src.maskPanX ?? 0,
              panY: src.maskPanY ?? 0,
            };

      const segmented =
        cam && cam.enabled && cam.bgMode !== 'none'
          ? webcamSegmenter.renderSegmentedFrame(
              src.id,
              video,
              cam,
              nowMs,
              src.text || 'SanjaayTechie',
              Boolean(src.mirror),
              globalQuoteStyle
            )
          : null;

      ctx.save();
      if (segmented) {
        drawFittedMedia(
          ctx,
          segmented,
          segmented.width,
          segmented.height,
          x,
          y,
          w,
          h,
          src.fit,
          framing.zoom,
          framing.panX,
          framing.panY
        );
      } else {
        if (src.mirror && isWebcamSegmented) {
          ctx.translate(x + w, y);
          ctx.scale(-1, 1);
          ctx.translate(-x, -y);
        }
        const filterStr = buildCameraFilterCss(cam);
        if (filterStr !== 'none') {
          ctx.filter = filterStr;
        }
        drawFittedMedia(
          ctx,
          video,
          video.videoWidth,
          video.videoHeight,
          x,
          y,
          w,
          h,
          src.fit,
          framing.zoom,
          framing.panX,
          framing.panY
        );
        ctx.filter = 'none';
      }

      // Soft Studio Key Light face lift & cinematic edge vignette baked into recording
      if (cam && cam.enabled && cam.keyLight > 0) {
        const glow = ctx.createRadialGradient(
          x + w * 0.5,
          y + h * 0.42,
          Math.min(w, h) * 0.05,
          x + w * 0.5,
          y + h * 0.42,
          Math.max(w, h) * 0.55
        );
        glow.addColorStop(0, `rgba(255,244,226,${(cam.keyLight / 100) * 0.24})`);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(x, y, w, h);
      }
      if (cam && cam.enabled && cam.vignette > 0) {
        const vig = ctx.createRadialGradient(
          x + w * 0.5,
          y + h * 0.48,
          Math.min(w, h) * 0.28,
          x + w * 0.5,
          y + h * 0.48,
          Math.max(w, h) * 0.72
        );
        vig.addColorStop(0, 'transparent');
        vig.addColorStop(1, `rgba(0,0,0,${(cam.vignette / 100) * 0.65})`);
        ctx.fillStyle = vig;
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = '#141720';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(203,213,225,0.75)';
      ctx.font = `500 ${Math.round(Math.max(14, Math.min(28 * scale, h * 0.1)))}px "DM Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        src.type === 'screen'
          ? 'Display Capture Inactive'
          : src.type === 'webcam'
            ? 'Camera Waiting for Signal'
            : 'Video Source Empty',
        x + w / 2,
        y + h / 2,
        w * 0.85
      );
    }
  } else if (src.type === 'text') {
    const mainFontSize = Math.round((src.fontSize ?? 56) * scale);
    const align = src.textAlign || 'left';
    const textX =
      align === 'center' ? x + w / 2 : align === 'right' ? x + w : x;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillStyle = src.textColor || '#F8FAFC';
    ctx.font = buildCanvasFont(src.fontFamily, mainFontSize, '700');
    const lines = wrapTextLines(ctx, src.text || '', w);
    const lineHeight = mainFontSize * (isKannadaText(src.text || '') ? 1.38 : 1.15);
    lines.forEach((line, idx) => {
      ctx.fillText(line, textX, y + idx * lineHeight, w);
    });
    if (src.subText) {
      const subSize = Math.max(14 * scale, mainFontSize * 0.4);
      ctx.fillStyle = 'rgba(203,213,225,0.86)';
      ctx.font = buildCanvasFont(src.fontFamily || 'dm-sans', subSize, '400');
      ctx.fillText(
        src.subText,
        textX,
        y + lines.length * lineHeight + 12 * scale,
        w
      );
    }
  } else if (src.type === 'sticker' && src.stickerId) {
    drawAnimatedSticker(ctx, src.stickerId, x, y, w, h, nowMs, src.text);
  } else if (src.type === 'overlay') {
    drawOverlayWidget(ctx, src, x, y, w, h, canvasH, nowMs, registry);
  }

  ctx.restore();

  // Optional crisp broadcast mask ring border
  if (useMask && (src.borderWidth ?? 0) > 0) {
    ctx.save();
    traceMaskPath(ctx, src.maskShape, x, y, w, h, radius);
    ctx.strokeStyle = src.borderColor || '#FFFFFF';
    ctx.lineWidth = (src.borderWidth ?? 3) * scale * 2;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Pure broadcast renderer — NEVER draws selection boxes or UI handles onto the
 * recording/streaming canvas. Selection outlines live purely in DOM CSS overlays.
 */
export function renderSceneToCanvas(
  ctx: CanvasRenderingContext2D,
  scene: StudioScene | undefined,
  canvasW: number,
  canvasH: number,
  registry: MediaRegistry,
  nowMs: number,
  globalQuoteStyle?: Partial<QuoteStyleConfig>
) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#07080B';
  ctx.fillRect(0, 0, canvasW, canvasH);

  if (scene) {
    for (const src of scene.sources) {
      drawSource(ctx, src, canvasW, canvasH, registry, nowMs, globalQuoteStyle);
    }
  }

  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  const num = parseInt(clean.padEnd(6, '0').slice(0, 6), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Draws live corrected captions (English or Kannada) directly onto the broadcast
 * recording & streaming canvas so viewers see the exact styled subtitles.
 */
export function drawLiveCaptions(
  ctx: CanvasRenderingContext2D,
  settings: CaptionSettings,
  rawCaptionText: string,
  canvasW: number,
  canvasH: number
) {
  if (!settings.enabled || !settings.showOnCanvas) return;
  const trimmed = rawCaptionText.trim();
  if (!trimmed) return;

  const hasKn = isKannadaText(trimmed);
  const text = settings.uppercase && !hasKn ? trimmed.toUpperCase() : trimmed;
  const scale = canvasH / 1080;
  const fontSize = Math.max(12, Math.round(settings.fontSize * scale));
  const maxTextW = canvasW * (canvasW < canvasH ? 0.86 : 0.78);
  const fontId = hasKn && settings.fontFamily === 'oswald' ? 'noto-sans-kannada' : settings.fontFamily;

  ctx.save();
  ctx.font = buildCanvasFont(fontId, fontSize, '600');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let lines = wrapTextLines(ctx, text, maxTextW);
  if (lines.length > settings.maxLines) {
    lines = lines.slice(lines.length - settings.maxLines);
  }

  const lh = fontSize * (hasKn ? 1.48 : 1.28);
  const padX = fontSize * 0.72;
  const padY = fontSize * 0.36;

  let widestLine = 0;
  for (const ln of lines) {
    widestLine = Math.max(widestLine, ctx.measureText(ln).width);
  }
  const boxW = Math.min(canvasW * 0.92, widestLine + padX * 2);
  const boxH = lines.length * lh + padY * 2;
  const cx = canvasW / 2;

  let centerY = canvasH - boxH / 2 - canvasH * 0.065;
  if (settings.position === 'top') {
    centerY = boxH / 2 + canvasH * 0.065;
  } else if (settings.position === 'lower-middle') {
    centerY = canvasH * 0.72;
  }

  const boxX = cx - boxW / 2;
  const boxY = centerY - boxH / 2;

  if (settings.bgOpacity > 0.02) {
    const r = Math.min(18 * scale, boxH * 0.28);
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, r);
    ctx.fillStyle = hexToRgba(settings.bgColor || '#090C12', settings.bgOpacity);
    ctx.fill();

    if (settings.stylePreset === 'neon-pill') {
      ctx.strokeStyle = settings.highlightColor || '#22D3EE';
      ctx.lineWidth = Math.max(1.5, 2.5 * scale);
      ctx.shadowColor = settings.highlightColor || '#22D3EE';
      ctx.shadowBlur = 14 * scale;
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (settings.stylePreset === 'crimson-live') {
      ctx.fillStyle = settings.highlightColor || '#F43F5E';
      ctx.fillRect(boxX, boxY, Math.max(4, 6 * scale), boxH);
    } else if (settings.stylePreset === 'kannada-clean') {
      ctx.fillStyle = settings.highlightColor || '#FBBF24';
      ctx.fillRect(boxX, boxY + boxH - Math.max(2, 3.5 * scale), boxW, Math.max(2, 3.5 * scale));
    }
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.92)';
    ctx.shadowBlur = 10 * scale;
    ctx.shadowOffsetY = 2 * scale;
  }

  ctx.fillStyle = settings.textColor || '#F8FAFC';
  const startY = centerY - ((lines.length - 1) * lh) / 2;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, cx, startY + idx * lh, boxW - padX * 1.1);
  });

  ctx.restore();
}

export function renderTransitionFrame(
  ctx: CanvasRenderingContext2D,
  fromCanvas: HTMLCanvasElement,
  toCanvas: HTMLCanvasElement,
  canvasW: number,
  canvasH: number,
  rawProgress: number,
  config: TransitionConfig
) {
  const p = applyEasing(rawProgress, config.easing);
  ctx.save();
  ctx.fillStyle = '#07080B';
  ctx.fillRect(0, 0, canvasW, canvasH);

  switch (config.type) {
    case 'cut':
      ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      break;

    case 'fade':
      ctx.globalAlpha = 1 - p;
      ctx.drawImage(fromCanvas, 0, 0, canvasW, canvasH);
      ctx.globalAlpha = p;
      ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      break;

    case 'dip-black':
      if (p < 0.5) {
        ctx.globalAlpha = 1 - p * 2;
        ctx.drawImage(fromCanvas, 0, 0, canvasW, canvasH);
      } else {
        ctx.globalAlpha = (p - 0.5) * 2;
        ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      }
      break;

    case 'slide-left':
      ctx.drawImage(fromCanvas, -p * canvasW, 0, canvasW, canvasH);
      ctx.drawImage(toCanvas, (1 - p) * canvasW, 0, canvasW, canvasH);
      break;

    case 'slide-right':
      ctx.drawImage(fromCanvas, p * canvasW, 0, canvasW, canvasH);
      ctx.drawImage(toCanvas, -(1 - p) * canvasW, 0, canvasW, canvasH);
      break;

    case 'slide-up':
      ctx.drawImage(fromCanvas, 0, -p * canvasH, canvasW, canvasH);
      ctx.drawImage(toCanvas, 0, (1 - p) * canvasH, canvasW, canvasH);
      break;

    case 'wipe-left': {
      ctx.drawImage(fromCanvas, 0, 0, canvasW, canvasH);
      const splitX = canvasW * (1 - p);
      ctx.beginPath();
      ctx.rect(splitX, 0, canvasW - splitX, canvasH);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      break;
    }

    case 'wipe-right': {
      ctx.drawImage(fromCanvas, 0, 0, canvasW, canvasH);
      const splitX = canvasW * p;
      ctx.beginPath();
      ctx.rect(0, 0, splitX, canvasH);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      break;
    }

    case 'iris': {
      ctx.drawImage(fromCanvas, 0, 0, canvasW, canvasH);
      const maxR = Math.hypot(canvasW / 2, canvasH / 2);
      ctx.beginPath();
      ctx.arc(canvasW / 2, canvasH / 2, maxR * p, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      break;
    }

    case 'stinger': {
      if (p < 0.5) {
        ctx.drawImage(fromCanvas, 0, 0, canvasW, canvasH);
      } else {
        ctx.drawImage(toCanvas, 0, 0, canvasW, canvasH);
      }
      const barW = canvasW * 0.42;
      const sweepX = -barW * 1.4 + p * (canvasW + barW * 2.8);
      ctx.save();
      ctx.fillStyle = config.stingerColor || '#2563EB';
      ctx.beginPath();
      ctx.moveTo(sweepX, 0);
      ctx.lineTo(sweepX + barW, 0);
      ctx.lineTo(sweepX + barW - canvasW * 0.2, canvasH);
      ctx.lineTo(sweepX - canvasW * 0.2, canvasH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
  }

  ctx.restore();
}
