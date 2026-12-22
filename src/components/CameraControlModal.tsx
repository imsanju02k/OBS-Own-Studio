import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CameraAngleId,
  CameraBgMode,
  CameraLightingSettings,
  StudioSource,
} from '../types/studio';
import {
  analyzeVideoAutoLighting,
  applyHardwareCameraControl,
  buildCameraFilterCss,
  CAMERA_ANGLE_PRESETS,
  CAMERA_LIGHTING_PRESETS,
  DEFAULT_CAMERA_SETTINGS,
  getHardwareCameraCapabilities,
  type HardwareCapInfo,
} from '../lib/cameraPresets';
import { STUDIO_BACKDROPS } from '../lib/studioAssets';
import { webcamSegmenter } from '../lib/webcamSegmenter';
import type { QuoteStyleConfig } from '../lib/studioFonts';

interface CameraControlModalProps {
  open: boolean;
  onClose: () => void;
  webcamSource: StudioSource | null;
  videoElement: HTMLVideoElement | null;
  videoTrack: MediaStreamTrack | null;
  videoDevices: MediaDeviceInfo[];
  channelName: string;
  quoteStyle?: QuoteStyleConfig;
  onSwitchCameraDevice: (sourceId: string, deviceId: string) => void;
  onUpdateCameraSettings: (sourceId: string, patch: Partial<CameraLightingSettings>) => void;
  onAddWebcamSource: () => void;
}

