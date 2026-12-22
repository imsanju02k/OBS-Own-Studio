import {
  buildCanvasFont,
  isKannadaText,
  type QuoteStyleConfig,
} from './studioFonts';

export type BackdropCategory = 'neon' | 'studio' | 'quotes' | 'kannada';

export interface StudioBackdropPreset {
  id: string;
  name: string;
  category: BackdropCategory;
  style:
    | 'neon-wall'
    | 'acoustic-obsidian'
    | 'warm-desk'
    | 'cyber-hex'
    | 'emerald-library'
    | 'crimson-lounge'
    | 'quote-card';
  primary: string;
  secondary: string;
  accent: string;
  neonText?: string;
  quote?: string;
  author?: string;
}

export interface StickerPreset {
  id: string;
  name: string;
  category: 'engagement' | 'channel' | 'stream';
  defaultW: number;
  defaultH: number;
  description: string;
}

export const STUDIO_BACKDROPS: StudioBackdropPreset[] = [
  {
    id: 'sanjaaytechie-neon',
    name: 'SanjaayTechie Neon',
    category: 'neon',
    style: 'neon-wall',
    primary: '#090D16',
    secondary: '#111A2B',
    accent: '#22D3EE',
    neonText: 'SanjaayTechie',
  },
  {
    id: 'obsidian-acoustic',
    name: 'Obsidian Acoustic Wall',
    category: 'studio',
    style: 'acoustic-obsidian',
    primary: '#0B0D12',
    secondary: '#171C26',
    accent: '#3B82F6',
  },
  {
    id: 'amber-broadcast',
    name: 'Warm Broadcast Desk',
    category: 'studio',
    style: 'warm-desk',
    primary: '#140F0C',
    secondary: '#261A13',
    accent: '#F59E0B',
  },
  {
    id: 'cyber-slate',
    name: 'Tech Hex Studio',
    category: 'studio',
    style: 'cyber-hex',
    primary: '#090E14',
    secondary: '#121E2D',
    accent: '#38BDF8',
  },
  {
    id: 'emerald-doc',
    name: 'Documentary Library',
    category: 'studio',
    style: 'emerald-library',
    primary: '#081210',
    secondary: '#102420',
    accent: '#34D399',
  },
  {
    id: 'crimson-live',
    name: 'Crimson On-Air Lounge',
    category: 'studio',
    style: 'crimson-lounge',
    primary: '#120A0D',
    secondary: '#241219',
    accent: '#F43F5E',
  },
  {
    id: 'quote-consistency',
    name: 'Consistency Quote',
    category: 'quotes',
    style: 'quote-card',
    primary: '#0B0E14',
    secondary: '#141B29',
    accent: '#60A5FA',
    quote: 'Consistency beats intensity when building anything great.',
    author: 'Creator Mindset',
  },
  {
    id: 'quote-start-now',
    name: 'Start Before Ready',
    category: 'quotes',
    style: 'quote-card',
    primary: '#0F0D14',
    secondary: '#1E182B',
    accent: '#A78BFA',
    quote: 'Start before you feel ready. Every episode makes you sharper.',
    author: 'Keep Creating',
  },
  {
    id: 'quote-document',
    name: 'Document The Journey',
    category: 'quotes',
    style: 'quote-card',
    primary: '#0A1214',
    secondary: '#12252A',
    accent: '#2DD4BF',
    quote: 'Document the journey. Your curiosity teaches millions.',
    author: 'SanjaayTechie',
  },
  {
    id: 'quote-history-tech',
    name: 'History & Tech',
    category: 'quotes',
    style: 'quote-card',
    primary: '#12100B',
    secondary: '#231E13',
    accent: '#FBBF24',
    quote: 'History explains the present. Technology shapes tomorrow.',
    author: 'Storytelling Desk',
  },
  {
    id: 'quote-compound',
    name: 'Daily Progress',
    category: 'quotes',
    style: 'quote-card',
    primary: '#0A0F14',
    secondary: '#14202B',
    accent: '#38BDF8',
    quote: 'Small daily progress compounds into extraordinary work.',
    author: 'Daily Focus',
  },
  {
    id: 'quote-ship-it',
    name: 'Done Beats Perfect',
    category: 'quotes',
    style: 'quote-card',
    primary: '#0D120F',
    secondary: '#17241D',
    accent: '#4ADE80',
    quote: 'Done and published beats perfect and stuck in drafts.',
    author: 'Ship It',
  },
  {
    id: 'quote-discipline',
    name: 'Discipline & Freedom',
    category: 'quotes',
    style: 'quote-card',
    primary: '#130D0D',
    secondary: '#261717',
    accent: '#FB7185',
    quote: 'Discipline creates the freedom motivation only promises.',
    author: 'Daily Standard',
  },
  {
    id: 'quote-storytelling',
    name: 'Power Of Story',
    category: 'quotes',
    style: 'quote-card',
    primary: '#0D0E14',
    secondary: '#1A1C2B',
    accent: '#818CF8',
    quote: 'People remember the story long after they forget the stats.',
    author: 'Documentary Craft',
  },
  {
    id: 'quote-future',
    name: 'Explain The Future',
    category: 'quotes',
    style: 'quote-card',
    primary: '#081018',
    secondary: '#102032',
    accent: '#22D3EE',
    quote: "Don't just watch the future — explain it, build it, share it.",
    author: 'Tech Creators',
  },
  {
    id: 'quote-day-one',
    name: 'Started At Zero',
    category: 'quotes',
    style: 'quote-card',
    primary: '#100E12',
    secondary: '#201B26',
    accent: '#F472B6',
    quote: 'Every big channel started at zero subscribers and one honest video.',
    author: 'Keep Going',
  },
  {
    id: 'quote-kn-consistency',
    name: 'ನಿರಂತರ ಪರಿಶ್ರಮ (Kannada)',
    category: 'kannada',
    style: 'quote-card',
    primary: '#0A0E15',
    secondary: '#151E30',
    accent: '#38BDF8',
    quote: 'ನಿರಂತರ ಪರಿಶ್ರಮವೇ ದೊಡ್ಡ ಯಶಸ್ಸಿನ ರಹಸ್ಯ.',
    author: 'ಕನ್ನಡ ಪ್ರೇರಣೆ',
  },
  {
    id: 'quote-kn-tech',
    name: 'ಇತಿಹಾಸ & ತಂತ್ರಜ್ಞಾನ',
    category: 'kannada',
    style: 'quote-card',
    primary: '#12100B',
    secondary: '#241D11',
    accent: '#FBBF24',
    quote: 'ಇತಿಹಾಸವು ಇಂದನ್ನು ವಿವರಿಸುತ್ತದೆ. ತಂತ್ರಜ್ಞಾನವು ನಾಳೆಯನ್ನು ರೂಪಿಸುತ್ತದೆ.',
    author: 'SanjaayTechie',
  },
  {
    id: 'quote-kn-start',
    name: 'ಈಗಲೇ ಪ್ರಾರಂಭಿಸಿ',
    category: 'kannada',
    style: 'quote-card',
    primary: '#0D0B14',
    secondary: '#1E1730',
    accent: '#A78BFA',
    quote: 'ಸಿದ್ಧತೆಗಾಗಿ ಕಾಯಬೇಡಿ. ಈಗಲೇ ಪ್ರಾರಂಭಿಸಿ, ಪ್ರತಿದಿನ ಬೆಳೆಯಿರಿ.',
    author: 'ಸ್ಫೂರ್ತಿ',
  },
  {
    id: 'quote-kn-story',
    name: 'ಕಥೆಯ ಶಕ್ತಿ (Storytelling)',
    category: 'kannada',
    style: 'quote-card',
    primary: '#081211',
    secondary: '#122624',
    accent: '#34D399',
    quote: 'ಕಥೆಯ ಶಕ್ತಿ ಎಂದಿಗೂ ಅಳಿಯುವುದಿಲ್ಲ — ನಿಮ್ಮ ಧ್ವನಿಯಿಂದ ಜಗತ್ತನ್ನು ತಲುಪಿ.',
    author: 'ಕನ್ನಡ ಕ್ರಿಯೇಟರ್',
  },
];

