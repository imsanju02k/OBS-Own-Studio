export type DetectedOs =
  | 'macos'
  | 'windows'
  | 'android'
  | 'ios'
  | 'chromeos'
  | 'linux'
  | 'unknown';

export type DeviceFormFactor = 'phone' | 'tablet' | 'desktop';

export interface DeviceInfo {
  os: DetectedOs;
  osLabel: string;
  shortOsLabel: string;
  arch: 'arm64' | 'x64' | 'unknown';
  archLabel: string;
  formFactor: DeviceFormFactor;
  formFactorLabel: string;
  isTouch: boolean;
  isIOS: boolean;
  isIPad: boolean;
  isAndroid: boolean;
  isMac: boolean;
  isWindows: boolean;
  viewportW: number;
  viewportH: number;
  screenW: number;
  screenH: number;
  dpr: number;
  orientation: 'landscape' | 'portrait';
}

export interface ReleaseAssetInfo {
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  platform: 'mac-dmg-arm64' | 'mac-dmg-x64' | 'mac-dmg-universal' | 'win-msi' | 'win-exe' | 'mac-zip';
}

export interface ReleaseFetchResult {
  tag: string | null;
  releaseUrl: string;
  actionsUrl: string;
  assets: ReleaseAssetInfo[];
  fetched: boolean;
}

export const GITHUB_REPO_URL = 'https://github.com/imsanju02k/OBS-Own-Studio';
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const GITHUB_ACTIONS_URL = `${GITHUB_REPO_URL}/actions/workflows/desktop-release.yml`;
const GITHUB_LATEST_API =
  'https://api.github.com/repos/imsanju02k/OBS-Own-Studio/releases/latest';

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function detectMacArchFallback(): 'arm64' | 'x64' | 'unknown' {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl') ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) return 'unknown';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return 'unknown';
    const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    if (/apple m\d|apple gpu/i.test(renderer)) return 'arm64';
    if (/intel|amd|radeon/i.test(renderer)) return 'x64';
  } catch {
    // ignore
  }
  return 'unknown';
}

