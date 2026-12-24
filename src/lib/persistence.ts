import type {
  AudioChannelSettings,
  OutputSettings,
  StreamDestination,
  StudioScene,
  TransitionConfig,
  VoiceEnhancementSettings,
} from '../types/studio';

const STORAGE_KEY = 'airstage_studio_state_v1';

export interface PersistedStudioState {
  scenes: StudioScene[];
  transition: TransitionConfig;
  audioChannels: Record<'mic' | 'system' | 'media' | 'master', AudioChannelSettings>;
  voiceFx?: VoiceEnhancementSettings;
  destinations: StreamDestination[];
  outputSettings: OutputSettings;
}

/**
 * Persists studio layout and preferences safely.
 * Note: ephemeral live blob URLs and stream keys are handled cleanly.
 */
export function saveStudioState(state: PersistedStudioState): void {
  try {
    const sanitizedScenes = state.scenes.map((scene) => ({
      ...scene,
      sources: scene.sources.map((src) => {
        if (src.assetUrl && src.assetUrl.startsWith('blob:')) {
          const { assetUrl: _omit, ...rest } = src;
          return rest;
        }
        return src;
      }),
    }));

    const sanitizedDestinations = state.destinations.map((dest) => ({
      ...dest,
      status: 'idle' as const,
      lastError: undefined,
    }));

    const payload: PersistedStudioState = {
      scenes: sanitizedScenes,
      transition: state.transition,
      audioChannels: state.audioChannels,
      voiceFx: state.voiceFx,
      destinations: sanitizedDestinations,
      outputSettings: state.outputSettings,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

export function loadStudioState(): Partial<PersistedStudioState> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.outputSettings?.preferredCodec === 'auto') {
      parsed.outputSettings = {
        ...parsed.outputSettings,
        preferredCodec: 'mp4',
      };
    }
    return parsed;
  } catch {
    return null;
  }
}

export function exportStudioJson(state: PersistedStudioState): void {
  const safePayload = {
    app: 'AirStage Studio',
    exportedAt: new Date().toISOString(),
    ...state,
    destinations: state.destinations.map((d) => ({ ...d, streamKey: '' })),
  };
  const blob = new Blob([JSON.stringify(safePayload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `airstage-scene-pack-${Date.now()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
