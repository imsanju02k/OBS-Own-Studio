import type { AudioChannelSettings, VoiceEnhancementSettings } from '../types/studio';
import { DEFAULT_VOICE_FX } from './defaultScenes';

type ChannelId = 'mic' | 'system' | 'media' | 'master';

interface MicVocalChain {
  preAnalyser: AnalyserNode;
  preData: Float32Array<ArrayBuffer>;
  preFreqData: Float32Array<ArrayBuffer>;
  gateGain: GainNode;
  highPass: BiquadFilterNode;
  highPass2: BiquadFilterNode;
  humNotch50: BiquadFilterNode;
  humNotch60: BiquadFilterNode;
  lowWarmth: BiquadFilterNode;
  mudCut: BiquadFilterNode;
  roomBoxCut: BiquadFilterNode;
  presence: BiquadFilterNode;
  airShelf: BiquadFilterNode;
  deEsser: BiquadFilterNode;
  dynClickCut: BiquadFilterNode;
  dynHissCut: BiquadFilterNode;
  lowPass: BiquadFilterNode;
  transientLimiter: DynamicsCompressorNode;
  warmthShaper: WaveShaperNode;
  compressor: DynamicsCompressorNode;
  makeupGain: GainNode;
}

export interface MicGateState {
  status: 'open' | 'closing' | 'closed';
  currentDb: number;
  noiseFloorDb: number;
}

interface ChannelNodes {
  gain: GainNode;
  pan?: StereoPannerNode;
  analyser: AnalyserNode;
  compressor?: DynamicsCompressorNode;
  source?: MediaStreamAudioSourceNode | MediaElementAudioSourceNode;
  timeData: Float32Array<ArrayBuffer>;
}

interface ExtraMicNode {
  stream: MediaStream;
  source: MediaStreamAudioSourceNode;
  gain: GainNode;
  highPass: BiquadFilterNode;
  pan: StereoPannerNode;
  analyser: AnalyserNode;
  timeData: Float32Array<ArrayBuffer>;
}

