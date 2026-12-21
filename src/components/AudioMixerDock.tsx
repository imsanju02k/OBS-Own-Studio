import { useEffect, useRef, useState } from 'react';
import {
  AudioWaveform,
  Headphones,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Bell,
} from 'lucide-react';
import type { AudioChannelSettings, StudioSource } from '../types/studio';
import type { StudioAudioEngine } from '../lib/audioEngine';

interface AudioMixerDockProps {
  audioEngine: StudioAudioEngine;
  channels: Record<'mic' | 'system' | 'media' | 'master', AudioChannelSettings>;
  onUpdateChannel: (
    id: 'mic' | 'system' | 'media' | 'master',
    patch: Partial<AudioChannelSettings>
  ) => void;
  micActive: boolean;
  onToggleMicCapture: (deviceId?: string) => void;
  audioInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
  selectedMicId: string;
  selectedOutputId: string;
  onSelectMicId: (id: string) => void;
  onSelectOutputId: (id: string) => void;
  onRefreshDevices: () => void;
  onScanAndUnlockMics: () => void;
  extraMicSources?: StudioSource[];
  extraMicActiveMap?: Record<string, boolean>;
  onToggleExtraMic?: (id: string, deviceId?: string) => void;
  onUpdateExtraMicSource?: (id: string, patch: Partial<StudioSource>) => void;
  onAddMicSource?: () => void;
  voiceFxEnabled: boolean;
  voiceFxPresetLabel: string;
  voiceOnlyActive?: boolean;
  onOpenVoiceStudio: () => void;
  onToggleVoiceFx: () => void;
}

const CHANNEL_ORDER: Array<'mic' | 'system' | 'media' | 'master'> = [
  'mic',
  'system',
  'media',
  'master',
];