export const STICKER_PRESETS: StickerPreset[] = [
  {
    id: 'subscribe',
    name: 'Subscribe Button',
    category: 'engagement',
    defaultW: 0.24,
    defaultH: 0.1,
    description: 'Animated red Subscribe + bell wiggle',
  },
  {
    id: 'like',
    name: 'Like Button',
    category: 'engagement',
    defaultW: 0.16,
    defaultH: 0.1,
    description: 'Animated thumbs-up pop badge',
  },
  {
    id: 'thank-you',
    name: 'Thank You Banner',
    category: 'engagement',
    defaultW: 0.26,
    defaultH: 0.11,
    description: 'Glowing shimmer Thank You card',
  },
  {
    id: 'bell',
    name: 'Hit the Bell',
    category: 'engagement',
    defaultW: 0.18,
    defaultH: 0.1,
    description: 'Ringing notification bell alert',
  },
  {
    id: 'sanjaaytechie-neon',
    name: 'SanjaayTechie Neon',
    category: 'channel',
    defaultW: 0.28,
    defaultH: 0.11,
    description: 'Glowing neon channel badge',
  },
  {
    id: 'follow',
    name: 'Follow Us',
    category: 'engagement',
    defaultW: 0.19,
    defaultH: 0.095,
    description: 'Animated blue Follow button',
  },
  {
    id: 'share',
    name: 'Share This',
    category: 'engagement',
    defaultW: 0.18,
    defaultH: 0.095,
    description: 'Animated Share prompt card',
  },
  {
    id: 'comment',
    name: 'Comment Below',
    category: 'engagement',
    defaultW: 0.24,
    defaultH: 0.1,
    description: 'Chat prompt callout sticker',
  },
  {
    id: 'live-now',
    name: 'LIVE NOW',
    category: 'stream',
    defaultW: 0.16,
    defaultH: 0.085,
    description: 'Pulsing broadcast LIVE badge',
  },
  {
    id: 'new-video',
    name: 'New Video',
    category: 'channel',
    defaultW: 0.21,
    defaultH: 0.095,
    description: 'Fresh upload spotlight tag',
  },
  {
    id: 'tech-tip',
    name: 'Tech Tip',
    category: 'channel',
    defaultW: 0.2,
    defaultH: 0.095,
    description: 'Amber highlight callout card',
  },
  {
    id: 'brb',
    name: 'Be Right Back',
    category: 'stream',
    defaultW: 0.25,
    defaultH: 0.11,
    description: 'Studio intermission badge',
  },
  {
    id: 'qa',
    name: 'Q&A Open',
    category: 'stream',
    defaultW: 0.18,
    defaultH: 0.095,
    description: 'Interactive question banner',
  },
  {
    id: 'bookmark',
    name: 'Save This',
    category: 'engagement',
    defaultW: 0.19,
    defaultH: 0.095,
    description: 'Bookmark reminder sticker',
  },
  {
    id: 'thanks-watching',
    name: 'Thanks for Watching',
    category: 'channel',
    defaultW: 0.3,
    defaultH: 0.11,
    description: 'Smooth outro end-card banner',
  },
  {
    id: 'thumbs-heart',
    name: 'Support Heart',
    category: 'engagement',
    defaultW: 0.14,
    defaultH: 0.12,
    description: 'Beating heart glow sticker',
  },
];

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapQuoteLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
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