/** Generates a smooth analog-style soft-clipping curve for podcast vocal warmth */
function makeWarmthCurve(drivePct: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0.01, (drivePct / 100) * 18);
  const norm = Math.tanh(k);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = drivePct <= 0.5 ? x : Math.tanh(x * k) / norm;
  }
  return curve;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private monitorGain: GainNode | null = null;
  private channels = new Map<ChannelId, ChannelNodes>();
  private micChain: MicVocalChain | null = null;
  private micStream: MediaStream | null = null;
  private extraMics = new Map<string, ExtraMicNode>();
  private systemStreams = new Map<string, MediaStreamAudioSourceNode>();
  private mediaNodes = new Map<HTMLMediaElement, MediaElementAudioSourceNode>();
  private settings: Record<ChannelId, AudioChannelSettings>;
  private voiceFx: VoiceEnhancementSettings = { ...DEFAULT_VOICE_FX };
  private activeMonitorDeviceId = '';
  private gateOpen = 1;
  private lastGateTickMs = 0;
  private lastVoiceOpenMs = 0;
  private noiseFloorDb = -62;
  private lastCurrentDb = -100;
  private gateStatus: 'open' | 'closing' | 'closed' = 'closed';
  private gateTimerId: number | null = null;
  private consecutiveSpeechTicks = 0;
  private lastClickSuppressMs = 0;
  private isCalibrating = false;
  private calibrationSamples: number[] = [];
  private sampleSource: AudioBufferSourceNode | null = null;
  private samplePlaying = false;
  private savedExtraMicGains = new Map<string, number>();

  constructor(
    initialSettings: Record<ChannelId, AudioChannelSettings>,
    initialVoiceFx?: VoiceEnhancementSettings
  ) {
    this.settings = structuredClone(initialSettings);
    if (initialVoiceFx) {
      this.voiceFx = { ...initialVoiceFx };
    }
  }

  ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: 48000 });
      const destination = this.ctx.createMediaStreamDestination();
      this.destination = destination;

      // Build Master bus with broadcast brickwall limiter
      const masterGain = this.ctx.createGain();
      const masterComp = this.ctx.createDynamicsCompressor();
      masterComp.threshold.value = -2;
      masterComp.knee.value = 6;
      masterComp.ratio.value = 12;
      masterComp.attack.value = 0.003;
      masterComp.release.value = 0.12;
      const masterAnalyser = this.ctx.createAnalyser();
      masterAnalyser.fftSize = 256;
      masterAnalyser.smoothingTimeConstant = 0.72;

      masterGain.connect(masterComp);
      masterComp.connect(masterAnalyser);
      masterAnalyser.connect(destination);

      this.monitorGain = this.ctx.createGain();
      this.monitorGain.gain.value = 0;
      this.monitorGain.connect(this.ctx.destination);

      this.channels.set('master', {
        gain: masterGain,
        compressor: masterComp,
        analyser: masterAnalyser,
        timeData: new Float32Array(new ArrayBuffer(masterAnalyser.fftSize * 4)),
      });

      // Build sub-buses
      for (const id of ['mic', 'system', 'media'] as const) {
        const gain = this.ctx.createGain();
        const pan = this.ctx.createStereoPanner();
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.72;

        if (id === 'mic') {
          // Full Studio Documentary & Podcast Vocal Chain:
          // Gain (primary + extraMics summed at preAnalyser) ->
          // PreAnalyser (Noise Gate & Voice Focus) -> Gate -> 24dB/oct HPF ->
          // 50Hz/60Hz Hum Notches -> LowWarmth -> MudCut -> RoomBoxCut ->
          // Presence -> AirShelf -> DeEsser -> Dynamic Hiss Cut -> LowPass ->
          // WarmthShaper -> Compressor -> MakeupGain -> Pan -> PostAnalyser -> Master
          const preAnalyser = this.ctx.createAnalyser();
          preAnalyser.fftSize = 512;
          preAnalyser.smoothingTimeConstant = 0.5;

          const gateGain = this.ctx.createGain();
          gateGain.gain.value = 1;

          const highPass = this.ctx.createBiquadFilter();
          highPass.type = 'highpass';
          highPass.Q.value = 0.707;

          const highPass2 = this.ctx.createBiquadFilter();
          highPass2.type = 'highpass';
          highPass2.Q.value = 0.707;

          const humNotch50 = this.ctx.createBiquadFilter();
          humNotch50.type = 'peaking';
          humNotch50.frequency.value = 50;
          humNotch50.Q.value = 10;

          const humNotch60 = this.ctx.createBiquadFilter();
          humNotch60.type = 'peaking';
          humNotch60.frequency.value = 60;
          humNotch60.Q.value = 10;

          const lowWarmth = this.ctx.createBiquadFilter();
          lowWarmth.type = 'lowshelf';
          lowWarmth.frequency.value = 145;

          const mudCut = this.ctx.createBiquadFilter();
          mudCut.type = 'peaking';
          mudCut.frequency.value = 300;
          mudCut.Q.value = 1.5;

          const roomBoxCut = this.ctx.createBiquadFilter();
          roomBoxCut.type = 'peaking';
          roomBoxCut.frequency.value = 540;
          roomBoxCut.Q.value = 2.1;

          const presence = this.ctx.createBiquadFilter();
          presence.type = 'peaking';
          presence.frequency.value = 3400;
          presence.Q.value = 1.05;

          const airShelf = this.ctx.createBiquadFilter();
          airShelf.type = 'highshelf';
          airShelf.frequency.value = 10500;

          const deEsser = this.ctx.createBiquadFilter();
          deEsser.type = 'peaking';
          deEsser.frequency.value = 6500;
          deEsser.Q.value = 3.2;

          // Dynamic click suppressor: instantaneously ducks sharp mouse clicks & key taps
          const dynClickCut = this.ctx.createBiquadFilter();
          dynClickCut.type = 'highshelf';
          dynClickCut.frequency.value = 2600;
          dynClickCut.gain.value = 0;

          // Dynamic hiss suppressor: smoothly ducks high-freq fan/static noise during quiet gaps
          const dynHissCut = this.ctx.createBiquadFilter();
          dynHissCut.type = 'highshelf';
          dynHissCut.frequency.value = 4200;
          dynHissCut.gain.value = 0;

          const lowPass = this.ctx.createBiquadFilter();
          lowPass.type = 'lowpass';
          lowPass.Q.value = 0.707;
          lowPass.frequency.value = 13500;

          // Ultra-fast transient shaver tames sudden mouse-click / tap peaks before vocal makeup gain
          const transientLimiter = this.ctx.createDynamicsCompressor();
          transientLimiter.threshold.value = -16;
          transientLimiter.knee.value = 2;
          transientLimiter.ratio.value = 16;
          transientLimiter.attack.value = 0.001;
          transientLimiter.release.value = 0.038;

          const warmthShaper = this.ctx.createWaveShaper();
          warmthShaper.oversample = '2x';
          warmthShaper.curve = makeWarmthCurve(0);

          const compressor = this.ctx.createDynamicsCompressor();
          compressor.attack.value = 0.006;
          compressor.release.value = 0.14;
          compressor.knee.value = 10;

          const makeupGain = this.ctx.createGain();
          makeupGain.gain.value = 1;

          gain.connect(preAnalyser);
          preAnalyser.connect(gateGain);
          gateGain.connect(highPass);
          highPass.connect(highPass2);
          highPass2.connect(humNotch50);
          humNotch50.connect(humNotch60);
          humNotch60.connect(lowWarmth);
          lowWarmth.connect(mudCut);
          mudCut.connect(roomBoxCut);
          roomBoxCut.connect(presence);
          presence.connect(airShelf);
          airShelf.connect(deEsser);
          deEsser.connect(dynClickCut);
          dynClickCut.connect(dynHissCut);
          dynHissCut.connect(lowPass);
          lowPass.connect(transientLimiter);
          transientLimiter.connect(warmthShaper);
          warmthShaper.connect(compressor);
          compressor.connect(makeupGain);
          makeupGain.connect(pan);
          pan.connect(analyser);
          analyser.connect(masterGain);

          this.micChain = {
            preAnalyser,
            preData: new Float32Array(new ArrayBuffer(preAnalyser.fftSize * 4)),
            preFreqData: new Float32Array(
              new ArrayBuffer(preAnalyser.frequencyBinCount * 4)
            ),
            gateGain,
            highPass,
            highPass2,
            humNotch50,
            humNotch60,
            lowWarmth,
            mudCut,
            roomBoxCut,
            presence,
            airShelf,
            deEsser,
            dynClickCut,
            dynHissCut,
            lowPass,
            transientLimiter,
            warmthShaper,
            compressor,
            makeupGain,
          };

          this.channels.set(id, {
            gain,
            pan,
            compressor,
            analyser,
            timeData: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
          });
        } else {
          gain.connect(pan);
          pan.connect(analyser);
          analyser.connect(masterGain);
          this.channels.set(id, {
            gain,
            pan,
            analyser,
            timeData: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
          });
        }
      }

      // Apply initial channel & voice enhancement settings
      (Object.keys(this.settings) as ChannelId[]).forEach((id) => {
        this.applySettings(this.settings[id]);
      });
      this.applyVoiceFx(this.voiceFx);

      // Run noise gate on a background-safe interval so tab-switching during screen recording never stops noise cancellation
      if (this.gateTimerId === null) {
        this.gateTimerId = window.setInterval(() => this.tickNoiseGate(), 16);
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  applySettings(cfg: AudioChannelSettings) {
    this.settings[cfg.id] = { ...cfg };
    const node = this.channels.get(cfg.id);
    if (!node || !this.ctx) return;

    const now = this.ctx.currentTime;
    const forceSilenceOther =
      (cfg.id === 'system' || cfg.id === 'media') &&
      this.voiceFx.enabled &&
      this.voiceFx.muteOtherAudioWhileMic;
    node.gain.gain.setTargetAtTime(
      cfg.muted || forceSilenceOther ? 0 : cfg.gain,
      now,
      0.02
    );
    if (node.pan) {
      node.pan.pan.setTargetAtTime(cfg.pan, now, 0.02);
    }
    if (node.compressor && cfg.id === 'master') {
      node.compressor.ratio.setTargetAtTime(cfg.compressor ? 12 : 1, now, 0.03);
    }

    if (cfg.id === 'mic') {
      this.applyVoiceFx(this.voiceFx);
      if (this.monitorGain && !this.samplePlaying) {
        const micNode = this.channels.get('mic');
        if (micNode) {
          try {
            micNode.analyser.disconnect(this.monitorGain);
          } catch {
            // Not connected
          }
          if (cfg.monitoring && !cfg.muted) {
            micNode.analyser.connect(this.monitorGain);
            this.monitorGain.gain.setTargetAtTime(0.92, now, 0.02);
          } else {
            this.monitorGain.gain.setTargetAtTime(0, now, 0.02);
          }
        }
      }
    }
  }

  applyVoiceFx(fx: VoiceEnhancementSettings) {
    this.voiceFx = { ...fx };
    if (!this.ctx || !this.micChain) return;
    const now = this.ctx.currentTime;
    const c = this.micChain;

    if (!fx.enabled) {
      // Flat bypass honoring only basic DSP toggles if set
      const hpfHz = this.settings.mic.highPass ? 70 : 12;
      c.highPass.frequency.setTargetAtTime(hpfHz, now, 0.03);
      c.highPass2.frequency.setTargetAtTime(12, now, 0.03);
      c.humNotch50.gain.setTargetAtTime(0, now, 0.03);
      c.humNotch60.gain.setTargetAtTime(0, now, 0.03);
      c.lowWarmth.gain.setTargetAtTime(0, now, 0.03);
      c.mudCut.gain.setTargetAtTime(0, now, 0.03);
      c.roomBoxCut.gain.setTargetAtTime(0, now, 0.03);
      c.presence.gain.setTargetAtTime(0, now, 0.03);
      c.airShelf.gain.setTargetAtTime(0, now, 0.03);
      c.deEsser.gain.setTargetAtTime(0, now, 0.03);
      c.dynClickCut.gain.setTargetAtTime(0, now, 0.03);
      c.dynHissCut.gain.setTargetAtTime(0, now, 0.03);
      c.lowPass.frequency.setTargetAtTime(20000, now, 0.03);
      c.transientLimiter.ratio.setTargetAtTime(1, now, 0.03);
      c.warmthShaper.curve = makeWarmthCurve(0);
      c.compressor.threshold.setTargetAtTime(-12, now, 0.03);
      c.compressor.ratio.setTargetAtTime(
        this.settings.mic.compressor ? 3 : 1,
        now,
        0.03
      );
      c.makeupGain.gain.setTargetAtTime(1, now, 0.03);
      c.gateGain.gain.setTargetAtTime(1, now, 0.03);
      this.gateStatus = 'open';
      this.consecutiveSpeechTicks = 0;
      this.syncOtherBusMuting();
      return;
    }

    const cancelNorm = Math.max(0, Math.min(1, (fx.noiseCancelStrength ?? 0) / 100));
    const hpfHz = Math.max(20, Math.min(200, fx.highPassHz));
    c.highPass.frequency.setTargetAtTime(hpfHz, now, 0.03);
    // Engage steep 24 dB/oct second HPF stage when noise cancellation is active
    c.highPass2.frequency.setTargetAtTime(
      cancelNorm >= 0.2 ? Math.max(20, hpfHz * 0.92) : 12,
      now,
      0.03
    );
    // Cut 50 Hz (India/EU) & 60 Hz (US) electrical/AC mains hum
    const humDb = cancelNorm >= 0.2 ? -6 - cancelNorm * 10 : 0;
    c.humNotch50.gain.setTargetAtTime(humDb, now, 0.03);
    c.humNotch60.gain.setTargetAtTime(humDb, now, 0.03);

    c.lowWarmth.gain.setTargetAtTime(fx.lowWarmthDb, now, 0.03);
    c.mudCut.gain.setTargetAtTime(fx.mudCutDb, now, 0.03);
    // Subtle room-boxiness notch removes hollow bedroom echo
    c.roomBoxCut.gain.setTargetAtTime(cancelNorm >= 0.4 ? -2.8 * cancelNorm : 0, now, 0.03);
    c.presence.gain.setTargetAtTime(fx.presenceDb, now, 0.03);
    c.airShelf.gain.setTargetAtTime(fx.airDb, now, 0.03);
    c.deEsser.gain.setTargetAtTime(fx.deEsser ? -5.8 : 0, now, 0.03);
    c.lowPass.frequency.setTargetAtTime(
      Math.max(7000, Math.min(20000, fx.lowPassHz ?? 13500)),
      now,
      0.03
    );
    // Keep fast transient click limiter active whenever noise cancellation or gate is enabled
    const deClickActive = fx.noiseGate || cancelNorm >= 0.1;
    c.transientLimiter.threshold.setTargetAtTime(
      deClickActive ? -14 - cancelNorm * 6 : 0,
      now,
      0.03
    );
    c.transientLimiter.ratio.setTargetAtTime(deClickActive ? 16 : 1, now, 0.03);
    c.warmthShaper.curve = makeWarmthCurve(fx.warmthDrive);

    const compNorm = Math.max(0, Math.min(1, fx.compression / 100));
    c.compressor.threshold.setTargetAtTime(-8 - compNorm * 22, now, 0.03);
    c.compressor.ratio.setTargetAtTime(1 + compNorm * 7, now, 0.03);
    c.makeupGain.gain.setTargetAtTime(fx.outputBoost, now, 0.03);

    if (!fx.noiseGate && (fx.noiseCancelStrength ?? 0) <= 2) {
      c.gateGain.gain.setTargetAtTime(1, now, 0.03);
      c.dynClickCut.gain.setTargetAtTime(0, now, 0.03);
      c.dynHissCut.gain.setTargetAtTime(0, now, 0.03);
      this.gateOpen = 1;
      this.gateStatus = 'open';
      this.consecutiveSpeechTicks = 0;
    }
    this.syncOtherBusMuting();
  }

  /** Silences system & media buses when Voice-Only Mode is active so no other audio/voice enters the video */
  private syncOtherBusMuting() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const silenceOthers =
      this.voiceFx.enabled && Boolean(this.voiceFx.muteOtherAudioWhileMic);
    for (const id of ['system', 'media'] as const) {
      const node = this.channels.get(id);
      const cfg = this.settings[id];
      if (!node || !cfg) continue;
      node.gain.gain.setTargetAtTime(
        cfg.muted || silenceOthers ? 0 : cfg.gain,
        now,
        0.025
      );
    }
  }

  /**
   * Adaptive spectral noise-floor tracker & speech-band Voice Focus gate.
   * Rejects room noise, AC/fans, keyboard clicks, and distant background voices
   * so only the close, dominant speaker opens the vocal bus.
   */
  private tickNoiseGate() {
    if (!this.ctx || !this.micChain || this.ctx.state !== 'running') return;
    const cancelPct = this.voiceFx.noiseCancelStrength ?? 0;
    if (!this.voiceFx.enabled || (!this.voiceFx.noiseGate && cancelPct <= 2)) {
      this.gateStatus = 'open';
      return;
    }

    const nowMs = performance.now();
    if (nowMs - this.lastGateTickMs < 18) return;
    this.lastGateTickMs = nowMs;

    const c = this.micChain;
    c.preAnalyser.getFloatTimeDomainData(c.preData);
    c.preAnalyser.getFloatFrequencyData(c.preFreqData);

    let sum = 0;
    let peak = 0;
    let diffSum = 0;
    for (let i = 0; i < c.preData.length; i++) {
      const s = c.preData[i];
      sum += s * s;
      const abs = s < 0 ? -s : s;
      if (abs > peak) peak = abs;
      if (i > 0) {
        const d = s - c.preData[i - 1];
        diffSum += d * d;
      }
    }
    const rms = Math.sqrt(sum / c.preData.length);
    const diffRms = Math.sqrt(diffSum / Math.max(1, c.preData.length - 1));
    const crestFactor = peak / Math.max(rms, 0.00005);
    const hfSlewRatio = diffRms / Math.max(rms, 0.00005);
    const currentDb = rms > 0.00001 ? 20 * Math.log10(rms) : -100;
    this.lastCurrentDb = currentDb;

    // Measure spectral energy: vocal formants (220-2600 Hz), click band (3200-11000 Hz) vs rumble/hiss noise
    const binHz = this.ctx.sampleRate / c.preAnalyser.fftSize;
    let speechSum = 0;
    let speechCount = 0;
    let clickSum = 0;
    let clickCount = 0;
    let noiseSum = 0;
    let noiseCount = 0;

    for (let i = 1; i < c.preFreqData.length; i++) {
      const hz = i * binHz;
      const val = c.preFreqData[i];
      if (!Number.isFinite(val)) continue;
      if (hz >= 220 && hz <= 2600) {
        speechSum += val;
        speechCount++;
      } else if (hz >= 3200 && hz <= 11000) {
        clickSum += val;
        clickCount++;
      } else if (hz < 180 || hz > 11000) {
        noiseSum += val;
        noiseCount++;
      }
    }
    const speechDb = speechCount > 0 ? speechSum / speechCount : -100;
    const clickDb = clickCount > 0 ? clickSum / clickCount : -100;
    const noiseDb = noiseCount > 0 ? noiseSum / noiseCount : -100;
    const formantMarginDb = speechDb - noiseDb;
    const clickToSpeechDb = clickDb - speechDb;

    // Track quiet ambient noise floor adaptively (fast down, very slow up)
    if (currentDb < this.noiseFloorDb) {
      this.noiseFloorDb = this.noiseFloorDb * 0.72 + currentDb * 0.28;
    } else if (currentDb < this.noiseFloorDb + 7) {
      this.noiseFloorDb = this.noiseFloorDb * 0.992 + currentDb * 0.008;
    }
    this.noiseFloorDb = Math.max(-85, Math.min(-32, this.noiseFloorDb));

    const strength = Math.max(0, Math.min(1, cancelPct / 100));
    // Closed floor attenuation drops to near-total silence (-54 dB) at high strength
    const closedGain = strength >= 0.8 ? 0.002 : 0.06 * (1 - strength) + 0.006;

    // Combine user threshold with adaptive SNR margin above learned noise floor
    const adaptiveThresh = this.noiseFloorDb + 6 + strength * 10;
    const baseThresh = this.voiceFx.noiseGate
      ? Math.max(this.voiceFx.noiseGateThresholdDb, adaptiveThresh - 4)
      : adaptiveThresh;

    // Mouse clicks & mechanical keyboard taps exhibit high crest factor, sharp slew rate,
    // and strong 3.2-11 kHz click energy relative to lower vocal formants (220-2600 Hz).
    const isClickTransient =
      (crestFactor >= 3.9 && (hfSlewRatio >= 0.42 || clickToSpeechDb >= -4)) ||
      (clickToSpeechDb >= 3.5 && currentDb >= this.noiseFloorDb + 6);

    const passesLevel = currentDb >= baseThresh;
    const passesVoiceFocus =
      !isClickTransient &&
      (!this.voiceFx.voiceFocus ||
        formantMarginDb >= 2.5 + strength * 4.5 ||
        (currentDb >= baseThresh + 11 && clickToSpeechDb < -2));

    const holdMs = 150 + (1 - strength) * 90;

    let target = closedGain;
    if (passesLevel && passesVoiceFocus) {
      this.consecutiveSpeechTicks = Math.min(10, this.consecutiveSpeechTicks + 1);
      // Require 2 consecutive voiced ticks (~32ms) when opening from closed so a single mouse click never opens the mic
      const needsOnsetConfirm = this.gateStatus === 'closed' && strength >= 0.35;
      if (!needsOnsetConfirm || this.consecutiveSpeechTicks >= 2) {
        this.lastVoiceOpenMs = nowMs;
        target = 1;
        this.gateStatus = 'open';
      } else {
        target = closedGain;
        this.gateStatus = 'closed';
      }
    } else if (isClickTransient) {
      // Immediately duck sharp clicks even during pauses or mid-sentence speech
      this.consecutiveSpeechTicks = 0;
      this.lastClickSuppressMs = nowMs;
      if (this.gateStatus === 'closed') {
        target = closedGain;
      } else {
        // Keep word tail intact while suppressing the click band strongly below
        target = Math.min(this.gateOpen, nowMs - this.lastVoiceOpenMs < holdMs ? 0.85 : closedGain);
      }
    } else if (nowMs - this.lastVoiceOpenMs < holdMs) {
      this.consecutiveSpeechTicks = 0;
      // Natural hold tail prevents clipping word endings
      target = 1;
      this.gateStatus = 'closing';
    } else if (currentDb >= baseThresh - 6 && passesVoiceFocus) {
      this.consecutiveSpeechTicks = 0;
      // Soft expander slope right beneath threshold
      const ratio = (currentDb - (baseThresh - 6)) / 6;
      target = closedGain + (0.45 - closedGain) * Math.max(0, Math.min(1, ratio));
      this.gateStatus = 'closing';
    } else {
      this.consecutiveSpeechTicks = 0;
      target = closedGain;
      this.gateStatus = 'closed';
    }

    const tau = target > this.gateOpen ? 0.008 : isClickTransient ? 0.003 : 0.075 + (1 - strength) * 0.08;
    this.gateOpen = target;
    c.gateGain.gain.setTargetAtTime(target, this.ctx.currentTime, tau);

    // Dynamically suppress high-frequency mouse-click transients (2.6 kHz+) with ultra-fast attack
    const clickActive = isClickTransient || nowMs - this.lastClickSuppressMs < 55;
    c.dynClickCut.gain.setTargetAtTime(
      clickActive ? -22 * Math.max(0.55, strength) : 0,
      this.ctx.currentTime,
      clickActive ? 0.002 : 0.045
    );

    // Dynamically suppress high-frequency fan/static hiss when voice isn't strong
    const hissDuckDb =
      this.gateStatus === 'open'
        ? -2.0 * strength
        : this.gateStatus === 'closing'
        ? -7.5 * strength
        : -15.0 * strength;
    c.dynHissCut.gain.setTargetAtTime(hissDuckDb, this.ctx.currentTime, 0.045);

    if (this.isCalibrating) {
      this.calibrationSamples.push(currentDb);
    }
  }

  /** Measures quiet room ambient noise for ~2 seconds and returns ideal noise gate threshold */
  async calibrateRoomNoise(durationMs = 2000): Promise<{
    noiseFloorDb: number;
    recommendedThresholdDb: number;
  }> {
    this.ensureContext();
    this.calibrationSamples = [];
    this.isCalibrating = true;
    await new Promise((resolve) => window.setTimeout(resolve, durationMs));
    this.isCalibrating = false;

    const valid = this.calibrationSamples.filter((d) => Number.isFinite(d) && d > -95);
    const avgFloor =
      valid.length > 0
        ? valid.reduce((a, b) => a + b, 0) / valid.length
        : this.noiseFloorDb;
    // Set gate safely above ambient floor so background hiss never opens it
    this.noiseFloorDb = Math.max(-85, Math.min(-28, avgFloor));
    const recommendedThresholdDb = Math.round(
      Math.max(-55, Math.min(-24, this.noiseFloorDb + 9))
    );
    return {
      noiseFloorDb: Math.round(this.noiseFloorDb),
      recommendedThresholdDb,
    };
  }

  getMicGateState(): MicGateState {
    return {
      status: this.gateStatus,
      currentDb: this.lastCurrentDb,
      noiseFloorDb: this.noiseFloorDb,
    };
  }

  async enableMicrophone(deviceId?: string): Promise<boolean> {
    const ctx = this.ensureContext();
    this.disableMicrophone();

    const micCfg = this.settings.mic;
    const strongCancel =
      this.voiceFx.enabled && (this.voiceFx.noiseCancelStrength ?? 0) > 0;
    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: 1,
        noiseSuppression: strongCancel || (micCfg.noiseSuppression ?? true),
        echoCancellation: strongCancel || (micCfg.echoCancellation ?? true),
        // Disable AGC so room noise & distant voices are NOT boosted between words
        autoGainControl: false,
        sampleRate: 48000,
      },
      video: false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.micStream = stream;
      const micNode = this.channels.get('mic');
      if (micNode) {
        const src = ctx.createMediaStreamSource(stream);
        src.connect(micNode.gain);
        micNode.source = src;
      }
      this.applyVoiceFx(this.voiceFx);
      return true;
    } catch {
      return false;
    }
  }

  disableMicrophone() {
    const micNode = this.channels.get('mic');
    if (micNode?.source) {
      try {
        micNode.source.disconnect();
      } catch {
        // ignore
      }
      micNode.source = undefined;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }
  }

  isMicActive(): boolean {
    return Boolean(this.micStream && this.micStream.active);
  }

  attachSystemStream(key: string, stream: MediaStream) {
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) return;
    const ctx = this.ensureContext();
    this.detachSystemStream(key);

    const sysNode = this.channels.get('system');
    if (!sysNode) return;
    const audioOnlyStream = new MediaStream(audioTracks);
    const src = ctx.createMediaStreamSource(audioOnlyStream);
    src.connect(sysNode.gain);
    this.systemStreams.set(key, src);
  }

  detachSystemStream(key: string) {
    const existing = this.systemStreams.get(key);
    if (existing) {
      try {
        existing.disconnect();
      } catch {
        // ignore
      }
      this.systemStreams.delete(key);
    }
  }

  attachMediaElement(el: HTMLMediaElement) {
    if (this.mediaNodes.has(el)) return;
    const ctx = this.ensureContext();
    const mediaBus = this.channels.get('media');
    if (!mediaBus) return;
    try {
      const src = ctx.createMediaElementSource(el);
      src.connect(mediaBus.gain);
      this.mediaNodes.set(el, src);
    } catch {
      // Element may already be attached
    }
  }

  async setMonitorOutputDevice(deviceId: string): Promise<boolean> {
    this.activeMonitorDeviceId = deviceId;
    if (!this.ctx) return false;
    const ctxWithSink = this.ctx as AudioContext & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (typeof ctxWithSink.setSinkId === 'function') {
      try {
        await ctxWithSink.setSinkId(deviceId);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  getMonitorOutputDeviceId() {
    return this.activeMonitorDeviceId;
  }

  playTestChime() {
    const ctx = this.ensureContext();
    const mediaBus = this.channels.get('media');
    if (!mediaBus) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, now + i * 0.08);
      env.gain.exponentialRampToValueAtTime(0.18, now + i * 0.08 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.36);
      osc.connect(env);
      env.connect(mediaBus.gain);
      env.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.38);
    });
  }

  getOutputAudioTrack(): MediaStreamTrack | null {
    if (!this.destination) return null;
    return this.destination.stream.getAudioTracks()[0] ?? null;
  }

  getOutputStream(): MediaStream | null {
    return this.destination?.stream ?? null;
  }

  /** Returns normalized 0..1 RMS levels for VU meters (and updates noise gate) */
  getLevels(): Record<ChannelId, number> {
    this.tickNoiseGate();
    const result: Record<ChannelId, number> = {
      mic: 0,
      system: 0,
      media: 0,
      master: 0,
    };
    if (!this.ctx || this.ctx.state !== 'running') return result;

    for (const id of ['mic', 'system', 'media', 'master'] as const) {
      const node = this.channels.get(id);
      if (!node) continue;
      node.analyser.getFloatTimeDomainData(node.timeData);
      let sum = 0;
      for (let i = 0; i < node.timeData.length; i++) {
        const s = node.timeData[i];
        sum += s * s;
      }
      const rms = Math.sqrt(sum / node.timeData.length);
      result[id] = Math.min(1, rms * 3.4);
    }
    return result;
  }

  async enableExtraMic(
    id: string,
    deviceId?: string,
    gainVal = 1.0,
    muted = false,
    panVal = 0
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    this.disableExtraMic(id);
    const masterNode = this.channels.get('master');
    if (!masterNode) return false;

    const strongCancel =
      this.voiceFx.enabled && (this.voiceFx.noiseCancelStrength ?? 0) > 0;
    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        channelCount: 1,
        noiseSuppression: strongCancel || (this.settings.mic.noiseSuppression ?? true),
        echoCancellation: strongCancel || (this.settings.mic.echoCancellation ?? true),
        autoGainControl: false,
        sampleRate: 48000,
      },
      video: false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const source = ctx.createMediaStreamSource(stream);
      const highPass = ctx.createBiquadFilter();
      highPass.type = 'highpass';
      highPass.frequency.value = strongCancel ? 90 : 50;
      highPass.Q.value = 0.707;

      const gain = ctx.createGain();
      gain.gain.value = muted ? 0 : gainVal;

      const pan = ctx.createStereoPanner();
      pan.pan.value = panVal;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.72;

      source.connect(highPass);
      highPass.connect(gain);
      gain.connect(pan);
      pan.connect(analyser);
      // Route extra microphones through the full Documentary vocal & noise-cancel chain!
      if (this.micChain) {
        analyser.connect(this.micChain.preAnalyser);
      } else {
        analyser.connect(masterNode.gain);
      }

      this.extraMics.set(id, {
        stream,
        source,
        gain,
        highPass,
        pan,
        analyser,
        timeData: new Float32Array(new ArrayBuffer(analyser.fftSize * 4)),
      });
      return true;
    } catch {
      return false;
    }
  }

  disableExtraMic(id: string) {
    const entry = this.extraMics.get(id);
    if (!entry) return;
    try {
      entry.source.disconnect();
      entry.highPass.disconnect();
      entry.gain.disconnect();
      entry.pan.disconnect();
      entry.analyser.disconnect();
    } catch {
      // ignore
    }
    entry.stream.getTracks().forEach((t) => t.stop());
    this.extraMics.delete(id);
  }

  applyExtraMicSettings(id: string, gainVal: number, muted: boolean, panVal: number) {
    const entry = this.extraMics.get(id);
    if (!entry || !this.ctx) return;
    const now = this.ctx.currentTime;
    entry.gain.gain.setTargetAtTime(muted ? 0 : gainVal, now, 0.02);
    entry.pan.pan.setTargetAtTime(panVal, now, 0.02);
  }

  isExtraMicActive(id: string): boolean {
    const entry = this.extraMics.get(id);
    return Boolean(entry && entry.stream.active);
  }

  getExtraMicLevels(): Record<string, number> {
    const levels: Record<string, number> = {};
    if (!this.ctx || this.ctx.state !== 'running') return levels;
    this.extraMics.forEach((entry, id) => {
      entry.analyser.getFloatTimeDomainData(entry.timeData);
      let sum = 0;
      for (let i = 0; i < entry.timeData.length; i++) {
        const s = entry.timeData[i];
        sum += s * s;
      }
      const rms = Math.sqrt(sum / entry.timeData.length);
      levels[id] = Math.min(1, rms * 3.4);
    });
    return levels;
  }

  getRawMicStream(): MediaStream | null {
    return this.micStream && this.micStream.active ? this.micStream : null;
  }

  async decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arrayBuffer = await blob.arrayBuffer();
    return ctx.decodeAudioData(arrayBuffer.slice(0));
  }

  isSamplePlaying(): boolean {
    return this.samplePlaying;
  }

  playSampleThroughMicChain(
    buffer: AudioBuffer,
    loop = true,
    onEnded?: () => void
  ): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.stopSamplePlayback();

    const micNode = this.channels.get('mic');
    const chain = this.micChain;
    if (!micNode || !chain || !this.monitorGain) return;

    // Disconnect live mic bus from preAnalyser and temporarily silence extra mics
    // so the user hears only the clean recorded sample with zero speaker feedback.
    try {
      micNode.gain.disconnect(chain.preAnalyser);
    } catch {
      // Already disconnected
    }
    this.savedExtraMicGains.clear();
    const now = ctx.currentTime;
    this.extraMics.forEach((entry, id) => {
      this.savedExtraMicGains.set(id, entry.gain.gain.value);
      entry.gain.gain.setTargetAtTime(0, now, 0.01);
    });

    // Ensure the post-FX vocal chain feeds the speaker/headphone monitor output
    try {
      micNode.analyser.disconnect(this.monitorGain);
    } catch {
      // Not connected
    }
    micNode.analyser.connect(this.monitorGain);
    this.monitorGain.gain.setTargetAtTime(0.95, now, 0.02);

    // Ensure current Voice FX profile is active on all DSP nodes
    this.applyVoiceFx(this.voiceFx);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    src.connect(chain.preAnalyser);

    this.sampleSource = src;
    this.samplePlaying = true;
    // Reset gate opening smoothly so audition starts cleanly
    this.lastVoiceOpenMs = performance.now();

    src.onended = () => {
      if (this.sampleSource === src) {
        this.stopSamplePlayback();
        onEnded?.();
      }
    };

    src.start();
  }

  stopSamplePlayback(): void {
    const src = this.sampleSource;
    this.sampleSource = null;
    const wasPlaying = this.samplePlaying;
    this.samplePlaying = false;

    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      try {
        src.disconnect();
      } catch {
        // Already disconnected
      }
    }

    if (!wasPlaying || !this.ctx) return;

    const now = this.ctx.currentTime;
    const micNode = this.channels.get('mic');
    const chain = this.micChain;

    if (micNode && chain) {
      try {
        micNode.gain.connect(chain.preAnalyser);
      } catch {
        // Already connected
      }
    }

    // Restore extra mic gains
    this.savedExtraMicGains.forEach((savedGain, id) => {
      const entry = this.extraMics.get(id);
      if (entry) {
        entry.gain.gain.setTargetAtTime(savedGain, now, 0.02);
      }
    });
    this.savedExtraMicGains.clear();

    // Restore monitor state based on user's monitoring toggle
    if (this.monitorGain && micNode) {
      try {
        micNode.analyser.disconnect(this.monitorGain);
      } catch {
        // Not connected
      }
      if (this.settings.mic.monitoring && !this.settings.mic.muted) {
        micNode.analyser.connect(this.monitorGain);
        this.monitorGain.gain.setTargetAtTime(0.92, now, 0.02);
      } else {
        this.monitorGain.gain.setTargetAtTime(0, now, 0.02);
      }
    }
  }

  dispose() {
    if (this.gateTimerId !== null) {
      window.clearInterval(this.gateTimerId);
      this.gateTimerId = null;
    }
    this.stopSamplePlayback();
    this.disableMicrophone();
    Array.from(this.extraMics.keys()).forEach((id) => this.disableExtraMic(id));
    this.systemStreams.forEach((s) => s.disconnect());
    this.systemStreams.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