export function getDeviceInfo(archHint?: 'arm64' | 'x64' | 'unknown'): DeviceInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const uaLower = ua.toLowerCase();
  const platform =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { userAgentData?: { platform?: string } })
          .userAgentData?.platform ||
        navigator.platform ||
        ''
      : '';
  const maxTouchPoints =
    typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 720;
  const screenW = typeof window !== 'undefined' ? window.screen?.width || viewportW : 1280;
  const screenH = typeof window !== 'undefined' ? window.screen?.height || viewportH : 720;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const minDim = Math.min(screenW, screenH);
  const orientation: 'landscape' | 'portrait' =
    viewportW >= viewportH ? 'landscape' : 'portrait';

  const isIPadUA = /ipad/i.test(ua);
  const isIPadOS13Plus =
    /macintosh|macintel/i.test(ua + ' ' + platform) && maxTouchPoints > 1;
  const isIPad = isIPadUA || isIPadOS13Plus;
  const isIPhone = /iphone|ipod/i.test(ua);
  const isIOS = isIPad || isIPhone;
  const isAndroid = /android/i.test(ua);
  const isChromeOS = /cros/i.test(ua);
  const isWindows = /win/i.test(platform) || /windows/i.test(uaLower);
  const isMac = !isIPad && (/mac/i.test(platform) || /macintosh|mac os x/i.test(uaLower));
  const isLinux = !isAndroid && !isChromeOS && /linux|x11/i.test(uaLower);

  let os: DetectedOs = 'unknown';
  let osLabel = 'Browser';
  let shortOsLabel = 'App';

  if (isIOS) {
    os = 'ios';
    osLabel = isIPad ? 'iPadOS' : 'iOS (iPhone)';
    shortOsLabel = isIPad ? 'iPad' : 'iOS';
  } else if (isAndroid) {
    os = 'android';
    const isAndroidTab =
      !/mobile/i.test(ua) || minDim >= 600;
    osLabel = isAndroidTab ? 'Android Tablet' : 'Android';
    shortOsLabel = isAndroidTab ? 'Tablet' : 'Android';
  } else if (isMac) {
    os = 'macos';
    osLabel = 'macOS';
    shortOsLabel = 'Mac';
  } else if (isWindows) {
    os = 'windows';
    osLabel = 'Windows';
    shortOsLabel = 'Windows';
  } else if (isChromeOS) {
    os = 'chromeos';
    osLabel = 'ChromeOS';
    shortOsLabel = 'ChromeOS';
  } else if (isLinux) {
    os = 'linux';
    osLabel = 'Linux';
    shortOsLabel = 'Linux';
  }

  let formFactor: DeviceFormFactor = 'desktop';
  if (isIPhone || (isAndroid && /mobile/i.test(ua) && minDim < 600)) {
    formFactor = 'phone';
  } else if (isIPad || (isAndroid && (!/mobile/i.test(ua) || minDim >= 600))) {
    formFactor = 'tablet';
  } else if (Math.min(viewportW, viewportH) < 540 && maxTouchPoints > 0) {
    formFactor = 'phone';
  } else if (viewportW <= 1024 && maxTouchPoints > 0) {
    formFactor = 'tablet';
  }

  const formFactorLabel =
    formFactor === 'phone'
      ? 'Phone'
      : formFactor === 'tablet'
        ? 'Tablet'
        : 'Desktop';

  let arch: 'arm64' | 'x64' | 'unknown' = archHint || 'unknown';
  if (arch === 'unknown') {
    if (isMac) {
      arch = detectMacArchFallback();
    } else if (/arm64|aarch64/i.test(ua)) {
      arch = 'arm64';
    } else if (/x86_64|win64|wow64|x64|amd64/i.test(ua)) {
      arch = 'x64';
    }
  }

  const archLabel =
    isMac && arch === 'arm64'
      ? 'Apple Silicon (M1–M4)'
      : isMac && arch === 'x64'
        ? 'Intel Mac (x64)'
        : arch === 'arm64'
          ? 'ARM64'
          : arch === 'x64'
            ? '64-bit (x64)'
            : 'Universal';

  return {
    os,
    osLabel,
    shortOsLabel,
    arch,
    archLabel,
    formFactor,
    formFactorLabel,
    isTouch: maxTouchPoints > 0 || formFactor !== 'desktop',
    isIOS,
    isIPad,
    isAndroid,
    isMac,
    isWindows,
    viewportW,
    viewportH,
    screenW,
    screenH,
    dpr,
    orientation,
  };
}

export async function detectArchitectureHint(): Promise<'arm64' | 'x64' | 'unknown'> {
  try {
    const uad = (
      navigator as unknown as {
        userAgentData?: {
          getHighEntropyValues?: (
            hints: string[]
          ) => Promise<{ architecture?: string; bitness?: string }>;
        };
      }
    ).userAgentData;
    if (uad?.getHighEntropyValues) {
      const vals = await uad.getHighEntropyValues(['architecture', 'bitness']);
      const a = (vals.architecture || '').toLowerCase();
      if (a.includes('arm')) return 'arm64';
      if (a.includes('x86') || a.includes('amd')) return 'x64';
    }
  } catch {
    // ignore
  }
  return 'unknown';
}

