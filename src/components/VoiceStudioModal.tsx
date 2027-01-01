import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  Circle,
  Download,
  Headphones,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  VoiceEnhancementSettings,
  VoicePresetId,
} from '../types/studio';
import { VOICE_PRESETS } from '../lib/defaultScenes';
import type { StudioAudioEngine } from '../lib/audioEngine';
import {
  renderVoiceSampleToMp3,
  renderVoiceSampleToWav,
} from '../lib/wavExport';

interface VoiceStudioModalProps {
  open: boolean;
  onClose: () => void;
  audioEngine: StudioAudioEngine;
  voiceFx: VoiceEnhancementSettings;
  onChangeVoiceFx: (patch: Partial<VoiceEnhancementSettings>) => void;
  onSelectPreset: (presetId: Exclude<VoicePresetId, 'custom'>) => void;
  micActive: boolean;
  onToggleMicCapture: () => void;
  monitoring: boolean;
  onToggleMonitoring: () => void;
  teleprompterOpen?: boolean;
  onToggleTeleprompter?: () => void;
  onRecordingStateChange?: (active: boolean, paused: boolean) => void;
}

/**
 * Computes an approximate dB magnitude curve across 20 Hz - 16 kHz (log scale)
 * for immediate visual feedback while tuning the built-in Podcast Voice EQ.
 */
function buildEqCurvePath(fx: VoiceEnhancementSettings, width: number, height: number): string {
  const minFreq = 20;
  const maxFreq = 16000;
  const points = 96;
  const midY = height / 2;
  const pxPerDb = (height * 0.42) / 10; // ±10 dB fills ~84% of graph height

  const logMin = Math.log10(minFreq);
  const logSpan = Math.log10(maxFreq) - logMin;

  let path = '';
  for (let i = 0; i <= points; i++) {
    const t = i / points;
    const freq = Math.pow(10, logMin + t * logSpan);

    let db = 0;
    if (fx.enabled) {
      const cancelNorm = Math.max(0, Math.min(1, (fx.noiseCancelStrength ?? 0) / 100));
      // Steep 24 dB/oct high-pass roll-off when noise cancellation is active
      if (freq < fx.highPassHz * 1.5) {
        const ratio = Math.max(0.05, freq / fx.highPassHz);
        const slope = cancelNorm >= 0.2 ? 2 : 1;
        db += slope * -20 * Math.log10(Math.sqrt(1 + Math.pow(1 / ratio, 4)));
      }
      // Low warmth shelf @ 145 Hz
      const lowBlend = 1 / (1 + Math.pow(freq / 145, 2.2));
      db += fx.lowWarmthDb * lowBlend;

      // Mud cut peaking @ 300 Hz
      const mudOct = Math.log2(freq / 300);
      db += fx.mudCutDb * Math.exp(-Math.pow(mudOct / 0.56, 2));

      // Subtle room-box cut @ 540 Hz when noise cancellation is strong
      if (cancelNorm >= 0.4) {
        const boxOct = Math.log2(freq / 540);
        db += -2.8 * cancelNorm * Math.exp(-Math.pow(boxOct / 0.42, 2));
      }

      // Voice Focus close-speech formant lift @ 1.9 kHz
      if (fx.voiceFocus) {
        const focusOct = Math.log2(freq / 1900);
        db += 1.8 * Math.exp(-Math.pow(focusOct / 0.55, 2));
      }

      // Presence peaking @ 3400 Hz
      const presOct = Math.log2(freq / 3400);
      db += fx.presenceDb * Math.exp(-Math.pow(presOct / 0.7, 2));

      // De-Esser notch @ 6500 Hz
      if (fx.deEsser) {
        const dessOct = Math.log2(freq / 6500);
        db += -5.8 * Math.exp(-Math.pow(dessOct / 0.28, 2));
      }

      // Air shelf @ 10000 Hz
      const airBlend = 1 / (1 + Math.pow(10000 / Math.max(10, freq), 2.2));
      db += fx.airDb * airBlend;

      // Low-pass hiss cut roll-off
      const lp = fx.lowPassHz ?? 14500;
      if (lp < 19500 && freq > lp * 0.72) {
        const ratio = freq / lp;
        db += -20 * Math.log10(Math.sqrt(1 + Math.pow(ratio, 4)));
      }
    }

    const clampedDb = Math.max(-11.5, Math.min(11.5, db));
    const x = t * width;
    const y = midY - clampedDb * pxPerDb;
    path += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
  }
  return path.trim();
}

