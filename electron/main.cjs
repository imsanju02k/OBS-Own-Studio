const {
  app,
  BrowserWindow,
  desktopCapturer,
  session,
  shell,
  systemPreferences,
} = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

let mainWindow = null;
let staticServer = null;

// Allow Web Audio monitoring & camera video sinks to play without blocking
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Improve webcam & multi-microphone enumeration compatibility on Windows & macOS
app.commandLine.appendSwitch('enable-media-stream');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

/**
 * Serves the built dist/ folder from http://127.0.0.1 so Chromium grants a real
 * secure context (required for getUserMedia, enumerateDevices, getDisplayMedia,
 * AudioWorklet, SpeechRecognition, and MediaPipe on Windows & macOS).
 */
function startLocalServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const safeRel = path
        .normalize(decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath))
        .replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(distDir, safeRel);

      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', (err) => {
      // Fallback to any free ephemeral loopback port if preferred port is busy
      if (err && err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          resolve({ server, url: `http://127.0.0.1:${addr.port}` });
        });
      } else {
        reject(err);
      }
    });

    // Prefer stable port so localStorage scenes, voice presets & captions persist across launches
    server.listen(47821, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const ALLOWED_PERMISSIONS = new Set([
  'media',
  'mediaKeySystem',
  'audioCapture',
  'videoCapture',
  'display-capture',
  'speaker-selection',
  'notifications',
  'clipboard-read',
  'clipboard-sanitized-write',
  'fullscreen',
  'window-management',
  'local-fonts',
]);

async function requestMacOsMediaAccess() {
  if (process.platform !== 'darwin') return { camera: 'granted', microphone: 'granted' };
  const result = { camera: 'unknown', microphone: 'unknown' };
  try {
    const camStatus = systemPreferences.getMediaAccessStatus('camera');
    if (camStatus === 'granted') {
      result.camera = 'granted';
    } else if (camStatus !== 'denied' && camStatus !== 'restricted') {
      result.camera = (await systemPreferences.askForMediaAccess('camera'))
        ? 'granted'
        : 'denied';
    } else {
      result.camera = camStatus;
    }
  } catch {
    result.camera = 'error';
  }

  try {
    const micStatus = systemPreferences.getMediaAccessStatus('microphone');
    if (micStatus === 'granted') {
      result.microphone = 'granted';
    } else if (micStatus !== 'denied' && micStatus !== 'restricted') {
      result.microphone = (await systemPreferences.askForMediaAccess('microphone'))
        ? 'granted'
        : 'denied';
    } else {
      result.microphone = micStatus;
    }
  } catch {
    result.microphone = 'error';
  }

  return result;
}

function configureSessionPermissions() {
  const ses = session.defaultSession;

  // Synchronous permission checks (required by Chromium for enumerateDevices / getUserMedia)
  ses.setPermissionCheckHandler((_webContents, permission) => {
    return ALLOWED_PERMISSIONS.has(permission);
  });

  // Asynchronous permission requests (cameras, multiple mics, screen capture, audio)
  ses.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(ALLOWED_PERMISSIONS.has(permission));
  });

  // Allow USB / audio / video hardware device access
  if (typeof ses.setDevicePermissionHandler === 'function') {
    ses.setDevicePermissionHandler(() => true);
  }

  // Support getDisplayMedia() cleanly on both Windows and macOS
  ses.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 0, height: 0 },
      });
      if (sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });
}

async function createWindow() {
  configureSessionPermissions();

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#0B0C0F',
    title: 'AirStage Studio',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      webgl: true,
    },
  });

  // Open external links (GitHub releases, overlay links) in user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://127.0.0.1')) return { action: 'allow' };
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const distDir = path.join(__dirname, '..', 'dist');
    const started = await startLocalServer(distDir);
    staticServer = started.server;
    await mainWindow.loadURL(started.url);
  }

  // Prompt macOS TCC dialogs right after window loads so user sees the OS popup clearly
  void requestMacOsMediaAccess();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('before-quit', () => {
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // ignore
    }
    staticServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
