import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Camera,
  Columns2,
  Copy,
  Disc,
  Eye,
  EyeOff,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Lock,
  Mic,
  Monitor,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import {
  getCanvasDimensions,
  type AspectRatio,
  type AudioChannelSettings,
  type CaptionSegment,
  type CaptionSettings,
  type FrameRate,
  type OutputSettings,
  type RecordingEntry,
  type ResolutionPreset,
  type StreamDestination,
  type StudioScene,
  type StudioSource,
  type TransitionConfig,
  type VoiceEnhancementSettings,
  type VoicePresetId,
} from './types/studio';
import {
  DEFAULT_AUDIO_CHANNELS,
  DEFAULT_DESTINATIONS,
  DEFAULT_OUTPUT_SETTINGS,
  DEFAULT_TRANSITION,
  DEFAULT_VOICE_FX,
  VOICE_PRESETS,
  createInitialScenes,
} from './lib/defaultScenes';
import {
  exportStudioJson,
  loadStudioState,
  saveStudioState,
} from './lib/persistence';
import {
  createMediaRegistry,
  drawLiveCaptions,
  getMaskClipStyle,
  renderSceneToCanvas,
  renderTransitionFrame,
} from './lib/canvasCompositor';
import { StudioAudioEngine } from './lib/audioEngine';
import {
  formatBytes,
  formatTimecode,
  getRecordingMimeCandidates,
  startRelayMultistream,
  startWhipStream,
  type RelaySession,
  type WhipSession,
} from './lib/streamEngine';
import { AudioMixerDock } from './components/AudioMixerDock';
import { SourcePropertiesPanel } from './components/SourcePropertiesPanel';
import { TransitionPanel } from './components/TransitionPanel';
import { AddSourceModal, type AddSourceChoice } from './components/AddSourceModal';
import { StreamOutputModal } from './components/StreamOutputModal';
import { VirtualCameraModal } from './components/VirtualCameraModal';
import { VoiceStudioModal } from './components/VoiceStudioModal';
import { BackdropStickerModal } from './components/BackdropStickerModal';
import { CameraControlModal } from './components/CameraControlModal';
import { CaptionsModal } from './components/CaptionsModal';
import { TeleprompterOverlay } from './components/TeleprompterOverlay';
import { PWAInstallButton } from './components/PWAInstallButton';
import type { StickerPreset, StudioBackdropPreset } from './lib/studioAssets';
import {
  DEFAULT_QUOTE_STYLE,
  ensureStudioFontLoaded,
  type QuoteStyleConfig,
} from './lib/studioFonts';
import {
  applyCaptionCorrections,
  DEFAULT_CAPTION_SETTINGS,
} from './lib/captions';
import {
  AUTO_DIRECTOR_SEQUENCE,
  DEFAULT_CAMERA_SETTINGS,
} from './lib/cameraPresets';
import type { CameraLightingSettings } from './types/studio';

type DragMode = 'move' | 'resize';

interface DragState {
  sourceId: string;
  mode: DragMode;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  rectW: number;
  rectH: number;
}

interface ActiveTransition {
  fromCanvas: HTMLCanvasElement;
  toCanvas: HTMLCanvasElement;
  startedAt: number;
  config: TransitionConfig;
}

function SourceIcon({ type }: { type: StudioSource['type'] }) {
  switch (type) {
    case 'screen':
      return <Monitor className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />;
    case 'webcam':
      return <Camera className="w-3.5 h-3.5 text-[#A7F3D0] shrink-0" />;
    case 'audio-input':
      return <Mic className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />;
    case 'video':
      return <Film className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />;
    case 'image':
      return <ImageIcon className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />;
    case 'overlay':
      return <Globe className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />;
    case 'text':
      return <Type className="w-3.5 h-3.5 text-[#E5E7EB] shrink-0" />;
    case 'sticker':
      return <Sparkles className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />;
    default:
      return <Palette className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />;
  }
}

