import type {
  CameraAngleId,
  CameraLightingPresetId,
  CameraLightingSettings,
} from '../types/studio';

export const DEFAULT_CAMERA_SETTINGS: CameraLightingSettings = {
  enabled: true,
  lightingPreset: 'studio-key',
  brightness: 112,
  contrast: 108,
  saturation: 108,
  warmth: 12,
  keyLight: 26,
  vignette: 28,
  bgMode: 'none',
  bgBlurPx: 14,
  bgBackdropId: 'sanjaaytechie-neon',
  ptzEnabled: false,
  angle: 'medium',
  autoDirector: false,
  autoDirectorSec: 10,
};

export interface CameraLightingPreset {
  id: Exclude<CameraLightingPresetId, 'custom'>;
  name: string;
  description: string;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  keyLight: number;
  vignette: number;
}

export const CAMERA_LIGHTING_PRESETS: CameraLightingPreset[] = [
  {
    id: 'studio-key',
    name: 'Studio Key',
    description: 'Balanced key light & lifted shadows for indoor rooms',
    brightness: 116,
    contrast: 110,
    saturation: 108,
    warmth: 12,
    keyLight: 30,
    vignette: 32,
  },
  {
    id: 'warm-creator',
    name: 'Warm Creator',
    description: 'Golden skin tones & soft podcast glow',
    brightness: 112,
    contrast: 108,
    saturation: 114,
    warmth: 26,
    keyLight: 34,
    vignette: 38,
  },
  {
    id: 'documentary',
    name: 'Documentary',
    description: 'Crisp storytelling contrast with deep subtle edges',
    brightness: 106,
    contrast: 118,
    saturation: 96,
    warmth: 6,
    keyLight: 22,
    vignette: 48,
  },
  {
    id: 'cool-tech',
    name: 'Cool Tech',
    description: 'Clean modern slate tone for tech reviews & coding',
    brightness: 114,
    contrast: 112,
    saturation: 104,
    warmth: -14,
    keyLight: 24,
    vignette: 30,
  },
  {
    id: 'bright-vlog',
    name: 'Bright Vlog',
    description: 'Lifted airy look for dim bedrooms or late-night shoots',
    brightness: 128,
    contrast: 106,
    saturation: 112,
    warmth: 8,
    keyLight: 42,
    vignette: 14,
  },
  {
    id: 'cinema-dark',
    name: 'Cinema Dark',
    description: 'Rich contrast with dramatic spotlight focus',
    brightness: 98,
    contrast: 124,
    saturation: 92,
    warmth: 10,
    keyLight: 28,
    vignette: 62,
  },
  {
    id: 'natural',
    name: 'Natural',
    description: 'Clean ungraded camera signal',
    brightness: 100,
    contrast: 100,
    saturation: 100,
    warmth: 0,
    keyLight: 0,
    vignette: 0,
  },
];

export interface CameraAnglePreset {
  id: CameraAngleId;
  name: string;
  shortLabel: string;
  zoom: number;
  panX: number; // % offset
  panY: number; // % offset
  description: string;
}

export const CAMERA_ANGLE_PRESETS: CameraAnglePreset[] = [
  {
    id: 'wide',
    name: 'Wide Shot',
    shortLabel: 'Wide 1.0×',
    zoom: 1.0,
    panX: 0,
    panY: 0,
    description: 'Full camera frame',
  },
  {
    id: 'medium',
    name: 'Medium Shot',
    shortLabel: 'Med 1.28×',
    zoom: 1.28,
    panX: 0,
    panY: -5,
    description: 'Chest-up creator frame (hides wall clutter)',
  },
  {
    id: 'close',
    name: 'Close-Up',
    shortLabel: 'Close 1.58×',
    zoom: 1.58,
    panX: 0,
    panY: -10,
    description: 'Tight documentary storytelling frame',
  },
  {
    id: 'left',
    name: 'Left Angle',
    shortLabel: 'Left 1.35×',
    zoom: 1.35,
    panX: 11,
    panY: -6,
    description: 'Leaves room on right for text or screen',
  },
  {
    id: 'right',
    name: 'Right Angle',
    shortLabel: 'Right 1.35×',
    zoom: 1.35,
    panX: -11,
    panY: -6,
    description: 'Leaves room on left for text or screen',
  },
  {
    id: 'cinema',
    name: 'Cinema Crop',
    shortLabel: 'Cine 1.42×',
    zoom: 1.42,
    panX: 0,
    panY: -13,
    description: 'Dramatic head-and-shoulders framing',
  },
];

export const AUTO_DIRECTOR_SEQUENCE: CameraAngleId[] = [
  'medium',
  'close',
  'left',
  'wide',
  'right',
  'medium',
];

