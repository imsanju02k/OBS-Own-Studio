import type { VoiceEnhancementSettings } from '../types/studio';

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

/** Encodes a mono/stereo AudioBuffer to standard 16-bit PCM WAV Blob */
function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

/**
 * Renders a recorded raw voice sample offline through the exact same
 * Documentary/Podcast vocal chain used in live recordings and streams.
 */
export async function renderVoiceSampleToWav(
  input: AudioBuffer,
  fx: VoiceEnhancementSettings
): Promise<Blob> {
  const sampleRate = input.sampleRate;
  const offline = new OfflineAudioContext(1, input.length, sampleRate);

  const src = offline.createBufferSource();
  // Mix down to mono like live mic capture
  const mono = offline.createBuffer(1, input.length, sampleRate);
  const outData = mono.getChannelData(0);
  const chCount = input.numberOfChannels;
  for (let i = 0; i < input.length; i++) {
    let sum = 0;
    for (let c = 0; c < chCount; c++) {
      sum += input.getChannelData(c)[i];
    }
    outData[i] = sum / chCount;
  }

  // Apply downward expander / noise gate directly to mono samples when enabled
  if (fx.enabled && (fx.noiseGate || (fx.noiseCancelStrength ?? 0) > 2)) {
    const strength = Math.max(0, Math.min(1, (fx.noiseCancelStrength ?? 0) / 100));
    const closedGain = strength >= 0.8 ? 0.002 : 0.06 * (1 - strength) + 0.006;
    const threshLin = Math.pow(10, fx.noiseGateThresholdDb / 20);
    const frameSize = Math.max(64, Math.floor(sampleRate * 0.015));
    const holdFrames = Math.ceil(0.16 / 0.015);
    let holdLeft = 0;
    let smoothGain = closedGain;

    for (let start = 0; start < outData.length; start += frameSize) {
      const end = Math.min(outData.length, start + frameSize);
      let sq = 0;
      for (let i = start; i < end; i++) sq += outData[i] * outData[i];
      const rms = Math.sqrt(sq / Math.max(1, end - start));

      let target = closedGain;
      if (rms >= threshLin) {
        holdLeft = holdFrames;
        target = 1;
      } else if (holdLeft > 0) {
        holdLeft--;
        target = 1;
      } else if (rms >= threshLin * 0.5) {
        target = closedGain + (0.45 - closedGain) * ((rms - threshLin * 0.5) / (threshLin * 0.5));
      }

      const alpha = target > smoothGain ? 0.45 : 0.14;
      for (let i = start; i < end; i++) {
        smoothGain += (target - smoothGain) * alpha;
        outData[i] *= smoothGain;
      }
    }
  }

  src.buffer = mono;

  if (!fx.enabled) {
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return audioBufferToWavBlob(rendered);
  }

  const cancelNorm = Math.max(0, Math.min(1, (fx.noiseCancelStrength ?? 0) / 100));
  const hpfHz = Math.max(20, Math.min(200, fx.highPassHz));

  const highPass = offline.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = hpfHz;
  highPass.Q.value = 0.707;

  const highPass2 = offline.createBiquadFilter();
  highPass2.type = 'highpass';
  highPass2.frequency.value = cancelNorm >= 0.2 ? Math.max(20, hpfHz * 0.92) : 12;
  highPass2.Q.value = 0.707;

  const humNotch50 = offline.createBiquadFilter();
  humNotch50.type = 'peaking';
  humNotch50.frequency.value = 50;
  humNotch50.Q.value = 10;
  humNotch50.gain.value = cancelNorm >= 0.2 ? -6 - cancelNorm * 10 : 0;

  const humNotch60 = offline.createBiquadFilter();
  humNotch60.type = 'peaking';
  humNotch60.frequency.value = 60;
  humNotch60.Q.value = 10;
  humNotch60.gain.value = cancelNorm >= 0.2 ? -6 - cancelNorm * 10 : 0;

  const lowWarmth = offline.createBiquadFilter();
  lowWarmth.type = 'lowshelf';
  lowWarmth.frequency.value = 145;
  lowWarmth.gain.value = fx.lowWarmthDb;

  const mudCut = offline.createBiquadFilter();
  mudCut.type = 'peaking';
  mudCut.frequency.value = 300;
  mudCut.Q.value = 1.5;
  mudCut.gain.value = fx.mudCutDb;

  const roomBoxCut = offline.createBiquadFilter();
  roomBoxCut.type = 'peaking';
  roomBoxCut.frequency.value = 540;
  roomBoxCut.Q.value = 2.1;
  roomBoxCut.gain.value = cancelNorm >= 0.4 ? -2.8 * cancelNorm : 0;

  const presence = offline.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3400;
  presence.Q.value = 1.05;
  presence.gain.value = fx.presenceDb;

  const airShelf = offline.createBiquadFilter();
  airShelf.type = 'highshelf';
  airShelf.frequency.value = 10500;
  airShelf.gain.value = fx.airDb;

  const deEsser = offline.createBiquadFilter();
  deEsser.type = 'peaking';
  deEsser.frequency.value = 6500;
  deEsser.Q.value = 3.2;
  deEsser.gain.value = fx.deEsser ? -5.8 : 0;

  const lowPass = offline.createBiquadFilter();
  lowPass.type = 'lowpass';
  lowPass.Q.value = 0.707;
  lowPass.frequency.value = Math.max(7000, Math.min(20000, fx.lowPassHz ?? 13500));

  const warmthShaper = offline.createWaveShaper();
  warmthShaper.oversample = '2x';
  warmthShaper.curve = makeWarmthCurve(fx.warmthDrive);

  const compNorm = Math.max(0, Math.min(1, fx.compression / 100));
  const compressor = offline.createDynamicsCompressor();
  compressor.attack.value = 0.006;
  compressor.release.value = 0.14;
  compressor.knee.value = 10;
  compressor.threshold.value = -8 - compNorm * 22;
  compressor.ratio.value = 1 + compNorm * 7;

  const makeupGain = offline.createGain();
  makeupGain.gain.value = fx.outputBoost;

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -2;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;

  src.connect(highPass);
  highPass.connect(highPass2);
  highPass2.connect(humNotch50);
  humNotch50.connect(humNotch60);
  humNotch60.connect(lowWarmth);
  lowWarmth.connect(mudCut);
  mudCut.connect(roomBoxCut);
  roomBoxCut.connect(presence);
  presence.connect(airShelf);
  airShelf.connect(deEsser);
  deEsser.connect(lowPass);
  lowPass.connect(warmthShaper);
  warmthShaper.connect(compressor);
  compressor.connect(makeupGain);
  makeupGain.connect(limiter);
  limiter.connect(offline.destination);

  src.start(0);
  const rendered = await offline.startRendering();
  return audioBufferToWavBlob(rendered);
}