export default function App() {
  // Load persisted studio state once
  const initialState = useMemo(() => loadStudioState(), []);

  const [scenes, setScenes] = useState<StudioScene[]>(() => {
    const loaded =
      initialState?.scenes && initialState.scenes.length > 0
        ? initialState.scenes
        : createInitialScenes();
    return loaded.map((scene) => ({
      ...scene,
      sources: scene.sources.map((src) => ({
        ...src,
        overlayHasLiveStream: false,
      })),
    }));
  });
  const [programSceneId, setProgramSceneId] = useState<string>(
    () =>
      (initialState?.scenes && initialState.scenes[0]?.id) || 'scene-main'
  );
  const [previewSceneId, setPreviewSceneId] = useState<string>(
    () =>
      (initialState?.scenes &&
        (initialState.scenes[1]?.id || initialState.scenes[0]?.id)) ||
      'scene-screen-cam'
  );
  const [studioMode, setStudioMode] = useState<boolean>(false);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [editingSceneId, setEditingSceneId] = useState<string | null>(null);
  const [editingSceneName, setEditingSceneName] = useState('');

  const [transition, setTransition] = useState<TransitionConfig>(
    () => initialState?.transition ?? DEFAULT_TRANSITION
  );
  const [audioChannels, setAudioChannels] = useState<
    Record<'mic' | 'system' | 'media' | 'master', AudioChannelSettings>
  >(() => initialState?.audioChannels ?? DEFAULT_AUDIO_CHANNELS);
  const [voiceFx, setVoiceFx] = useState<VoiceEnhancementSettings>(() =>
    initialState?.voiceFx
      ? { ...DEFAULT_VOICE_FX, ...initialState.voiceFx }
      : DEFAULT_VOICE_FX
  );
  const [destinations, setDestinations] = useState<StreamDestination[]>(
    () => initialState?.destinations ?? DEFAULT_DESTINATIONS
  );
  const [outputSettings, setOutputSettings] = useState<OutputSettings>(
    () => initialState?.outputSettings ?? DEFAULT_OUTPUT_SETTINGS
  );

  // Hardware devices
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState('');
  const [selectedOutputId, setSelectedOutputId] = useState('');
  const [micActive, setMicActive] = useState(false);
  const [extraMicActiveMap, setExtraMicActiveMap] = useState<
    Record<string, boolean>
  >({});

  // Modals & Clean Output
  const [showAddSource, setShowAddSource] = useState(false);
  const [streamModalOpen, setStreamModalOpen] = useState(false);
  const [streamModalTab, setStreamModalTab] = useState<
    'destinations' | 'video' | 'recordings'
  >('destinations');
  const [showVirtualCam, setShowVirtualCam] = useState(false);
  const [showVoiceStudio, setShowVoiceStudio] = useState(false);
  const [showCameraControl, setShowCameraControl] = useState(false);
  const [showCaptionsModal, setShowCaptionsModal] = useState(false);
  const [showTeleprompter, setShowTeleprompter] = useState(false);
  const [voiceRecActive, setVoiceRecActive] = useState(false);
  const [voiceRecPaused, setVoiceRecPaused] = useState(false);
  const [showBackdropModal, setShowBackdropModal] = useState(false);
  const [backdropModalTab, setBackdropModalTab] = useState<'backdrops' | 'stickers'>('backdrops');
  const [channelName, setChannelName] = useState<string>(() => {
    try {
      return localStorage.getItem('airstage_channel_name_v1') || 'SanjaayTechie';
    } catch {
      return 'SanjaayTechie';
    }
  });
  const [quoteStyle, setQuoteStyle] = useState<QuoteStyleConfig>(() => {
    try {
      const raw = localStorage.getItem('airstage_quote_style_v1');
      if (raw) return { ...DEFAULT_QUOTE_STYLE, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_QUOTE_STYLE;
  });
  const [captionSettings, setCaptionSettings] = useState<CaptionSettings>(() => {
    try {
      const raw = localStorage.getItem('airstage_captions_v1');
      if (raw) return { ...DEFAULT_CAPTION_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_CAPTION_SETTINGS;
  });
  const [liveCaptionText, setLiveCaptionText] = useState('');
  const [captionSegments, setCaptionSegments] = useState<CaptionSegment[]>([]);
  const [captionListening, setCaptionListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [cleanOutputMode, setCleanOutputMode] = useState(false);
  const [pipActive, setPipActive] = useState(false);
  const [mobileDockTab, setMobileDockTab] = useState<
    'scenes' | 'sources' | 'properties' | 'audio' | 'transitions'
  >('scenes');

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordBytes, setRecordBytes] = useState(0);
  const [recordings, setRecordings] = useState<RecordingEntry[]>([]);
  const [recordPromptOpen, setRecordPromptOpen] = useState(false);
  const [unboundOverlayId, setUnboundOverlayId] = useState<string | null>(null);

  // Live streaming state
  const [isLive, setIsLive] = useState(false);
  const [streamSeconds, setStreamSeconds] = useState(0);
  const [measuredFps, setMeasuredFps] = useState(0);

  // Subtle inline notice bar
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'warn' | 'ok' } | null>(null);

  const showNotice = useCallback((text: string, tone: 'info' | 'warn' | 'ok' = 'info') => {
    setNotice({ text, tone });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4200);
    return () => clearTimeout(t);
  }, [notice]);

  // Refs for high-performance zero-lag rendering loop
  const programCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const stageCaptureStreamRef = useRef<MediaStream | null>(null);
  const stageRecordRafRef = useRef<number>(0);
  const stageRecordVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoSinkRef = useRef<HTMLDivElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRegistryRef = useRef(createMediaRegistry());
  const activeStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const audioEngineRef = useRef<StudioAudioEngine | null>(null);
  if (!audioEngineRef.current) {
    audioEngineRef.current = new StudioAudioEngine(DEFAULT_AUDIO_CHANNELS, voiceFx);
  }
  const transitionRef = useRef<ActiveTransition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordPausedAccumRef = useRef<number>(0);
  const recordPauseStartedRef = useRef<number>(0);
  const streamStartRef = useRef<number>(0);
  const whipSessionsRef = useRef<WhipSession[]>([]);
  const relaySessionRef = useRef<RelaySession | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFileTypeRef = useRef<'image' | 'video' | null>(null);

  // Mirror state into refs for animation loop
  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;
  const programSceneIdRef = useRef(programSceneId);
  programSceneIdRef.current = programSceneId;
  const previewSceneIdRef = useRef(previewSceneId);
  previewSceneIdRef.current = previewSceneId;
  const studioModeRef = useRef(studioMode);
  studioModeRef.current = studioMode;
  const selectedSourceIdRef = useRef(selectedSourceId);
  selectedSourceIdRef.current = selectedSourceId;
  const outputSettingsRef = useRef(outputSettings);
  outputSettingsRef.current = outputSettings;
  const cleanOutputModeRef = useRef(cleanOutputMode);
  cleanOutputModeRef.current = cleanOutputMode;
  const quoteStyleRef = useRef(quoteStyle);
  quoteStyleRef.current = quoteStyle;
  const captionSettingsRef = useRef(captionSettings);
  captionSettingsRef.current = captionSettings;
  const liveCaptionTextRef = useRef(liveCaptionText);
  liveCaptionTextRef.current = liveCaptionText;
  const captionListeningRef = useRef(false);
  const speechRecRef = useRef<{ stop: () => void; abort: () => void } | null>(null);

  const dims = useMemo(
    () => getCanvasDimensions(outputSettings.aspectRatio, outputSettings.resolution),
    [outputSettings.aspectRatio, outputSettings.resolution]
  );

  // Persist changes to localStorage
  useEffect(() => {
    saveStudioState({
      scenes,
      transition,
      audioChannels,
      voiceFx,
      destinations,
      outputSettings,
    });
  }, [scenes, transition, audioChannels, voiceFx, destinations, outputSettings]);

  // Apply audio changes to engine
  useEffect(() => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    (Object.keys(audioChannels) as Array<'mic' | 'system' | 'media' | 'master'>).forEach(
      (id) => engine.applySettings(audioChannels[id])
    );
  }, [audioChannels]);

  // Apply live podcast voice enhancement settings to engine
  useEffect(() => {
    audioEngineRef.current?.applyVoiceFx(voiceFx);
  }, [voiceFx]);

  const handleSelectVoicePreset = useCallback(
    (presetId: Exclude<VoicePresetId, 'custom'>) => {
      const def = VOICE_PRESETS.find((p) => p.id === presetId);
      if (!def) return;
      setVoiceFx({
        enabled: true,
        preset: presetId,
        ...def.settings,
      });
    },
    []
  );

  const voiceFxPresetLabel = useMemo(() => {
    if (voiceFx.preset === 'custom') return 'Custom Voice';
    return VOICE_PRESETS.find((p) => p.id === voiceFx.preset)?.name ?? 'Podcast Pro';
  }, [voiceFx.preset]);

  // Device enumeration (deduplicated & auto-updated on USB/Bluetooth plug-in)
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const rawInputs = devices.filter((d) => d.kind === 'audioinput');
      setAudioInputs(rawInputs);
      setAudioOutputs(devices.filter((d) => d.kind === 'audiooutput'));
      setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
    } catch {
      // Ignore permission restrictions
    }
  }, []);

  // Unlocks full microphone hardware names & detects extra USB/headset/Bluetooth mics
  const scanAndUnlockMics = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      await refreshDevices();
      return;
    }
    try {
      const devicesBefore = await navigator.mediaDevices.enumerateDevices();
      const hasBlankLabels = devicesBefore
        .filter((d) => d.kind === 'audioinput')
        .some((d) => !d.label);
      if (hasBlankLabels || devicesBefore.filter((d) => d.kind === 'audioinput').length <= 1) {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
        probe.getTracks().forEach((t) => t.stop());
      }
      const devicesAfter = await navigator.mediaDevices.enumerateDevices();
      const mics = devicesAfter.filter((d) => d.kind === 'audioinput');
      setAudioInputs(mics);
      setAudioOutputs(devicesAfter.filter((d) => d.kind === 'audiooutput'));
      setVideoDevices(devicesAfter.filter((d) => d.kind === 'videoinput'));
      showNotice(
        `Detected ${mics.length} microphone input${mics.length === 1 ? '' : 's'}.`,
        'ok'
      );
    } catch {
      await refreshDevices();
      showNotice('Allow microphone permission to list all device names.', 'warn');
    }
  }, [refreshDevices, showNotice]);

  useEffect(() => {
    void refreshDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshDevices();
    };
    md.addEventListener('devicechange', onDeviceChange);
    return () => {
      md.removeEventListener('devicechange', onDeviceChange);
    };
  }, [refreshDevices]);

  // All unique Audio Input (extra mic) sources across scenes
  const extraMicSources = useMemo(() => {
    const seen = new Set<string>();
    const list: StudioSource[] = [];
    for (const scene of scenes) {
      for (const src of scene.sources) {
        if (src.type === 'audio-input' && !seen.has(src.id)) {
          seen.add(src.id);
          list.push(src);
        }
      }
    }
    return list;
  }, [scenes]);

  // Active scene references
  const editableSceneId = studioMode ? previewSceneId : programSceneId;
  const editableScene = useMemo(
    () => scenes.find((s) => s.id === editableSceneId) || scenes[0],
    [scenes, editableSceneId]
  );
  const programScene = useMemo(
    () => scenes.find((s) => s.id === programSceneId) || scenes[0],
    [scenes, programSceneId]
  );
  const selectedSource = useMemo(
    () =>
      editableScene?.sources.find((s) => s.id === selectedSourceId) ?? null,
    [editableScene, selectedSourceId]
  );

  // Cleanup all streams on unmount
  useEffect(() => {
    return () => {
      activeStreamsRef.current.forEach((stream) =>
        stream.getTracks().forEach((t) => t.stop())
      );
      activeStreamsRef.current.clear();
      audioEngineRef.current?.dispose();
    };
  }, []);

  // Main high-performance Canvas 2D compositor loop (throttled to target FPS)
  useEffect(() => {
    let rafId = 0;
    let lastDrawMs = 0;
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();

    const loop = (ts: number) => {
      rafId = requestAnimationFrame(loop);
      const targetFps = outputSettingsRef.current.fps;
      const frameInterval = 1000 / targetFps;
      if (ts - lastDrawMs < frameInterval * 0.92) return;
      lastDrawMs = ts;

      const progCanvas = programCanvasRef.current;
      if (!progCanvas) return;

      const { aspectRatio, resolution } = outputSettingsRef.current;
      const targetDims = getCanvasDimensions(aspectRatio, resolution);
      if (progCanvas.width !== targetDims.width || progCanvas.height !== targetDims.height) {
        progCanvas.width = targetDims.width;
        progCanvas.height = targetDims.height;
      }

      const pCtx = progCanvas.getContext('2d', { alpha: false });
      if (!pCtx) return;

      const nowMs = Date.now();
      const progScene = scenesRef.current.find(
        (s) => s.id === programSceneIdRef.current
      );
      const activeTrans = transitionRef.current;

      if (activeTrans) {
        const elapsed = ts - activeTrans.startedAt;
        const progress =
          activeTrans.config.type === 'cut' || activeTrans.config.durationMs <= 0
            ? 1
            : Math.min(1, elapsed / activeTrans.config.durationMs);

        // Keep live video inside destination buffer fresh
        const toCtx = activeTrans.toCanvas.getContext('2d');
        if (toCtx) {
          renderSceneToCanvas(
            toCtx,
            progScene,
            targetDims.width,
            targetDims.height,
            mediaRegistryRef.current,
            nowMs,
            quoteStyleRef.current
          );
        }

        renderTransitionFrame(
          pCtx,
          activeTrans.fromCanvas,
          activeTrans.toCanvas,
          targetDims.width,
          targetDims.height,
          progress,
          activeTrans.config
        );

        if (progress >= 1) {
          transitionRef.current = null;
        }
      } else {
        renderSceneToCanvas(
          pCtx,
          progScene,
          targetDims.width,
          targetDims.height,
          mediaRegistryRef.current,
          nowMs,
          quoteStyleRef.current
        );
      }

      // Burn live captions (English / Kannada) onto the recorded & streamed Program output
      drawLiveCaptions(
        pCtx,
        captionSettingsRef.current,
        liveCaptionTextRef.current,
        targetDims.width,
        targetDims.height
      );

      // Render Preview stage when Studio Mode is enabled
      if (studioModeRef.current && previewCanvasRef.current) {
        const prevCanvas = previewCanvasRef.current;
        if (
          prevCanvas.width !== targetDims.width ||
          prevCanvas.height !== targetDims.height
        ) {
          prevCanvas.width = targetDims.width;
          prevCanvas.height = targetDims.height;
        }
        const prevCtx = prevCanvas.getContext('2d', { alpha: false });
        if (prevCtx) {
          const prevScene = scenesRef.current.find(
            (s) => s.id === previewSceneIdRef.current
          );
          renderSceneToCanvas(
            prevCtx,
            prevScene,
            targetDims.width,
            targetDims.height,
            mediaRegistryRef.current,
            nowMs,
            quoteStyleRef.current
          );
          drawLiveCaptions(
            prevCtx,
            captionSettingsRef.current,
            liveCaptionTextRef.current,
            targetDims.width,
            targetDims.height
          );
        }
      }

      fpsFrames += 1;
      if (ts - fpsWindowStart >= 1000) {
        setMeasuredFps(fpsFrames);
        fpsFrames = 0;
        fpsWindowStart = ts;
      }
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Recording / Streaming live timers
  useEffect(() => {
    if (!isRecording && !isLive) return;
    const id = window.setInterval(() => {
      if (isRecording && !isPaused) {
        const elapsedMs =
          Date.now() - recordStartRef.current - recordPausedAccumRef.current;
        setRecordSeconds(Math.max(0, elapsedMs / 1000));
      }
      if (isLive) {
        setStreamSeconds(Math.max(0, (Date.now() - streamStartRef.current) / 1000));
      }
    }, 250);
    return () => clearInterval(id);
  }, [isRecording, isPaused, isLive]);

  // Escape exits Clean Output mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && cleanOutputMode) {
        setCleanOutputMode(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cleanOutputMode]);

  // Snapshot Program canvas before scene switch to play smooth transition
  const switchProgramScene = useCallback(
    (nextSceneId: string) => {
      if (nextSceneId === programSceneIdRef.current) return;
      const progCanvas = programCanvasRef.current;
      if (progCanvas && transition.type !== 'cut') {
        const fromSnap = document.createElement('canvas');
        fromSnap.width = progCanvas.width;
        fromSnap.height = progCanvas.height;
        const fromCtx = fromSnap.getContext('2d');
        if (fromCtx) {
          // Render clean frame without selection box
          const curScene = scenesRef.current.find(
            (s) => s.id === programSceneIdRef.current
          );
          renderSceneToCanvas(
            fromCtx,
            curScene,
            fromSnap.width,
            fromSnap.height,
            mediaRegistryRef.current,
            Date.now(),
            quoteStyleRef.current
          );
        }
        const toSnap = document.createElement('canvas');
        toSnap.width = progCanvas.width;
        toSnap.height = progCanvas.height;
        transitionRef.current = {
          fromCanvas: fromSnap,
          toCanvas: toSnap,
          startedAt: performance.now(),
          config: { ...transition },
        };
      }
      setProgramSceneId(nextSceneId);
    },
    [transition]
  );

  const handleSceneClick = (sceneId: string) => {
    if (studioMode) {
      setPreviewSceneId(sceneId);
      setSelectedSourceId(null);
    } else {
      switchProgramScene(sceneId);
      setSelectedSourceId(null);
    }
  };

  const handleTransitionPreviewToProgram = () => {
    const prevId = previewSceneId;
    const oldProgId = programSceneId;
    switchProgramScene(prevId);
    // Swap preview like classic OBS Studio Mode
    setPreviewSceneId(oldProgId);
  };

  // Scene CRUD
  const addScene = () => {
    const id = `scene-${Date.now()}`;
    const newScene: StudioScene = {
      id,
      name: `Scene ${scenes.length + 1}`,
      sources: [
        {
          id: `src-bg-${Date.now()}`,
          name: 'Dark Slate Backdrop',
          type: 'color',
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          visible: true,
          locked: true,
          opacity: 1,
          borderRadius: 0,
          mirror: false,
          shadow: false,
          fit: 'cover',
          color: '#0D1017',
          gradientEnd: '#1B212E',
        },
      ],
    };
    setScenes((prev) => [...prev, newScene]);
    if (studioMode) {
      setPreviewSceneId(id);
    } else {
      switchProgramScene(id);
    }
    setSelectedSourceId(null);
  };

  const duplicateScene = (sceneId: string) => {
    const target = scenes.find((s) => s.id === sceneId);
    if (!target) return;
    const id = `scene-${Date.now()}`;
    const clone: StudioScene = {
      id,
      name: `${target.name} Copy`,
      sources: target.sources.map((src, i) => ({
        ...src,
        id: `src-${Date.now()}-${i}`,
      })),
    };
    setScenes((prev) => [...prev, clone]);
    showNotice(`Duplicated "${target.name}"`, 'ok');
  };

  const deleteScene = (sceneId: string) => {
    if (scenes.length <= 1) {
      showNotice('Keep at least one scene in the studio.', 'warn');
      return;
    }
    const next = scenes.filter((s) => s.id !== sceneId);
    setScenes(next);
    if (programSceneId === sceneId) setProgramSceneId(next[0].id);
    if (previewSceneId === sceneId) setPreviewSceneId(next[0].id);
    setSelectedSourceId(null);
  };

  const commitRenameScene = (sceneId: string) => {
    const trimmed = editingSceneName.trim();
    if (trimmed) {
      setScenes((prev) =>
        prev.map((s) => (s.id === sceneId ? { ...s, name: trimmed } : s))
      );
    }
    setEditingSceneId(null);
  };

  // Source mutation helpers
  const updateSource = useCallback(
    (sourceId: string, patch: Partial<StudioSource>) => {
      setScenes((prev) =>
        prev.map((scene) => {
          if (scene.id !== editableSceneId) return scene;
          return {
            ...scene,
            sources: scene.sources.map((s) => {
              if (s.id !== sourceId) return s;
              const next = { ...s, ...patch };
              if (next.type === 'audio-input') {
                audioEngineRef.current?.applyExtraMicSettings(
                  next.id,
                  next.audioGain ?? 1.0,
                  Boolean(next.muted),
                  next.audioPan ?? 0
                );
              }
              return next;
            }),
          };
        })
      );
    },
    [editableSceneId]
  );

  // Updates an Audio Input source regardless of which scene is active (used by Audio Mixer)
  const updateExtraMicSource = useCallback(
    (sourceId: string, patch: Partial<StudioSource>) => {
      setScenes((prev) =>
        prev.map((scene) => ({
          ...scene,
          sources: scene.sources.map((s) => {
            if (s.id !== sourceId) return s;
            const next = { ...s, ...patch };
            audioEngineRef.current?.applyExtraMicSettings(
              next.id,
              next.audioGain ?? 1.0,
              Boolean(next.muted),
              next.audioPan ?? 0
            );
            return next;
          }),
        }))
      );
    },
    []
  );

  const appendSourceToEditable = useCallback(
    (newSource: StudioSource) => {
      setScenes((prev) =>
        prev.map((scene) =>
          scene.id === editableSceneId
            ? { ...scene, sources: [...scene.sources, newSource] }
            : scene
        )
      );
      setSelectedSourceId(newSource.id);
    },
    [editableSceneId]
  );

  const deleteSource = (sourceId: string) => {
    // Cleanup live capture tracks if present
    const stream = activeStreamsRef.current.get(sourceId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      activeStreamsRef.current.delete(sourceId);
    }
    audioEngineRef.current?.detachSystemStream(sourceId);
    audioEngineRef.current?.disableExtraMic(sourceId);
    setExtraMicActiveMap((prev) => {
      if (!(sourceId in prev)) return prev;
      const copy = { ...prev };
      delete copy[sourceId];
      return copy;
    });
    mediaRegistryRef.current.videos.delete(sourceId);

    setScenes((prev) =>
      prev.map((scene) =>
        scene.id === editableSceneId
          ? { ...scene, sources: scene.sources.filter((s) => s.id !== sourceId) }
          : scene
      )
    );
    if (selectedSourceId === sourceId) setSelectedSourceId(null);
  };

  const reorderSource = (sourceId: string, direction: 'up' | 'down') => {
    setScenes((prev) =>
      prev.map((scene) => {
        if (scene.id !== editableSceneId) return scene;
        const idx = scene.sources.findIndex((s) => s.id === sourceId);
        if (idx === -1) return scene;
        const nextIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (nextIdx < 0 || nextIdx >= scene.sources.length) return scene;
        const copy = [...scene.sources];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...scene, sources: copy };
      })
    );
  };

  // Capture Screen / Window
  const captureScreenIntoSource = async (sourceId?: string) => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showNotice('Screen capture is not supported in this browser.', 'warn');
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: outputSettings.fps, max: 60 },
            width: { max: 3840 },
            height: { max: 2160 },
            resizeMode: 'none',
          } as MediaTrackConstraints,
          audio: true,
        });
      } catch (constraintErr) {
        if (constraintErr instanceof TypeError || constraintErr instanceof OverconstrainedError) {
          stream = await navigator.mediaDevices.getDisplayMedia({
            video: {
              frameRate: { ideal: outputSettings.fps, max: 60 },
            },
            audio: true,
          });
        } else {
          throw constraintErr;
        }
      }

      const id = sourceId || `src-screen-${Date.now()}`;
      const old = activeStreamsRef.current.get(id);
      if (old) old.getTracks().forEach((t) => t.stop());
      activeStreamsRef.current.set(id, stream);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && 'contentHint' in videoTrack) {
        try {
          videoTrack.contentHint = 'detail';
        } catch {
          // ignore
        }
      }

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.className = 'w-px h-px';
      videoSinkRef.current?.appendChild(video);
      await video.play().catch(() => undefined);
      mediaRegistryRef.current.videos.set(id, video);

      // Route system audio track to Web Audio mixer
      audioEngineRef.current?.attachSystemStream(id, stream);

      videoTrack?.addEventListener('ended', () => {
        activeStreamsRef.current.delete(id);
        audioEngineRef.current?.detachSystemStream(id);
        video.remove();
        mediaRegistryRef.current.videos.delete(id);
      });

      if (!sourceId) {
        appendSourceToEditable({
          id,
          name: 'Display Capture',
          type: 'screen',
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          visible: true,
          locked: false,
          opacity: 1,
          borderRadius: 0,
          mirror: false,
          shadow: false,
          fit: 'contain',
        });
      }
      const capSettings = videoTrack?.getSettings?.() || {};
      const cw = capSettings.width || 0;
      const ch = capSettings.height || 0;
      if (cw > 0 && ch > 0 && (cw < 1280 || ch < 720)) {
        showNotice(
          `Captured at ${cw}×${ch} (low-res). Maximize your tablet/app window for sharp 1080p clarity.`,
          'warn'
        );
      } else {
        const resTag = cw && ch ? ` (${cw}×${ch})` : '';
        showNotice(
          stream.getAudioTracks().length > 0
            ? `Screen capture${resTag} & system audio active.`
            : `Screen capture${resTag} active (detail mode).`,
          'ok'
        );
      }
    } catch {
      showNotice('Screen capture cancelled or permission denied.', 'warn');
    }
  };

  // Capture Webcam / Video Capture Device
  const captureWebcamIntoSource = async (sourceId?: string, deviceId?: string) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showNotice('Camera access is not supported in this browser.', 'warn');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: outputSettings.fps, max: 60 },
        },
        audio: false,
      });

      const id = sourceId || `src-cam-${Date.now()}`;
      const old = activeStreamsRef.current.get(id);
      if (old) old.getTracks().forEach((t) => t.stop());
      activeStreamsRef.current.set(id, stream);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.className = 'w-px h-px';
      videoSinkRef.current?.appendChild(video);
      await video.play().catch(() => undefined);
      mediaRegistryRef.current.videos.set(id, video);

      if (!sourceId) {
        appendSourceToEditable({
          id,
          name: 'Video Capture Device',
          type: 'webcam',
          x: 0.71,
          y: 0.62,
          width: 0.25,
          height: 0.28,
          visible: true,
          locked: false,
          opacity: 1,
          borderRadius: 14,
          mirror: true,
          shadow: true,
          fit: 'cover',
          deviceId,
        });
      } else {
        updateSource(id, { deviceId });
      }
      void refreshDevices();
      showNotice('Camera connected.', 'ok');
    } catch {
      showNotice('Camera access denied or device unavailable.', 'warn');
    }
  };

  const addAudioInputSource = useCallback(() => {
    const nextNum = extraMicSources.length + 2;
    const newId = `src-audio-${Date.now()}`;
    appendSourceToEditable({
      id: newId,
      name: `Mic Input ${nextNum}`,
      type: 'audio-input',
      x: 0,
      y: 0,
      width: 0.2,
      height: 0.1,
      visible: true,
      locked: false,
      opacity: 1,
      borderRadius: 0,
      mirror: false,
      shadow: false,
      fit: 'contain',
      deviceId: '',
      audioGain: 1.0,
      audioPan: 0,
      muted: false,
    });
    void scanAndUnlockMics();
    showNotice('Audio input added — pick your microphone in Source Properties.', 'info');
  }, [appendSourceToEditable, extraMicSources.length, scanAndUnlockMics, showNotice]);

  // Handle Add Source choice from modal
  const handleAddSourceChoice = (choice: AddSourceChoice) => {
    if (choice.type === 'screen') {
      void captureScreenIntoSource();
      return;
    }
    if (choice.type === 'webcam') {
      void captureWebcamIntoSource();
      return;
    }
    if (choice.type === 'audio-input') {
      addAudioInputSource();
      return;
    }
    if (choice.type === 'image' || choice.type === 'video') {
      pendingFileTypeRef.current = choice.type;
      fileInputRef.current?.click();
      return;
    }
    if (choice.type === 'color') {
      appendSourceToEditable({
        id: `src-color-${Date.now()}`,
        name: 'Color Backdrop',
        type: 'color',
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        visible: true,
        locked: false,
        opacity: 1,
        borderRadius: 0,
        mirror: false,
        shadow: false,
        fit: 'cover',
        color: '#0F131B',
        gradientEnd: '#1E2534',
      });
      return;
    }
    if (choice.type === 'text') {
      appendSourceToEditable({
        id: `src-text-${Date.now()}`,
        name: 'Title Text',
        type: 'text',
        x: 0.1,
        y: 0.12,
        width: 0.55,
        height: 0.16,
        visible: true,
        locked: false,
        opacity: 1,
        borderRadius: 0,
        mirror: false,
        shadow: true,
        fit: 'contain',
        text: 'Broadcast Headline',
        subText: 'Edit subtitle in Source Properties',
        textColor: '#F8FAFC',
        fontSize: 56,
        textAlign: 'left',
      });
      return;
    }
    if (choice.type === 'overlay') {
      const w = choice.overlayWidget || 'lower-third';
      const id = `src-ov-${Date.now()}`;
      if (w === 'lower-third') {
        appendSourceToEditable({
          id,
          name: 'Lower Third',
          type: 'overlay',
          overlayWidget: 'lower-third',
          x: 0.05,
          y: 0.77,
          width: 0.42,
          height: 0.13,
          visible: true,
          locked: false,
          opacity: 0.96,
          borderRadius: 8,
          mirror: false,
          shadow: true,
          fit: 'cover',
          text: 'Presenter Name',
          subText: 'Host · AirStage Studio',
          accentColor: '#2563EB',
          textColor: '#F8FAFC',
        });
      } else if (w === 'ticker') {
        appendSourceToEditable({
          id,
          name: 'Scrolling Ticker',
          type: 'overlay',
          overlayWidget: 'ticker',
          x: 0,
          y: 0.935,
          width: 1,
          height: 0.065,
          visible: true,
          locked: false,
          opacity: 0.95,
          borderRadius: 0,
          mirror: false,
          shadow: false,
          fit: 'cover',
          text: 'Welcome to the live stream  ·  Subscribe on YouTube and follow on Twitch',
          accentColor: '#DC2626',
          textColor: '#F8FAFC',
        });
      } else if (w === 'countdown') {
        appendSourceToEditable({
          id,
          name: 'Countdown Timer',
          type: 'overlay',
          overlayWidget: 'countdown',
          x: 0.36,
          y: 0.44,
          width: 0.28,
          height: 0.16,
          visible: true,
          locked: false,
          opacity: 0.95,
          borderRadius: 10,
          mirror: false,
          shadow: true,
          fit: 'cover',
          text: 'LIVE IN',
          countdownSeconds: 300,
          countdownTargetTs: Date.now() + 300_000,
          accentColor: '#2563EB',
          textColor: '#F8FAFC',
        });
      } else if (w === 'live-badge') {
        appendSourceToEditable({
          id,
          name: 'On-Air Badge',
          type: 'overlay',
          overlayWidget: 'live-badge',
          x: 0.035,
          y: 0.045,
          width: 0.14,
          height: 0.06,
          visible: true,
          locked: false,
          opacity: 0.95,
          borderRadius: 6,
          mirror: false,
          shadow: true,
          fit: 'cover',
          text: 'ON AIR',
          accentColor: '#DC2626',
          textColor: '#FFFFFF',
        });
      } else {
        appendSourceToEditable({
          id,
          name: 'Browser URL Overlay',
          type: 'overlay',
          overlayWidget: 'browser-url',
          x: 0.68,
          y: 0.14,
          width: 0.27,
          height: 0.64,
          visible: true,
          locked: false,
          opacity: 1,
          borderRadius: 16,
          maskShape: 'rounded',
          maskZoom: 1,
          maskPanX: 0,
          maskPanY: 0,
          borderWidth: 3,
          borderColor: '#FFFFFF',
          mirror: false,
          shadow: true,
          fit: 'cover',
          overlayUrl: '',
          overlayHasLiveStream: false,
          accentColor: '#3B82F6',
          textColor: '#F8FAFC',
        });
        showNotice('Paste your URL & choose a mask shape in Source Properties.', 'info');
      }
    }
  };

  // Handle local image/video upload
  const handleFileSelected = async (file: File) => {
    const kind = pendingFileTypeRef.current;
    pendingFileTypeRef.current = null;
    const url = URL.createObjectURL(file);
    const id = `src-file-${Date.now()}`;

    if (kind === 'video' || file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      await video.play().catch(() => undefined);
      mediaRegistryRef.current.videos.set(id, video);
      audioEngineRef.current?.attachMediaElement(video);
      appendSourceToEditable({
        id,
        name: file.name.replace(/\.[^.]+$/, ''),
        type: 'video',
        x: 0.1,
        y: 0.1,
        width: 0.8,
        height: 0.8,
        visible: true,
        locked: false,
        opacity: 1,
        borderRadius: 0,
        mirror: false,
        shadow: false,
        fit: 'contain',
        assetUrl: url,
        loopVideo: true,
      });
    } else {
      appendSourceToEditable({
        id,
        name: file.name.replace(/\.[^.]+$/, ''),
        type: 'image',
        x: 0.15,
        y: 0.15,
        width: 0.7,
        height: 0.7,
        visible: true,
        locked: false,
        opacity: 1,
        borderRadius: 0,
        mirror: false,
        shadow: false,
        fit: 'contain',
        assetUrl: url,
      });
    }
    showNotice(`Added "${file.name}".`, 'ok');
  };

  // Direct Canvas Pointer Interaction (select, move, corner-resize)
  const handleCanvasPointerDown = (
    e: ReactPointerEvent<HTMLCanvasElement>
  ) => {
    if (cleanOutputMode) return;
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    const sources = editableScene?.sources || [];

    // Check resize handle on currently selected unlocked source first
    if (selectedSourceId) {
      const sel = sources.find((s) => s.id === selectedSourceId);
      if (sel && sel.visible && !sel.locked) {
        const hx = sel.x + sel.width;
        const hy = sel.y + sel.height;
        if (Math.abs(nx - hx) < 0.032 && Math.abs(ny - hy) < 0.045) {
          canvas.setPointerCapture(e.pointerId);
          dragRef.current = {
            sourceId: sel.id,
            mode: 'resize',
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: sel.x,
            origY: sel.y,
            origW: sel.width,
            origH: sel.height,
            rectW: rect.width,
            rectH: rect.height,
          };
          return;
        }
      }
    }

    // Hit-test topmost visible source
    for (let i = sources.length - 1; i >= 0; i--) {
      const s = sources[i];
      if (!s.visible) continue;
      if (nx >= s.x && nx <= s.x + s.width && ny >= s.y && ny <= s.y + s.height) {
        setSelectedSourceId(s.id);
        if (!s.locked) {
          canvas.setPointerCapture(e.pointerId);
          dragRef.current = {
            sourceId: s.id,
            mode: 'move',
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: s.x,
            origY: s.y,
            origW: s.width,
            origH: s.height,
            rectW: rect.width,
            rectH: rect.height,
          };
        }
        return;
      }
    }

    setSelectedSourceId(null);
  };

  const handleCanvasPointerMove = (
    e: ReactPointerEvent<HTMLCanvasElement>
  ) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = (e.clientX - drag.startClientX) / drag.rectW;
    const dy = (e.clientY - drag.startClientY) / drag.rectH;

    if (drag.mode === 'move') {
      updateSource(drag.sourceId, {
        x: Math.max(-0.5, Math.min(0.95, drag.origX + dx)),
        y: Math.max(-0.5, Math.min(0.95, drag.origY + dy)),
      });
    } else {
      updateSource(drag.sourceId, {
        width: Math.max(0.06, Math.min(1.5, drag.origW + dx)),
        height: Math.max(0.04, Math.min(1.5, drag.origH + dy)),
      });
    }
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  // Audio channel controls
  const updateAudioChannel = (
    id: 'mic' | 'system' | 'media' | 'master',
    patch: Partial<AudioChannelSettings>
  ) => {
    setAudioChannels((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const toggleMicCapture = async (deviceId?: string) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (micActive && !deviceId) {
      engine.disableMicrophone();
      setMicActive(false);
      showNotice('Microphone disconnected.', 'info');
      return;
    }
    const ok = await engine.enableMicrophone(deviceId || selectedMicId || undefined);
    setMicActive(ok);
    if (ok) {
      void refreshDevices();
      showNotice('Microphone live in audio mixer.', 'ok');
    } else {
      showNotice('Microphone access denied or unavailable.', 'warn');
    }
  };

  const handleSelectMicId = async (id: string) => {
    setSelectedMicId(id);
    if (micActive) {
      const ok = await audioEngineRef.current?.enableMicrophone(id || undefined);
      setMicActive(Boolean(ok));
    }
  };

  const toggleExtraMic = async (sourceId: string, deviceId?: string) => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (extraMicActiveMap[sourceId]) {
      engine.disableExtraMic(sourceId);
      setExtraMicActiveMap((prev) => ({ ...prev, [sourceId]: false }));
      showNotice('Microphone source disconnected.', 'info');
      return;
    }
    const src = extraMicSources.find((s) => s.id === sourceId);
    const ok = await engine.enableExtraMic(
      sourceId,
      deviceId || src?.deviceId || undefined,
      src?.audioGain ?? 1.0,
      Boolean(src?.muted),
      src?.audioPan ?? 0
    );
    setExtraMicActiveMap((prev) => ({ ...prev, [sourceId]: ok }));
    if (ok) {
      void refreshDevices();
      showNotice(`${src?.name || 'Microphone'} is live in mixer.`, 'ok');
    } else {
      showNotice('Could not open that microphone. Try clicking Scan Mics.', 'warn');
    }
  };

  const handleSwitchExtraMicDevice = async (sourceId: string, deviceId: string) => {
    if (!extraMicActiveMap[sourceId]) return;
    const src = extraMicSources.find((s) => s.id === sourceId);
    const ok = await audioEngineRef.current?.enableExtraMic(
      sourceId,
      deviceId || undefined,
      src?.audioGain ?? 1.0,
      Boolean(src?.muted),
      src?.audioPan ?? 0
    );
    setExtraMicActiveMap((prev) => ({ ...prev, [sourceId]: Boolean(ok) }));
    if (ok) void refreshDevices();
  };

  const handleSelectOutputId = async (id: string) => {
    setSelectedOutputId(id);
    const ok = await audioEngineRef.current?.setMonitorOutputDevice(id);
    if (!ok && id) {
      showNotice('Output device switching is not supported in this browser.', 'warn');
    }
  };

  // Build combined Program MediaStream (Video + Mixed Audio)
  const buildOutputMediaStream = (): MediaStream | null => {
    const canvas = programCanvasRef.current;
    if (!canvas) return null;
    const videoStream = canvas.captureStream(outputSettings.fps);
    const vTracks = videoStream.getVideoTracks();
    const progScene = scenesRef.current.find((s) => s.id === programSceneIdRef.current);
    const hasScreenSource = Boolean(progScene?.sources.some((s) => s.type === 'screen' && s.visible));
    if (hasScreenSource && vTracks[0] && 'contentHint' in vTracks[0]) {
      try {
        vTracks[0].contentHint = 'detail';
      } catch {
        // ignore
      }
    }
    const combined = new MediaStream(vTracks);

    const audioTrack = audioEngineRef.current?.getOutputAudioTrack();
    if (audioTrack) {
      combined.addTrack(audioTrack);
    }
    return combined;
  };

  // Mount live capture <video> elements inside an off-screen DOM container so
  // Chromium always decodes frames at full FPS (detached elements can stall).
  const mountDecodedVideo = useCallback(
    async (sourceId: string, stream: MediaStream) => {
      const oldVideo = mediaRegistryRef.current.videos.get(sourceId);
      if (oldVideo) {
        oldVideo.pause();
        oldVideo.srcObject = null;
        oldVideo.remove();
      }
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.className = 'w-px h-px';
      videoSinkRef.current?.appendChild(video);
      await video.play().catch(() => undefined);
      mediaRegistryRef.current.videos.set(sourceId, video);
      return video;
    },
    []
  );

  // Bind a live Tab / Window capture stream directly into a Browser URL Overlay mask
  const bindOverlayTab = async (sourceId: string) => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showNotice('Tab capture is not supported in this browser.', 'warn');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: outputSettings.fps, max: 60 },
        },
        audio: false,
      });
      const old = activeStreamsRef.current.get(sourceId);
      if (old) old.getTracks().forEach((t) => t.stop());
      activeStreamsRef.current.set(sourceId, stream);

      await mountDecodedVideo(sourceId, stream);

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        activeStreamsRef.current.delete(sourceId);
        const v = mediaRegistryRef.current.videos.get(sourceId);
        v?.remove();
        mediaRegistryRef.current.videos.delete(sourceId);
        updateSource(sourceId, { overlayHasLiveStream: false });
      });

      updateSource(sourceId, { overlayHasLiveStream: true });
      showNotice(
        'Live tab bound into mask! Click Record — your webcam will now appear in the video.',
        'ok'
      );
    } catch {
      showNotice(
        'Tab capture cancelled or blocked. Open AirStage in its own browser tab if prompted.',
        'warn'
      );
    }
  };

  // Bind a direct Camera / Phone Webcam stream into a Browser URL Overlay mask
  const bindOverlayWebcam = async (sourceId: string) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showNotice('Camera access is not supported in this browser.', 'warn');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: outputSettings.fps, max: 60 },
        },
        audio: false,
      });
      const old = activeStreamsRef.current.get(sourceId);
      if (old) old.getTracks().forEach((t) => t.stop());
      activeStreamsRef.current.set(sourceId, stream);

      await mountDecodedVideo(sourceId, stream);

      updateSource(sourceId, { overlayHasLiveStream: true });
      showNotice('Camera bound to overlay mask — ready to record!', 'ok');
    } catch {
      showNotice('Camera permission denied or unavailable.', 'warn');
    }
  };

  const unbindOverlayStream = (sourceId: string) => {
    const old = activeStreamsRef.current.get(sourceId);
    if (old) old.getTracks().forEach((t) => t.stop());
    activeStreamsRef.current.delete(sourceId);
    const v = mediaRegistryRef.current.videos.get(sourceId);
    v?.remove();
    mediaRegistryRef.current.videos.delete(sourceId);
    updateSource(sourceId, { overlayHasLiveStream: false });
    showNotice('Disconnected bound live feed from overlay.', 'info');
  };

  // Recording controls
  const beginMediaRecorder = (stream: MediaStream, labelSuffix = '') => {
    const candidates = getRecordingMimeCandidates(outputSettings.preferredCodec);
    recordedChunksRef.current = [];
    setRecordBytes(0);
    setRecordSeconds(0);
    recordPausedAccumRef.current = 0;

    let recorder: MediaRecorder | null = null;
    let selectedMime = candidates[0] || 'video/mp4';

    for (const candidate of candidates) {
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: candidate,
          videoBitsPerSecond: outputSettings.videoBitrateMbps * 1_000_000,
          audioBitsPerSecond: outputSettings.audioBitrateKbps * 1000,
        });
        selectedMime = candidate;
        break;
      } catch {
        // Try next supported container/codec candidate
      }
    }

    if (!recorder) {
      recorder = new MediaRecorder(stream);
      selectedMime = recorder.mimeType || 'video/webm';
    }

    const activeMime = recorder.mimeType || selectedMime;
    const activeExt = activeMime.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
    if (
      activeExt === 'webm' &&
      (outputSettings.preferredCodec === 'mp4' || outputSettings.preferredCodec === 'auto')
    ) {
      showNotice(
        'This browser does not support native MP4 recording — falling back to WebM. Update Chrome/Edge or use the AirStage Desktop app for .mp4.',
        'warn'
      );
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunksRef.current.push(ev.data);
        setRecordBytes((prev) => prev + ev.data.size);
      }
    };

    recorder.onstop = () => {
      // Stop any temporary full-stage capture draw loop & tracks cleanly
      if (stageRecordRafRef.current) {
        cancelAnimationFrame(stageRecordRafRef.current);
        stageRecordRafRef.current = 0;
      }
      if (stageRecordVideoRef.current) {
        stageRecordVideoRef.current.pause();
        stageRecordVideoRef.current.srcObject = null;
        stageRecordVideoRef.current.remove();
        stageRecordVideoRef.current = null;
      }
      if (stageCaptureStreamRef.current) {
        stageCaptureStreamRef.current.getTracks().forEach((t) => t.stop());
        stageCaptureStreamRef.current = null;
      }

      const durationSec = Math.max(
        1,
        (Date.now() - recordStartRef.current - recordPausedAccumRef.current) / 1000
      );
      const finalMime = recorder?.mimeType || activeMime;
      const finalExt = finalMime.toLowerCase().includes('mp4') ? 'mp4' : activeExt;
      const blob = new Blob(recordedChunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const filename = `airstage-${outputSettings.resolution}-${outputSettings.aspectRatio.replace(':', 'x')}-${Date.now()}.${finalExt}`;
      const entry: RecordingEntry = {
        id: `rec-${Date.now()}`,
        filename,
        url,
        mimeType: finalMime,
        sizeBytes: blob.size,
        durationSec,
        resolutionLabel: dims.label,
        createdAt: Date.now(),
      };
      setRecordings((prev) => [entry, ...prev]);

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();

      setIsRecording(false);
      setIsPaused(false);
      setStreamModalTab('recordings');
      setStreamModalOpen(true);
      showNotice(`Saved ${filename} (${formatBytes(blob.size)})`, 'ok');
    };

    recorderRef.current = recorder;
    recordStartRef.current = Date.now();
    recorder.start(1000);
    setIsRecording(true);
    setIsPaused(false);
    setSelectedSourceId(null);
    showNotice(
      `Recording started (${dims.label} @ ${outputSettings.fps} FPS${labelSuffix}).`,
      'ok'
    );
  };

  const startCanvasRecording = () => {
    const stream = buildOutputMediaStream();
    if (!stream) return;
    beginMediaRecorder(stream);
  };

  // Records the rendered Stage DOM directly (capturing cross-origin iframe overlays + masks!)
  const startStageCaptureRecording = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      showNotice(
        'Tab/screen capture is unavailable here. Open AirStage Studio in a standalone tab or use Bind Camera.',
        'warn'
      );
      return;
    }
    setSelectedSourceId(null);
    let displayStream: MediaStream;
    try {
      const preferred: DisplayMediaStreamOptions & {
        preferCurrentTab?: boolean;
        selfBrowserSurface?: 'include' | 'exclude';
      } = {
        video: {
          frameRate: { ideal: outputSettings.fps, max: 60 },
        },
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
      };
      displayStream = await navigator.mediaDevices.getDisplayMedia(preferred);
    } catch (err) {
      // Retry with standard displayMedia constraints if browser/iframe rejects preferCurrentTab
      if (err instanceof TypeError) {
        try {
          displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
        } catch {
          showNotice('Screen capture cancelled or denied.', 'warn');
          return;
        }
      } else {
        showNotice(
          'Screen capture cancelled or blocked inside preview iframe. Open your live GitHub URL in its own tab to capture the overlay.',
          'warn'
        );
        return;
      }
    }

    // Apply Region Capture CropTarget when sharing current tab in Chrome/Edge
    const videoTrack = displayStream.getVideoTracks()[0] as MediaStreamTrack & {
      cropTo?: (target: unknown) => Promise<void>;
    };
    const cropTargetGlobal = (
      window as unknown as {
        CropTarget?: { fromElement: (el: Element) => Promise<unknown> };
      }
    ).CropTarget;
    if (stageWrapperRef.current && cropTargetGlobal && typeof videoTrack?.cropTo === 'function') {
      try {
        const target = await cropTargetGlobal.fromElement(stageWrapperRef.current);
        await videoTrack.cropTo(target);
      } catch {
        // User picked a different screen/window/tab — still record it cleanly
      }
    }

    stageCaptureStreamRef.current = displayStream;

    // Pipe display capture through an exact even-dimension RGB canvas (e.g. 1920×1080 or 1080×1920)
    // to eliminate Windows GPU odd-dimension YUV green-screen frames in Media Player!
    const captureVideo = document.createElement('video');
    captureVideo.srcObject = displayStream;
    captureVideo.muted = true;
    captureVideo.playsInline = true;
    captureVideo.autoplay = true;
    captureVideo.className = 'w-px h-px';
    videoSinkRef.current?.appendChild(captureVideo);
    stageRecordVideoRef.current = captureVideo;

    await captureVideo.play().catch(() => undefined);

    // Wait for first real decoded video frame (up to 2s) so frame #0 is never blank/green
    await new Promise<void>((resolve) => {
      if (captureVideo.readyState >= 2 && captureVideo.videoWidth > 0) {
        resolve();
        return;
      }
      const timeout = window.setTimeout(resolve, 2000);
      const check = () => {
        if (captureVideo.readyState >= 2 && captureVideo.videoWidth > 0) {
          clearTimeout(timeout);
          resolve();
        } else {
          window.setTimeout(check, 40);
        }
      };
      check();
    });

    const targetDims = getCanvasDimensions(
      outputSettings.aspectRatio,
      outputSettings.resolution
    );
    const recCanvas = document.createElement('canvas');
    recCanvas.width = targetDims.width;
    recCanvas.height = targetDims.height;
    const recCtx = recCanvas.getContext('2d', { alpha: false });
    if (!recCtx) {
      showNotice('Could not initialize recording canvas.', 'warn');
      return;
    }

    const paintFrame = () => {
      recCtx.fillStyle = '#07080B';
      recCtx.fillRect(0, 0, recCanvas.width, recCanvas.height);
      const vw = captureVideo.videoWidth;
      const vh = captureVideo.videoHeight;
      if (vw > 0 && vh > 0) {
        const srcAR = vw / vh;
        const dstAR = recCanvas.width / recCanvas.height;
        let dw = recCanvas.width;
        let dh = recCanvas.height;
        let dx = 0;
        let dy = 0;
        if (srcAR > dstAR) {
          dh = recCanvas.width / srcAR;
          dy = (recCanvas.height - dh) / 2;
        } else {
          dw = recCanvas.height * srcAR;
          dx = (recCanvas.width - dw) / 2;
        }
        recCtx.drawImage(captureVideo, dx, dy, dw, dh);
      }
      stageRecordRafRef.current = requestAnimationFrame(paintFrame);
    };
    paintFrame();

    const canvasStream = recCanvas.captureStream(outputSettings.fps);
    const combined = new MediaStream(canvasStream.getVideoTracks());
    const mixedAudio = audioEngineRef.current?.getOutputAudioTrack();
    if (mixedAudio) {
      combined.addTrack(mixedAudio);
    } else {
      displayStream.getAudioTracks().forEach((t) => combined.addTrack(t));
    }

    videoTrack?.addEventListener('ended', () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    });

    beginMediaRecorder(combined, ' · Full Stage');
  };

  const handleRecordClick = () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    const unboundOverlay = programScene?.sources.find(
      (s) =>
        s.visible &&
        s.type === 'overlay' &&
        s.overlayWidget === 'browser-url' &&
        s.overlayUrl &&
        /^https?:\/\//.test(s.overlayUrl) &&
        !(s.overlayHasLiveStream && mediaRegistryRef.current.videos.has(s.id))
    );
    if (unboundOverlay) {
      setUnboundOverlayId(unboundOverlay.id);
      setRecordPromptOpen(true);
      return;
    }
    startCanvasRecording();
  };

  const stopRecording = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const togglePauseRecording = () => {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      recordPauseStartedRef.current = Date.now();
      setIsPaused(true);
    } else if (rec.state === 'paused') {
      rec.resume();
      recordPausedAccumRef.current += Date.now() - recordPauseStartedRef.current;
      setIsPaused(false);
    }
  };

  // Multi-destination Live Streaming (Direct WHIP + WebSocket Multi-RTMP Relay)
  const stopLiveStream = useCallback(async () => {
    for (const s of whipSessionsRef.current) {
      await s.stop();
    }
    whipSessionsRef.current = [];
    if (relaySessionRef.current) {
      relaySessionRef.current.stop();
      relaySessionRef.current = null;
    }
    setIsLive(false);
    setStreamSeconds(0);
    setDestinations((prev) =>
      prev.map((d) => ({ ...d, status: 'idle', lastError: undefined }))
    );
    showNotice('Broadcast stopped.', 'info');
  }, [showNotice]);

  const startLiveStream = async () => {
    const enabled = destinations.filter((d) => d.enabled);
    if (enabled.length === 0) {
      setStreamModalTab('destinations');
      setStreamModalOpen(true);
      showNotice('Enable at least one destination (YouTube, Twitch, or WHIP URL).', 'warn');
      return;
    }

    const stream = buildOutputMediaStream();
    if (!stream) return;

    const whipTargets = enabled.filter(
      (d) => d.platform === 'whip' && d.url.startsWith('http')
    );
    const rtmpTargets = enabled.filter(
      (d) => d.platform !== 'whip' && d.url.trim().length > 0 && d.streamKey.trim().length > 0
    );

    if (whipTargets.length === 0 && rtmpTargets.length === 0) {
      setStreamModalTab('destinations');
      setStreamModalOpen(true);
      showNotice(
        'Enter your YouTube/Twitch stream key or a serverless WHIP URL to go live.',
        'warn'
      );
      return;
    }

    let startedAny = false;
    setStreamSeconds(0);
    streamStartRef.current = Date.now();

    // 1. Direct browser WebRTC WHIP serverless endpoints
    for (const target of whipTargets) {
      setDestinations((prev) =>
        prev.map((d) =>
          d.id === target.id ? { ...d, status: 'connecting', lastError: undefined } : d
        )
      );
      try {
        const session = await startWhipStream(target.url, target.streamKey, stream);
        whipSessionsRef.current.push(session);
        startedAny = true;
        setDestinations((prev) =>
          prev.map((d) =>
            d.id === target.id ? { ...d, status: 'live', lastError: undefined } : d
          )
        );
      } catch (err) {
        setDestinations((prev) =>
          prev.map((d) =>
            d.id === target.id
              ? {
                  ...d,
                  status: 'error',
                  lastError: err instanceof Error ? err.message : 'WHIP connection failed',
                }
              : d
          )
        );
      }
    }

    // 2. Simultaneous RTMP targets (YouTube + Twitch + Custom RTMP) via relay WebSocket
    if (rtmpTargets.length > 0) {
      if (!outputSettings.relayUrl.trim()) {
        setDestinations((prev) =>
          prev.map((d) =>
            rtmpTargets.some((r) => r.id === d.id)
              ? { ...d, status: 'error', lastError: 'Set a relay ws:// or wss:// URL' }
              : d
          )
        );
      } else {
        setDestinations((prev) =>
          prev.map((d) =>
            rtmpTargets.some((r) => r.id === d.id)
              ? { ...d, status: 'connecting', lastError: undefined }
              : d
          )
        );
        try {
          const relay = await startRelayMultistream(
            outputSettings.relayUrl.trim(),
            rtmpTargets,
            stream,
            outputSettings,
            (state, detail) => {
              if (state === 'error' || state === 'closed') {
                setDestinations((prev) =>
                  prev.map((d) =>
                    rtmpTargets.some((r) => r.id === d.id)
                      ? {
                          ...d,
                          status: state === 'error' ? 'error' : 'idle',
                          lastError: detail,
                        }
                      : d
                  )
                );
              }
            }
          );
          relaySessionRef.current = relay;
          startedAny = true;
          setDestinations((prev) =>
            prev.map((d) =>
              rtmpTargets.some((r) => r.id === d.id)
                ? { ...d, status: 'live', lastError: undefined }
                : d
            )
          );
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Relay server unreachable';
          setDestinations((prev) =>
            prev.map((d) =>
              rtmpTargets.some((r) => r.id === d.id)
                ? {
                    ...d,
                    status: 'error',
                    lastError: `${msg} — run node relay/rtmp-bridge.mjs`,
                  }
                : d
            )
          );
        }
      }
    }

    if (startedAny) {
      setIsLive(true);
      showNotice('Broadcast is live.', 'ok');
    } else {
      setStreamModalTab('destinations');
      setStreamModalOpen(true);
      showNotice('Could not connect to streaming target. Check URL / Relay setup.', 'warn');
    }
  };

  // Virtual Camera: Floating PiP & Clean Fullscreen Output
  const handleTogglePip = async () => {
    const video = pipVideoRef.current;
    const canvas = programCanvasRef.current;
    if (!video || !canvas) return;

    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
      setPipActive(false);
      return;
    }

    if (!('requestPictureInPicture' in video)) {
      showNotice('Picture-in-Picture is not supported in this browser.', 'warn');
      return;
    }

    try {
      const stream = canvas.captureStream(outputSettings.fps);
      video.srcObject = stream;
      await video.play();
      await video.requestPictureInPicture();
      setPipActive(true);
      video.addEventListener(
        'leavepictureinpicture',
        () => setPipActive(false),
        { once: true }
      );
    } catch {
      showNotice('Could not launch Picture-in-Picture output.', 'warn');
    }
  };

  const handleOpenCleanOutput = () => {
    setShowVirtualCam(false);
    setCleanOutputMode(true);
    setSelectedSourceId(null);
    if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen().catch(() => undefined);
    }
    showNotice('Clean Output active — press Esc to return to studio controls.', 'info');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<{
        scenes: StudioScene[];
        transition: TransitionConfig;
        outputSettings: OutputSettings;
        voiceFx: VoiceEnhancementSettings;
      }>;
      if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
        setScenes(parsed.scenes);
        setProgramSceneId(parsed.scenes[0].id);
        setPreviewSceneId(parsed.scenes[1]?.id || parsed.scenes[0].id);
      }
      if (parsed.transition) setTransition(parsed.transition);
      if (parsed.outputSettings) setOutputSettings(parsed.outputSettings);
      if (parsed.voiceFx) setVoiceFx({ ...DEFAULT_VOICE_FX, ...parsed.voiceFx });
      showNotice(`Imported scene pack "${file.name}".`, 'ok');
    } catch {
      showNotice('Invalid scene pack JSON file.', 'warn');
    }
  };

  const deleteRecording = (id: string) => {
    setRecordings((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((r) => r.id !== id);
    });
  };

  // Active main webcam source for single-camera studio lighting, AI background & multi-angle PTZ
  const activeWebcamSource = useMemo(() => {
    if (selectedSource?.type === 'webcam') return selectedSource;
    return editableScene?.sources.find((s) => s.type === 'webcam') || null;
  }, [selectedSource, editableScene]);

  const handleUpdateCameraSettings = useCallback(
    (sourceId: string, patch: Partial<CameraLightingSettings>) => {
      setScenes((prev) =>
        prev.map((scene) => ({
          ...scene,
          sources: scene.sources.map((src) => {
            if (src.id !== sourceId) return src;
            return {
              ...src,
              cameraSettings: {
                ...DEFAULT_CAMERA_SETTINGS,
                ...(src.cameraSettings || {}),
                ...patch,
              },
            };
          }),
        }))
      );
    },
    []
  );

  // Automatic single-camera multi-angle Director switching
  const activeWebcamId = activeWebcamSource?.id || null;
  const activeWebcamAutoDirector = Boolean(
    activeWebcamSource?.cameraSettings?.enabled &&
      activeWebcamSource?.cameraSettings?.ptzEnabled &&
      activeWebcamSource?.cameraSettings?.autoDirector
  );
  const activeWebcamAutoSec =
    activeWebcamSource?.cameraSettings?.autoDirectorSec || 10;

  useEffect(() => {
    if (!activeWebcamId || !activeWebcamAutoDirector) return;
    let step = 0;
    const id = window.setInterval(() => {
      step = (step + 1) % AUTO_DIRECTOR_SEQUENCE.length;
      const nextAngle = AUTO_DIRECTOR_SEQUENCE[step];
      handleUpdateCameraSettings(activeWebcamId, { angle: nextAngle });
    }, activeWebcamAutoSec * 1000);
    return () => window.clearInterval(id);
  }, [
    activeWebcamId,
    activeWebcamAutoDirector,
    activeWebcamAutoSec,
    handleUpdateCameraSettings,
  ]);

  // Studio Backgrounds (16 presets incl. SanjaayTechie Neon) & Animated Stickers
  const activeBackdropSource = useMemo(() => {
    const srcs = editableScene?.sources || [];
    return (
      srcs.find((s) => Boolean(s.backdropId)) ||
      srcs.find((s) => (s.type === 'image' || s.type === 'color') && s.width >= 0.95 && s.height >= 0.95)
    );
  }, [editableScene]);

  const handleChangeQuoteStyle = useCallback((patch: Partial<QuoteStyleConfig>) => {
    setQuoteStyle((prev) => {
      const next = { ...prev, ...patch };
      if (patch.fontFamily) ensureStudioFontLoaded(patch.fontFamily);
      try {
        localStorage.setItem('airstage_quote_style_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleChangeCaptionSettings = useCallback((patch: Partial<CaptionSettings>) => {
    setCaptionSettings((prev) => {
      const next = { ...prev, ...patch };
      if (patch.fontFamily) ensureStudioFontLoaded(patch.fontFamily);
      try {
        localStorage.setItem('airstage_captions_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  const stopSpeechRecognition = useCallback(() => {
    captionListeningRef.current = false;
    setCaptionListening(false);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
  }, []);

  const startSpeechRecognition = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: {
          resultIndex: number;
          results: ArrayLike<{
            isFinal: boolean;
            0: { transcript: string };
          }>;
        }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: ((ev: {
          resultIndex: number;
          results: ArrayLike<{
            isFinal: boolean;
            0: { transcript: string };
          }>;
        }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) {
      setSpeechError('Speech recognition is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    stopSpeechRecognition();
    setSpeechError(null);
    captionListeningRef.current = true;
    setCaptionListening(true);
    handleChangeCaptionSettings({ enabled: true });

    const rec = new Ctor();
    rec.lang = captionSettingsRef.current.language;
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      let interim = '';
      let finalChunk = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += text + ' ';
        } else {
          interim += text;
        }
      }
      const cfg = captionSettingsRef.current;
      if (finalChunk.trim()) {
        const raw = finalChunk.trim();
        const corrected = applyCaptionCorrections(
          raw,
          cfg.correctionRules,
          cfg.autoCorrectEnabled
        );
        setLiveCaptionText(corrected);
        setCaptionSegments((prev) => [
          ...prev.slice(-199),
          {
            id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: corrected,
            rawText: raw,
            language: cfg.language,
            createdAt: Date.now(),
          },
        ]);
      } else if (interim.trim()) {
        const corrected = applyCaptionCorrections(
          interim.trim(),
          cfg.correctionRules,
          cfg.autoCorrectEnabled
        );
        setLiveCaptionText(corrected);
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setSpeechError('Microphone permission blocked for live captions.');
        stopSpeechRecognition();
      } else if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setSpeechError(`Caption mic notice: ${ev.error}`);
      }
    };

    rec.onend = () => {
      if (captionListeningRef.current) {
        try {
          rec.lang = captionSettingsRef.current.language;
          rec.start();
        } catch {
          // ignore restart collision
        }
      }
    };

    speechRecRef.current = rec;
    try {
      rec.start();
    } catch {
      setSpeechError('Could not start speech recognition. Try again.');
      stopSpeechRecognition();
    }
  }, [handleChangeCaptionSettings, stopSpeechRecognition]);

  useEffect(() => {
    return () => {
      stopSpeechRecognition();
    };
  }, [stopSpeechRecognition]);

  const handleToggleCaptionListening = useCallback(() => {
    if (captionListeningRef.current) {
      stopSpeechRecognition();
    } else {
      startSpeechRecognition();
    }
  }, [startSpeechRecognition, stopSpeechRecognition]);

  const handlePushManualCaption = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      handleChangeCaptionSettings({ enabled: true });
      setLiveCaptionText(cleaned);
      setCaptionSegments((prev) => [
        ...prev.slice(-199),
        {
          id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: cleaned,
          rawText: cleaned,
          language: captionSettingsRef.current.language,
          createdAt: Date.now(),
        },
      ]);
    },
    [handleChangeCaptionSettings]
  );

  const handleUpdateCaptionSegment = useCallback(
    (id: string, nextText: string) => {
      setCaptionSegments((prev) =>
        prev.map((seg) => (seg.id === id ? { ...seg, text: nextText } : seg))
      );
    },
    []
  );

  const handleApplyRulesToSegments = useCallback(() => {
    const cfg = captionSettingsRef.current;
    setCaptionSegments((prev) =>
      prev.map((seg) => ({
        ...seg,
        text: applyCaptionCorrections(seg.text, cfg.correctionRules, true),
      }))
    );
    if (liveCaptionTextRef.current) {
      setLiveCaptionText(
        applyCaptionCorrections(
          liveCaptionTextRef.current,
          cfg.correctionRules,
          true
        )
      );
    }
  }, []);

  const handleChangeChannelName = (nextName: string) => {
    setChannelName(nextName);
    try {
      localStorage.setItem('airstage_channel_name_v1', nextName);
    } catch {
      // ignore
    }
    setScenes((prev) =>
      prev.map((scene) => ({
        ...scene,
        sources: scene.sources.map((src) =>
          src.backdropId === 'sanjaaytechie-neon' || src.stickerId === 'sanjaaytechie-neon'
            ? { ...src, text: nextName || 'SanjaayTechie' }
            : src
        ),
      }))
    );
  };

  const applyBackdropToScene = (
    scene: StudioScene,
    preset: StudioBackdropPreset,
    customText: string
  ): StudioScene => {
    const existingIdx = scene.sources.findIndex(
      (s) =>
        Boolean(s.backdropId) ||
        ((s.type === 'image' || s.type === 'color') && s.width >= 0.95 && s.height >= 0.95)
    );
    const updatedBg: StudioSource = {
      id: existingIdx >= 0 ? scene.sources[existingIdx].id : `src-bg-${Date.now()}`,
      name: preset.name,
      type: 'color',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      visible: true,
      locked: true,
      opacity: 1,
      borderRadius: 0,
      mirror: false,
      shadow: false,
      fit: 'cover',
      color: preset.primary,
      gradientEnd: preset.secondary,
      backdropId: preset.id,
      text: preset.id === 'sanjaaytechie-neon' ? customText || 'SanjaayTechie' : undefined,
    };
    const nextSources = scene.sources.slice();
    if (existingIdx >= 0) {
      nextSources.splice(existingIdx, 1);
    }
    // Always keep the studio background behind screen, webcam, text & stickers
    nextSources.unshift(updatedBg);
    return { ...scene, sources: nextSources };
  };

  const handleSelectBackdrop = (preset: StudioBackdropPreset, applyAll = false) => {
    setScenes((prev) =>
      prev.map((scene) => {
        if (!applyAll && scene.id !== editableSceneId) return scene;
        return applyBackdropToScene(scene, preset, channelName);
      })
    );
    showNotice(
      applyAll
        ? `Applied "${preset.name}" behind all scenes.`
        : `Studio background set to "${preset.name}".`,
      'ok'
    );
  };

  const handleToggleBackdropVisible = () => {
    setScenes((prev) =>
      prev.map((scene) => {
        if (scene.id !== editableSceneId) return scene;
        const idx = scene.sources.findIndex(
          (s) =>
            Boolean(s.backdropId) ||
            ((s.type === 'image' || s.type === 'color') && s.width >= 0.95 && s.height >= 0.95)
        );
        if (idx >= 0) {
          const next = scene.sources.slice();
          next[idx] = { ...next[idx], visible: !next[idx].visible };
          return { ...scene, sources: next };
        }
        return applyBackdropToScene(
          scene,
          {
            id: 'sanjaaytechie-neon',
            name: 'SanjaayTechie Neon',
            category: 'neon',
            style: 'neon-wall',
            primary: '#090D16',
            secondary: '#111A2B',
            accent: '#22D3EE',
            neonText: channelName || 'SanjaayTechie',
          },
          channelName
        );
      })
    );
  };

  const handleAddSticker = (preset: StickerPreset) => {
    const newId = `sticker-${preset.id}-${Date.now()}`;
    const isVertical = outputSettings.aspectRatio === '9:16';
    const w = isVertical ? Math.min(0.68, preset.defaultW * 1.9) : preset.defaultW;
    const h = isVertical ? Math.min(0.14, preset.defaultH * 0.95) : preset.defaultH;
    const stickerSource: StudioSource = {
      id: newId,
      name: preset.name,
      type: 'sticker',
      stickerId: preset.id,
      text: preset.id === 'sanjaaytechie-neon' ? channelName || 'SanjaayTechie' : undefined,
      x: Math.max(0.04, 0.96 - w),
      y: Math.max(0.06, 0.84 - h),
      width: w,
      height: h,
      visible: true,
      locked: false,
      opacity: 1,
      borderRadius: 0,
      mirror: false,
      shadow: true,
      fit: 'contain',
    };
    setScenes((prev) =>
      prev.map((scene) =>
        scene.id === editableSceneId
          ? { ...scene, sources: [...scene.sources, stickerSource] }
          : scene
      )
    );
    setSelectedSourceId(newId);
    setShowBackdropModal(false);
    showNotice(`Added animated sticker "${preset.name}" — drag & resize on stage.`, 'ok');
  };

  const handleUploadCustomSticker = (file: File) => {
    const url = URL.createObjectURL(file);
    const newId = `sticker-upload-${Date.now()}`;
    const stickerSource: StudioSource = {
      id: newId,
      name: file.name.replace(/\.[^.]+$/, '') || 'Custom Sticker',
      type: 'image',
      x: 0.72,
      y: 0.68,
      width: 0.22,
      height: 0.22,
      visible: true,
      locked: false,
      opacity: 1,
      borderRadius: 8,
      mirror: false,
      shadow: true,
      fit: 'contain',
      assetUrl: url,
    };
    setScenes((prev) =>
      prev.map((scene) =>
        scene.id === editableSceneId
          ? { ...scene, sources: [...scene.sources, stickerSource] }
          : scene
      )
    );
    setSelectedSourceId(newId);
    setShowBackdropModal(false);
    showNotice(`Added custom sticker "${file.name}".`, 'ok');
  };

  // Live HTML iframe overlays with exact matching webcam masks & crop zoom
  const renderBrowserOverlays = (scene: StudioScene | undefined) => {
    if (!scene) return null;
    const browserOverlays = scene.sources.filter(
      (s) =>
        s.visible &&
        s.type === 'overlay' &&
        s.overlayWidget === 'browser-url' &&
        s.overlayUrl &&
        /^https?:\/\//.test(s.overlayUrl) &&
        !(s.overlayHasLiveStream && mediaRegistryRef.current.videos.has(s.id))
    );
    return browserOverlays.map((ov) => {
      const clipStyle = getMaskClipStyle(ov);
      const z = ov.maskZoom ?? 1;
      const panX = ov.maskPanX ?? 0;
      const panY = ov.maskPanY ?? 0;
      const bw = ov.borderWidth ?? 0;
      return (
        <div
          key={ov.id}
          className="absolute pointer-events-none"
          style={{
            left: `${ov.x * 100}%`,
            top: `${ov.y * 100}%`,
            width: `${ov.width * 100}%`,
            height: `${ov.height * 100}%`,
            opacity: ov.opacity,
            filter: ov.shadow ? 'drop-shadow(0 12px 24px rgba(0,0,0,0.48))' : undefined,
          }}
        >
          <div
            className="w-full h-full relative bg-black"
            style={clipStyle}
          >
            <iframe
              src={ov.overlayUrl}
              title={ov.name}
              allow="autoplay; camera; microphone; fullscreen"
              sandbox="allow-scripts allow-same-origin"
              className="absolute inset-0 w-full h-full border-0 bg-transparent"
              style={{
                transform: `translate(${panX}%, ${panY}%) scale(${z})`,
                transformOrigin: 'center center',
              }}
            />
          </div>
          {bw > 0 &&
            (ov.maskShape === 'hexagon' || ov.maskShape === 'diamond' ? (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <polygon
                  points={
                    ov.maskShape === 'hexagon'
                      ? '50,1 96,26 96,74 50,99 4,74 4,26'
                      : '50,1 99,50 50,99 1,50'
                  }
                  fill="none"
                  stroke={ov.borderColor || '#FFFFFF'}
                  strokeWidth={bw * 2}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : ov.maskShape === 'circle' ? (
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="xMidYMid meet"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="49"
                  fill="none"
                  stroke={ov.borderColor || '#FFFFFF'}
                  strokeWidth={bw * 2}
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            ) : (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  ...clipStyle,
                  border: `${bw}px solid ${ov.borderColor || '#FFFFFF'}`,
                }}
              />
            ))}
        </div>
      );
    });
  };

  // Pure CSS selection outline & resize handle (never drawn into recorded canvas!)
  const renderSelectionOverlay = (scene: StudioScene | undefined) => {
    if (cleanOutputMode || isRecording || !scene || !selectedSourceId) return null;
    const sel = scene.sources.find((s) => s.id === selectedSourceId);
    if (!sel || !sel.visible) return null;

    return (
      <div
        className="absolute pointer-events-none"
        style={{
          left: `${sel.x * 100}%`,
          top: `${sel.y * 100}%`,
          width: `${sel.width * 100}%`,
          height: `${sel.height * 100}%`,
          border: sel.locked ? '2px dashed #F59E0B' : '2px solid #3B82F6',
        }}
      >
        {!sel.locked && (
          <div className="absolute -right-1.5 -bottom-1.5 w-3 h-3 bg-white border-2 border-[#2563EB] rounded-xs" />
        )}
      </div>
    );
  };

  const activeAspectClass =
    outputSettings.aspectRatio === '9:16' ? 'aspect-[9/16]' : 'aspect-video';

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex flex-col bg-[#0B0C0F] text-[#F1F2F4] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* Hidden file picker for image / video imports */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFileSelected(f);
          e.target.value = '';
        }}
      />
      {/* Hidden video element powering Picture-in-Picture Virtual Camera output */}
      <video ref={pipVideoRef} muted playsInline className="hidden" />
      {/* Off-screen live video decoder sink (keep tiny non-zero opacity so Chrome never skips frames) */}
      <div
        ref={videoSinkRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-2 h-2 overflow-hidden pointer-events-none"
        style={{ opacity: 0.001 }}
      />

      {/* Top Bar */}
      {!cleanOutputMode && (
        <header className="h-12 px-2.5 sm:px-4 border-b border-[#20242E] bg-[#0F1116] flex items-center justify-between gap-2 sm:gap-4 shrink-0 overflow-hidden">
          {/* Brand + Quick Canvas Format */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 shrink">
            <h1 className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              <span className="sm:hidden">AirStage</span>
              <span className="hidden sm:inline">AirStage Studio</span>
            </h1>

            <div className="hidden sm:flex items-center gap-1 p-0.5 bg-[#171B24] border border-[#242936] rounded">
              {(['16:9', '9:16'] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() =>
                    setOutputSettings((prev) => ({ ...prev, aspectRatio: ratio }))
                  }
                  className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-sm transition-colors whitespace-nowrap ${
                    outputSettings.aspectRatio === ratio
                      ? 'bg-[#262D3D] text-white'
                      : 'text-[#8E96A6] hover:text-white'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <div className="hidden md:flex items-center gap-1.5">
              <select
                aria-label="Output resolution"
                value={outputSettings.resolution}
                onChange={(e) =>
                  setOutputSettings((prev) => ({
                    ...prev,
                    resolution: e.target.value as ResolutionPreset,
                  }))
                }
                className="h-7 px-2 bg-[#171B24] border border-[#242936] rounded text-[11px] font-mono text-[#D6DAE2] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p FHD</option>
                <option value="1440p">1440p QHD</option>
                <option value="4k">4K UHD</option>
              </select>
              <select
                aria-label="Frame rate"
                value={outputSettings.fps}
                onChange={(e) =>
                  setOutputSettings((prev) => ({
                    ...prev,
                    fps: Number(e.target.value) as FrameRate,
                  }))
                }
                className="h-7 px-2 bg-[#171B24] border border-[#242936] rounded text-[11px] font-mono text-[#D6DAE2] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value={30}>30 FPS</option>
                <option value={60}>60 FPS</option>
              </select>
            </div>
          </div>

          {/* Primary Broadcast Actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setStudioMode((v) => !v)}
              title="Toggle Studio Mode (Preview / Program)"
              aria-label="Toggle Studio Mode"
              className={`hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                studioMode
                  ? 'bg-[#2563EB]/20 text-[#93C5FD] border border-[#3B82F6]/40'
                  : 'bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border border-[#242936]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Studio Mode</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCameraControl(true)}
              title="Studio Camera, Lighting & Multi-Angle Control"
              aria-label="Studio Camera Control"
              className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border border-[#242936] transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5 text-[#60A5FA]" />
              <span className="hidden lg:inline">Camera</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCaptionsModal(true)}
              title="Live Captions, Kannada & Style Editor"
              aria-label="Live Captions and Corrections"
              className={`hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                captionSettings.enabled
                  ? 'bg-[#2563EB]/20 text-[#93C5FD] border-[#3B82F6]/40'
                  : 'bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border-[#242936]'
              }`}
            >
              <Subtitles className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden lg:inline">Captions</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTeleprompter((v) => !v)}
              title="Floating Teleprompter Script (not recorded in video)"
              aria-label="Teleprompter Script"
              className={`hidden sm:flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                showTeleprompter
                  ? 'bg-[#2563EB]/20 text-[#93C5FD] border-[#3B82F6]/40'
                  : 'bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border border-[#242936]'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden xl:inline">Script</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setBackdropModalTab('backdrops');
                setShowBackdropModal(true);
              }}
              title="Studio Backgrounds & Animated Stickers"
              aria-label="Studio Backgrounds and Stickers"
              className="hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border border-[#242936] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" />
              <span className="hidden lg:inline">BG &amp; Stickers</span>
            </button>

            <button
              type="button"
              onClick={() => setShowVirtualCam(true)}
              title="Virtual Camera & Clean Output"
              aria-label="Virtual Camera"
              className="hidden md:flex items-center gap-1.5 h-8 px-2.5 rounded text-xs font-medium bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border border-[#242936] transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Virtual Cam</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStreamModalTab('destinations');
                setStreamModalOpen(true);
              }}
              title="Output, Stream & Recordings"
              aria-label="Output settings"
              className="flex items-center gap-1.5 h-8 px-2 sm:px-2.5 rounded text-xs font-medium bg-[#171B24] hover:bg-[#212633] text-[#C6CDD9] border border-[#242936] transition-colors whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Output</span>
            </button>

            <PWAInstallButton />

            <div className="hidden sm:block w-px h-5 bg-[#262B38] mx-0.5" />

            {isRecording && (
              <button
                type="button"
                onClick={togglePauseRecording}
                title={isPaused ? 'Resume recording' : 'Pause recording'}
                className="flex items-center justify-center h-8 w-8 rounded bg-[#1F2430] hover:bg-[#2A3142] text-[#F1F2F4] border border-[#2E3545]"
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleRecordClick}
              className={`flex items-center gap-1 sm:gap-1.5 h-8 px-2.5 sm:px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                isRecording
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : 'bg-[#1D2330] hover:bg-[#262E3F] text-white border border-[#2F374A]'
              }`}
            >
              {isRecording ? (
                <Square className="w-3 h-3 fill-current" />
              ) : (
                <Disc className="w-3.5 h-3.5 text-[#F87171]" />
              )}
              {isRecording ? (
                <span className="font-mono tabular-nums">
                  {formatTimecode(recordSeconds)}
                </span>
              ) : (
                <>
                  <span className="sm:hidden">Rec</span>
                  <span className="hidden sm:inline">Record</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isLive) {
                  void stopLiveStream();
                } else {
                  void startLiveStream();
                }
              }}
              className={`flex items-center gap-1 sm:gap-1.5 h-8 px-2.5 sm:px-3.5 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                isLive
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {isLive ? (
                <span className="font-mono tabular-nums">
                  Live {formatTimecode(streamSeconds)}
                </span>
              ) : (
                <>
                  <span className="sm:hidden">Live</span>
                  <span className="hidden sm:inline">Go Live</span>
                </>
              )}
            </button>
          </div>
        </header>
      )}

      {/* Inline Toast Notice */}
      {notice && !cleanOutputMode && (
        <div
          className={`px-4 py-1.5 text-xs flex items-center justify-between border-b shrink-0 ${
            notice.tone === 'warn'
              ? 'bg-[#2A1D12] border-[#6B421D] text-[#FDE68A]'
              : notice.tone === 'ok'
                ? 'bg-[#11241B] border-[#1F5139] text-[#A7F3D0]'
                : 'bg-[#151D2B] border-[#253652] text-[#BFDBFE]'
          }`}
        >
          <span className="truncate">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-3 opacity-80 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Preview / Program Canvas Viewport */}
      <main
        className={`relative flex-1 min-h-0 flex items-center justify-center ${
          cleanOutputMode ? 'p-0 bg-black' : 'p-3 lg:p-4 bg-[#090A0D]'
        }`}
      >
        {cleanOutputMode && (
          <button
            type="button"
            onClick={() => {
              setCleanOutputMode(false);
              if (document.fullscreenElement) {
                void document.exitFullscreen();
              }
            }}
            className="fixed top-3 right-3 z-50 px-3 py-1.5 bg-black/70 hover:bg-black/90 border border-white/20 rounded text-xs text-white opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity"
          >
            Exit Clean Output (Esc)
          </button>
        )}

        {studioMode && !cleanOutputMode ? (
          <div className="w-full h-full flex flex-col md:flex-row gap-2.5 lg:gap-3 items-center justify-center min-h-0">
            {/* Preview Monitor */}
            <div className="flex-1 w-full h-full min-h-0 min-w-0 flex flex-col items-center justify-center gap-1">
              <div className="w-full flex items-center justify-between px-1 max-w-full">
                <span className="text-[11px] font-semibold text-[#4ADE80] truncate">
                  Preview · {editableScene?.name}
                </span>
                <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[#7D8596] shrink-0">
                  Drag layers to edit
                </span>
              </div>
              <div
                className={`relative ${activeAspectClass} max-h-[calc(100%-22px)] max-w-full w-auto h-auto bg-black border border-[#2A332E] rounded overflow-hidden shadow-lg`}
              >
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  className="w-full h-full block cursor-move touch-none"
                />
                {renderBrowserOverlays(editableScene)}
                {renderSelectionOverlay(editableScene)}
              </div>
            </div>

            {/* Center Transition Column */}
            <div className="flex md:flex-col items-center justify-center gap-2 px-1 shrink-0">
              <button
                type="button"
                onClick={handleTransitionPreviewToProgram}
                className="flex md:flex-col items-center gap-1.5 px-3 py-2 md:py-3 bg-[#2563EB] hover:bg-[#1D4ED8] rounded text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>Transition</span>
              </button>
              <span className="text-[10px] font-mono text-[#7D8596] whitespace-nowrap">
                {transition.type} · {transition.durationMs}ms
              </span>
            </div>

            {/* Program Monitor */}
            <div className="flex-1 w-full h-full min-h-0 min-w-0 flex flex-col items-center justify-center gap-1">
              <div className="w-full flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold text-[#F87171] truncate">
                  Program · {programScene?.name}
                </span>
                <span className="text-[11px] font-mono tabular-nums text-[#7D8596] shrink-0">
                  {dims.label}
                </span>
              </div>
              <div
                ref={stageWrapperRef}
                className={`relative ${activeAspectClass} max-h-[calc(100%-22px)] max-w-full w-auto h-auto bg-black border border-[#3B2629] rounded overflow-hidden shadow-lg`}
              >
                <canvas
                  ref={programCanvasRef}
                  className="w-full h-full block"
                />
                {renderBrowserOverlays(programScene)}
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={stageWrapperRef}
            className={`relative ${activeAspectClass} ${
              cleanOutputMode
                ? 'max-h-[100dvh] max-w-full'
                : 'max-h-full max-w-full border border-[#232732] rounded shadow-2xl'
            } bg-black overflow-hidden w-auto h-auto`}
          >
            <canvas
              ref={programCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              className={`w-full h-full block touch-none ${
                cleanOutputMode ? '' : 'cursor-move'
              }`}
            />
            {renderBrowserOverlays(programScene)}
            {renderSelectionOverlay(programScene)}
          </div>
        )}
      </main>

      {/* Lower Broadcast Dock — Touch-tabbed on Phone & Tablet, 5-column desk on Mac/Desktop */}
      {!cleanOutputMode && (
        <section className="shrink-0 border-t border-[#20242E] bg-[#111318] flex flex-col h-[38dvh] min-h-[230px] max-h-[340px] sm:h-[268px] lg:h-[278px] lg:grid lg:grid-cols-[185px_215px_235px_minmax(250px,1fr)_200px] xl:grid-cols-[195px_225px_250px_minmax(280px,1fr)_215px] lg:divide-x lg:divide-[#20242E] overflow-hidden">
          {/* Phone & Tablet Dock Tab Strip */}
          <div
            role="tablist"
            aria-label="Studio workspace panels"
            className="flex lg:hidden items-stretch border-b border-[#20242E] bg-[#0D0F14] shrink-0 overflow-x-auto"
          >
            {(
              [
                { id: 'scenes', label: 'Scenes', icon: Layers },
                { id: 'sources', label: 'Sources', icon: Monitor },
                { id: 'properties', label: 'Props', icon: SlidersHorizontal },
                { id: 'audio', label: 'Audio', icon: Mic },
                { id: 'transitions', label: 'FX', icon: ArrowRightLeft },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mobileDockTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setMobileDockTab(id)}
                  className={`flex-1 min-w-[64px] h-11 flex items-center justify-center gap-1.5 px-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                    active
                      ? 'border-[#3B82F6] text-white bg-[#141822]'
                      : 'border-transparent text-[#8E96A6] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* 1. Scenes Dock */}
          <div
            className={`${
              mobileDockTab === 'scenes' ? 'flex' : 'hidden'
            } lg:flex flex-col flex-1 min-h-0 min-w-0`}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#232732] shrink-0">
              <h3 className="text-xs font-semibold text-[#E5E7EB]">Scenes</h3>
              <button
                type="button"
                onClick={addScene}
                title="Add scene"
                className="p-1 text-[#A4ACB9] hover:text-white hover:bg-[#232732] rounded transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto studio-scroll p-1.5 space-y-0.5">
              {scenes.map((scene) => {
                const isProg = scene.id === programSceneId;
                const isPrev = studioMode && scene.id === previewSceneId;
                return (
                  <div
                    key={scene.id}
                    className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded cursor-pointer transition-colors ${
                      isProg
                        ? 'bg-[#2563EB]/20 text-white'
                        : isPrev
                          ? 'bg-[#16A34A]/15 text-[#D1FAE5]'
                          : 'text-[#B8C0CC] hover:bg-[#1B1F28] hover:text-white'
                    }`}
                    onClick={() => handleSceneClick(scene.id)}
                  >
                    {editingSceneId === scene.id ? (
                      <input
                        autoFocus
                        value={editingSceneName}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingSceneName(e.target.value)}
                        onBlur={() => commitRenameScene(scene.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRenameScene(scene.id);
                          if (e.key === 'Escape') setEditingSceneId(null);
                        }}
                        className="w-full h-6 px-1.5 text-xs bg-[#0B0D12] border border-[#3B82F6] rounded text-white focus:outline-none"
                      />
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Layers className="w-3 h-3 shrink-0 opacity-70" />
                          <span className="text-xs truncate">{scene.name}</span>
                        </div>
                        <div
                          className={`${
                            isProg ? 'flex' : 'hidden group-hover:flex'
                          } lg:hidden lg:group-hover:flex items-center gap-0.5 shrink-0`}
                        >
                          <button
                            type="button"
                            title="Rename scene"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSceneId(scene.id);
                              setEditingSceneName(scene.name);
                            }}
                            className="p-0.5 hover:text-white"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Duplicate scene"
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateScene(scene.id);
                            }}
                            className="p-0.5 hover:text-white"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Delete scene"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteScene(scene.id);
                            }}
                            className="p-0.5 hover:text-[#F87171]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Sources Dock */}
          <div
            className={`${
              mobileDockTab === 'sources' ? 'flex' : 'hidden'
            } lg:flex flex-col flex-1 min-h-0 min-w-0`}
          >
            <div className="flex items-center justify-between gap-1.5 px-3 py-2 border-b border-[#232732] shrink-0">
              <h3 className="text-xs font-semibold text-[#E5E7EB]">Sources</h3>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setBackdropModalTab('stickers');
                    setShowBackdropModal(true);
                  }}
                  title="Studio Backgrounds & Animated Stickers"
                  className="flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium bg-[#171B24] hover:bg-[#232A38] text-[#93C5FD] border border-[#2A3040] rounded transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  BG
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddSource(true)}
                  className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto studio-scroll p-1.5 space-y-0.5">
              {(editableScene?.sources || [])
                .slice()
                .reverse()
                .map((src) => {
                  const selected = src.id === selectedSourceId;
                  return (
                    <div
                      key={src.id}
                      onClick={() => setSelectedSourceId(src.id)}
                      className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#232A38] text-white'
                          : 'text-[#B8C0CC] hover:bg-[#1B1F28] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <SourceIcon type={src.type} />
                        <span
                          className={`text-xs truncate ${
                            src.visible ? '' : 'opacity-45 line-through'
                          }`}
                        >
                          {src.name}
                        </span>
                        {src.overlayWidget === 'browser-url' &&
                          src.overlayHasLiveStream && (
                            <span className="text-[10px] font-medium text-[#4ADE80] shrink-0">
                              Bound
                            </span>
                          )}
                        {src.type === 'audio-input' &&
                          extraMicActiveMap[src.id] && (
                            <span className="text-[10px] font-medium text-[#4ADE80] shrink-0">
                              Live
                            </span>
                          )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title={src.visible ? 'Hide layer' : 'Show layer'}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateSource(src.id, { visible: !src.visible });
                          }}
                          className="p-0.5 text-[#8E96A6] hover:text-white"
                        >
                          {src.visible ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3 text-[#F59E0B]" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={src.locked ? 'Unlock layer' : 'Lock layer'}
                          onClick={(e) => {
                            e.stopPropagation();
                            updateSource(src.id, { locked: !src.locked });
                          }}
                          className="p-0.5 text-[#8E96A6] hover:text-white"
                        >
                          {src.locked ? (
                            <Lock className="w-3 h-3 text-[#F59E0B]" />
                          ) : (
                            <Unlock className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            {selectedSource && (
              <div className="px-2 py-1.5 border-t border-[#232732] bg-[#0F1116] flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Bring layer forward"
                    onClick={() => reorderSource(selectedSource.id, 'up')}
                    className="p-1 text-[#A4ACB9] hover:text-white hover:bg-[#222733] rounded"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Send layer backward"
                    onClick={() => reorderSource(selectedSource.id, 'down')}
                    className="p-1 text-[#A4ACB9] hover:text-white hover:bg-[#222733] rounded"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  title="Delete selected source"
                  onClick={() => deleteSource(selectedSource.id)}
                  className="flex items-center gap-1 px-2 py-0.5 text-[11px] text-[#F87171] hover:bg-[#DC2626]/20 rounded"
                >
                  <Trash2 className="w-3 h-3" />
                  Remove
                </button>
              </div>
            )}
          </div>

          {/* 3. Source Properties Inspector */}
          <div
            className={`${
              mobileDockTab === 'properties' ? 'flex' : 'hidden'
            } lg:flex flex-col flex-1 min-h-0 min-w-0`}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#232732] shrink-0">
              <h3 className="text-xs font-semibold text-[#E5E7EB]">
                Source Properties
              </h3>
            </div>
            <div className="flex-1 min-h-0">
              <SourcePropertiesPanel
                source={selectedSource}
                aspectRatio={outputSettings.aspectRatio}
                onUpdate={updateSource}
                videoDevices={videoDevices}
                audioInputs={audioInputs}
                extraMicActiveMap={extraMicActiveMap}
                onScanAndUnlockMics={() => void scanAndUnlockMics()}
                onToggleExtraMic={(srcId, devId) =>
                  void toggleExtraMic(srcId, devId)
                }
                onSwitchExtraMicDevice={(srcId, devId) =>
                  void handleSwitchExtraMicDevice(srcId, devId)
                }
                onSwitchWebcamDevice={(srcId, devId) =>
                  void captureWebcamIntoSource(srcId, devId)
                }
                onRecaptureScreen={(srcId) =>
                  void captureScreenIntoSource(srcId)
                }
                onBindOverlayTab={(srcId) => void bindOverlayTab(srcId)}
                onBindOverlayWebcam={(srcId) => void bindOverlayWebcam(srcId)}
                onUnbindOverlayStream={unbindOverlayStream}
                onOpenCameraControl={() => setShowCameraControl(true)}
              />
            </div>
          </div>

          {/* 4. Audio Mixer */}
          <div
            className={`${
              mobileDockTab === 'audio' ? 'flex' : 'hidden'
            } lg:flex flex-col flex-1 min-h-0 min-w-0`}
          >
            <AudioMixerDock
              audioEngine={audioEngineRef.current}
              channels={audioChannels}
              onUpdateChannel={updateAudioChannel}
              micActive={micActive}
              onToggleMicCapture={toggleMicCapture}
              audioInputs={audioInputs}
              audioOutputs={audioOutputs}
              selectedMicId={selectedMicId}
              selectedOutputId={selectedOutputId}
              onSelectMicId={(id) => void handleSelectMicId(id)}
              onSelectOutputId={(id) => void handleSelectOutputId(id)}
              onRefreshDevices={() => void refreshDevices()}
              onScanAndUnlockMics={() => void scanAndUnlockMics()}
              extraMicSources={extraMicSources}
              extraMicActiveMap={extraMicActiveMap}
              onToggleExtraMic={(srcId, devId) =>
                void toggleExtraMic(srcId, devId)
              }
              onUpdateExtraMicSource={updateExtraMicSource}
              onAddMicSource={addAudioInputSource}
              voiceFxEnabled={voiceFx.enabled}
              voiceFxPresetLabel={voiceFxPresetLabel}
              voiceOnlyActive={voiceFx.enabled && Boolean(voiceFx.muteOtherAudioWhileMic)}
              onOpenVoiceStudio={() => setShowVoiceStudio(true)}
              onToggleVoiceFx={() =>
                setVoiceFx((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
            />
          </div>

          {/* 5. Transitions */}
          <div
            className={`${
              mobileDockTab === 'transitions' ? 'flex' : 'hidden'
            } lg:flex flex-col flex-1 min-h-0 min-w-0`}
          >
            <TransitionPanel
              config={transition}
              onChange={(patch) =>
                setTransition((prev) => ({ ...prev, ...patch }))
              }
              onTriggerTransition={handleTransitionPreviewToProgram}
              canTransition={studioMode && previewSceneId !== programSceneId}
            />
          </div>
        </section>
      )}

      {/* Minimal Footer with real output metrics & mobile quick aspect ratio */}
      {!cleanOutputMode && (
        <footer className="h-9 sm:h-7 px-3 sm:px-4 border-t border-[#1D2029] bg-[#0D0F13] flex items-center justify-between gap-2 text-[11px] text-[#8E96A6] shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 font-mono tabular-nums min-w-0 truncate">
            <span>{dims.label}</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{measuredFps} FPS</span>
            {isRecording && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#FCA5A5]">
                  REC {formatTimecode(recordSeconds)}
                  <span className="hidden sm:inline"> ({formatBytes(recordBytes)})</span>
                </span>
              </>
            )}
            {isLive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#86EFAC]">
                  LIVE {formatTimecode(streamSeconds)}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                setOutputSettings((prev) => ({
                  ...prev,
                  aspectRatio: prev.aspectRatio === '16:9' ? '9:16' : '16:9',
                }))
              }
              className="sm:hidden px-2 py-0.5 font-mono tabular-nums text-[11px] bg-[#171B24] border border-[#242936] rounded text-[#CBD5E1] whitespace-nowrap"
            >
              {outputSettings.aspectRatio}
            </button>
            <button
              type="button"
              onClick={() => {
                setStreamModalTab('recordings');
                setStreamModalOpen(true);
              }}
              className="hover:text-white transition-colors whitespace-nowrap"
            >
              Recordings ({recordings.length})
            </button>
          </div>
        </footer>
      )}

      {/* Modals */}
      <AddSourceModal
        open={showAddSource}
        onClose={() => setShowAddSource(false)}
        onSelect={handleAddSourceChoice}
      />

      <StreamOutputModal
        open={streamModalOpen}
        initialTab={streamModalTab}
        onClose={() => setStreamModalOpen(false)}
        destinations={destinations}
        onChangeDestinations={setDestinations}
        outputSettings={outputSettings}
        onChangeOutputSettings={(patch) =>
          setOutputSettings((prev) => ({ ...prev, ...patch }))
        }
        recordings={recordings}
        onDeleteRecording={deleteRecording}
        isLive={isLive}
        onToggleLive={() => {
          if (isLive) {
            void stopLiveStream();
          } else {
            void startLiveStream();
          }
        }}
      />

      <VirtualCameraModal
        open={showVirtualCam}
        onClose={() => setShowVirtualCam(false)}
        onOpenCleanOutput={handleOpenCleanOutput}
        onTogglePip={() => void handleTogglePip()}
        pipActive={pipActive}
        onExportJson={() =>
          exportStudioJson({
            scenes,
            transition,
            audioChannels,
            voiceFx,
            destinations,
            outputSettings,
          })
        }
        onImportJson={(f) => void handleImportJson(f)}
        outputLabel={dims.label}
      />

      <VoiceStudioModal
        open={showVoiceStudio}
        onClose={() => setShowVoiceStudio(false)}
        audioEngine={audioEngineRef.current}
        voiceFx={voiceFx}
        onChangeVoiceFx={(patch) =>
          setVoiceFx((prev) => ({ ...prev, ...patch }))
        }
        onSelectPreset={handleSelectVoicePreset}
        micActive={micActive}
        onToggleMicCapture={() => void toggleMicCapture(selectedMicId || undefined)}
        monitoring={Boolean(audioChannels.mic.monitoring)}
        onToggleMonitoring={() =>
          updateAudioChannel('mic', {
            monitoring: !audioChannels.mic.monitoring,
          })
        }
        teleprompterOpen={showTeleprompter}
        onToggleTeleprompter={() => setShowTeleprompter((v) => !v)}
        onRecordingStateChange={(active, paused) => {
          setVoiceRecActive(active);
          setVoiceRecPaused(paused);
        }}
      />

      <BackdropStickerModal
        open={showBackdropModal}
        initialTab={backdropModalTab}
        onClose={() => setShowBackdropModal(false)}
        activeBackdropId={activeBackdropSource?.backdropId}
        backdropVisible={Boolean(activeBackdropSource?.visible)}
        channelName={channelName}
        quoteStyle={quoteStyle}
        onChangeQuoteStyle={handleChangeQuoteStyle}
        onChangeChannelName={handleChangeChannelName}
        onToggleBackdropVisible={handleToggleBackdropVisible}
        onSelectBackdrop={handleSelectBackdrop}
        onAddSticker={handleAddSticker}
        onUploadCustomSticker={handleUploadCustomSticker}
      />

      <CameraControlModal
        open={showCameraControl}
        onClose={() => setShowCameraControl(false)}
        webcamSource={activeWebcamSource}
        videoElement={
          activeWebcamSource
            ? mediaRegistryRef.current.videos.get(activeWebcamSource.id) || null
            : null
        }
        videoTrack={
          activeWebcamSource
            ? activeStreamsRef.current.get(activeWebcamSource.id)?.getVideoTracks()[0] ||
              null
            : null
        }
        videoDevices={videoDevices}
        channelName={channelName}
        quoteStyle={quoteStyle}
        onSwitchCameraDevice={(srcId, devId) =>
          void captureWebcamIntoSource(srcId, devId)
        }
        onUpdateCameraSettings={handleUpdateCameraSettings}
        onAddWebcamSource={() => void captureWebcamIntoSource()}
      />

      <CaptionsModal
        open={showCaptionsModal}
        onClose={() => setShowCaptionsModal(false)}
        settings={captionSettings}
        onChangeSettings={handleChangeCaptionSettings}
        liveText={liveCaptionText}
        listening={captionListening}
        speechSupported={speechSupported}
        speechError={speechError}
        onToggleListening={handleToggleCaptionListening}
        onPushManualCaption={handlePushManualCaption}
        onClearCaption={() => setLiveCaptionText('')}
        segments={captionSegments}
        onUpdateSegment={handleUpdateCaptionSegment}
        onDeleteSegment={(id) =>
          setCaptionSegments((prev) => prev.filter((s) => s.id !== id))
        }
        onClearSegments={() => setCaptionSegments([])}
        onApplyRulesToSegments={handleApplyRulesToSegments}
      />

      <TeleprompterOverlay
        open={showTeleprompter}
        onClose={() => setShowTeleprompter(false)}
        recordingActive={isRecording || voiceRecActive}
        recordingPaused={isRecording ? isPaused : voiceRecPaused}
      />

      {/* Smart Recording Mode Prompt for scenes containing unbound Browser URL Overlays */}
      {recordPromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setRecordPromptOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232732]">
              <h2 className="text-sm font-semibold text-white">
                Include Browser Overlay in Recording
              </h2>
              <button
                type="button"
                onClick={() => setRecordPromptOpen(false)}
                className="p-1 text-[#9CA3AF] hover:text-white rounded"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-[#CBD5E1]">
              <p className="leading-relaxed">
                Cross-origin URLs (like <span className="font-mono text-[#E2E8F0]">iphone-webcam/viewer.html</span>) cannot be copied into a raw canvas recording due to browser security. Pick how to capture your live webcam video:
              </p>
              <button
                type="button"
                onClick={() => {
                  setRecordPromptOpen(false);
                  void startStageCaptureRecording();
                }}
                className="w-full text-left p-3 bg-[#1D2A44] hover:bg-[#243456] border border-[#3B82F6]/60 rounded-md transition-colors"
              >
                <div className="font-semibold text-white">
                  Record Live Stage + Webcam Overlay
                </div>
                <div className="text-[11px] text-[#BFDBFE] mt-0.5">
                  Choose <strong>This Tab</strong> in the browser picker — records the exact masked webcam video and audio.
                </div>
              </button>
              {unboundOverlayId && (
                <button
                  type="button"
                  onClick={async () => {
                    setRecordPromptOpen(false);
                    await bindOverlayTab(unboundOverlayId);
                  }}
                  className="w-full text-left p-3 bg-[#171B24] hover:bg-[#202634] border border-[#2A3040] rounded-md transition-colors"
                >
                  <div className="font-semibold text-white">
                    Bind Viewer Tab into Mask (Best for 9:16 &amp; Live)
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                    Pick your webcam viewer tab so it draws directly inside the canvas mask for recording, transitions &amp; streaming.
                  </div>
                </button>
              )}
              {unboundOverlayId && (
                <button
                  type="button"
                  onClick={async () => {
                    setRecordPromptOpen(false);
                    await bindOverlayWebcam(unboundOverlayId);
                  }}
                  className="w-full text-left p-3 bg-[#171B24] hover:bg-[#202634] border border-[#2A3040] rounded-md transition-colors"
                >
                  <div className="font-semibold text-white">
                    Switch to Direct Camera Device
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                    Uses your USB / Mac / Continuity Camera directly with zero extra tab capture.
                  </div>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRecordPromptOpen(false);
                  startCanvasRecording();
                }}
                className="w-full py-1.5 px-3 text-[11px] text-[#7D8596] hover:text-[#CBD5E1] transition-colors"
              >
                Skip overlay and record background only
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