export function buildCameraFilterCss(cam: CameraLightingSettings | undefined): string {
  if (!cam || !cam.enabled) return 'none';
  const parts: string[] = [];
  if (cam.brightness !== 100) parts.push(`brightness(${cam.brightness}%)`);
  if (cam.contrast !== 100) parts.push(`contrast(${cam.contrast}%)`);
  if (cam.saturation !== 100) parts.push(`saturate(${cam.saturation}%)`);
  if (cam.warmth > 0) {
    parts.push(`sepia(${Math.min(28, Math.round(cam.warmth * 0.48))}%)`);
  } else if (cam.warmth < 0) {
    parts.push(`hue-rotate(${Math.round(cam.warmth * 0.35)}deg)`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export interface HardwareCapInfo {
  key:
    | 'brightness'
    | 'contrast'
    | 'saturation'
    | 'sharpness'
    | 'colorTemperature'
    | 'exposureCompensation'
    | 'zoom';
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
}

/** Reads real UVC hardware camera controls supported by the connected webcam driver */
export function getHardwareCameraCapabilities(
  track: MediaStreamTrack | null | undefined
): HardwareCapInfo[] {
  if (!track || typeof track.getCapabilities !== 'function') return [];
  try {
    const caps = track.getCapabilities() as Record<
      string,
      { min?: number; max?: number; step?: number } | undefined
    >;
    const settings = (track.getSettings ? track.getSettings() : {}) as Record<
      string,
      number | undefined
    >;
    const specs: Array<{ key: HardwareCapInfo['key']; label: string }> = [
      { key: 'brightness', label: 'Hardware Brightness' },
      { key: 'contrast', label: 'Hardware Contrast' },
      { key: 'saturation', label: 'Hardware Saturation' },
      { key: 'sharpness', label: 'Hardware Sharpness' },
      { key: 'colorTemperature', label: 'Color Temperature' },
      { key: 'exposureCompensation', label: 'Exposure Comp.' },
      { key: 'zoom', label: 'Optical Zoom' },
    ];
    const out: HardwareCapInfo[] = [];
    for (const s of specs) {
      const c = caps[s.key];
      if (!c || typeof c.min !== 'number' || typeof c.max !== 'number') continue;
      if (c.max <= c.min) continue;
      out.push({
        key: s.key,
        label: s.label,
        min: c.min,
        max: c.max,
        step: typeof c.step === 'number' && c.step > 0 ? c.step : (c.max - c.min) / 40,
        value:
          typeof settings[s.key] === 'number'
            ? (settings[s.key] as number)
            : (c.min + c.max) / 2,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function applyHardwareCameraControl(
  track: MediaStreamTrack | null | undefined,
  key: HardwareCapInfo['key'],
  value: number
): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({
      advanced: [{ [key]: value } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Analyzes a video frame's average luminance & color balance to recommend
 * automatic studio lighting correction for dim or cool-flat rooms.
 */
export function analyzeVideoAutoLighting(
  video: HTMLVideoElement
): Pick<CameraLightingSettings, 'brightness' | 'contrast' | 'saturation' | 'warmth' | 'keyLight' | 'vignette'> {
  try {
    const sampleW = 64;
    const sampleH = 36;
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no ctx');
    ctx.drawImage(video, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

    let sumLuma = 0;
    let sumR = 0;
    let sumB = 0;
    const count = sampleW * sampleH;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      sumLuma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumR += r;
      sumB += b;
    }
    const avgLuma = sumLuma / count; // 0..255
    const avgR = sumR / count;
    const avgB = sumB / count;

    // Target studio mid-brightness around ~124/255
    const brightness = Math.round(
      Math.max(92, Math.min(148, 100 + (126 - avgLuma) * 0.78))
    );
    // Lift contrast slightly when room looks flat
    const contrast = avgLuma < 105 ? 116 : avgLuma > 165 ? 106 : 112;
    // Counteract cool blue indoor walls (like cyan/teal walls) with warm studio skin correction
    const coolBias = avgB - avgR;
    const warmth = Math.round(Math.max(0, Math.min(34, 8 + coolBias * 0.42)));
    const saturation = Math.round(Math.max(102, Math.min(120, 110)));
    const keyLight = Math.round(Math.max(18, Math.min(44, 24 + (125 - avgLuma) * 0.25)));

    return {
      brightness,
      contrast,
      saturation,
      warmth,
      keyLight,
      vignette: 36,
    };
  } catch {
    return {
      brightness: 116,
      contrast: 110,
      saturation: 108,
      warmth: 16,
      keyLight: 30,
      vignette: 34,
    };
  }
}
