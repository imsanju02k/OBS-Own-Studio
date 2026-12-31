export type AspectRatio = '16:9' | '9:16';

export type ResolutionPreset = '720p' | '1080p' | '1440p' | '4k';

export type FrameRate = 30 | 60;

export type SourceType =
  | 'screen'
  | 'webcam'
  | 'audio-input'
  | 'video'
  | 'image'
  | 'overlay'
  | 'text'
  | 'sticker'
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

export type SourceMaskShape =
  | 'none'
  | 'rounded'
  | 'circle'
  | 'oval'
  | 'squircle'
  | 'hexagon'
  | 'diamond'
  | 'arch';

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
  /** Mask shape & crop/zoom framing */
  maskShape?: SourceMaskShape;
  maskZoom?: number; // 1.0 to 3.0
  maskPanX?: number; // -50 to 50 (% offset)
  maskPanY?: number; // -50 to 50 (% offset)
  borderWidth?: number; // 0 to 16 px (at 1080p baseline)
  borderColor?: string;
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
  overlayHasLiveStream?: boolean;
  countdownSeconds?: number;
  countdownTargetTs?: number;
  loopVideo?: boolean;
  muted?: boolean;
  /** Audio Input source mixer settings */
  audioGain?: number; // 0 to 1.5
  audioPan?: number; // -1 to 1
  /** Studio Backdrop & Animated Sticker identifiers */
  backdropId?: string;
  stickerId?: string;
  /** Font style & quote overrides (English + Kannada) */
  fontFamily?: string;
  quoteText?: string;
  quoteAuthor?: string;
  quoteColor?: string;
  /** Single-camera studio lighting, AI background replacement & virtual PTZ angles */
  cameraSettings?: CameraLightingSettings;
}

export type CameraBgMode = 'none' | 'blur' | 'studio';

export type CameraLightingPresetId =
  | 'natural'
  | 'studio-key'
  | 'warm-creator'
  | 'cool-tech'
  | 'cinema-dark'
  | 'bright-vlog'
  | 'documentary'
  | 'custom';

export type CameraAngleId =
  | 'wide'
  | 'medium'
  | 'close'
  | 'left'
  | 'right'
  | 'cinema';

export interface CameraLightingSettings {
  enabled: boolean;
  lightingPreset: CameraLightingPresetId;
  brightness: number; // 60..170 (%)
  contrast: number; // 70..160 (%)
  saturation: number; // 0..180 (%)
  warmth: number; // -50..50 (cool to warm)
  keyLight: number; // 0..100 (soft studio face glow)
  vignette: number; // 0..100 (cinematic edge darkening)
  bgMode: CameraBgMode;
  bgBlurPx: number; // 4..28
  bgBackdropId: string; // one of STUDIO_BACKDROPS ids
  ptzEnabled?: boolean; // Enable/disable single-camera PTZ angle cuts
  angle: CameraAngleId;
  autoDirector: boolean;
  autoDirectorSec: 6 | 10 | 15;
}

export type CaptionLanguage = 'en-IN' | 'en-US' | 'kn-IN';

export type CaptionStylePresetId =
  | 'broadcast-box'
  | 'yellow-cinema'
  | 'neon-pill'
  | 'kannada-clean'
  | 'minimal-shadow'
  | 'creator-bold'
  | 'crimson-live'
  | 'editorial-serif';

export interface CaptionCorrectionRule {
  id: string;
  from: string;
  to: string;
  enabled: boolean;
}

export interface CaptionSettings {
  enabled: boolean;
  language: CaptionLanguage;
  stylePreset: CaptionStylePresetId;
  fontFamily: string;
  fontSize: number; // px at 1080p baseline
  textColor: string;
  highlightColor: string;
  bgColor: string;
  bgOpacity: number; // 0..1
  position: 'bottom' | 'lower-middle' | 'top';
  maxLines: 1 | 2 | 3;
  uppercase: boolean;
  showOnCanvas: boolean;
  autoCorrectEnabled: boolean;
  correctionRules: CaptionCorrectionRule[];
}

export interface CaptionSegment {
  id: string;
  text: string;
  rawText: string;
  language: CaptionLanguage;
  createdAt: number;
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

export type VoicePresetId =
  | 'documentary'
  | 'tech-explainer'
  | 'podcast-pro'
  | 'livestream-pro'
  | 'heartfelt-story'
  | 'keynote-stage'
  | 'history-epic'
  | 'storytelling'
  | 'isolated-voice'
  | 'kannada-clarity'
  | 'deep-radio'
  | 'crisp-studio'
  | 'warm-broadcast'
  | 'natural'
  | 'custom';

export interface VoiceEnhancementSettings {
  enabled: boolean;
  preset: VoicePresetId;
  highPassHz: number; // 20..180
  lowPassHz: number; // 7000..20000
  lowWarmthDb: number; // -6..10 @ 150 Hz
  mudCutDb: number; // -8..4 @ 320 Hz
  presenceDb: number; // -6..10 @ 3200 Hz
  airDb: number; // -6..8 @ 10000 Hz
  warmthDrive: number; // 0..100 (% subtle tube saturation)
  compression: number; // 0..100 (% broadcast punch & leveling)
  deEsser: boolean;
  noiseGate: boolean;
  noiseGateThresholdDb: number; // -65..-22
  noiseCancelStrength: number; // 0..100 (adaptive noise floor & spectral suppression)
  voiceFocus: boolean; // Prioritize close vocal formants over distant voices & room noise
  muteOtherAudioWhileMic: boolean; // Voice-only mode: silence system & media buses
  outputBoost: number; // 0.5..2.2 (linear makeup gain)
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
