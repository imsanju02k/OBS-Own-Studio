export type AspectRatio = '16:9' | '9:16';

export type ResolutionPreset = '720p' | '1080p' | '1440p' | '4k';

export type FrameRate = 30 | 60;

export type SourceType =
  | 'screen'
  | 'webcam'
  | 'video'
  | 'image'
  | 'overlay'
  | 'text'
  | 'color';

export type OverlayWidgetType =
  | 'lower-third'
  | 'ticker'
  | 'countdown'
  | 'live-badge'
  | 'browser-url';

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'dip-black'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'wipe-left'
  | 'wipe-right'
  | 'iris'
  | 'stinger';

export type TransitionEasing = 'ease-out' | 'ease-in-out' | 'linear';

export interface TransitionConfig {
  type: TransitionType;
  durationMs: number;
  easing: TransitionEasing;
  stingerColor: string;
}

export interface SourceFitMode {
  mode: 'cover' | 'contain' | 'stretch';
}

export interface StudioSource {
  id: string;
  name: string;
  type: SourceType;
  /** Normalized coordinates (0..1) relative to canvas width/height */
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  borderRadius: number;
  mirror: boolean;
  shadow: boolean;
  fit: 'cover' | 'contain' | 'stretch';
  /** Media / appearance settings */
  color?: string;
  gradientEnd?: string;
  assetUrl?: string;
  deviceId?: string;
  text?: string;
  subText?: string;
  textColor?: string;
  accentColor?: string;
  fontSize?: number;
  textAlign?: 'left' | 'center' | 'right';
  /** Overlay widget settings */
  overlayWidget?: OverlayWidgetType;
  overlayUrl?: string;
  countdownSeconds?: number;
  countdownTargetTs?: number;
  loopVideo?: boolean;
  muted?: boolean;
}

export interface StudioScene {
  id: string;
  name: string;
  sources: StudioSource[];
}

export interface AudioChannelSettings {
  id: 'mic' | 'system' | 'media' | 'master';
  label: string;
  gain: number; // 0 to 2 (0% to 200%)
  muted: boolean;
  pan: number; // -1 to 1
  highPass?: boolean;
  compressor?: boolean;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
  autoGainControl?: boolean;
  monitoring?: boolean;
}

export type StreamPlatform = 'youtube' | 'twitch' | 'whip' | 'custom-rtmp';

export interface StreamDestination {
  id: string;
  name: string;
  platform: StreamPlatform;
  enabled: boolean;
  url: string;
  streamKey: string;
  status: 'idle' | 'connecting' | 'live' | 'ready-relay' | 'error';
  lastError?: string;
}

export interface OutputSettings {
  aspectRatio: AspectRatio;
  resolution: ResolutionPreset;
  fps: FrameRate;
  videoBitrateMbps: number;
  audioBitrateKbps: 128 | 192 | 320;
  preferredCodec: 'auto' | 'vp9' | 'vp8' | 'h264' | 'mp4';
  relayUrl: string;
}

export interface RecordingEntry {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  resolutionLabel: string;
  createdAt: number;
}

export interface CanvasDimensions {
  width: number;
  height: number;
  label: string;
}

export function getCanvasDimensions(
  aspectRatio: AspectRatio,
  resolution: ResolutionPreset
): CanvasDimensions {
  const shortSideMap: Record<ResolutionPreset, number> = {
    '720p': 720,
    '1080p': 1080,
    '1440p': 1440,
    '4k': 2160,
  };
  const longSideMap: Record<ResolutionPreset, number> = {
    '720p': 1280,
    '1080p': 1920,
    '1440p': 2560,
    '4k': 3840,
  };
  const shortSide = shortSideMap[resolution];
  const longSide = longSideMap[resolution];
  const resTag = resolution === '4k' ? '4K UHD' : resolution.toUpperCase();

  if (aspectRatio === '9:16') {
    return {
      width: shortSide,
      height: longSide,
      label: `${shortSide}×${longSide} (${resTag} 9:16)`,
    };
  }
  return {
    width: longSide,
    height: shortSide,
    label: `${longSide}×${shortSide} (${resTag} 16:9)`,
  };
}