/**
 * Renders any of the 16 professional studio, neon channel, or motivational quote backdrops
 * at arbitrary resolution (sharp in thumbnails, 1080p, 4K, 16:9, and 9:16).
 */
export function drawStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  backdropId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  nowMs: number,
  customNeonText?: string,
  quoteStyle?: Partial<QuoteStyleConfig>
) {
  const preset =
    STUDIO_BACKDROPS.find((b) => b.id === backdropId) || STUDIO_BACKDROPS[0];

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base gradient wash
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, preset.primary);
  bg.addColorStop(0.55, preset.secondary);
  bg.addColorStop(1, preset.primary);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Architectural studio wall styling
  if (preset.style === 'neon-wall' || preset.style === 'acoustic-obsidian') {
    const slatCount = Math.max(18, Math.floor(w / (h * 0.042)));
    const slatW = w / slatCount;
    for (let i = 0; i < slatCount; i++) {
      const sx = x + i * slatW;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(sx, y, slatW * 0.3, h);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(sx + slatW * 0.3, y, slatW * 0.08, h);
    }

    // Subtle ceiling cove light
    const cove = ctx.createLinearGradient(x, y, x, y + h * 0.45);
    cove.addColorStop(0, preset.accent + '42');
    cove.addColorStop(1, 'transparent');
    ctx.fillStyle = cove;
    ctx.fillRect(x, y, w, h * 0.45);

    // Subtle side rim lights
    const leftRim = ctx.createRadialGradient(
      x + w * 0.05,
      y + h * 0.5,
      w * 0.02,
      x + w * 0.05,
      y + h * 0.5,
      w * 0.48
    );
    leftRim.addColorStop(0, preset.accent + '35');
    leftRim.addColorStop(1, 'transparent');
    ctx.fillStyle = leftRim;
    ctx.fillRect(x, y, w, h);

    if (preset.style === 'neon-wall') {
      const signText = (customNeonText || preset.neonText || 'SanjaayTechie').trim();
      const pulse = 0.88 + Math.sin(nowMs / 1100) * 0.12;
      const fontSize = Math.min(w * 0.095, h * 0.16);
      const cx = x + w * 0.5;
      const cy = y + h * 0.32;

      // Ambient neon halo behind sign
      const halo = ctx.createRadialGradient(cx, cy, fontSize * 0.1, cx, cy, w * 0.36);
      halo.addColorStop(0, `rgba(34,211,238,${0.32 * pulse})`);
      halo.addColorStop(0.5, `rgba(59,130,246,${0.14 * pulse})`);
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.fillRect(x, y, w, h);

      // Backing acrylic neon frame
      const neonFont = buildCanvasFont(quoteStyle?.fontFamily, fontSize, '700');
      ctx.font = neonFont;
      const textW = Math.min(w * 0.82, ctx.measureText(signText).width);
      const boxW = textW + fontSize * 0.85;
      const boxH = fontSize * 1.65;
      ctx.save();
      roundRectPath(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, fontSize * 0.25);
      ctx.fillStyle = 'rgba(5,9,18,0.45)';
      ctx.fill();
      ctx.strokeStyle = `rgba(34,211,238,${0.72 * pulse})`;
      ctx.lineWidth = Math.max(1.5, fontSize * 0.045);
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = fontSize * 0.45 * pulse;
      ctx.stroke();
      ctx.restore();

      // Glowing neon letters
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = neonFont;
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = fontSize * 0.55 * pulse;
      ctx.fillStyle = '#E0F2FE';
      ctx.fillText(signText, cx, cy + fontSize * 0.03, w * 0.78);
      ctx.shadowColor = '#3B82F6';
      ctx.shadowBlur = fontSize * 0.9 * pulse;
      ctx.fillStyle = quoteStyle?.textColor || '#FFFFFF';
      ctx.fillText(signText, cx, cy + fontSize * 0.03, w * 0.78);
      ctx.restore();

      // Subtle desk horizon reflection bar
      const barY = y + h * 0.86;
      const floorGrad = ctx.createLinearGradient(x, barY, x, y + h);
      floorGrad.addColorStop(0, 'rgba(20,30,48,0.85)');
      floorGrad.addColorStop(1, 'rgba(4,6,11,0.98)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(x, barY, w, h - (barY - y));
      ctx.fillStyle = `rgba(34,211,238,${0.45 * pulse})`;
      ctx.fillRect(x + w * 0.1, barY, w * 0.8, Math.max(1, h * 0.004));
    }
  } else if (preset.style === 'warm-desk' || preset.style === 'crimson-lounge') {
    // Soft architectural bokeh shelves & warm studio accent strips
    for (let i = 0; i < 4; i++) {
      const sy = y + h * (0.2 + i * 0.18);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(x + w * 0.08, sy, w * 0.28, h * 0.015);
      ctx.fillRect(x + w * 0.64, sy, w * 0.28, h * 0.015);
      ctx.fillStyle = preset.accent + '45';
      ctx.fillRect(x + w * 0.08, sy - h * 0.006, w * 0.28, Math.max(1, h * 0.005));
      ctx.fillRect(x + w * 0.64, sy - h * 0.006, w * 0.28, Math.max(1, h * 0.005));
    }
    const glow = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.45,
      w * 0.04,
      x + w * 0.5,
      y + h * 0.45,
      w * 0.58
    );
    glow.addColorStop(0, preset.accent + '2E');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
  } else if (preset.style === 'cyber-hex') {
    // Subtle precision tech grid
    const step = Math.max(24, Math.min(w, h) * 0.07);
    ctx.strokeStyle = preset.accent + '18';
    ctx.lineWidth = 1;
    for (let gx = x; gx <= x + w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let gy = y; gy <= y + h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
    const core = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.35,
      w * 0.02,
      x + w * 0.5,
      y + h * 0.35,
      w * 0.55
    );
    core.addColorStop(0, preset.accent + '38');
    core.addColorStop(1, 'transparent');
    ctx.fillStyle = core;
    ctx.fillRect(x, y, w, h);
  } else if (preset.style === 'emerald-library') {
    // Subtle warm/emerald bokeh lights for calm documentary backdrop
    const orbs = [
      [0.18, 0.25, 0.14],
      [0.82, 0.3, 0.18],
      [0.35, 0.72, 0.12],
      [0.72, 0.68, 0.15],
      [0.5, 0.18, 0.1],
    ];
    for (const [ox, oy, rr] of orbs) {
      const og = ctx.createRadialGradient(
        x + w * ox,
        y + h * oy,
        0,
        x + w * ox,
        y + h * oy,
        Math.min(w, h) * rr
      );
      og.addColorStop(0, preset.accent + '36');
      og.addColorStop(1, 'transparent');
      ctx.fillStyle = og;
      ctx.fillRect(x, y, w, h);
    }
  } else if (preset.style === 'quote-card') {
    // Restrained studio corner light + editorial quote typography
    const spot = ctx.createRadialGradient(
      x + w * 0.22,
      y + h * 0.24,
      w * 0.02,
      x + w * 0.22,
      y + h * 0.24,
      w * 0.68
    );
    spot.addColorStop(0, preset.accent + '28');
    spot.addColorStop(1, 'transparent');
    ctx.fillStyle = spot;
    ctx.fillRect(x, y, w, h);

    // Subtle hairline editorial frame
    const pad = Math.min(w, h) * 0.06;
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = Math.max(1, h * 0.002);
    roundRectPath(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, h * 0.02);
    ctx.stroke();

    // Accent bar above quote
    ctx.fillStyle = preset.accent;
    ctx.fillRect(x + w * 0.44, y + h * 0.29, w * 0.12, Math.max(2, h * 0.006));

    const quote = (quoteStyle?.customQuote?.trim() || preset.quote || '').trim();
    const author = (quoteStyle?.customAuthor?.trim() || preset.author || '').trim();
    const hasKn = isKannadaText(quote);
    const chosenFontId =
      quoteStyle?.fontFamily || (hasKn ? 'noto-sans-kannada' : 'plus-jakarta');
    const fontSize = Math.max(
      10,
      Math.min(w * (hasKn ? 0.041 : 0.045), h * (hasKn ? 0.068 : 0.074))
    );
    ctx.font = buildCanvasFont(chosenFontId, fontSize);
    ctx.fillStyle = quoteStyle?.textColor || '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapQuoteLines(ctx, `“${quote}”`, w * 0.74);
    const lh = fontSize * (hasKn ? 1.48 : 1.32);
    const startY = y + h * 0.49 - ((lines.length - 1) * lh) / 2;
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, x + w * 0.5, startY + idx * lh, w * 0.78);
    });

    if (author) {
      const subSize = Math.max(7, fontSize * 0.42);
      const authorHasKn = isKannadaText(author);
      ctx.font = buildCanvasFont(
        authorHasKn ? 'noto-sans-kannada' : 'dm-sans',
        subSize,
        '500'
      );
      ctx.fillStyle = preset.accent;
      ctx.fillText(
        `— ${author}`,
        x + w * 0.5,
        startY + lines.length * lh + fontSize * 0.35
      );
    }
  }

  // Gentle broadcast edge vignette so foreground screen/webcam pops
  const vig = ctx.createRadialGradient(
    x + w / 2,
    y + h / 2,
    Math.min(w, h) * 0.3,
    x + w / 2,
    y + h / 2,
    Math.max(w, h) * 0.75
  );
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(x, y, w, h);

  ctx.restore();
}