function gainToDbLabel(gain: number, muted: boolean): string {
  if (muted || gain <= 0.001) return '-∞ dB';
  const db = 20 * Math.log10(gain);
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function AudioMixerDock({
  audioEngine,
  channels,
  onUpdateChannel,
  micActive,
  onToggleMicCapture,
  audioInputs,
  audioOutputs,
  selectedMicId,
  selectedOutputId,
  onSelectMicId,
  onSelectOutputId,
  onRefreshDevices,
  onScanAndUnlockMics,
  extraMicSources = [],
  extraMicActiveMap = {},
  onToggleExtraMic,
  onUpdateExtraMicSource,
  onAddMicSource,
  voiceFxEnabled,
  voiceFxPresetLabel,
  voiceOnlyActive = false,
  onOpenVoiceStudio,
  onToggleVoiceFx,
}: AudioMixerDockProps) {
  const meterRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [showDsp, setShowDsp] = useState(false);

  // Zero-re-render 60fps VU metering via direct DOM transforms
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const levels = audioEngine.getLevels();
      for (const id of CHANNEL_ORDER) {
        const el = meterRefs.current[id];
        if (!el) continue;
        const pct = channels[id].muted ? 0 : Math.min(100, Math.round(levels[id] * 100));
        el.style.transform = `scaleX(${pct / 100})`;
      }
      const extraLevels = audioEngine.getExtraMicLevels();
      for (const src of extraMicSources) {
        const el = meterRefs.current[src.id];
        if (!el) continue;
        const pct = src.muted
          ? 0
          : Math.min(100, Math.round((extraLevels[src.id] ?? 0) * 100));
        el.style.transform = `scaleX(${pct / 100})`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [audioEngine, channels, extraMicSources]);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#232732] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs font-semibold text-[#E5E7EB] whitespace-nowrap">
            Audio Mixer
          </h3>
          <span className="text-[11px] text-[#7D8596] font-mono tabular-nums whitespace-nowrap hidden xl:inline">
            48 kHz
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenVoiceStudio}
            title="Open built-in Podcast Voice Studio"
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              voiceFxEnabled
                ? 'bg-[#2563EB]/20 text-[#93C5FD] hover:bg-[#2563EB]/30'
                : 'text-[#B8C0CC] hover:text-white hover:bg-[#232732]'
            }`}
          >
            <AudioWaveform className="w-3 h-3" />
            Voice FX
          </button>
          <button
            type="button"
            onClick={() => audioEngine.playTestChime()}
            title="Play audio test chime"
            className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B8C0CC] hover:text-white hover:bg-[#232732] rounded transition-colors whitespace-nowrap"
          >
            <Bell className="w-3 h-3" />
            Test
          </button>
          <button
            type="button"
            onClick={() => {
              onRefreshDevices();
              setShowDsp((v) => !v);
            }}
            className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              showDsp
                ? 'bg-[#2563EB]/20 text-[#93C5FD]'
                : 'text-[#B8C0CC] hover:text-white hover:bg-[#232732]'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            DSP
          </button>
        </div>
      </div>

      {showDsp && (
        <div className="px-3 py-2.5 border-b border-[#232732] bg-[#0F1116] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#8E96A6]">
              {audioInputs.length} mic{audioInputs.length === 1 ? '' : 's'} detected
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onScanAndUnlockMics}
                className="flex items-center gap-1 h-6 px-2 text-[10.5px] font-medium bg-[#1B2230] hover:bg-[#242E42] text-[#93C5FD] border border-[#2C374F] rounded transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                Scan Mics
              </button>
              {onAddMicSource && (
                <button
                  type="button"
                  onClick={onAddMicSource}
                  className="flex items-center gap-1 h-6 px-2 text-[10.5px] font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  Add Mic
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] text-[#8E96A6] mb-1">
                Primary Microphone
              </span>
              <select
                value={selectedMicId}
                onChange={(e) => onSelectMicId(e.target.value)}
                className="w-full h-7 px-2 text-xs bg-[#181B22] border border-[#2A2F3D] rounded text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="">Default Microphone</option>
                {audioInputs.map((dev, idx) => (
                  <option key={dev.deviceId || idx} value={dev.deviceId}>
                    {dev.label || `Microphone ${idx + 1} (click Scan Mics)`}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] text-[#8E96A6] mb-1">
                Monitor Output
              </span>
              <select
                value={selectedOutputId}
                onChange={(e) => onSelectOutputId(e.target.value)}
                className="w-full h-7 px-2 text-xs bg-[#181B22] border border-[#2A2F3D] rounded text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="">System Default Output</option>
                {audioOutputs.map((dev, idx) => (
                  <option key={dev.deviceId || idx} value={dev.deviceId}>
                    {dev.label || `Audio Output ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
            {(
              [
                ['noiseSuppression', 'Noise Suppression'],
                ['echoCancellation', 'Echo Cancel'],
                ['highPass', '80 Hz High-Pass'],
                ['compressor', 'Compressor'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-1.5 text-[11px] text-[#C6CDD9] cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={Boolean(channels.mic[key])}
                  onChange={(e) =>
                    onUpdateChannel('mic', { [key]: e.target.checked })
                  }
                  className="rounded border-[#394050] bg-[#181B22] text-[#2563EB] focus:ring-0"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-[#1D2029]">
        {CHANNEL_ORDER.map((id) => {
          const ch = channels[id];
          const isMic = id === 'mic';
          const isMaster = id === 'master';
          const silencedByVoiceOnly =
            voiceOnlyActive && (id === 'system' || id === 'media');

          return (
            <div
              key={id}
              className={`px-3 py-2 space-y-1.5 ${
                silencedByVoiceOnly ? 'opacity-55' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-xs font-medium truncate ${
                      isMaster ? 'text-white' : 'text-[#D6DAE2]'
                    }`}
                  >
                    {ch.label}
                  </span>
                  {silencedByVoiceOnly && (
                    <span className="text-[10px] text-[#93C5FD] whitespace-nowrap shrink-0">
                      Voice-Only
                    </span>
                  )}
                  {isMic && (
                    <button
                      type="button"
                      onClick={() => onToggleMicCapture(selectedMicId || undefined)}
                      className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                        micActive
                          ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                          : 'bg-[#232732] text-[#A4ACB9] hover:text-white'
                      }`}
                    >
                      {micActive ? (
                        <Mic className="w-3 h-3" />
                      ) : (
                        <MicOff className="w-3 h-3" />
                      )}
                      {micActive ? 'Live' : 'Enable'}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-mono tabular-nums text-[#8F97A7] w-14 text-right">
                    {gainToDbLabel(ch.gain, ch.muted || silencedByVoiceOnly)}
                  </span>
                  {isMic && (
                    <button
                      type="button"
                      title="Monitor microphone through headphones"
                      onClick={() =>
                        onUpdateChannel('mic', { monitoring: !ch.monitoring })
                      }
                      className={`p-1 rounded transition-colors ${
                        ch.monitoring
                          ? 'bg-[#2563EB]/25 text-[#93C5FD]'
                          : 'text-[#8F97A7] hover:text-white hover:bg-[#232732]'
                      }`}
                    >
                      <Headphones className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={ch.muted ? `Unmute ${ch.label}` : `Mute ${ch.label}`}
                    onClick={() => onUpdateChannel(id, { muted: !ch.muted })}
                    className={`p-1 rounded transition-colors ${
                      ch.muted
                        ? 'bg-[#DC2626]/20 text-[#F87171]'
                        : 'text-[#A4ACB9] hover:text-white hover:bg-[#232732]'
                    }`}
                  >
                    {ch.muted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Peak meter track */}
              <div className="relative h-1.5 bg-[#1B1F27] rounded-sm overflow-hidden">
                <div
                  ref={(el) => {
                    meterRefs.current[id] = el;
                  }}
                  style={{
                    transform: 'scaleX(0)',
                    transformOrigin: 'left center',
                    background:
                      'linear-gradient(90deg, #16A34A 0%, #22C55E 62%, #D97706 84%, #DC2626 100%)',
                  }}
                  className="w-full h-full will-change-transform"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.01}
                  value={ch.gain}
                  aria-label={`${ch.label} gain`}
                  onChange={(e) =>
                    onUpdateChannel(id, {
                      gain: Number(e.target.value),
                      muted: Number(e.target.value) === 0 ? true : ch.muted,
                    })
                  }
                  className="studio-slider flex-1"
                />
              </div>

              {isMic && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onToggleVoiceFx}
                    title="Toggle podcast voice enhancement on or off"
                    className={`flex items-center gap-1.5 text-[11px] truncate transition-colors ${
                      voiceFxEnabled
                        ? 'text-[#93C5FD] hover:text-[#BFDBFE]'
                        : 'text-[#7D8596] hover:text-[#C6CDD9]'
                    }`}
                  >
                    <AudioWaveform className="w-3 h-3 shrink-0" />
                    <span className="truncate">
                      {voiceFxEnabled ? voiceFxPresetLabel : 'Voice FX Off'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVoiceStudio}
                    className="text-[11px] font-medium text-[#B8C0CC] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Edit Voice
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {/* Additional Audio Input (Microphone) Sources */}
        {extraMicSources.map((src) => {
          const isLive = Boolean(extraMicActiveMap[src.id]);
          const gainVal = src.audioGain ?? 1.0;
          const isMuted = Boolean(src.muted);
          return (
            <div key={src.id} className="px-3 py-2 space-y-1.5 bg-[#0F1218]/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-medium text-[#D6DAE2] truncate">
                    {src.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleExtraMic?.(src.id, src.deviceId)}
                    className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      isLive
                        ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                        : 'bg-[#232732] text-[#A4ACB9] hover:text-white'
                    }`}
                  >
                    {isLive ? (
                      <Mic className="w-3 h-3" />
                    ) : (
                      <MicOff className="w-3 h-3" />
                    )}
                    {isLive ? 'Live' : 'Enable'}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[11px] font-mono tabular-nums text-[#8F97A7] w-14 text-right">
                    {gainToDbLabel(gainVal, isMuted)}
                  </span>
                  <button
                    type="button"
                    aria-label={isMuted ? `Unmute ${src.name}` : `Mute ${src.name}`}
                    onClick={() =>
                      onUpdateExtraMicSource?.(src.id, { muted: !isMuted })
                    }
                    className={`p-1 rounded transition-colors ${
                      isMuted
                        ? 'bg-[#DC2626]/20 text-[#F87171]'
                        : 'text-[#A4ACB9] hover:text-white hover:bg-[#232732]'
                    }`}
                  >
                    {isMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="relative h-1.5 bg-[#1B1F27] rounded-sm overflow-hidden">
                <div
                  ref={(el) => {
                    meterRefs.current[src.id] = el;
                  }}
                  style={{
                    transform: 'scaleX(0)',
                    transformOrigin: 'left center',
                    background:
                      'linear-gradient(90deg, #16A34A 0%, #22C55E 62%, #D97706 84%, #DC2626 100%)',
                  }}
                  className="w-full h-full will-change-transform"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.01}
                  value={gainVal}
                  aria-label={`${src.name} gain`}
                  onChange={(e) =>
                    onUpdateExtraMicSource?.(src.id, {
                      audioGain: Number(e.target.value),
                      muted: Number(e.target.value) === 0 ? true : isMuted,
                    })
                  }
                  className="studio-slider flex-1"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
