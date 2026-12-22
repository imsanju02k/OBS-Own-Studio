import {
  ExternalLink,
  Mic,
  MicOff,
  MonitorPlay,
  RefreshCw,
  RotateCcw,
  Unlink,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SourceMaskShape, StudioSource } from '../types/studio';
import {
  ensureStudioFontLoaded,
  STUDIO_FONT_OPTIONS,
} from '../lib/studioFonts';

interface SourcePropertiesPanelProps {
  source: StudioSource | null;
  aspectRatio?: '16:9' | '9:16';
  onUpdate: (id: string, patch: Partial<StudioSource>) => void;
  videoDevices: MediaDeviceInfo[];
  audioInputs?: MediaDeviceInfo[];
  extraMicActiveMap?: Record<string, boolean>;
  onScanAndUnlockMics?: () => void;
  onToggleExtraMic?: (sourceId: string, deviceId?: string) => void;
  onSwitchExtraMicDevice?: (sourceId: string, deviceId: string) => void;
  onSwitchWebcamDevice: (sourceId: string, deviceId: string) => void;
  onRecaptureScreen: (sourceId: string) => void;
  onBindOverlayTab: (sourceId: string) => void;
  onBindOverlayWebcam: (sourceId: string) => void;
  onUnbindOverlayStream: (sourceId: string) => void;
  onOpenCameraControl?: () => void;
}

const MASK_OPTIONS: Array<{ value: SourceMaskShape; label: string }> = [
  { value: 'none', label: 'Rect' },
  { value: 'rounded', label: 'Rounded' },
  { value: 'circle', label: 'Circle' },
  { value: 'oval', label: 'Oval' },
  { value: 'squircle', label: 'Squircle' },
  { value: 'hexagon', label: 'Hex' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'arch', label: 'Arch' },
];

