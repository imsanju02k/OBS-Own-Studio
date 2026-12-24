import type { OutputSettings, StreamDestination } from '../types/studio';

const MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4d002a,mp4a.40.2',
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1.42E01E,opus',
  'video/mp4;codecs=avc1,opus',
  'video/mp4;codecs=vp09.00.10.08,opus',
  'video/mp4;codecs=vp9,opus',
  'video/mp4',
];

const WEBM_FALLBACK_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=h264,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export function getRecordingMimeCandidates(
  preferred: OutputSettings['preferredCodec']
): string[] {
  const candidatesByPref: Record<OutputSettings['preferredCodec'], string[]> = {
    mp4: [...MP4_MIME_CANDIDATES, ...WEBM_FALLBACK_CANDIDATES],
    auto: [...MP4_MIME_CANDIDATES, ...WEBM_FALLBACK_CANDIDATES],
    h264: [
      ...MP4_MIME_CANDIDATES.filter((m) => m.includes('avc1') || m === 'video/mp4'),
      'video/webm;codecs=h264,opus',
      ...WEBM_FALLBACK_CANDIDATES,
    ],
    vp9: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm'],
    vp8: ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm'],
  };

  if (typeof MediaRecorder === 'undefined') return ['video/mp4'];
  const supported = candidatesByPref[preferred].filter((mime) => {
    try {
      return MediaRecorder.isTypeSupported(mime);
    } catch {
      return false;
    }
  });
  return supported.length > 0 ? supported : ['video/mp4', 'video/webm'];
}

export function pickRecordingMimeType(preferred: OutputSettings['preferredCodec']): string {
  return getRecordingMimeCandidates(preferred)[0] || 'video/mp4';
}

export interface WhipSession {
  pc: RTCPeerConnection;
  resourceUrl?: string;
  stop: () => Promise<void>;
}

/**
 * Starts a real WebRTC WHIP (WebRTC-HTTP Ingestion Protocol) live stream
 * against serverless endpoints (Cloudflare Stream, LiveKit, MediaMTX, Mux, etc.).
 */
export async function startWhipStream(
  endpointUrl: string,
  bearerToken: string,
  stream: MediaStream
): Promise<WhipSession> {
  const pc = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  });

  stream.getTracks().forEach((track) => {
    pc.addTrack(track, stream);
  });

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  await new Promise<void>((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    const timer = window.setTimeout(resolve, 2500);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        resolve();
      }
    });
  });

  const headers: Record<string, string> = {
    'Content-Type': 'application/sdp',
  };
  if (bearerToken.trim()) {
    headers.Authorization = `Bearer ${bearerToken.trim()}`;
  }

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers,
    body: pc.localDescription?.sdp || offer.sdp,
  });

  if (!res.ok) {
    pc.close();
    throw new Error(`WHIP ingest rejected (${res.status})`);
  }

  const answerSdp = await res.text();
  await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
  const resourceUrl = res.headers.get('location') || undefined;

  return {
    pc,
    resourceUrl,
    stop: async () => {
      pc.close();
      if (resourceUrl) {
        try {
          await fetch(resourceUrl, {
            method: 'DELETE',
            headers: bearerToken.trim()
              ? { Authorization: `Bearer ${bearerToken.trim()}` }
              : undefined,
          });
        } catch {
          // Best-effort WHIP teardown
        }
      }
    },
  };
}

export interface RelaySession {
  ws: WebSocket;
  recorder: MediaRecorder;
  stop: () => void;
}

/**
 * Streams encoded media chunks over WebSocket to the companion RTMP relay bridge
 * (`relay/rtmp-bridge.mjs`), enabling simultaneous YouTube + Twitch + Custom RTMP output.
 */
export function startRelayMultistream(
  relayUrl: string,
  targets: StreamDestination[],
  stream: MediaStream,
  settings: OutputSettings,
  onStatus: (state: 'connected' | 'error' | 'closed', detail?: string) => void
): Promise<RelaySession> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(relayUrl);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Invalid relay URL'));
      return;
    }

    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        ws.close();
        reject(new Error('Relay connection timed out'));
      }
    }, 5000);

    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      clearTimeout(timeout);
      const payload = {
        type: 'start',
        videoBitrateKbps: settings.videoBitrateMbps * 1000,
        audioBitrateKbps: settings.audioBitrateKbps,
        targets: targets.map((t) => ({
          name: t.name,
          url: t.url,
          key: t.streamKey,
        })),
      };
      ws.send(JSON.stringify(payload));

      const mimeType = pickRecordingMimeType('h264');
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: settings.videoBitrateMbps * 1_000_000,
        audioBitsPerSecond: settings.audioBitrateKbps * 1000,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
          void ev.data.arrayBuffer().then((buf) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(buf);
            }
          });
        }
      };
      recorder.start(500);

      settled = true;
      onStatus('connected');
      resolve({
        ws,
        recorder,
        stop: () => {
          try {
            if (recorder.state !== 'inactive') recorder.stop();
          } catch {
            // ignore
          }
          try {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'stop' }));
            }
            ws.close();
          } catch {
            // ignore
          }
        },
      });
    };

    ws.onerror = () => {
      clearTimeout(timeout);
      onStatus('error', 'Could not reach relay WebSocket server');
      if (!settled) {
        settled = true;
        reject(new Error('Could not reach relay WebSocket server'));
      }
    };

    ws.onclose = () => {
      onStatus('closed');
    };
  });
}

export function formatTimecode(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