export function VoiceStudioModal({
  open,
  onClose,
  audioEngine,
  voiceFx,
  onChangeVoiceFx,
  onSelectPreset,
  micActive,
  onToggleMicCapture,
  monitoring,
  onToggleMonitoring,
  teleprompterOpen,
  onToggleTeleprompter,
  onRecordingStateChange,
}: VoiceStudioModalProps) {
  const meterBarRef = useRef<HTMLDivElement | null>(null);
  const peakDbRef = useRef<HTMLSpanElement | null>(null);
  const gateStatusRef = useRef<HTMLSpanElement | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [calibratedNote, setCalibratedNote] = useState<string | null>(null);
  const [sampleBuffer, setSampleBuffer] = useState<AudioBuffer | null>(null);
  const [sampleDurationSec, setSampleDurationSec] = useState(0);
  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [isRecordingPaused, setIsRecordingPaused] = useState(false);
  const [sampleRecSeconds, setSampleRecSeconds] = useState(0);
  const [isSamplePlaying, setIsSamplePlaying] = useState(false);
  const [loopSample, setLoopSample] = useState(true);
  const [mp3Bitrate, setMp3Bitrate] = useState<128 | 192 | 320>(192);
  const [exportingFormat, setExportingFormat] = useState<'wav' | 'mp3' | null>(null);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [sampleStatus, setSampleStatus] = useState<string | null>(null);

  const sampleRecorderRef = useRef<MediaRecorder | null>(null);
  const sampleChunksRef = useRef<Blob[]>([]);
  const sampleTimerRef = useRef<number | null>(null);
  const recAccumulatedMsRef = useRef<number>(0);
  const recSegmentStartRef = useRef<number>(0);
  const maxSampleSec = 3600; // Up to 60 min continuous voice recording

  useEffect(() => {
    onRecordingStateChange?.(open && isRecordingSample, isRecordingPaused);
  }, [open, isRecordingSample, isRecordingPaused, onRecordingStateChange]);

  const stopSampleTimer = () => {
    if (sampleTimerRef.current !== null) {
      window.clearInterval(sampleTimerRef.current);
      sampleTimerRef.current = null;
    }
  };

  const stopSampleRecording = () => {
    stopSampleTimer();
    const rec = sampleRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    sampleRecorderRef.current = null;
    setIsRecordingSample(false);
    setIsRecordingPaused(false);
  };

  // Stop sample recording/playback if modal closes or unmounts
  useEffect(() => {
    if (!open) {
      stopSampleRecording();
      audioEngine.stopSamplePlayback();
      setIsSamplePlaying(false);
    }
    return () => {
      if (sampleTimerRef.current !== null) {
        window.clearInterval(sampleTimerRef.current);
        sampleTimerRef.current = null;
      }
      audioEngine.stopSamplePlayback();
    };
  }, [open, audioEngine]);

  // Real-time 60fps mic level bar + noise gate status with zero React re-renders
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const tick = () => {
      const level = audioEngine.getLevels().mic;
      const gate = audioEngine.getMicGateState();
      const testingSample = audioEngine.isSamplePlaying();
      if (meterBarRef.current) {
        meterBarRef.current.style.transform = `scaleX(${Math.min(1, level)})`;
      }
      if (peakDbRef.current) {
        const db = level > 0.002 ? 20 * Math.log10(level) : -60;
        peakDbRef.current.textContent =
          level > 0.002 ? `${db.toFixed(1)} dB` : '-∞ dB';
      }
      if (gateStatusRef.current) {
        if (!micActive && !testingSample) {
          gateStatusRef.current.textContent = 'Mic Off';
          gateStatusRef.current.style.color = '#7D8596';
        } else if (!voiceFx.enabled) {
          gateStatusRef.current.textContent = 'Raw Audio';
          gateStatusRef.current.style.color = '#9CA3AF';
        } else if (gate.status === 'open') {
          gateStatusRef.current.textContent = testingSample ? 'Test Open' : 'Voice Open';
          gateStatusRef.current.style.color = '#4ADE80';
        } else if (gate.status === 'closing') {
          gateStatusRef.current.textContent = 'Holding Tail';
          gateStatusRef.current.style.color = '#FCD34D';
        } else {
          gateStatusRef.current.textContent = 'Blocking Noise';
          gateStatusRef.current.style.color = '#93C5FD';
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, audioEngine, micActive, voiceFx.enabled]);

  const curveWidth = 520;
  const curveHeight = 92;
  const eqPath = useMemo(
    () => buildEqCurvePath(voiceFx, curveWidth, curveHeight),
    [voiceFx]
  );

  // Precompute normalized peak bars for visual confirmation of recorded voice clip
  const waveformBars = useMemo(() => {
    if (!sampleBuffer) return [];
    const data = sampleBuffer.getChannelData(0);
    const barCount = 72;
    const step = Math.max(1, Math.floor(data.length / barCount));
    const bars: number[] = [];
    for (let i = 0; i < barCount; i++) {
      const start = i * step;
      const end = Math.min(data.length, start + step);
      let peak = 0;
      const stride = Math.max(1, Math.floor((end - start) / 128));
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(data[j]);
        if (v > peak) peak = v;
      }
      bars.push(Math.max(0.06, Math.min(1, peak)));
    }
    return bars;
  }, [sampleBuffer]);

  if (!open) return null;

  const updateSetting = (patch: Partial<VoiceEnhancementSettings>) => {
    onChangeVoiceFx({
      ...patch,
      preset: patch.preset ?? 'custom',
      enabled: patch.enabled ?? true,
    });
  };

  const handleLearnRoomNoise = async () => {
    if (!micActive) {
      setCalibratedNote('Enable your microphone first, then stay quiet for 2s.');
      return;
    }
    setCalibrating(true);
    setCalibratedNote('Stay quiet… measuring room noise (2s)');
    const res = await audioEngine.calibrateRoomNoise(2000);
    setCalibrating(false);
    onChangeVoiceFx({
      enabled: true,
      noiseGate: true,
      voiceFocus: true,
      noiseGateThresholdDb: res.recommendedThresholdDb,
      noiseCancelStrength: Math.max(voiceFx.noiseCancelStrength ?? 80, 88),
      preset: 'custom',
    });
    setCalibratedNote(
      `Room floor ${res.noiseFloorDb} dB → gate set to ${res.recommendedThresholdDb} dB.`
    );
  };

  const startSampleTimer = () => {
    stopSampleTimer();
    recSegmentStartRef.current = Date.now();
    sampleTimerRef.current = window.setInterval(() => {
      const elapsedSec =
        (recAccumulatedMsRef.current + (Date.now() - recSegmentStartRef.current)) / 1000;
      const clamped = Math.min(maxSampleSec, elapsedSec);
      setSampleRecSeconds(clamped);
      if (clamped >= maxSampleSec) {
        stopSampleRecording();
      }
    }, 100);
  };

  const handleToggleRecordSample = () => {
    if (isRecordingSample) {
      stopSampleRecording();
      return;
    }
    audioEngine.stopSamplePlayback();
    setIsSamplePlaying(false);

    const stream = audioEngine.getRawMicStream();
    if (!stream) {
      setSampleStatus('Click Enable Microphone first, then start recording your voice.');
      return;
    }

    const mimeCandidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
    ];
    const mimeType = mimeCandidates.find(
      (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)
    );

    try {
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 192000 })
        : new MediaRecorder(stream);
      sampleChunksRef.current = [];
      sampleRecorderRef.current = recorder;
      recAccumulatedMsRef.current = 0;
      setSampleRecSeconds(0);
      setIsRecordingPaused(false);
      setIsRecordingSample(true);
      setSampleStatus(
        'Recording voice with full noise cancellation profile — speak naturally, pause or stop anytime.'
      );

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          sampleChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stopSampleTimer();
        setIsRecordingSample(false);
        setIsRecordingPaused(false);
        const chunks = sampleChunksRef.current;
        if (chunks.length === 0) {
          setSampleStatus('No audio captured. Try speaking again.');
          return;
        }
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        setSampleStatus('Preparing your recording for preview & export…');
        void audioEngine
          .decodeAudioBlob(blob)
          .then((decoded) => {
            setSampleBuffer(decoded);
            setSampleDurationSec(decoded.duration);
            setSampleStatus(
              `Recording ready (${formatTimer(decoded.duration)}) — preview any of the ${VOICE_PRESETS.length} voice modes below, then download .MP3 or .WAV.`
            );
          })
          .catch(() => {
            setSampleStatus('Could not decode recorded audio. Please record again.');
          });
      };

      recorder.start(250);
      startSampleTimer();
    } catch {
      setIsRecordingSample(false);
      setIsRecordingPaused(false);
      setSampleStatus('Could not start voice recorder in this browser.');
    }
  };

  const handleTogglePauseRecording = () => {
    const rec = sampleRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    try {
      if (rec.state === 'recording') {
        rec.pause();
        recAccumulatedMsRef.current += Date.now() - recSegmentStartRef.current;
        stopSampleTimer();
        setIsRecordingPaused(true);
        setSampleStatus('Recording paused — click Resume to continue or Stop to finish.');
      } else if (rec.state === 'paused') {
        rec.resume();
        setIsRecordingPaused(false);
        startSampleTimer();
        setSampleStatus('Recording resumed…');
      }
    } catch {
      // Browser does not support MediaRecorder pause/resume cleanly
    }
  };

  const handleTogglePlaySample = () => {
    if (!sampleBuffer) return;
    if (isSamplePlaying) {
      audioEngine.stopSamplePlayback();
      setIsSamplePlaying(false);
      setSampleStatus(
        `Stopped (${formatTimer(sampleDurationSec)}) — press Play Voice or download .MP3 / .WAV.`
      );
      return;
    }
    audioEngine.playSampleThroughMicChain(sampleBuffer, loopSample, () => {
      setIsSamplePlaying(false);
    });
    setIsSamplePlaying(true);
    setSampleStatus(
      loopSample
        ? `Looping through live DSP & noise cancellation — click any of the ${VOICE_PRESETS.length} modes to compare.`
        : `Playing through live DSP & noise cancellation — click any of the ${VOICE_PRESETS.length} modes to compare.`
    );
  };

  const handleClearSample = () => {
    stopSampleRecording();
    audioEngine.stopSamplePlayback();
    setIsSamplePlaying(false);
    setSampleBuffer(null);
    setSampleDurationSec(0);
    setSampleRecSeconds(0);
    setExportProgress(0);
    setSampleStatus(null);
  };

  const handleEnableMaxNoiseCancel = () => {
    onChangeVoiceFx({
      enabled: true,
      noiseGate: true,
      voiceFocus: true,
      deEsser: true,
      noiseCancelStrength: Math.max(voiceFx.noiseCancelStrength ?? 0, 94),
      highPassHz: Math.max(voiceFx.highPassHz, 95),
      lowPassHz: Math.min(voiceFx.lowPassHz ?? 14000, 13000),
      noiseGateThresholdDb: Math.max(voiceFx.noiseGateThresholdDb, -40),
      preset: voiceFx.preset,
    });
    setSampleStatus('Maximum noise cancellation applied (rumble cut, hum notch, hiss cut, voice focus & gate).');
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportAudio = async (format: 'mp3' | 'wav') => {
    if (!sampleBuffer || exportingFormat !== null) return;
    setExportingFormat(format);
    setExportProgress(0);
    const modeSlug = voiceFx.enabled ? voiceFx.preset : 'raw';
    const filename = `airstage-voice-${modeSlug}.${format}`;
    setSampleStatus(
      format === 'mp3'
        ? `Applying noise cancellation & encoding ${modeSlug} to .MP3 (${mp3Bitrate} kbps)…`
        : `Applying noise cancellation & rendering ${modeSlug} to lossless .WAV…`
    );
    try {
      const blob =
        format === 'mp3'
          ? await renderVoiceSampleToMp3(sampleBuffer, voiceFx, mp3Bitrate, (pct) =>
              setExportProgress(pct)
            )
          : await renderVoiceSampleToWav(sampleBuffer, voiceFx);
      triggerDownload(blob, filename);
      const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
      setSampleStatus(
        `Downloaded ${filename} (${sizeMb} MB) with full voice mode & noise cancellation.`
      );
    } catch {
      setSampleStatus(`Failed to export .${format.toUpperCase()} file. Please try again.`);
    } finally {
      setExportingFormat(null);
      setExportProgress(0);
    }
  };

  const formatTimer = (sec: number) => {
    const total = Math.max(0, Math.floor(sec));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#232732] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <AudioWaveform className="w-4 h-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-white truncate">
                Documentary &amp; Podcast Voice Studio
              </h2>
              <p className="text-[11px] text-[#8E96A6] truncate">
                {voiceFx.enabled
                  ? voiceFx.preset === 'custom'
                    ? 'Custom vocal EQ, anti-hum & noise cancellation active'
                    : `${VOICE_PRESETS.find((p) => p.id === voiceFx.preset)?.name ?? 'Preset'} active`
                  : 'Bypassed — raw microphone signal'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleTeleprompter && (
              <button
                type="button"
                onClick={onToggleTeleprompter}
                title="Open floating Teleprompter script while recording"
                className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                  teleprompterOpen
                    ? 'bg-[#2563EB]/25 text-[#93C5FD] border-[#3B82F6]/50'
                    : 'bg-[#171B24] text-[#CBD5E1] border-[#2A3040] hover:bg-[#1E2330] hover:text-white'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5 text-[#38BDF8]" />
                Script
              </button>
            )}
            <label className="flex items-center gap-2 cursor-pointer select-none px-2.5 py-1 rounded border border-[#2A3040] bg-[#171B24] hover:bg-[#1E2330] transition-colors">
              <input
                type="checkbox"
                checked={voiceFx.enabled}
                onChange={(e) => onChangeVoiceFx({ enabled: e.target.checked })}
                className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
              />
              <span className="text-xs font-medium text-[#E5E7EB] whitespace-nowrap">
                Voice FX
              </span>
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Podcast Voice Studio"
              className="p-1.5 text-[#9CA3AF] hover:text-white rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-5">
          {/* Live Mic Meter & Headphone Monitoring */}
          <div className="p-3.5 bg-[#0E1015] border border-[#232732] rounded-md space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMicCapture}
                  className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    micActive
                      ? 'bg-[#16A34A]/20 text-[#4ADE80] border border-[#16A34A]/40'
                      : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                  }`}
                >
                  {micActive ? (
                    <Mic className="w-3.5 h-3.5" />
                  ) : (
                    <MicOff className="w-3.5 h-3.5" />
                  )}
                  {micActive ? 'Microphone Live' : 'Enable Microphone'}
                </button>
                <button
                  type="button"
                  onClick={onToggleMonitoring}
                  className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    monitoring
                      ? 'bg-[#2563EB]/20 text-[#93C5FD] border-[#2563EB]/50'
                      : 'bg-[#171B24] text-[#B8C0CC] border-[#2A3040] hover:text-white hover:bg-[#1F2532]'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  {monitoring ? 'Monitoring On' : 'Monitor Voice'}
                </button>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span
                  ref={gateStatusRef}
                  className="text-[11px] font-medium text-[#7D8596]"
                >
                  Mic Off
                </span>
                <span
                  ref={peakDbRef}
                  className="text-[11px] font-mono tabular-nums text-[#9CA3AF] w-14 text-right"
                >
                  -∞ dB
                </span>
              </div>
            </div>

            <div className="relative h-2 bg-[#1B1F27] rounded-sm overflow-hidden">
              <div
                ref={meterBarRef}
                style={{
                  transform: 'scaleX(0)',
                  transformOrigin: 'left center',
                  background:
                    'linear-gradient(90deg, #16A34A 0%, #22C55E 64%, #D97706 84%, #DC2626 100%)',
                }}
                className="w-full h-full will-change-transform"
              />
            </div>
            <p className="text-[11px] text-[#7D8596]">
              Use headphones when monitoring to avoid speaker feedback. All edits apply live to your recording and stream output.
            </p>
          </div>

          {/* Full-Length Voice Recorder & MP3/WAV Exporter */}
          <div className="p-3.5 bg-[#0E1015] border border-[#232732] rounded-md space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-semibold text-[#E5E7EB]">
                  Voice Recorder &amp; MP3 / WAV Studio Export
                </h3>
                <p className="text-[11px] text-[#7D8596]">
                  Record full podcasts, explainers or intros, audition all {VOICE_PRESETS.length} voice modes live, and download clean .MP3 or lossless .WAV.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                  {isRecordingSample
                    ? `${formatTimer(sampleRecSeconds)}${isRecordingPaused ? ' (Paused)' : ' REC'}`
                    : sampleBuffer
                      ? `${formatTimer(sampleDurationSec)} ready`
                      : 'Up to 60 min'}
                </span>
              </div>
            </div>

            {/* Active noise cancellation summary strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#141821] border border-[#222836] text-[10px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#A7B0C0] font-mono tabular-nums">
                <span>
                  NC:{' '}
                  <strong className={voiceFx.enabled ? 'text-[#4ADE80]' : 'text-[#7D8596]'}>
                    {voiceFx.enabled ? `${voiceFx.noiseCancelStrength ?? 0}%` : 'OFF'}
                  </strong>
                </span>
                <span>HPF: {voiceFx.highPassHz}Hz</span>
                <span>LPF: {((voiceFx.lowPassHz ?? 14500) / 1000).toFixed(1)}kHz</span>
                <span>Gate: {voiceFx.noiseGate ? `${voiceFx.noiseGateThresholdDb}dB` : 'Off'}</span>
                <span>Focus: {voiceFx.voiceFocus ? 'On' : 'Off'}</span>
                <span>De-Ess: {voiceFx.deEsser ? 'On' : 'Off'}</span>
                <span>
                  De-Click:{' '}
                  <strong className={voiceFx.enabled && (voiceFx.noiseGate || (voiceFx.noiseCancelStrength ?? 0) >= 10) ? 'text-[#4ADE80]' : 'text-[#7D8596]'}>
                    {voiceFx.enabled && (voiceFx.noiseGate || (voiceFx.noiseCancelStrength ?? 0) >= 10) ? 'On' : 'Off'}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={handleEnableMaxNoiseCancel}
                className="flex items-center gap-1 h-5 px-2 text-[10px] font-medium rounded bg-[#16A34A]/15 hover:bg-[#16A34A]/25 text-[#86EFAC] border border-[#16A34A]/35 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-2.5 h-2.5" />
                Max Clean
              </button>
            </div>

            {/* Waveform preview once recorded */}
            {waveformBars.length > 0 && (
              <div
                className="flex items-center gap-[2px] h-10 px-2 rounded bg-[#0A0C10] border border-[#1E2330]"
                aria-label="Recorded voice waveform preview"
              >
                {waveformBars.map((amp, i) => (
                  <div
                    key={i}
                    style={{ height: `${Math.round(amp * 100)}%` }}
                    className={`flex-1 rounded-[1px] transition-colors ${
                      isSamplePlaying ? 'bg-[#3B82F6]' : 'bg-[#4B5563]'
                    }`}
                  />
                ))}
              </div>
            )}

            {/* Transport & Download controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleRecordSample}
                className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                  isRecordingSample
                    ? 'bg-[#DC2626]/20 text-[#FCA5A5] border-[#DC2626]/60 hover:bg-[#DC2626]/30'
                    : 'bg-[#171B24] text-[#E5E7EB] border-[#2A3040] hover:bg-[#1F2532]'
                }`}
              >
                {isRecordingSample ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Circle className="w-3 h-3 fill-[#DC2626] text-[#DC2626]" />
                )}
                {isRecordingSample ? 'Stop Recording' : 'Record Voice'}
              </button>

              {isRecordingSample && (
                <button
                  type="button"
                  onClick={handleTogglePauseRecording}
                  className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                    isRecordingPaused
                      ? 'bg-[#D97706]/20 text-[#FCD34D] border-[#D97706]/50'
                      : 'bg-[#171B24] text-[#E5E7EB] border-[#2A3040] hover:bg-[#1F2532]'
                  }`}
                >
                  {isRecordingPaused ? (
                    <Play className="w-3 h-3 fill-current" />
                  ) : (
                    <Pause className="w-3 h-3 fill-current" />
                  )}
                  {isRecordingPaused ? 'Resume' : 'Pause'}
                </button>
              )}

              <button
                type="button"
                disabled={!sampleBuffer || isRecordingSample}
                onClick={handleTogglePlaySample}
                className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded border transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSamplePlaying
                    ? 'bg-[#2563EB]/25 text-[#93C5FD] border-[#3B82F6]/60'
                    : 'bg-[#171B24] text-[#E5E7EB] border-[#2A3040] hover:bg-[#1F2532]'
                }`}
              >
                {isSamplePlaying ? (
                  <Square className="w-3 h-3 fill-current" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                {isSamplePlaying ? 'Stop' : 'Play Voice'}
              </button>

              <button
                type="button"
                onClick={() => setLoopSample((v) => !v)}
                title={loopSample ? 'Loop playback enabled' : 'Loop playback disabled'}
                aria-label="Toggle loop playback"
                className={`flex items-center gap-1 h-7 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                  loopSample
                    ? 'bg-[#2563EB]/15 text-[#93C5FD] border-[#2563EB]/45'
                    : 'bg-[#171B24] text-[#8E96A6] border-[#2A3040] hover:text-white'
                }`}
              >
                <Repeat className="w-3 h-3" />
                Loop
              </button>

              <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                <select
                  value={mp3Bitrate}
                  onChange={(e) =>
                    setMp3Bitrate(Number(e.target.value) as 128 | 192 | 320)
                  }
                  aria-label="MP3 bitrate quality"
                  className="h-7 px-2 text-[11px] font-mono tabular-nums bg-[#171B24] border border-[#2A3040] text-[#CBD5E1] rounded focus:outline-none focus:border-[#3B82F6]"
                >
                  <option value={128}>128k MP3</option>
                  <option value={192}>192k MP3</option>
                  <option value={320}>320k MP3</option>
                </select>

                <button
                  type="button"
                  disabled={!sampleBuffer || isRecordingSample || exportingFormat !== null}
                  onClick={() => void handleExportAudio('mp3')}
                  className="flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingFormat === 'mp3'
                    ? `MP3 ${exportProgress > 0 ? `${exportProgress}%` : '…'}`
                    : 'Download .MP3'}
                </button>

                <button
                  type="button"
                  disabled={!sampleBuffer || isRecordingSample || exportingFormat !== null}
                  onClick={() => void handleExportAudio('wav')}
                  className="flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium rounded border border-[#2C374F] bg-[#1B2230] hover:bg-[#242E42] text-[#93C5FD] transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingFormat === 'wav' ? 'Rendering…' : 'Download .WAV'}
                </button>

                {sampleBuffer && (
                  <button
                    type="button"
                    onClick={handleClearSample}
                    title="Delete recorded voice"
                    aria-label="Delete recorded voice"
                    className="flex items-center justify-center h-7 w-7 text-[#8E96A6] hover:text-[#FCA5A5] hover:bg-[#1F2532] rounded border border-transparent hover:border-[#2A3040] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {sampleStatus && (
              <p className="text-[11px] font-mono tabular-nums text-[#93C5FD]">
                {sampleStatus}
              </p>
            )}
          </div>

          {/* Noise Cancellation & Single-Voice Isolation */}
          <div className="p-3.5 bg-[#0E1015] border border-[#232732] rounded-md space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                <div>
                  <h3 className="text-xs font-semibold text-[#E5E7EB]">
                    Noise Cancellation &amp; Voice Isolation
                  </h3>
                  <p className="text-[11px] text-[#7D8596]">
                    24 dB/oct rumble cut, 50/60 Hz hum notch, dynamic hiss cut &amp; background-safe gate.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={calibrating}
                onClick={() => void handleLearnRoomNoise()}
                className="h-7 px-2.5 text-[11px] font-medium bg-[#1B2230] hover:bg-[#242E42] disabled:opacity-60 text-[#93C5FD] border border-[#2C374F] rounded transition-colors whitespace-nowrap shrink-0"
              >
                {calibrating ? 'Measuring (2s)…' : 'Learn Room Noise (2s)'}
              </button>
            </div>
            {calibratedNote && (
              <p className="text-[11px] font-mono tabular-nums text-[#86EFAC]">
                {calibratedNote}
              </p>
            )}

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 transition-opacity ${
                voiceFx.enabled ? 'opacity-100' : 'opacity-50'
              }`}
            >
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C6CDD9]">Noise Cancellation</span>
                  <span className="font-mono tabular-nums text-[#4ADE80]">
                    {voiceFx.noiseCancelStrength ?? 72}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={voiceFx.noiseCancelStrength ?? 72}
                  onChange={(e) =>
                    updateSetting({ noiseCancelStrength: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C6CDD9]">Hiss Cut (Low-Pass)</span>
                  <span className="font-mono tabular-nums text-[#E5E7EB]">
                    {((voiceFx.lowPassHz ?? 14500) / 1000).toFixed(1)} kHz
                  </span>
                </div>
                <input
                  type="range"
                  min={7000}
                  max={20000}
                  step={500}
                  value={voiceFx.lowPassHz ?? 14500}
                  onChange={(e) =>
                    updateSetting({ lowPassHz: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2 pt-0.5">
              <label className="flex items-center gap-2 text-xs text-[#C6CDD9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(voiceFx.voiceFocus)}
                  onChange={(e) => updateSetting({ voiceFocus: e.target.checked })}
                  className="rounded border-[#394050] bg-[#181B22] text-[#2563EB] focus:ring-0"
                />
                Voice Focus — prioritize close speech over distant background voices
              </label>

              <label className="flex items-center gap-2 text-xs text-[#C6CDD9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(voiceFx.muteOtherAudioWhileMic)}
                  onChange={(e) =>
                    updateSetting({ muteOtherAudioWhileMic: e.target.checked })
                  }
                  className="rounded border-[#394050] bg-[#181B22] text-[#2563EB] focus:ring-0"
                />
                Voice-Only Mode — mute desktop &amp; media audio so no other voice leaks into the video
              </label>
            </div>
          </div>

          {/* Preset Profiles */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[#E5E7EB]">
                Voice Profile Modes ({VOICE_PRESETS.length})
              </h3>
              {voiceFx.preset === 'custom' && (
                <span className="text-[11px] text-[#93C5FD]">Custom tuning</span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {VOICE_PRESETS.map((preset) => {
                const active = voiceFx.enabled && voiceFx.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset.id)}
                    title={preset.description}
                    className={`text-left p-2.5 rounded-md border transition-colors ${
                      active
                        ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                        : 'bg-[#171B24] border-[#232732] text-[#CBD5E1] hover:bg-[#1E2430] hover:border-[#333B4D]'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight truncate">
                      {preset.name}
                    </div>
                    <div className="text-[10px] text-[#8E96A6] mt-1 line-clamp-2 leading-snug">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live EQ Curve + 4-Band Studio EQ */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-[#E5E7EB]">
              4-Band Podcast EQ
            </h3>

            <div className="bg-[#0B0D12] border border-[#232732] rounded-md p-2">
              <svg
                viewBox={`0 0 ${curveWidth} ${curveHeight}`}
                className="w-full h-[92px] block"
                preserveAspectRatio="none"
                aria-label="Vocal EQ frequency response curve"
              >
                {/* Reference grid lines */}
                <line
                  x1={0}
                  y1={curveHeight / 2}
                  x2={curveWidth}
                  y2={curveHeight / 2}
                  stroke="#2A3040"
                  strokeWidth={1}
                  strokeDasharray="3 3"
                />
                <line
                  x1={0}
                  y1={curveHeight * 0.25}
                  x2={curveWidth}
                  y2={curveHeight * 0.25}
                  stroke="#1B1F29"
                  strokeWidth={1}
                />
                <line
                  x1={0}
                  y1={curveHeight * 0.75}
                  x2={curveWidth}
                  y2={curveHeight * 0.75}
                  stroke="#1B1F29"
                  strokeWidth={1}
                />
                <path
                  d={eqPath}
                  fill="none"
                  stroke={voiceFx.enabled ? '#3B82F6' : '#525866'}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
              <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#6B7280] px-1 pt-1">
                <span>20 Hz</span>
                <span>150 Hz</span>
                <span>320 Hz</span>
                <span>1 kHz</span>
                <span>3.2 kHz</span>
                <span>6.5 kHz</span>
                <span>16 kHz</span>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 transition-opacity ${
                voiceFx.enabled ? 'opacity-100' : 'opacity-50'
              }`}
            >
              {(
                [
                  {
                    key: 'lowWarmthDb',
                    label: 'Low Warmth (150 Hz)',
                    min: -6,
                    max: 10,
                    step: 0.5,
                    value: voiceFx.lowWarmthDb,
                    fmt: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`,
                  },
                  {
                    key: 'mudCutDb',
                    label: 'Mud Cut (320 Hz)',
                    min: -8,
                    max: 4,
                    step: 0.5,
                    value: voiceFx.mudCutDb,
                    fmt: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`,
                  },
                  {
                    key: 'presenceDb',
                    label: 'Presence (3.2 kHz)',
                    min: -6,
                    max: 10,
                    step: 0.5,
                    value: voiceFx.presenceDb,
                    fmt: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`,
                  },
                  {
                    key: 'airDb',
                    label: 'Air / Sparkle (10 kHz)',
                    min: -6,
                    max: 8,
                    step: 0.5,
                    value: voiceFx.airDb,
                    fmt: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`,
                  },
                ] as const
              ).map((band) => (
                <label key={band.key} className="block space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#C6CDD9]">{band.label}</span>
                    <span className="font-mono tabular-nums text-[#93C5FD]">
                      {band.fmt(band.value)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={band.min}
                    max={band.max}
                    step={band.step}
                    value={band.value}
                    onChange={(e) =>
                      updateSetting({ [band.key]: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Dynamics, Warmth & Noise Cleanup */}
          <div className="space-y-3 pt-1 border-t border-[#1F232E]">
            <h3 className="text-xs font-semibold text-[#E5E7EB]">
              Dynamics, Warmth &amp; Cleanup
            </h3>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 transition-opacity ${
                voiceFx.enabled ? 'opacity-100' : 'opacity-50'
              }`}
            >
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C6CDD9]">High-Pass Rumble Cut</span>
                  <span className="font-mono tabular-nums text-[#E5E7EB]">
                    {voiceFx.highPassHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={180}
                  step={5}
                  value={voiceFx.highPassHz}
                  onChange={(e) =>
                    updateSetting({ highPassHz: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C6CDD9]">Tube Warmth Drive</span>
                  <span className="font-mono tabular-nums text-[#E5E7EB]">
                    {voiceFx.warmthDrive}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={voiceFx.warmthDrive}
                  onChange={(e) =>
                    updateSetting({ warmthDrive: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C6CDD9]">Compressor / Punch</span>
                  <span className="font-mono tabular-nums text-[#E5E7EB]">
                    {voiceFx.compression}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={voiceFx.compression}
                  onChange={(e) =>
                    updateSetting({ compression: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#C6CDD9]">Output Makeup Boost</span>
                  <span className="font-mono tabular-nums text-[#E5E7EB]">
                    {voiceFx.outputBoost.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.2}
                  step={0.05}
                  value={voiceFx.outputBoost}
                  onChange={(e) =>
                    updateSetting({ outputBoost: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#C6CDD9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={voiceFx.deEsser}
                  onChange={(e) => updateSetting({ deEsser: e.target.checked })}
                  className="rounded border-[#394050] bg-[#181B22] text-[#2563EB] focus:ring-0"
                />
                De-Esser (tame harsh &ldquo;S&rdquo; sounds at 6.5 kHz)
              </label>

              <label className="flex items-center gap-2 text-xs text-[#C6CDD9] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={voiceFx.noiseGate}
                  onChange={(e) => updateSetting({ noiseGate: e.target.checked })}
                  className="rounded border-[#394050] bg-[#181B22] text-[#2563EB] focus:ring-0"
                />
                Noise Gate (auto-mute room noise between words)
              </label>
            </div>

            <label
              className={`block space-y-1.5 max-w-xs transition-opacity ${
                voiceFx.enabled && voiceFx.noiseGate ? 'opacity-100' : 'opacity-45'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#C6CDD9]">Gate Threshold</span>
                <span className="font-mono tabular-nums text-[#E5E7EB]">
                  {voiceFx.noiseGateThresholdDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-65}
                max={-22}
                step={1}
                disabled={!voiceFx.noiseGate}
                value={voiceFx.noiseGateThresholdDb}
                onChange={(e) =>
                  updateSetting({ noiseGateThresholdDb: Number(e.target.value) })
                }
                className="studio-slider w-full disabled:cursor-not-allowed"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[#232732] bg-[#0F1116] shrink-0">
          <button
            type="button"
            onClick={() => onSelectPreset('natural')}
            className="flex items-center gap-1.5 h-8 px-3 text-xs font-medium text-[#B8C0CC] hover:text-white hover:bg-[#1D222D] rounded transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Natural
          </button>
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