export function CameraControlModal({
  open,
  onClose,
  webcamSource,
  videoElement,
  videoTrack,
  videoDevices,
  channelName,
  quoteStyle,
  onSwitchCameraDevice,
  onUpdateCameraSettings,
  onAddWebcamSource,
}: CameraControlModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hwCaps, setHwCaps] = useState<HardwareCapInfo[]>([]);
  const [aiStatus, setAiStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [autoNote, setAutoNote] = useState<string | null>(null);

  const cam: CameraLightingSettings = {
    ...DEFAULT_CAMERA_SETTINGS,
    ...(webcamSource?.cameraSettings || {}),
  };

  // Detect real UVC hardware camera capabilities whenever active track changes
  useEffect(() => {
    if (!open) return;
    setHwCaps(getHardwareCameraCapabilities(videoTrack));
  }, [open, videoTrack]);

  // Warm up AI cutout when user switches to Blur or Virtual Studio mode
  useEffect(() => {
    if (!open || !webcamSource) return;
    if (cam.bgMode !== 'none') {
      setAiStatus(webcamSegmenter.getStatus());
      void webcamSegmenter.ensureReady().then(() => {
        setAiStatus(webcamSegmenter.getStatus());
      });
    } else {
      setAiStatus(webcamSegmenter.getStatus());
    }
  }, [open, webcamSource, cam.bgMode]);

  // Smooth live preview loop mirroring exact recording look
  useEffect(() => {
    if (!open || !webcamSource) return;
    let rafId = 0;
    const draw = (now: number) => {
      const canvas = previewCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#090B10';
        ctx.fillRect(0, 0, w, h);

        if (videoElement && videoElement.readyState >= 2 && videoElement.videoWidth > 0) {
          const angle =
            CAMERA_ANGLE_PRESETS.find((a) => a.id === cam.angle) ||
            CAMERA_ANGLE_PRESETS[0];
          const seg =
            cam.enabled && cam.bgMode !== 'none'
              ? webcamSegmenter.renderSegmentedFrame(
                  webcamSource.id,
                  videoElement,
                  cam,
                  now,
                  channelName,
                  Boolean(webcamSource.mirror),
                  quoteStyle
                )
              : null;

          const drawSourceEl: HTMLVideoElement | HTMLCanvasElement = seg || videoElement;
          const srcW = seg ? seg.width : videoElement.videoWidth;
          const srcH = seg ? seg.height : videoElement.videoHeight;
          const srcAspect = srcW / srcH;
          const dstAspect = w / h;
          let baseW = w;
          let baseH = h;
          if (srcAspect > dstAspect) {
            baseH = h;
            baseW = h * srcAspect;
          } else {
            baseW = w;
            baseH = w / srcAspect;
          }
          const ptzActive = cam.enabled && Boolean(cam.ptzEnabled);
          const z = ptzActive ? angle.zoom : 1;
          const dw = baseW * z;
          const dh = baseH * z;
          const dx = (w - dw) / 2 + ((ptzActive ? angle.panX : 0) / 100) * w;
          const dy = (h - dh) / 2 + ((ptzActive ? angle.panY : 0) / 100) * h;

          ctx.save();
          if (webcamSource.mirror && !seg) {
            ctx.translate(w, 0);
            ctx.scale(-1, 1);
          }
          if (!seg) {
            ctx.filter = buildCameraFilterCss(cam);
          }
          ctx.drawImage(drawSourceEl, dx, dy, dw, dh);
          ctx.filter = 'none';
          ctx.restore();

          if (cam.enabled && cam.keyLight > 0) {
            const glow = ctx.createRadialGradient(
              w * 0.5,
              h * 0.42,
              h * 0.05,
              w * 0.5,
              h * 0.42,
              w * 0.55
            );
            glow.addColorStop(0, `rgba(255,244,226,${(cam.keyLight / 100) * 0.24})`);
            glow.addColorStop(1, 'transparent');
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, w, h);
          }
          if (cam.enabled && cam.vignette > 0) {
            const vig = ctx.createRadialGradient(
              w * 0.5,
              h * 0.48,
              h * 0.28,
              w * 0.5,
              h * 0.48,
              w * 0.72
            );
            vig.addColorStop(0, 'transparent');
            vig.addColorStop(1, `rgba(0,0,0,${(cam.vignette / 100) * 0.65})`);
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, w, h);
          }
        } else {
          ctx.fillStyle = '#8E96A6';
          ctx.font = '500 14px "DM Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Camera signal waiting…', w / 2, h / 2);
        }
      }
      rafId = requestAnimationFrame(draw);
    };
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [open, webcamSource, videoElement, cam, channelName, quoteStyle]);

  if (!open) return null;

  const update = (patch: Partial<CameraLightingSettings>) => {
    if (!webcamSource) return;
    onUpdateCameraSettings(webcamSource.id, {
      enabled: true,
      ...patch,
    });
  };

  const handleAutoLight = () => {
    if (!webcamSource || !videoElement || videoElement.readyState < 2) {
      setAutoNote('Turn on your webcam first to analyze room lighting.');
      return;
    }
    const rec = analyzeVideoAutoLighting(videoElement);
    update({
      ...rec,
      lightingPreset: 'custom',
      enabled: true,
    });
    setAutoNote(
      `Auto-adjusted: Brightness ${rec.brightness}%, Warmth +${rec.warmth}, Key Light ${rec.keyLight}%`
    );
  };

  const handleHardwareChange = async (key: HardwareCapInfo['key'], val: number) => {
    setHwCaps((prev) =>
      prev.map((item) => (item.key === key ? { ...item, value: val } : item))
    );
    await applyHardwareCameraControl(videoTrack, key, val);
  };

  const quickBackdrops = STUDIO_BACKDROPS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] flex flex-col bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#232732] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Camera className="w-4 h-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">
                Studio Camera &amp; Lighting Control
              </h2>
              <p className="text-[11px] text-[#8E96A6] truncate">
                {webcamSource
                  ? `Single-camera angles, lighting grade & virtual studio · ${webcamSource.name}`
                  : 'Connect your main webcam to unlock studio lighting & angles'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {webcamSource && (
              <label className="flex items-center gap-2 h-7 px-2.5 rounded border border-[#2A3040] bg-[#171B24] text-xs text-[#E5E7EB] cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={cam.enabled}
                  onChange={(e) => update({ enabled: e.target.checked })}
                  className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
                />
                Active
              </label>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Camera Control"
              className="p-1.5 text-[#9CA3AF] hover:text-white rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!webcamSource ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#171B24] border border-[#2A3040] mx-auto flex items-center justify-center">
              <Video className="w-6 h-6 text-[#60A5FA]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">No Webcam Source Active</h3>
              <p className="text-xs text-[#8E96A6] max-w-sm mx-auto leading-relaxed">
                Add your main webcam (Mac, Windows, USB, or Android/Continuity Camera) to control lighting, angles, portrait blur, and virtual studio backgrounds.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onAddWebcamSource();
                onClose();
              }}
              className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors"
            >
              Add Main Webcam
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-5 space-y-5">
            {/* Live Preview + Device Picker + Auto Studio Lighting */}
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px] gap-4 items-start">
              <div className="relative aspect-video bg-black border border-[#262B38] rounded-md overflow-hidden">
                <canvas
                  ref={previewCanvasRef}
                  width={640}
                  height={360}
                  className="w-full h-full block"
                />
                {cam.bgMode !== 'none' && aiStatus === 'loading' && (
                  <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded bg-black/75 border border-white/15 text-[11px] text-[#93C5FD]">
                    Loading AI studio cutout…
                  </div>
                )}
                {cam.bgMode !== 'none' && aiStatus === 'error' && (
                  <div className="absolute bottom-2 left-2 px-2.5 py-1 rounded bg-[#2A1D12]/90 border border-[#6B421D] text-[11px] text-[#FDE68A]">
                    AI cutout unavailable offline — lighting active
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#8E96A6]">Main Camera Device</span>
                  <select
                    value={webcamSource.deviceId || ''}
                    onChange={(e) => onSwitchCameraDevice(webcamSource.id, e.target.value)}
                    className="w-full h-8 px-2 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    <option value="">System Default Camera</option>
                    {videoDevices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handleAutoLight}
                  className="w-full flex items-center justify-center gap-2 h-9 px-3 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Auto Studio Lighting
                </button>

                {autoNote && (
                  <p className="text-[11px] font-mono tabular-nums text-[#86EFAC] leading-snug">
                    {autoNote}
                  </p>
                )}

                <label
                  className={`flex items-center gap-2 text-xs select-none pt-1 ${
                    cam.ptzEnabled ? 'text-[#CBD5E1] cursor-pointer' : 'text-[#6B7280] cursor-not-allowed'
                  }`}
                  title={cam.ptzEnabled ? 'Cycle through PTZ camera angles automatically' : 'Enable PTZ Cuts below to use auto-switch'}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(cam.ptzEnabled && cam.autoDirector)}
                    disabled={!cam.ptzEnabled}
                    onChange={(e) =>
                      update({
                        autoDirector: e.target.checked,
                        ...(e.target.checked ? { ptzEnabled: true } : {}),
                      })
                    }
                    className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0 disabled:opacity-40"
                  />
                  Auto-Switch Angles ({cam.autoDirectorSec}s)
                </label>

                {cam.ptzEnabled && cam.autoDirector && (
                  <div className="flex items-center gap-1.5">
                    {([6, 10, 15] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => update({ autoDirectorSec: sec })}
                        className={`flex-1 h-7 text-[11px] font-mono tabular-nums rounded border transition-colors ${
                          cam.autoDirectorSec === sec
                            ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                            : 'bg-[#171B24] border-[#262B38] text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 1. Multi-Angle Virtual Camera Switcher (Single Main Camera — Optional PTZ) */}
            <div className="space-y-2.5 pt-3 border-t border-[#1F232E]">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-xs font-semibold text-[#E5E7EB]">
                    Single-Camera Angles (Smooth PTZ)
                  </h3>
                  <p className="text-[11px] text-[#7D8596] mt-0.5">
                    {cam.ptzEnabled
                      ? 'Enabled — 1 webcam → 6 studio angle cuts'
                      : 'Disabled — showing your full original 1.0× camera frame'}
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="PTZ Camera Cuts"
                  className="inline-flex items-center p-0.5 rounded bg-[#0E1015] border border-[#262B38] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => update({ ptzEnabled: false, autoDirector: false })}
                    className={`h-7 px-3 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      !cam.ptzEnabled
                        ? 'bg-[#262B38] text-white'
                        : 'text-[#8E96A6] hover:text-white'
                    }`}
                  >
                    Disable
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ ptzEnabled: true })}
                    className={`h-7 px-3 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      cam.ptzEnabled
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#8E96A6] hover:text-white'
                    }`}
                  >
                    Enable
                  </button>
                </div>
              </div>
              <div
                className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 transition-opacity ${
                  cam.ptzEnabled ? 'opacity-100' : 'opacity-45'
                }`}
              >
                {CAMERA_ANGLE_PRESETS.map((angle) => {
                  const active = Boolean(cam.ptzEnabled) && cam.angle === angle.id;
                  return (
                    <button
                      key={angle.id}
                      type="button"
                      disabled={!cam.ptzEnabled}
                      title={
                        cam.ptzEnabled
                          ? angle.description
                          : 'Enable PTZ cuts above to switch camera angles'
                      }
                      onClick={() =>
                        update({ ptzEnabled: true, angle: angle.id as CameraAngleId })
                      }
                      className={`p-2 rounded border text-left transition-colors disabled:cursor-not-allowed ${
                        active
                          ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                          : 'bg-[#171B24] border-[#232732] text-[#CBD5E1] hover:bg-[#1E2430] disabled:hover:bg-[#171B24]'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{angle.name}</div>
                      <div className="text-[10px] font-mono tabular-nums text-[#8E96A6] mt-0.5">
                        {angle.shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Background Behind You (AI Cutout & Virtual Studio) */}
            <div className="space-y-2.5 pt-3 border-t border-[#1F232E]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[#22D3EE]" />
                <h3 className="text-xs font-semibold text-[#E5E7EB]">
                  Studio Background Behind You
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'none', label: 'Original Room' },
                    { id: 'blur', label: 'Portrait Blur' },
                    { id: 'studio', label: 'Virtual Studio' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => update({ bgMode: mode.id as CameraBgMode })}
                    className={`h-8 px-3 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                      cam.bgMode === mode.id
                        ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                        : 'bg-[#171B24] border-[#232732] text-[#B8C0CC] hover:text-white hover:bg-[#1E2430]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {cam.bgMode === 'blur' && (
                <label className="block space-y-1.5 max-w-xs pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#C6CDD9]">DSLR Blur Strength</span>
                    <span className="font-mono tabular-nums text-[#93C5FD]">
                      {cam.bgBlurPx} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={28}
                    step={1}
                    value={cam.bgBlurPx}
                    onChange={(e) => update({ bgBlurPx: Number(e.target.value) })}
                    className="studio-slider w-full"
                  />
                </label>
              )}

              {cam.bgMode === 'studio' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 max-h-[196px] overflow-y-auto studio-scroll pr-1">
                  {quickBackdrops.map((b) => {
                    const selected = cam.bgBackdropId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => update({ bgBackdropId: b.id })}
                        className={`p-2 rounded border text-left transition-colors ${
                          selected
                            ? 'bg-[#1D2A44] border-[#22D3EE] text-white'
                            : 'bg-[#171B24] border-[#232732] text-[#CBD5E1] hover:bg-[#1E2430]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: b.accent }}
                          />
                          <span className="text-[11px] font-medium truncate">
                            {b.name}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Studio Lighting Presets & Manual Grade */}
            <div className="space-y-3 pt-3 border-t border-[#1F232E]">
              <div className="flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-[#FBBF24]" />
                <h3 className="text-xs font-semibold text-[#E5E7EB]">
                  Studio Lighting &amp; Color Grade
                </h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CAMERA_LIGHTING_PRESETS.map((p) => {
                  const active = cam.enabled && cam.lightingPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      title={p.description}
                      onClick={() =>
                        update({
                          lightingPreset: p.id,
                          brightness: p.brightness,
                          contrast: p.contrast,
                          saturation: p.saturation,
                          warmth: p.warmth,
                          keyLight: p.keyLight,
                          vignette: p.vignette,
                        })
                      }
                      className={`p-2 rounded border text-left transition-colors ${
                        active
                          ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                          : 'bg-[#171B24] border-[#232732] text-[#CBD5E1] hover:bg-[#1E2430]'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{p.name}</div>
                      <div className="text-[10px] text-[#8E96A6] line-clamp-1 mt-0.5">
                        {p.description}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-1">
                {(
                  [
                    { key: 'brightness', label: 'Brightness / Exposure', min: 60, max: 170, fmt: (v: number) => `${v}%` },
                    { key: 'contrast', label: 'Contrast', min: 70, max: 160, fmt: (v: number) => `${v}%` },
                    { key: 'saturation', label: 'Color Saturation', min: 0, max: 180, fmt: (v: number) => `${v}%` },
                    { key: 'warmth', label: 'Warmth (Cool ↔ Warm)', min: -50, max: 50, fmt: (v: number) => `${v > 0 ? '+' : ''}${v}` },
                    { key: 'keyLight', label: 'Studio Key Light Glow', min: 0, max: 100, fmt: (v: number) => `${v}%` },
                    { key: 'vignette', label: 'Cinema Edge Vignette', min: 0, max: 100, fmt: (v: number) => `${v}%` },
                  ] as const
                ).map((s) => (
                  <label key={s.key} className="block space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#C6CDD9]">{s.label}</span>
                      <span className="font-mono tabular-nums text-[#93C5FD]">
                        {s.fmt(cam[s.key])}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={1}
                      value={cam[s.key]}
                      onChange={(e) =>
                        update({
                          [s.key]: Number(e.target.value),
                          lightingPreset: 'custom',
                        })
                      }
                      className="studio-slider w-full"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* 4. Real Hardware UVC Webcam Driver Controls (auto-shown when camera supports them) */}
            {hwCaps.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-[#1F232E]">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#4ADE80]" />
                  <h3 className="text-xs font-semibold text-[#E5E7EB]">
                    Hardware Camera Controls (Direct Driver)
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                  {hwCaps.map((cap) => (
                    <label key={cap.key} className="block space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#C6CDD9]">{cap.label}</span>
                        <span className="font-mono tabular-nums text-[#86EFAC]">
                          {cap.value.toFixed(cap.step < 1 ? 1 : 0)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={cap.min}
                        max={cap.max}
                        step={cap.step}
                        value={cap.value}
                        onChange={(e) =>
                          void handleHardwareChange(cap.key, Number(e.target.value))
                        }
                        className="studio-slider w-full"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-[#232732] bg-[#0F1116] shrink-0">
          {webcamSource ? (
            <button
              type="button"
              onClick={() => {
                update({ ...DEFAULT_CAMERA_SETTINGS });
                setAutoNote('Reset to default Studio Key lighting.');
              }}
              className="flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-[#B8C0CC] hover:text-white hover:bg-[#1D222D] rounded transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
