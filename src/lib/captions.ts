import type {
  CaptionCorrectionRule,
  CaptionSegment,
  CaptionSettings,
  CaptionStylePresetId,
} from '../types/studio';

export interface CaptionStylePreset {
  id: CaptionStylePresetId;
  name: string;
  description: string;
  textColor: string;
  highlightColor: string;
  bgColor: string;
  bgOpacity: number;
  fontFamily: string;
  uppercase: boolean;
}

export const CAPTION_STYLE_PRESETS: CaptionStylePreset[] = [
  {
    id: 'broadcast-box',
    name: 'Broadcast Box',
    description: 'Clean dark translucent bar with crisp white text',
    textColor: '#F8FAFC',
    highlightColor: '#38BDF8',
    bgColor: '#090C12',
    bgOpacity: 0.82,
    fontFamily: 'plus-jakarta',
    uppercase: false,
  },
  {
    id: 'yellow-cinema',
    name: 'Cinema Yellow',
    description: 'Classic documentary gold subtitles with strong legibility',
    textColor: '#FDE047',
    highlightColor: '#FFFFFF',
    bgColor: '#000000',
    bgOpacity: 0.62,
    fontFamily: 'oswald',
    uppercase: false,
  },
  {
    id: 'neon-pill',
    name: 'Tech Neon',
    description: 'Accent cyan border glow matching SanjaayTechie studio',
    textColor: '#E0F2FE',
    highlightColor: '#22D3EE',
    bgColor: '#08101C',
    bgOpacity: 0.88,
    fontFamily: 'space-grotesk',
    uppercase: false,
  },
  {
    id: 'kannada-clean',
    name: 'Kannada Editorial',
    description: 'Extra-clear spacing tailored for ಕನ್ನಡ script readability',
    textColor: '#FFFFFF',
    highlightColor: '#FBBF24',
    bgColor: '#0D111A',
    bgOpacity: 0.86,
    fontFamily: 'noto-sans-kannada',
    uppercase: false,
  },
  {
    id: 'minimal-shadow',
    name: 'Minimal Shadow',
    description: 'No box background — crisp drop-shadow text over video',
    textColor: '#FFFFFF',
    highlightColor: '#60A5FA',
    bgColor: '#000000',
    bgOpacity: 0,
    fontFamily: 'montserrat',
    uppercase: false,
  },
  {
    id: 'creator-bold',
    name: 'Creator Bold',
    description: 'High-impact uppercase Shorts / Reels caption look',
    textColor: '#FFFFFF',
    highlightColor: '#4ADE80',
    bgColor: '#111827',
    bgOpacity: 0.84,
    fontFamily: 'oswald',
    uppercase: true,
  },
  {
    id: 'crimson-live',
    name: 'On-Air Crimson',
    description: 'Newsroom-style caption bar with red accent edge',
    textColor: '#F8FAFC',
    highlightColor: '#F43F5E',
    bgColor: '#13090C',
    bgOpacity: 0.88,
    fontFamily: 'dm-sans',
    uppercase: false,
  },
  {
    id: 'editorial-serif',
    name: 'History Serif',
    description: 'Elegant serif typography for history & storytelling',
    textColor: '#FEF3C7',
    highlightColor: '#F59E0B',
    bgColor: '#0F0C09',
    bgOpacity: 0.78,
    fontFamily: 'playfair',
    uppercase: false,
  },
];

export const DEFAULT_CORRECTION_RULES: CaptionCorrectionRule[] = [
  { id: 'rule-channel', from: 'sanjay techie', to: 'SanjaayTechie', enabled: true },
  { id: 'rule-channel-2', from: 'sanjay tech', to: 'SanjaayTechie', enabled: true },
  { id: 'rule-studio', from: 'air stage', to: 'AirStage Studio', enabled: true },
  { id: 'rule-kannada', from: 'canara', to: 'Kannada', enabled: true },
];

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  enabled: false,
  language: 'en-IN',
  stylePreset: 'broadcast-box',
  fontFamily: 'plus-jakarta',
  fontSize: 40,
  textColor: '#F8FAFC',
  highlightColor: '#38BDF8',
  bgColor: '#090C12',
  bgOpacity: 0.82,
  position: 'bottom',
  maxLines: 2,
  uppercase: false,
  showOnCanvas: true,
  autoCorrectEnabled: true,
  correctionRules: DEFAULT_CORRECTION_RULES,
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Applies user-defined English and Kannada correction rules to recognized captions.
 * Uses Unicode-aware boundaries for ASCII terms and direct replace for Kannada script.
 */
export function applyCaptionCorrections(
  input: string,
  rules: CaptionCorrectionRule[],
  enabled = true
): string {
  if (!enabled || !input) return input;
  let out = input;
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const from = rule.from.trim();
    if (!from) continue;
    const isAscii = /^[\x20-\x7E]+$/.test(from);
    if (isAscii) {
      const re = new RegExp(`\\b${escapeRegExp(from)}\\b`, 'gi');
      out = out.replace(re, rule.to);
    } else {
      const re = new RegExp(escapeRegExp(from), 'g');
      out = out.replace(re, rule.to);
    }
  }
  return out;
}

export function formatSrtTime(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildSrtFromSegments(segments: CaptionSegment[]): string {
  if (segments.length === 0) return '';
  const origin = segments[0].createdAt;
  return segments
    .map((seg, idx) => {
      const startSec = Math.max(0, (seg.createdAt - origin) / 1000);
      const next = segments[idx + 1];
      const endSec = next
        ? Math.max(startSec + 0.8, (next.createdAt - origin) / 1000 - 0.1)
        : startSec + Math.max(2.2, Math.min(6, seg.text.length * 0.08));
      return `${idx + 1}\n${formatSrtTime(startSec)} --> ${formatSrtTime(endSec)}\n${seg.text.trim()}\n`;
    })
    .join('\n');
}

export function buildTxtFromSegments(segments: CaptionSegment[]): string {
  return segments.map((s) => s.text.trim()).filter(Boolean).join('\n');
}