/**
 * Renders animated GIF-style broadcast stickers directly onto the canvas at 60fps
 * so every motion effect appears smoothly inside recordings and live streams.
 */
export function drawAnimatedSticker(
  ctx: CanvasRenderingContext2D,
  stickerId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  nowMs: number,
  customText?: string
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const t = nowMs / 1000;
  const pulse = 1 + Math.sin(t * 4.5) * 0.038;
  const bob = Math.sin(t * 3.2) * (h * 0.04);

  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(pulse, pulse);
  ctx.translate(-w / 2, -h / 2);

  const fontMain = Math.max(10, Math.round(Math.min(h * 0.4, w * 0.145)));

  switch (stickerId) {
    case 'subscribe': {
      roundRectPath(ctx, 0, 0, w, h, h * 0.45);
      ctx.fillStyle = '#DC2626';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(1.5, h * 0.03);
      ctx.stroke();

      // Wiggling bell dot on left
      const wiggle = Math.sin(t * 10) * 0.16;
      ctx.save();
      ctx.translate(h * 0.56, h * 0.5);
      ctx.rotate(wiggle);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -h * 0.04, h * 0.16, Math.PI, 0);
      ctx.lineTo(h * 0.2, h * 0.12);
      ctx.lineTo(-h * 0.2, h * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, h * 0.16, h * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${fontMain}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customText || 'SUBSCRIBE', w * 0.57, h * 0.52, w * 0.68);
      break;
    }

    case 'like': {
      roundRectPath(ctx, 0, 0, w, h, h * 0.42);
      ctx.fillStyle = '#2563EB';
      ctx.fill();
      ctx.strokeStyle = 'rgba(191,219,254,0.6)';
      ctx.lineWidth = Math.max(1.5, h * 0.03);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${fontMain}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customText || '👍 LIKE', w * 0.5, h * 0.52, w * 0.84);
      break;
    }

    case 'thank-you':
    case 'thanks-watching': {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.5, '#1E293B');
      grad.addColorStop(1, '#0F172A');
      roundRectPath(ctx, 0, 0, w, h, h * 0.26);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = Math.max(2, h * 0.04);
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = h * 0.22;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Subtle animated shimmer sweep
      const sweepX = ((t * 0.7) % 1.6 - 0.3) * w;
      ctx.save();
      roundRectPath(ctx, 0, 0, w, h, h * 0.26);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(sweepX, 0, w * 0.16, h);
      ctx.restore();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${Math.round(fontMain * 0.92)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        customText ||
          (stickerId === 'thanks-watching' ? 'THANKS FOR WATCHING!' : 'THANK YOU!'),
        w * 0.5,
        h * 0.52,
        w * 0.88
      );
      break;
    }

    case 'sanjaaytechie-neon': {
      const glowPulse = 0.8 + Math.sin(t * 3.8) * 0.2;
      roundRectPath(ctx, 0, 0, w, h, h * 0.28);
      ctx.fillStyle = 'rgba(7,12,24,0.88)';
      ctx.fill();
      ctx.strokeStyle = `rgba(34,211,238,${glowPulse})`;
      ctx.lineWidth = Math.max(2, h * 0.045);
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = h * 0.32 * glowPulse;
      ctx.stroke();

      ctx.fillStyle = '#E0F2FE';
      ctx.font = `700 ${Math.round(Math.min(h * 0.42, w * 0.12))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customText || 'SanjaayTechie', w * 0.5, h * 0.52, w * 0.88);
      break;
    }

    case 'bell': {
      roundRectPath(ctx, 0, 0, w, h, h * 0.42);
      ctx.fillStyle = '#D97706';
      ctx.fill();
      ctx.strokeStyle = 'rgba(254,243,199,0.65)';
      ctx.lineWidth = Math.max(1.5, h * 0.03);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(fontMain * 0.94)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customText || '🔔 HIT BELL', w * 0.5, h * 0.52, w * 0.86);
      break;
    }

    case 'live-now': {
      const blink = 0.65 + Math.sin(t * 7) * 0.35;
      roundRectPath(ctx, 0, 0, w, h, h * 0.25);
      ctx.fillStyle = '#B91C1C';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = Math.max(1.5, h * 0.03);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${blink})`;
      ctx.beginPath();
      ctx.arc(h * 0.48, h * 0.5, h * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${fontMain}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customText || 'LIVE NOW', w * 0.58, h * 0.52, w * 0.68);
      break;
    }

    case 'thumbs-heart': {
      const heartScale = 1 + Math.abs(Math.sin(t * 4)) * 0.14;
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(heartScale, heartScale);
      const r = Math.min(w, h) * 0.38;
      ctx.shadowColor = '#F43F5E';
      ctx.shadowBlur = r * 0.55;
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.85);
      ctx.bezierCurveTo(-r * 1.35, r * 0.1, -r * 1.25, -r * 1.15, 0, -r * 0.35);
      ctx.bezierCurveTo(r * 1.25, -r * 1.15, r * 1.35, r * 0.1, 0, r * 0.85);
      ctx.fill();
      ctx.restore();
      break;
    }

    default: {
      const styleMap: Record<string, { bg: string; border: string; label: string }> = {
        follow: { bg: '#0284C7', border: '#7DD3FC', label: '➕ FOLLOW' },
        share: { bg: '#0D9488', border: '#5EEAD4', label: '↗ SHARE' },
        comment: { bg: '#1E293B', border: '#60A5FA', label: '💬 COMMENT BELOW' },
        'new-video': { bg: '#7C3AED', border: '#C4B5FD', label: '★ NEW VIDEO' },
        'tech-tip': { bg: '#B45309', border: '#FCD34D', label: '⚡ TECH TIP' },
        brb: { bg: '#111827', border: '#F59E0B', label: 'BE RIGHT BACK' },
        qa: { bg: '#1D4ED8', border: '#93C5FD', label: '❓ Q&A OPEN' },
        bookmark: { bg: '#0F766E', border: '#5EEAD4', label: '🔖 SAVE THIS' },
      };
      const cfg = styleMap[stickerId] || {
        bg: '#1F2937',
        border: '#60A5FA',
        label: customText || 'STICKER',
      };
      roundRectPath(ctx, 0, 0, w, h, h * 0.32);
      ctx.fillStyle = cfg.bg;
      ctx.fill();
      ctx.strokeStyle = cfg.border;
      ctx.lineWidth = Math.max(1.5, h * 0.035);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(fontMain * 0.88)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(customText || cfg.label, w * 0.5, h * 0.52, w * 0.88);
      break;
    }
  }

  ctx.restore();
}