export function getRecommendedInstallerType(info: DeviceInfo): {
  id: 'pwa-android' | 'pwa-ios' | 'mac-dmg' | 'win-msi' | 'pwa-desktop';
  title: string;
  subtitle: string;
  approxSize: string;
  badge: string;
} {
  if (info.isAndroid) {
    return {
      id: 'pwa-android',
      title: info.formFactor === 'tablet' ? 'Android Tablet App (Instant PWA)' : 'Android App (Instant PWA)',
      subtitle: 'Auto-fits portrait & landscape screens, works offline, zero APK warnings.',
      approxSize: '~1.8 MB',
      badge: 'Recommended for ' + info.osLabel,
    };
  }
  if (info.isIOS) {
    return {
      id: 'pwa-ios',
      title: info.isIPad ? 'iPad Full-Screen App (Add to Home Screen)' : 'iPhone App (Add to Home Screen)',
      subtitle: 'Runs full-screen without Safari bars with touch-friendly studio controls.',
      approxSize: '~1.8 MB',
      badge: 'Recommended for ' + info.osLabel,
    };
  }
  if (info.isMac) {
    return {
      id: 'mac-dmg',
      title:
        info.arch === 'arm64'
          ? 'macOS Installer (.dmg · Apple Silicon)'
          : info.arch === 'x64'
            ? 'macOS Installer (.dmg · Intel)'
            : 'macOS Universal Installer (.dmg)',
      subtitle: 'Native Mac app window with camera & microphone permissions built in.',
      approxSize: info.arch === 'unknown' ? '~165 MB' : '~110 MB',
      badge: `Recommended for macOS · ${info.archLabel}`,
    };
  }
  if (info.isWindows) {
    return {
      id: 'win-msi',
      title: 'Windows Installer (.msi / .exe · 64-bit)',
      subtitle: 'Native Windows desktop shortcut with full screen, cam & multi-mic capture.',
      approxSize: '~95 MB',
      badge: 'Recommended for Windows',
    };
  }
  return {
    id: 'pwa-desktop',
    title: `Instant Web App (${info.osLabel})`,
    subtitle: 'Lightweight offline desktop app window that adapts automatically to your display.',
    approxSize: '~1.8 MB',
    badge: 'Recommended for ' + info.osLabel,
  };
}

function classifyAsset(name: string): ReleaseAssetInfo['platform'] | null {
  const n = name.toLowerCase();
  if (n.endsWith('.msi')) return 'win-msi';
  if (n.endsWith('.exe')) return 'win-exe';
  if (n.endsWith('.dmg')) {
    if (n.includes('universal')) return 'mac-dmg-universal';
    if (n.includes('arm64')) return 'mac-dmg-arm64';
    return 'mac-dmg-x64';
  }
  if (n.endsWith('.zip') && (n.includes('mac') || n.includes('arm64') || n.includes('darwin'))) {
    return 'mac-zip';
  }
  return null;
}

export async function fetchLatestReleaseAssets(): Promise<ReleaseFetchResult> {
  const fallback: ReleaseFetchResult = {
    tag: null,
    releaseUrl: GITHUB_RELEASES_URL,
    actionsUrl: GITHUB_ACTIONS_URL,
    assets: [],
    fetched: false,
  };
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(GITHUB_LATEST_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) return { ...fallback, fetched: true };
    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: Array<{ name: string; size: number; browser_download_url: string }>;
    };
    const assets: ReleaseAssetInfo[] = [];
    for (const a of data.assets || []) {
      const platform = classifyAsset(a.name);
      if (platform) {
        assets.push({
          name: a.name,
          sizeBytes: a.size,
          downloadUrl: a.browser_download_url,
          platform,
        });
      }
    }
    return {
      tag: data.tag_name || null,
      releaseUrl: data.html_url || GITHUB_RELEASES_URL,
      actionsUrl: GITHUB_ACTIONS_URL,
      assets,
      fetched: true,
    };
  } catch {
    return fallback;
  }
}

export function pickBestMacAsset(
  assets: ReleaseAssetInfo[],
  arch: 'arm64' | 'x64' | 'unknown'
): ReleaseAssetInfo | undefined {
  if (arch === 'arm64') {
    return (
      assets.find((a) => a.platform === 'mac-dmg-arm64') ||
      assets.find((a) => a.platform === 'mac-dmg-universal') ||
      assets.find((a) => a.platform === 'mac-dmg-x64')
    );
  }
  if (arch === 'x64') {
    return (
      assets.find((a) => a.platform === 'mac-dmg-x64') ||
      assets.find((a) => a.platform === 'mac-dmg-universal') ||
      assets.find((a) => a.platform === 'mac-dmg-arm64')
    );
  }
  return (
    assets.find((a) => a.platform === 'mac-dmg-universal') ||
    assets.find((a) => a.platform === 'mac-dmg-arm64') ||
    assets.find((a) => a.platform === 'mac-dmg-x64')
  );
}
