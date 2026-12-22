export interface StudioFontOption {
  id: string;
  label: string;
  category: 'modern' | 'editorial' | 'kannada' | 'display';
  cssFamily: string;
  weight: string;
  italic?: boolean;
  sample: string;
}

export const STUDIO_FONT_OPTIONS: StudioFontOption[] = [
  {
    id: 'plus-jakarta',
    label: 'Plus Jakarta Sans',
    category: 'modern',
    cssFamily: '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
    weight: '700',
    sample: 'Modern Creator',
  },
  {
    id: 'dm-sans',
    label: 'DM Sans',
    category: 'modern',
    cssFamily: '"DM Sans", "Noto Sans Kannada", sans-serif',
    weight: '600',
    sample: 'Clean Broadcast',
  },
  {
    id: 'space-grotesk',
    label: 'Space Grotesk',
    category: 'modern',
    cssFamily: '"Space Grotesk", "Noto Sans Kannada", sans-serif',
    weight: '600',
    sample: 'Tech Studio',
  },
  {
    id: 'montserrat',
    label: 'Montserrat',
    category: 'modern',
    cssFamily: '"Montserrat", "Noto Sans Kannada", sans-serif',
    weight: '700',
    sample: 'Bold Headline',
  },
  {
    id: 'playfair',
    label: 'Playfair Display',
    category: 'editorial',
    cssFamily: '"Playfair Display", "Noto Serif Kannada", serif',
    weight: '600',
    sample: 'Timeless Wisdom',
  },
  {
    id: 'playfair-italic',
    label: 'Playfair Italic',
    category: 'editorial',
    cssFamily: '"Playfair Display", "Noto Serif Kannada", serif',
    weight: '600',
    italic: true,
    sample: 'Storytelling Quote',
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    category: 'editorial',
    cssFamily: '"Cinzel", "Noto Serif Kannada", serif',
    weight: '700',
    sample: 'HISTORY & LEGACY',
  },
  {
    id: 'oswald',
    label: 'Oswald',
    category: 'display',
    cssFamily: '"Oswald", "Noto Sans Kannada", sans-serif',
    weight: '600',
    sample: 'DOCUMENTARY IMPACT',
  },
  {
    id: 'caveat',
    label: 'Caveat Script',
    category: 'display',
    cssFamily: '"Caveat", "Noto Sans Kannada", cursive',
    weight: '700',
    sample: 'Personal Motivation',
  },
  {
    id: 'jetbrains-mono',
    label: 'JetBrains Mono',
    category: 'display',
    cssFamily: '"JetBrains Mono", "Noto Sans Kannada", monospace',
    weight: '600',
    sample: 'CODE & FUTURE',
  },
  {
    id: 'noto-sans-kannada',
    label: 'Noto Sans Kannada (ಕನ್ನಡ)',
    category: 'kannada',
    cssFamily: '"Noto Sans Kannada", "Plus Jakarta Sans", sans-serif',
    weight: '600',
    sample: 'ನಿರಂತರ ಪರಿಶ್ರಮವೇ ಯಶಸ್ಸು',
  },
  {
    id: 'noto-serif-kannada',
    label: 'Noto Serif Kannada (ಕನ್ನಡ)',
    category: 'kannada',
    cssFamily: '"Noto Serif Kannada", "Playfair Display", serif',
    weight: '600',
    sample: 'ಇತಿಹಾಸ ಮತ್ತು ತಂತ್ರಜ್ಞಾನ',
  },
  {
    id: 'tiro-kannada',
    label: 'Tiro Kannada (ಕನ್ನಡ)',
    category: 'kannada',
    cssFamily: '"Tiro Kannada", "Noto Serif Kannada", serif',
    weight: '400',
    sample: 'ಕಥೆಯ ಶಕ್ತಿ ಎಂದಿಗೂ ಅಳಿಯದು',
  },
];

export interface QuoteStyleConfig {
  fontFamily: string; // one of STUDIO_FONT_OPTIONS ids
  textColor: string;
  customQuote: string;
  customAuthor: string;
}

export const DEFAULT_QUOTE_STYLE: QuoteStyleConfig = {
  fontFamily: 'plus-jakarta',
  textColor: '#F8FAFC',
  customQuote: '',
  customAuthor: '',
};

export function getStudioFontOption(fontId?: string): StudioFontOption {
  return (
    STUDIO_FONT_OPTIONS.find((f) => f.id === fontId) || STUDIO_FONT_OPTIONS[0]
  );
}

export function resolveFontFamily(fontId?: string): string {
  return getStudioFontOption(fontId).cssFamily;
}

export function buildCanvasFont(
  fontId: string | undefined,
  sizePx: number,
  overrideWeight?: string
): string {
  const opt = getStudioFontOption(fontId);
  const stylePart = opt.italic ? 'italic ' : '';
  const weight = overrideWeight || opt.weight || '600';
  return `${stylePart}${weight} ${Math.round(sizePx)}px ${opt.cssFamily}`;
}

export function isKannadaText(text: string): boolean {
  return /[\u0C80-\u0CFF]/.test(text);
}

/** Triggers browser font download so HTML canvas immediately paints the selected font. */
export function ensureStudioFontLoaded(fontId?: string, sample = 'Aa ಕ'): void {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const opt = getStudioFontOption(fontId);
  const spec = `${opt.italic ? 'italic ' : ''}${opt.weight} 24px ${opt.cssFamily}`;
  try {
    void document.fonts.load(spec, sample);
  } catch {
    // ignore unsupported font load calls
  }
}
