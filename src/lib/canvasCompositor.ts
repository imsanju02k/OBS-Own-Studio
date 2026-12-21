import type {
  StudioScene,
  StudioSource,
  TransitionConfig,
  TransitionEasing,
} from '../types/studio';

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
  // ease-out cubic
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

function drawFittedMedia(
  ctx: CanvasRenderingContext2D,
  el: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  fit: 'cover' | 'contain' | 'stretch'
) {
  if (srcW <= 0 || srcH <= 0) return;

  if (fit === 'stretch') {
    ctx.drawImage(el, x, y, w, h);
    return;
  }

  const srcAspect = srcW / srcH;
  const dstAspect = w / h;

  if (fit === 'cover') {
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (srcAspect > dstAspect) {
      sw = srcH * dstAspect;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / dstAspect;
      sy = (srcH - sh) / 2;
    }
    ctx.drawImage(el, sx, sy, sw, sh, x, y, w, h);
  } else {
    let dx = x;
    let dy = y;
    let dw = w;
    let dh = h;
    if (srcAspect > dstAspect) {
      dh = w / srcAspect;
      dy = y + (h - dh) / 2;
    } else {
      dw = h * srcAspect;
      dx = x + (w - dw) / 2;
    }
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
  nowMs: number
) {
  const widget = src.overlayWidget || 'lower-third';
  const accent = src.accentColor || '#2563EB';
  const textColor = src.textColor || '#F8FAFC';
  const scale = canvasH / 1080;

  if (widget === 'lower-third') {
    ctx.fillStyle = 'rgba(12, 15, 22, 0.88)';
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.fill();

    // Crisp broadcast side stripe
    ctx.fillStyle = accent;
    drawRoundedRectPath(ctx, x, y, Math.max(6 * scale, w * 0.018), h, 2 * scale);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = Math.max(1, scale);
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.stroke();

    const padX = Math.max(22 * scale, w * 0.06);
    ctx.fillStyle = textColor;
    ctx.font = `700 ${Math.round(Math.min(h * 0.34, 42 * scale))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(src.text || 'Presenter Name', x + padX, y + h * 0.38, w - padX * 1.4);

    if (src.subText) {
      ctx.fillStyle = 'rgba(226,232,240,0.82)';
      ctx.font = `500 ${Math.round(Math.min(h * 0.2, 22 * scale))}px "DM Sans", sans-serif`;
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
    ctx.font = `500 ${Math.round(h * 0.34)}px "DM Sans", sans-serif`;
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
    // Renders crisp translucent backdrop frame; live HTML iframe overlay floats on preview stage
    ctx.fillStyle = 'rgba(15, 18, 26, 0.78)';
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(1.5, 2 * scale);
    ctx.setLineDash([8 * scale, 6 * scale]);
    drawRoundedRectPath(ctx, x, y, w, h, src.borderRadius * scale);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = textColor;
    ctx.font = `600 ${Math.round(Math.min(h * 0.12, 22 * scale))}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(src.name || 'Browser Overlay', x + w / 2, y + h * 0.44, w * 0.88);
    ctx.fillStyle = 'rgba(148,163,184,0.9)';
    ctx.font = `400 ${Math.round(Math.min(h * 0.08, 16 * scale))}px "JetBrains Mono", monospace`;
    ctx.fillText(src.overlayUrl || 'No URL configured', x + w / 2, y + h * 0.6, w * 0.88);
  }
}

export function drawSource(
  ctx: CanvasRenderingContext2D,
  src: StudioSource,
  canvasW: number,
  canvasH: number,
  registry: MediaRegistry,
  nowMs: number
) {
  if (!src.visible || src.opacity <= 0) return;

  const x = src.x * canvasW;
  const y = src.y * canvasH;
  const w = src.width * canvasW;
  const h = src.height * canvasH;
  const scale = canvasH / 1080;
  const radius = src.borderRadius * scale;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, src.opacity));

  if (src.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 24 * scale;
    ctx.shadowOffsetY = 8 * scale;
  }

  if (src.type !== 'text' && src.type !== 'overlay') {
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
  }

  // Mirror transform for webcam/media
  if (src.mirror) {
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.translate(-x, -y);
  }

  if (src.type === 'color') {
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
      drawFittedMedia(ctx, img, img.naturalWidth, img.naturalHeight, x, y, w, h, src.fit);
    } else {
      ctx.fillStyle = '#151921';
      ctx.fillRect(x, y, w, h);
    }
  } else if (src.type === 'webcam' || src.type === 'screen' || src.type === 'video') {
    const video = registry.videos.get(src.id);
    if (video && video.readyState >= 2 && video.videoWidth > 0) {
      drawFittedMedia(ctx, video, video.videoWidth, video.videoHeight, x, y, w, h, src.fit);
    } else {
      ctx.fillStyle = '#141720';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = Math.max(1, 2 * scale);
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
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
    ctx.font = `700 ${mainFontSize}px "Plus Jakarta Sans", sans-serif`;
    const lines = wrapTextLines(ctx, src.text || '', w);
    const lineHeight = mainFontSize * 1.15;
    lines.forEach((line, idx) => {
      ctx.fillText(line, textX, y + idx * lineHeight, w);
    });
    if (src.subText) {
      const subSize = Math.max(14 * scale, mainFontSize * 0.4);
      ctx.fillStyle = 'rgba(203,213,225,0.86)';
      ctx.font = `400 ${Math.round(subSize)}px "DM Sans", sans-serif`;
      ctx.fillText(
        src.subText,
        textX,
        y + lines.length * lineHeight + 12 * scale,
        w
      );
    }
  } else if (src.type === 'overlay') {
    drawOverlayWidget(ctx, src, x, y, w, h, canvasH, nowMs);
  }

  ctx.restore();
}

export function renderSceneToCanvas(
  ctx: CanvasRenderingContext2D,
  scene: StudioScene | undefined,
  canvasW: number,
  canvasH: number,
  registry: MediaRegistry,
  nowMs: number,
  selectedSourceId?: string | null
) {
  ctx.save();
  ctx.fillStyle = '#07080B';
  ctx.fillRect(0, 0, canvasW, canvasH);

  if (scene) {
    for (const src of scene.sources) {
      drawSource(ctx, src, canvasW, canvasH, registry, nowMs);
    }
  }

  // Interactive selection box for Preview/Edit stage only
  if (selectedSourceId && scene) {
    const selected = scene.sources.find((s) => s.id === selectedSourceId);
    if (selected && selected.visible) {
      const sx = selected.x * canvasW;
      const sy = selected.y * canvasH;
      const sw = selected.width * canvasW;
      const sh = selected.height * canvasH;
      const strokeW = Math.max(2, canvasH / 360);

      ctx.save();
      ctx.strokeStyle = selected.locked ? '#F59E0B' : '#3B82F6';
      ctx.lineWidth = strokeW;
      ctx.setLineDash(selected.locked ? [8, 6] : []);
      ctx.strokeRect(sx, sy, sw, sh);
      ctx.setLineDash([]);

      if (!selected.locked) {
        const handleSize = Math.max(10, canvasH / 72);
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = Math.max(2, strokeW * 0.8);
        // Bottom-right resize handle
        ctx.fillRect(
          sx + sw - handleSize / 2,
          sy + sh - handleSize / 2,
          handleSize,
          handleSize
        );
        ctx.strokeRect(
          sx + sw - handleSize / 2,
          sy + sh - handleSize / 2,
          handleSize,
          handleSize
        );
      }
      ctx.restore();
    }
  }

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
      // Diagonal sweep bar across the frame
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
