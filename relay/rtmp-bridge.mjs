// AirStage Studio — Serverless / Self-Hosted Multi-RTMP Relay Bridge
// Bridges browser WebSocket (WebM/Opus/VP8/H264) directly to YouTube, Twitch, and any RTMP URL via FFmpeg.
// Usage:
//   1. Install Node.js 18+ and ffmpeg on your machine or serverless container (Fly.io / Railway / Render / VPS)
//   2. npm install ws
//   3. node relay/rtmp-bridge.mjs
//
// In AirStage Studio -> Stream Output -> Relay URL, enter: ws://localhost:8080 (or wss://your-domain)

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 8080);

const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ service: 'airstage-rtmp-relay', status: 'ready' }));
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  let ffmpeg = null;

  ws.on('message', (data, isBinary) => {
    if (!isBinary) {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'start' && Array.isArray(msg.targets) && msg.targets.length > 0) {
          const validTargets = msg.targets
            .filter((t) => typeof t.url === 'string' && /^rtmps?:\/\//.test(t.url))
            .map((t) => `${t.url.replace(/\/$/, '')}/${t.key || ''}`.replace(/\/$/, ''));

          if (validTargets.length === 0) {
            ws.send(JSON.stringify({ type: 'error', message: 'No valid RTMP targets provided.' }));
            return;
          }

          const teeOutputs = validTargets
            .map((dest) => `[f=flv:onfail=ignore]${dest}`)
            .join('|');

          const args = [
            '-i', 'pipe:0',
            '-c:v', 'libx264',
            '-preset', 'veryfast',
            '-tune', 'zerolatency',
            '-pix_fmt', 'yuv420p',
            '-g', '60',
            '-b:v', `${msg.videoBitrateKbps || 6000}k`,
            '-c:a', 'aac',
            '-b:a', `${msg.audioBitrateKbps || 160}k`,
            '-ar', '48000',
            '-map', '0:v:0',
            '-map', '0:a:0?',
            '-f', 'tee',
            teeOutputs,
          ];

          ffmpeg = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
          ffmpeg.stderr.on('data', (chunk) => {
            const line = chunk.toString().trim();
            if (line) {
              ws.send(JSON.stringify({ type: 'log', message: line.slice(0, 180) }));
            }
          });
          ffmpeg.on('close', (code) => {
            ws.send(JSON.stringify({ type: 'closed', code }));
            ffmpeg = null;
          });
          ws.send(JSON.stringify({ type: 'started', targetCount: validTargets.length }));
        } else if (msg.type === 'stop' && ffmpeg) {
          ffmpeg.stdin.end();
          ffmpeg.kill('SIGINT');
          ffmpeg = null;
        }
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', message: String(err) }));
      }
      return;
    }

    if (ffmpeg && ffmpeg.stdin.writable) {
      ffmpeg.stdin.write(data);
    }
  });

  ws.on('close', () => {
    if (ffmpeg) {
      ffmpeg.stdin.end();
      ffmpeg.kill('SIGINT');
      ffmpeg = null;
    }
  });
});

server.listen(PORT, () => {
  console.log(`AirStage RTMP relay listening on port ${PORT}`);
});