export function SourcePropertiesPanel({
  source,
  aspectRatio = '16:9',
  onUpdate,
  videoDevices,
  audioInputs = [],
  extraMicActiveMap = {},
  onScanAndUnlockMics,
  onToggleExtraMic,
  onSwitchExtraMicDevice,
  onSwitchWebcamDevice,
  onRecaptureScreen,
  onBindOverlayTab,
  onBindOverlayWebcam,
  onUnbindOverlayStream,
  onOpenCameraControl,
}: SourcePropertiesPanelProps) {
  if (!source) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 text-center">
        <p className="text-xs font-medium text-[#9CA3AF]">No source selected</p>
        <p className="text-[11px] text-[#6B7280] mt-1 max-w-[200px]">
          Click any layer in Sources or on the canvas to apply webcam masks, crop bars, and adjust effects.
        </p>
      </div>
    );
  }

  const isBrowserOverlay =
    source.type === 'overlay' && source.overlayWidget === 'browser-url';
  const supportsMask =
    isBrowserOverlay ||
    source.type === 'webcam' ||
    source.type === 'screen' ||
    source.type === 'video' ||
    source.type === 'image';

  const currentMask: SourceMaskShape = source.maskShape || 'none';
  const maskZoom = source.maskZoom ?? 1;
  const maskPanX = source.maskPanX ?? 0;
  const maskPanY = source.maskPanY ?? 0;
  const borderWidth = source.borderWidth ?? 0;

  return (
    <div className="h-full overflow-y-auto studio-scroll p-3 space-y-3.5 text-xs">
      <div>
        <label className="block text-[11px] text-[#8E96A6] mb-1">Source Name</label>
        <input
          type="text"
          value={source.name}
          onChange={(e) => onUpdate(source.id, { name: e.target.value })}
          className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
        />
      </div>

      {/* Dedicated inspector for Audio Input (Microphone) sources */}
      {source.type === 'audio-input' && (() => {
        const isLive = Boolean(extraMicActiveMap[source.id]);
        const gainVal = source.audioGain ?? 1.0;
        const panVal = source.audioPan ?? 0;
        const isMuted = Boolean(source.muted);
        const dbLabel =
          isMuted || gainVal <= 0.001
            ? '-∞ dB'
            : `${20 * Math.log10(gainVal) > 0 ? '+' : ''}${(20 * Math.log10(gainVal)).toFixed(1)} dB`;
        const missingLabels = audioInputs.some((d) => !d.label);

        return (
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#D1D5DB]">
                  Microphone Device
                </span>
                {onScanAndUnlockMics && (
                  <button
                    type="button"
                    onClick={onScanAndUnlockMics}
                    className="flex items-center gap-1 text-[10.5px] font-medium text-[#93C5FD] hover:text-[#BFDBFE] transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Scan Mics
                  </button>
                )}
              </div>
              <select
                value={source.deviceId || ''}
                onChange={(e) => {
                  const devId = e.target.value;
                  onUpdate(source.id, { deviceId: devId });
                  onSwitchExtraMicDevice?.(source.id, devId);
                }}
                className="w-full h-8 px-2 text-xs bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="">Default Microphone</option>
                {audioInputs.map((dev, idx) => (
                  <option key={dev.deviceId || idx} value={dev.deviceId}>
                    {dev.label || `Microphone ${idx + 1} (click Scan Mics)`}
                  </option>
                ))}
              </select>
              {missingLabels && (
                <p className="text-[10.5px] text-[#9CA3AF] leading-snug">
                  Click <strong>Scan Mics</strong> to grant permission and show all USB, headset &amp; Bluetooth mic names.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleExtraMic?.(source.id, source.deviceId)}
                className={`flex-1 flex items-center justify-center gap-1.5 h-8 px-3 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  isLive
                    ? 'bg-[#16A34A]/20 text-[#4ADE80] border border-[#16A34A]/40 hover:bg-[#16A34A]/30'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                }`}
              >
                {isLive ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                {isLive ? 'Disconnect Mic' : 'Enable Mic'}
              </button>
              <button
                type="button"
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                onClick={() => onUpdate(source.id, { muted: !isMuted })}
                className={`h-8 w-9 flex items-center justify-center rounded border transition-colors ${
                  isMuted
                    ? 'bg-[#DC2626]/20 border-[#DC2626]/40 text-[#F87171]'
                    : 'bg-[#171A21] border-[#282D3B] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#C6CDD9]">Volume Gain</span>
                <span className="font-mono tabular-nums text-[#93C5FD]">
                  {dbLabel}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.01}
                value={gainVal}
                onChange={(e) =>
                  onUpdate(source.id, {
                    audioGain: Number(e.target.value),
                    muted: Number(e.target.value) === 0 ? true : isMuted,
                  })
                }
                className="studio-slider w-full"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#C6CDD9]">Stereo Pan (L / R)</span>
                <span className="font-mono tabular-nums text-[#E5E7EB]">
                  {panVal === 0
                    ? 'Center'
                    : panVal < 0
                    ? `L ${Math.round(Math.abs(panVal) * 100)}%`
                    : `R ${Math.round(panVal * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={panVal}
                onChange={(e) =>
                  onUpdate(source.id, { audioPan: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </label>

            <p className="text-[10.5px] text-[#7D8596] leading-snug pt-1 border-t border-[#222631]">
              This microphone mixes directly into your recording and live stream alongside the main Microphone bus.
            </p>
          </div>
        );
      })()}

      {/* Quick Layout Presets (visual layers only) */}
      {source.type !== 'audio-input' && (
      <div>
        <span className="block text-[11px] text-[#8E96A6] mb-1.5">Quick Arrange</span>
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, { x: 0, y: 0, width: 1, height: 1, borderRadius: 0 })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            Fill
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, { x: 0.15, y: 0.15, width: 0.7, height: 0.7 })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            Center
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, {
                x: 0.71,
                y: 0.56,
                width: 0.24,
                height: 0.36,
                maskShape: source.maskShape || 'rounded',
                borderRadius: 16,
                shadow: true,
              })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            PiP BR
          </button>
          <button
            type="button"
            onClick={() => {
              const canvasAR = aspectRatio === '9:16' ? 9 / 16 : 16 / 9;
              const h = aspectRatio === '9:16' ? 0.24 : 0.38;
              const w = Math.min(0.8, h / canvasAR);
              onUpdate(source.id, {
                x: Math.max(0.02, 0.96 - w),
                y: Math.max(0.04, 0.94 - h),
                width: w,
                height: h,
                maskShape: 'circle',
                maskZoom: Math.max(1.2, source.maskZoom ?? 1),
                borderWidth: Math.max(3, borderWidth),
                borderColor: source.borderColor || '#FFFFFF',
                shadow: true,
              });
            }}
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            Bubble
          </button>
        </div>
      </div>
      )}

      {/* Browser URL Overlay: Live Recording Binding */}
      {isBrowserOverlay && (
        <div className="p-2.5 bg-[#151A24] border border-[#2B3750] rounded-md space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#BFDBFE]">
              {source.overlayHasLiveStream
                ? 'Live feed bound for recording'
                : 'Capture overlay for recording'}
            </span>
          </div>
          {!source.overlayHasLiveStream && (
            <p className="text-[10.5px] leading-snug text-[#9CA3AF]">
              Cross-origin URLs cannot be drawn to canvas automatically. Bind the viewer tab or a camera so it appears inside the mask in recordings.
            </p>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onBindOverlayTab(source.id)}
              className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#2563EB] hover:bg-[#1D4ED8] rounded text-[11px] font-medium text-white transition-colors whitespace-nowrap"
            >
              <MonitorPlay className="w-3 h-3" />
              Bind Tab
            </button>
            <button
              type="button"
              onClick={() => onBindOverlayWebcam(source.id)}
              className="flex items-center justify-center gap-1 py-1.5 px-2 bg-[#222938] hover:bg-[#2C3548] border border-[#343E54] rounded text-[11px] font-medium text-[#E5E7EB] transition-colors whitespace-nowrap"
            >
              <Video className="w-3 h-3" />
              Bind Cam
            </button>
          </div>
          {source.overlayHasLiveStream && (
            <button
              type="button"
              onClick={() => onUnbindOverlayStream(source.id)}
              className="w-full flex items-center justify-center gap-1 py-1 text-[11px] text-[#FCA5A5] hover:bg-[#DC2626]/15 rounded transition-colors"
            >
              <Unlink className="w-3 h-3" />
              Disconnect Bound Feed
            </button>
          )}
        </div>
      )}

      {/* Webcam & Source Mask + Crop */}
      {supportsMask && (
        <div className="space-y-2.5 pt-2 border-t border-[#222631]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#D1D5DB]">
              Webcam Mask Shape
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdate(source.id, {
                  maskZoom: 1,
                  maskPanX: 0,
                  maskPanY: 0,
                  maskShape: 'none',
                  borderWidth: 0,
                })
              }
              className="text-[10.5px] text-[#8E96A6] hover:text-white"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {MASK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  if (opt.value === 'circle') {
                    const canvasAR = aspectRatio === '9:16' ? 9 / 16 : 16 / 9;
                    const cx = source.x + source.width / 2;
                    const cy = source.y + source.height / 2;
                    const targetH = Math.min(source.height, 0.45);
                    const targetW = targetH / canvasAR;
                    onUpdate(source.id, {
                      maskShape: 'circle',
                      fit: 'cover',
                      width: targetW,
                      height: targetH,
                      x: Math.max(0, Math.min(1 - targetW, cx - targetW / 2)),
                      y: Math.max(0, Math.min(1 - targetH, cy - targetH / 2)),
                    });
                    return;
                  }
                  onUpdate(source.id, {
                    maskShape: opt.value,
                    fit: opt.value === 'none' ? source.fit : 'cover',
                  });
                }}
                className={`py-1.5 text-[10.5px] font-medium rounded border transition-colors whitespace-nowrap ${
                  currentMask === opt.value
                    ? 'bg-[#2563EB]/25 border-[#3B82F6] text-white'
                    : 'bg-[#171B23] border-[#252A37] text-[#A4ACB9] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Crop / Zoom to remove black sidebars */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#8E96A6]">Crop Zoom</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdate(source.id, {
                      maskZoom: maskZoom < 1.5 ? 1.8 : 1,
                      maskPanX: 0,
                      maskPanY: 0,
                    })
                  }
                  className="text-[10.5px] text-[#93C5FD] hover:underline whitespace-nowrap"
                >
                  {maskZoom < 1.5 ? 'Crop Bars (1.8×)' : '1.0×'}
                </button>
                <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
                  {maskZoom.toFixed(2)}×
                </span>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={3}
              step={0.02}
              value={maskZoom}
              onChange={(e) =>
                onUpdate(source.id, { maskZoom: Number(e.target.value) })
              }
              className="studio-slider w-full"
            />

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10.5px] text-[#8E96A6]">Pan X</span>
                  <span className="text-[10.5px] font-mono tabular-nums text-[#C9D0DC]">
                    {maskPanX}%
                  </span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  value={maskPanX}
                  onChange={(e) =>
                    onUpdate(source.id, { maskPanX: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10.5px] text-[#8E96A6]">Pan Y</span>
                  <span className="text-[10.5px] font-mono tabular-nums text-[#C9D0DC]">
                    {maskPanY}%
                  </span>
                </div>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  value={maskPanY}
                  onChange={(e) =>
                    onUpdate(source.id, { maskPanY: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2 items-end pt-1">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] text-[#8E96A6]">Mask Border</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
                    {borderWidth}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={borderWidth}
                  onChange={(e) =>
                    onUpdate(source.id, { borderWidth: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
              <input
                type="color"
                aria-label="Mask border color"
                value={source.borderColor || '#FFFFFF'}
                onChange={(e) =>
                  onUpdate(source.id, { borderColor: e.target.value })
                }
                className="w-8 h-7 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Hardware Source Specific Controls */}
      {source.type === 'webcam' && (
        <div className="space-y-2 pt-2 border-t border-[#222631]">
          <label className="block text-[11px] text-[#8E96A6]">Camera Device</label>
          <select
            value={source.deviceId || ''}
            onChange={(e) => onSwitchWebcamDevice(source.id, e.target.value)}
            className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="">Default Camera</option>
            {videoDevices.map((dev, idx) => (
              <option key={dev.deviceId || idx} value={dev.deviceId}>
                {dev.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
          {onOpenCameraControl && (
            <button
              type="button"
              onClick={onOpenCameraControl}
              className="w-full py-2 px-3 bg-[#1D2A44] hover:bg-[#243456] border border-[#3B82F6]/50 rounded text-[#BFDBFE] font-medium transition-colors"
            >
              Studio Camera &amp; Lighting Control
            </button>
          )}
        </div>
      )}

      {source.type === 'screen' && (
        <div className="pt-2 border-t border-[#222631]">
          <button
            type="button"
            onClick={() => onRecaptureScreen(source.id)}
            className="w-full py-2 px-3 bg-[#1D2433] hover:bg-[#253044] border border-[#2D3952] rounded text-[#BFDBFE] font-medium transition-colors"
          >
            Select Screen / Window
          </button>
        </div>
      )}

      {/* Transform Controls (visual layers only) */}
      {source.type !== 'audio-input' && (
      <>
      <div className="space-y-2.5 pt-2 border-t border-[#222631]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[#8E96A6]">Opacity</span>
          <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
            {Math.round(source.opacity * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={source.opacity}
          onChange={(e) => onUpdate(source.id, { opacity: Number(e.target.value) })}
          className="studio-slider w-full"
        />

        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[#8E96A6]">Corner Radius</span>
          <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
            {source.borderRadius}px
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={120}
          step={1}
          value={source.borderRadius}
          onChange={(e) =>
            onUpdate(source.id, { borderRadius: Number(e.target.value) })
          }
          className="studio-slider w-full"
        />

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Fit Mode</span>
            <select
              value={source.fit}
              onChange={(e) =>
                onUpdate(source.id, {
                  fit: e.target.value as 'cover' | 'contain' | 'stretch',
                })
              }
              className="w-full h-7 px-2 bg-[#171A21] border border-[#282D3B] rounded text-[#E5E7EB]"
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
              <option value="stretch">Stretch</option>
            </select>
          </label>
          <div className="flex flex-col justify-end gap-1.5 pb-0.5">
            <label className="flex items-center gap-1.5 text-[11px] text-[#C6CDD9] cursor-pointer">
              <input
                type="checkbox"
                checked={source.mirror}
                onChange={(e) => onUpdate(source.id, { mirror: e.target.checked })}
                className="rounded border-[#394050] bg-[#181B22]"
              />
              Mirror Flip
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-[#C6CDD9] cursor-pointer">
              <input
                type="checkbox"
                checked={source.shadow}
                onChange={(e) => onUpdate(source.id, { shadow: e.target.checked })}
                className="rounded border-[#394050] bg-[#181B22]"
              />
              Drop Shadow
            </label>
          </div>
        </div>
      </div>

      {/* Color / Gradient */}
      {source.type === 'color' && (
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222631]">
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Primary</span>
            <input
              type="color"
              value={source.color || '#11141B'}
              onChange={(e) => onUpdate(source.id, { color: e.target.value })}
              className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Gradient End</span>
            <input
              type="color"
              value={source.gradientEnd || source.color || '#1E2430'}
              onChange={(e) => onUpdate(source.id, { gradientEnd: e.target.value })}
              className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Text / Overlay Content */}
      {(source.type === 'text' || source.type === 'overlay') && (
        <div className="space-y-2.5 pt-2 border-t border-[#222631]">
          {isBrowserOverlay ? (
            <div>
              <label className="block text-[11px] text-[#8E96A6] mb-1">
                Overlay URL (iPhone Cam / Alerts / Chat)
              </label>
              <input
                type="url"
                placeholder="https://imsanju02k.github.io/iphone-webcam/viewer.html?..."
                value={source.overlayUrl || ''}
                onChange={(e) => onUpdate(source.id, { overlayUrl: e.target.value })}
                className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] font-mono text-[11px] focus:outline-none focus:border-[#3B82F6]"
              />
              {source.overlayUrl && (
                <a
                  href={source.overlayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 mt-1.5 text-[11px] text-[#93C5FD] hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open overlay URL in tab
                </a>
              )}
            </div>
          ) : (
            <>
              <label className="block">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Primary Text
                </span>
                <input
                  type="text"
                  value={source.text || ''}
                  onChange={(e) => onUpdate(source.id, { text: e.target.value })}
                  className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
              {source.overlayWidget !== 'ticker' &&
                source.overlayWidget !== 'live-badge' &&
                source.overlayWidget !== 'countdown' && (
                  <label className="block">
                    <span className="block text-[11px] text-[#8E96A6] mb-1">
                      Subtitle
                    </span>
                    <input
                      type="text"
                      value={source.subText || ''}
                      onChange={(e) =>
                        onUpdate(source.id, { subText: e.target.value })
                      }
                      className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                )}
            </>
          )}

          {source.overlayWidget === 'countdown' && (
            <div className="flex items-center gap-2">
              <label className="flex-1">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Seconds
                </span>
                <input
                  type="number"
                  min={10}
                  max={7200}
                  value={source.countdownSeconds ?? 300}
                  onChange={(e) =>
                    onUpdate(source.id, {
                      countdownSeconds: Number(e.target.value) || 60,
                    })
                  }
                  className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded font-mono tabular-nums text-[#F1F2F4]"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  onUpdate(source.id, {
                    countdownTargetTs:
                      Date.now() + (source.countdownSeconds ?? 300) * 1000,
                  })
                }
                className="mt-5 h-8 px-2.5 bg-[#232732] hover:bg-[#2F3545] rounded text-[#E5E7EB] flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Start
              </button>
            </div>
          )}

          <div className="space-y-2">
            <label className="block">
              <span className="block text-[11px] text-[#8E96A6] mb-1">
                Font Style (English &amp; ಕನ್ನಡ)
              </span>
              <select
                value={source.fontFamily || 'plus-jakarta'}
                onChange={(e) => {
                  ensureStudioFontLoaded(e.target.value);
                  onUpdate(source.id, { fontFamily: e.target.value });
                }}
                className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] text-xs focus:outline-none focus:border-[#3B82F6]"
              >
                {STUDIO_FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] text-[#8E96A6] mb-1">
                Text Color
              </span>
              <input
                type="color"
                value={source.textColor || '#F8FAFC'}
                onChange={(e) => onUpdate(source.id, { textColor: e.target.value })}
                className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
              />
            </label>
            {source.type === 'overlay' ? (
              <label className="block">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Accent
                </span>
                <input
                  type="color"
                  value={source.accentColor || '#2563EB'}
                  onChange={(e) =>
                    onUpdate(source.id, { accentColor: e.target.value })
                  }
                  className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
                />
              </label>
            ) : (
              <label className="block">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Font Size
                </span>
                <input
                  type="number"
                  min={18}
                  max={160}
                  value={source.fontSize ?? 56}
                  onChange={(e) =>
                    onUpdate(source.id, { fontSize: Number(e.target.value) || 48 })
                  }
                  className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded font-mono tabular-nums text-[#F1F2F4]"
                />
              </label>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
}
