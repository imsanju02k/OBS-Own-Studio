import type { AudioChannelSettings } from '../types/studio';

type ChannelId = 'mic' | 'system' | 'media' | 'master';

interface ChannelNodes {
  gain: GainNode;
  pan?: StereoPannerNode;
  highPass?: BiquadFilterNode;
  compressor?: DynamicsCompressorNode;
  analyser: AnalyserNode;
  source?: MediaStreamAudioSourceNode | MediaElementAudioSourceNode;
  timeData: Float32Array<ArrayBuffer>;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private monitorGain: GainNode | null = null;
  private channels = new Map<ChannelId, ChannelNodes>();
  private micStream: MediaStream | null = null;
  private systemStreams = new Map<string, MediaStreamAudioSourceNode>();
  private mediaNodes = new Map<HTMLMediaElement, MediaElementAudioSourceNode>();
  private settings: Record<ChannelId, AudioChannelSettings>;
  private activeMonitorDeviceId = '';

  constructor(initialSettings: Record<ChannelId, AudioChannelSettings>) {
    this.settings = structuredClone(initialSettings);
  }

  ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: 48000 });
      const destination = this.ctx.createMediaStreamDestination();
      this.destination = destination;

      // Build Master bus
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
      this.monitorGain.gain.value = 0; // Only non-zero when mic/media monitoring enabled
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
          const highPass = this.ctx.createBiquadFilter();
          highPass.type = 'highpass';
          highPass.frequency.value = 80;
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.ratio.value = 4;
          gain.connect(highPass);
          highPass.connect(comp);
          comp.connect(pan);
          pan.connect(analyser);
          analyser.connect(masterGain);

          this.channels.set(id, {
            gain,
            pan,
            highPass,
            compressor: comp,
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

      // Apply initial settings
      (Object.keys(this.settings) as ChannelId[]).forEach((id) => {
        this.applySettings(this.settings[id]);
      });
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
    node.gain.gain.setTargetAtTime(cfg.muted ? 0 : cfg.gain, now, 0.02);
    if (node.pan) {
      node.pan.pan.setTargetAtTime(cfg.pan, now, 0.02);
    }
    if (node.highPass) {
      node.highPass.frequency.setTargetAtTime(cfg.highPass ? 80 : 10, now, 0.02);
    }
    if (node.compressor && cfg.id === 'mic') {
      node.compressor.ratio.setTargetAtTime(cfg.compressor ? 4 : 1, now, 0.03);
    }
    if (node.compressor && cfg.id === 'master') {
      node.compressor.ratio.setTargetAtTime(cfg.compressor ? 12 : 1, now, 0.03);
    }

    if (cfg.id === 'mic' && this.monitorGain) {
      const micNode = this.channels.get('mic');
      if (micNode) {
        try {
          micNode.analyser.disconnect(this.monitorGain);
        } catch {
          // Not connected
        }
        if (cfg.monitoring && !cfg.muted) {
          micNode.analyser.connect(this.monitorGain);
          this.monitorGain.gain.setTargetAtTime(0.85, now, 0.02);
        } else {
          this.monitorGain.gain.setTargetAtTime(0, now, 0.02);
        }
      }
    }
  }

  async enableMicrophone(deviceId?: string): Promise<boolean> {
    const ctx = this.ensureContext();
    this.disableMicrophone();

    const micCfg = this.settings.mic;
    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        noiseSuppression: micCfg.noiseSuppression ?? true,
        echoCancellation: micCfg.echoCancellation ?? true,
        autoGainControl: micCfg.autoGainControl ?? false,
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

  /** Returns normalized 0..1 RMS levels for VU meters */
  getLevels(): Record<ChannelId, number> {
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
      // Scale for visual broadcast meter responsiveness
      result[id] = Math.min(1, rms * 3.4);
    }
    return result;
  }

  dispose() {
    this.disableMicrophone();
    this.systemStreams.forEach((s) => s.disconnect());
    this.systemStreams.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
