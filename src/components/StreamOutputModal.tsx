import { useEffect, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  X,
  Check,
} from 'lucide-react';
import type {
  AspectRatio,
  FrameRate,
  OutputSettings,
  RecordingEntry,
  ResolutionPreset,
  StreamDestination,
  StreamPlatform,
} from '../types/studio';
import { getCanvasDimensions } from '../types/studio';
import { formatBytes, formatTimecode } from '../lib/streamEngine';

interface StreamOutputModalProps {
  open: boolean;
  initialTab?: 'destinations' | 'video' | 'recordings';
  onClose: () => void;
  destinations: StreamDestination[];
  onChangeDestinations: (next: StreamDestination[]) => void;
  outputSettings: OutputSettings;
  onChangeOutputSettings: (patch: Partial<OutputSettings>) => void;
  recordings: RecordingEntry[];
  onDeleteRecording: (id: string) => void;
  isLive: boolean;
  onToggleLive: () => void;
}

const RELAY_SNIPPET = `npm install ws
node relay/rtmp-bridge.mjs`;

export function StreamOutputModal({
  open,
  initialTab = 'destinations',
  onClose,
  destinations,
  onChangeDestinations,
  outputSettings,
  onChangeOutputSettings,
  recordings,
  onDeleteRecording,
  isLive,
  onToggleLive,
}: StreamOutputModalProps) {
  const [tab, setTab] = useState<'destinations' | 'video' | 'recordings'>(
    initialTab
  );

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (!open) return null;

  const dims = getCanvasDimensions(
    outputSettings.aspectRatio,
    outputSettings.resolution
  );

  const updateDest = (id: string, patch: Partial<StreamDestination>) => {
    onChangeDestinations(
      destinations.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const addCustomDestination = (platform: StreamPlatform) => {
    const id = `dest-${Date.now()}`;
    const preset: StreamDestination =
      platform === 'whip'
        ? {
            id,
            name: 'Custom WHIP Endpoint',
            platform: 'whip',
            enabled: true,
            url: 'https://',
            streamKey: '',
            status: 'idle',
          }
        : {
            id,
            name: 'Custom RTMP URL',
            platform: 'custom-rtmp',
            enabled: true,
            url: 'rtmp://',
            streamKey: '',
            status: 'idle',
          };
    onChangeDestinations([...destinations, preset]);
  };

  const removeDest = (id: string) => {
    onChangeDestinations(destinations.filter((d) => d.id !== id));
  };

  const copyCommand = () => {
    void navigator.clipboard.writeText(RELAY_SNIPPET);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  const activeCount = destinations.filter((d) => d.enabled).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232732] shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Stream Output &amp; Recording Settings
            </h2>
            <p className="text-xs text-[#8E96A6]">
              Configure simultaneous YouTube, Twitch, custom RTMP/WHIP URLs, and 4K/HD recording profiles.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#222733] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex items-center gap-1 px-5 py-2.5 border-b border-[#232732] bg-[#0F1116] shrink-0">
          {(
            [
              ['destinations', `Destinations (${activeCount})`],
              ['video', 'Video & 4K Recording'],
              ['recordings', `Recordings (${recordings.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-[#232836] text-white'
                  : 'text-[#8E96A6] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-4">
          {tab === 'destinations' && (
            <>
              <div className="space-y-2.5">
                {destinations.map((dest) => {
                  const revealed = Boolean(revealedKeys[dest.id]);
                  const isWhip = dest.platform === 'whip';
                  return (
                    <div
                      key={dest.id}
                      className="p-3.5 bg-[#171B24] border border-[#252B38] rounded-md space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={dest.enabled}
                            onChange={(e) =>
                              updateDest(dest.id, { enabled: e.target.checked })
                            }
                            aria-label={`Enable ${dest.name}`}
                            className="rounded border-[#394050] bg-[#12151C] text-[#2563EB]"
                          />
                          <input
                            type="text"
                            value={dest.name}
                            onChange={(e) =>
                              updateDest(dest.id, { name: e.target.value })
                            }
                            className="bg-transparent text-xs font-semibold text-white focus:outline-none border-b border-transparent focus:border-[#3B82F6] min-w-[140px]"
                          />
                          <span className="text-[11px] text-[#8E96A6] whitespace-nowrap">
                            {isWhip
                              ? 'WebRTC WHIP (Direct Serverless)'
                              : 'RTMP / RTMPS (via Relay)'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-medium text-[#A1A9B8] whitespace-nowrap">
                            {dest.status === 'live'
                              ? 'Live'
                              : dest.status === 'connecting'
                                ? 'Connecting…'
                                : dest.status === 'error'
                                  ? 'Error'
                                  : 'Standby'}
                          </span>
                          {dest.platform !== 'youtube' &&
                            dest.platform !== 'twitch' && (
                              <button
                                type="button"
                                onClick={() => removeDest(dest.id)}
                                aria-label={`Remove ${dest.name}`}
                                className="p-1 text-[#8E96A6] hover:text-[#F87171] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="block">
                          <span className="block text-[11px] text-[#8E96A6] mb-1">
                            {isWhip ? 'WHIP Ingest URL' : 'Server URL'}
                          </span>
                          <input
                            type="text"
                            value={dest.url}
                            placeholder={
                              isWhip
                                ? 'https://customer.cloudflarestream.com/.../webRTC/publish'
                                : 'rtmp://...'
                            }
                            onChange={(e) =>
                              updateDest(dest.id, { url: e.target.value })
                            }
                            className="w-full h-8 px-2.5 bg-[#0F1218] border border-[#282D3B] rounded text-[11px] font-mono text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
                          />
                        </label>
                        <label className="block">
                          <span className="block text-[11px] text-[#8E96A6] mb-1">
                            {isWhip ? 'Bearer Token (optional)' : 'Stream Key'}
                          </span>
                          <div className="relative">
                            <input
                              type={revealed ? 'text' : 'password'}
                              value={dest.streamKey}
                              placeholder={
                                isWhip
                                  ? 'Optional auth token'
                                  : 'Paste stream key'
                              }
                              onChange={(e) =>
                                updateDest(dest.id, {
                                  streamKey: e.target.value,
                                })
                              }
                              className="w-full h-8 pl-2.5 pr-8 bg-[#0F1218] border border-[#282D3B] rounded text-[11px] font-mono text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedKeys((prev) => ({
                                  ...prev,
                                  [dest.id]: !prev[dest.id],
                                }))
                              }
                              aria-label={revealed ? 'Hide key' : 'Show key'}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8E96A6] hover:text-white"
                            >
                              {revealed ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </label>
                      </div>

                      {dest.lastError && (
                        <p className="text-[11px] text-[#FCA5A5]">
                          {dest.lastError}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => addCustomDestination('custom-rtmp')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A1F2A] hover:bg-[#232A38] border border-[#2B3242] rounded text-[#E5E7EB] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Custom RTMP URL
                </button>
                <button
                  type="button"
                  onClick={() => addCustomDestination('whip')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A1F2A] hover:bg-[#232A38] border border-[#2B3242] rounded text-[#E5E7EB] transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Serverless WHIP URL
                </button>
              </div>

              {/* Multi-RTMP Relay Configuration */}
              <div className="pt-4 border-t border-[#232732] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#E5E7EB]">
                      Simultaneous RTMP Relay Server (YouTube + Twitch)
                    </h3>
                    <p className="text-[11px] text-[#8E96A6] mt-0.5">
                      Browsers stream directly to <span className="font-mono text-[#C9D0DC]">https://</span> WHIP URLs. For simultaneous RTMP streaming to YouTube and Twitch, run the included <span className="font-mono text-[#C9D0DC]">relay/rtmp-bridge.mjs</span> bridge.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                  <input
                    type="text"
                    value={outputSettings.relayUrl}
                    onChange={(e) =>
                      onChangeOutputSettings({ relayUrl: e.target.value })
                    }
                    placeholder="ws://localhost:8080 or wss://your-relay.example"
                    className="h-8 px-2.5 bg-[#0F1218] border border-[#282D3B] rounded text-xs font-mono text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
                  />
                  <button
                    type="button"
                    onClick={copyCommand}
                    className="flex items-center justify-center gap-1.5 h-8 px-3 bg-[#1E2431] hover:bg-[#283042] border border-[#2E3648] rounded text-xs font-medium text-[#D1D5DB] whitespace-nowrap"
                  >
                    {copiedCmd ? (
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedCmd ? 'Copied' : 'Copy Relay Command'}
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'video' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 bg-[#171B24] border border-[#252B38] rounded-md">
                <div>
                  <div className="text-xs font-medium text-[#A1A9B8]">
                    Active Canvas Output
                  </div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-white mt-0.5">
                    {dims.label} · {outputSettings.fps} FPS
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[#8E96A6]">Video Target</div>
                  <div className="text-sm font-semibold font-mono tabular-nums text-[#93C5FD] mt-0.5">
                    {outputSettings.videoBitrateMbps} Mbps
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs text-[#A1A9B8] mb-1.5">
                    Aspect Ratio
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['16:9', '9:16'] as AspectRatio[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() =>
                          onChangeOutputSettings({ aspectRatio: ratio })
                        }
                        className={`py-2 px-3 rounded text-xs font-medium border transition-colors ${
                          outputSettings.aspectRatio === ratio
                            ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                            : 'bg-[#171B24] border-[#262B38] text-[#A1A9B8] hover:text-white'
                        }`}
                      >
                        {ratio === '16:9'
                          ? '16:9 Landscape'
                          : '9:16 Vertical'}
                      </button>
                    ))}
                  </div>
                </label>

                <label className="block">
                  <span className="block text-xs text-[#A1A9B8] mb-1.5">
                    Resolution Preset
                  </span>
                  <select
                    value={outputSettings.resolution}
                    onChange={(e) => {
                      const res = e.target.value as ResolutionPreset;
                      const suggestedBitrate =
                        res === '4k' ? 28 : res === '1440p' ? 16 : res === '1080p' ? 8 : 5;
                      onChangeOutputSettings({
                        resolution: res,
                        videoBitrateMbps: suggestedBitrate,
                      });
                    }}
                    className="w-full h-9 px-2.5 bg-[#171B24] border border-[#282D3B] rounded text-xs text-white"
                  >
                    <option value="720p">720p HD</option>
                    <option value="1080p">1080p Full HD</option>
                    <option value="1440p">1440p QHD</option>
                    <option value="4k">4K Ultra HD (2160p)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs text-[#A1A9B8] mb-1.5">
                    Frame Rate
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([30, 60] as FrameRate[]).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => onChangeOutputSettings({ fps })}
                        className={`py-2 px-3 rounded text-xs font-medium border transition-colors font-mono tabular-nums ${
                          outputSettings.fps === fps
                            ? 'bg-[#2563EB]/20 border-[#3B82F6] text-white'
                            : 'bg-[#171B24] border-[#262B38] text-[#A1A9B8] hover:text-white'
                        }`}
                      >
                        {fps} FPS
                      </button>
                    ))}
                  </div>
                </label>

                <label className="block">
                  <span className="block text-xs text-[#A1A9B8] mb-1.5">
                    Preferred Encoder Codec
                  </span>
                  <select
                    value={outputSettings.preferredCodec}
                    onChange={(e) =>
                      onChangeOutputSettings({
                        preferredCodec: e.target
                          .value as OutputSettings['preferredCodec'],
                      })
                    }
                    className="w-full h-9 px-2.5 bg-[#171B24] border border-[#282D3B] rounded text-xs text-white"
                  >
                    <option value="auto">Auto (Best Hardware Support)</option>
                    <option value="vp9">WebM VP9 + Opus</option>
                    <option value="h264">H.264 + Opus</option>
                    <option value="vp8">WebM VP8 (Lowest CPU)</option>
                    <option value="mp4">MP4 (AVC/AAC if supported)</option>
                  </select>
                </label>
              </div>

              <div className="space-y-1.5 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#A1A9B8]">
                    Video Bitrate (Higher = crisper 4K/HD recording)
                  </span>
                  <span className="text-xs font-mono tabular-nums text-white">
                    {outputSettings.videoBitrateMbps} Mbps
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={50}
                  step={1}
                  value={outputSettings.videoBitrateMbps}
                  onChange={(e) =>
                    onChangeOutputSettings({
                      videoBitrateMbps: Number(e.target.value),
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>

              <label className="block max-w-xs">
                <span className="block text-xs text-[#A1A9B8] mb-1.5">
                  Audio Bitrate
                </span>
                <select
                  value={outputSettings.audioBitrateKbps}
                  onChange={(e) =>
                    onChangeOutputSettings({
                      audioBitrateKbps: Number(
                        e.target.value
                      ) as OutputSettings['audioBitrateKbps'],
                    })
                  }
                  className="w-full h-9 px-2.5 bg-[#171B24] border border-[#282D3B] rounded text-xs font-mono tabular-nums text-white"
                >
                  <option value={128}>128 kbps</option>
                  <option value={192}>192 kbps (Recommended)</option>
                  <option value={320}>320 kbps (Studio)</option>
                </select>
              </label>
            </div>
          )}

          {tab === 'recordings' && (
            <div className="space-y-2.5">
              {recordings.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm font-medium text-[#D1D5DB]">
                    No recordings yet
                  </p>
                  <p className="text-xs text-[#8E96A6] mt-1">
                    Click Start Recording in the studio toolbar to save 4K or HD captures here.
                  </p>
                </div>
              ) : (
                recordings.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-3 bg-[#171B24] border border-[#252B38] rounded-md flex flex-col sm:flex-row sm:items-center gap-3"
                  >
                    <video
                      src={rec.url}
                      controls
                      className="w-full sm:w-40 aspect-video rounded bg-black object-contain shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {rec.filename}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8E96A6] font-mono tabular-nums mt-1">
                        <span>{formatTimecode(rec.durationSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(rec.sizeBytes)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rec.resolutionLabel}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={rec.url}
                        download={rec.filename}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] rounded text-xs font-medium text-white whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteRecording(rec.id)}
                        aria-label={`Delete ${rec.filename}`}
                        className="p-1.5 text-[#8E96A6] hover:text-[#F87171] hover:bg-[#232732] rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[#232732] bg-[#0F1116] shrink-0">
          <span className="text-[11px] text-[#8E96A6]">
            Settings are saved locally on this device.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-[#D1D5DB] hover:text-white bg-[#1D222D] hover:bg-[#272D3B] rounded transition-colors whitespace-nowrap"
            >
              Close
            </button>
            {tab === 'destinations' && (
              <button
                type="button"
                onClick={onToggleLive}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  isLive
                    ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                }`}
              >
                {isLive ? 'Stop Streaming' : 'Start Live Stream'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
