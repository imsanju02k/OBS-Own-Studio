# AirStage Studio

Browser-based live streaming and screen recording studio built with React, TypeScript, Tailwind CSS, HTML5 Canvas compositing, Web Audio mixing, MediaRecorder hardware encoding, and WebRTC/WHIP output.

## Key Capabilities

- **Scene Management**: Create, duplicate, rename, delete, and reorder scenes with Studio Mode (Preview / Program) and one-click transitions.
- **Sources & Overlays**: Screen/display capture (`getDisplayMedia`), webcam capture (`getUserMedia`), local video/image media, browser/HTML overlays (URL frame preview, lower-third banners, news ticker, live countdown), text titles, and color/gradient backdrops.
- **Custom Transitions**: Cut, Cross Fade, Dip to Black, Slide Left/Right/Up, Wipe Left/Right, Radial Iris, and Stinger Sweep with adjustable duration and easing.
- **Audio Mixer**: Multi-channel Web Audio API mixer with live stereo peak meters, microphone device selection, noise suppression/echo cancellation/auto-gain toggles, 80 Hz high-pass filter, master compressor/limiter, system audio routing, and audio monitor output selection.
- **4K / HD Screen Recording**: Record in **16:9** or **9:16** at 720p, 1080p, 1440p, or 4K (30/60 FPS) with configurable bitrate, pause/resume, and an in-session Recordings Library.
- **Simultaneous Multistreaming**: Configure YouTube Live, Twitch, and custom RTMP/RTMPS/WHIP serverless URLs. Includes direct browser **WHIP** streaming plus a companion Node.js + FFmpeg relay (`relay/rtmp-bridge.mjs`) for pushing to multiple RTMP platforms simultaneously.
- **Virtual Camera (Windows & Mac)**: Clean chromeless output pop-out window, floating Picture-in-Picture feed, and setup guides for Windows and macOS virtual camera routing (Zoom, Meet, Teams, Discord).

## Local Development

```bash
npm install
npm run dev
```

## Production Build & GitHub Pages

```bash
npm run build
```

This repository includes `.github/workflows/deploy.yml`. After pushing to `main` and enabling **Settings → Pages → Source: GitHub Actions**, your live studio deploys automatically to:

```text
https://imsanju02k.github.io/<repo-name>/
```

## Multi-RTMP Relay (Optional)

Browsers cannot open raw TCP RTMP sockets directly. To push simultaneously to YouTube + Twitch + custom RTMP endpoints, run the included relay script on your computer or any Node.js host with FFmpeg installed:

```bash
npm install ws
node relay/rtmp-bridge.mjs
```

Then enter `ws://localhost:8080` (or your deployed `wss://` URL) inside **Stream Output → Relay Server**.
