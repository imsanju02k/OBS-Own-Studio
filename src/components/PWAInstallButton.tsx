import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  fetchLatestReleaseAssets,
  formatFileSize,
  getRecommendedInstallerType,
  GITHUB_ACTIONS_URL,
  GITHUB_RELEASES_URL,
  pickBestMacAsset,
  type ReleaseFetchResult,
} from '../lib/deviceDetect';

function DeviceIcon({ formFactor }: { formFactor: 'phone' | 'tablet' | 'desktop' }) {
  if (formFactor === 'phone') return <Smartphone className="w-4 h-4 text-[#60A5FA]" />;
  if (formFactor === 'tablet') return <Tablet className="w-4 h-4 text-[#60A5FA]" />;
  return <Laptop className="w-4 h-4 text-[#60A5FA]" />;
}

export function PWAInstallButton() {
  const { isInstallable, isInstalled, deviceInfo, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<ReleaseFetchResult | null>(null);
  const [loadingRelease, setLoadingRelease] = useState(false);

  // Fetch exact GitHub Release installer sizes when the dialog opens
  useEffect(() => {
    if (!showGuide || releaseInfo !== null) return;
    let cancelled = false;
    setLoadingRelease(true);
    void fetchLatestReleaseAssets().then((res) => {
      if (cancelled) return;
      setReleaseInfo(res);
      setLoadingRelease(false);
    });
    return () => {
      cancelled = true;
    };
  }, [showGuide, releaseInfo]);

  const recommended = getRecommendedInstallerType(deviceInfo);
  const assets = releaseInfo?.assets || [];
  const bestMacAsset = pickBestMacAsset(assets, deviceInfo.arch);
  const winMsiAsset = assets.find((a) => a.platform === 'win-msi');
  const winExeAsset = assets.find((a) => a.platform === 'win-exe');

  const recommendedDownloadUrl =
    recommended.id === 'mac-dmg'
      ? bestMacAsset?.downloadUrl
      : recommended.id === 'win-msi'
        ? winMsiAsset?.downloadUrl || winExeAsset?.downloadUrl
        : undefined;

  const recommendedSizeLabel =
    recommended.id === 'mac-dmg' && bestMacAsset
      ? `${formatFileSize(bestMacAsset.sizeBytes)} · ${bestMacAsset.name}`
      : recommended.id === 'win-msi' && (winMsiAsset || winExeAsset)
        ? `${formatFileSize((winMsiAsset || winExeAsset)!.sizeBytes)} · ${(winMsiAsset || winExeAsset)!.name}`
        : `${recommended.approxSize} ${recommended.id === 'mac-dmg' || recommended.id === 'win-msi' ? 'est.' : 'web app'}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title={`Download or install AirStage Studio for ${deviceInfo.osLabel}`}
        className="flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#171B24] hover:bg-[#202634] border border-[#2A3040] rounded-md transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
        <span className="hidden sm:inline">
          {isInstalled ? 'Install' : `Install · ${deviceInfo.shortOsLabel}`}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#232732] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <DeviceIcon formFactor={deviceInfo.formFactor} />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-white truncate">
                    Install AirStage Studio
                  </h2>
                  <p className="text-[11px] text-[#8E96A6] font-mono tabular-nums truncate">
                    {deviceInfo.osLabel} · {deviceInfo.formFactorLabel} · {deviceInfo.viewportW}×{deviceInfo.viewportH}
                    {deviceInfo.dpr > 1 ? ` (${deviceInfo.dpr.toFixed(1).replace(/\.0$/, '')}x)` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install dialog"
                className="p-1.5 text-[#9CA3AF] hover:text-white rounded transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto studio-scroll p-5 space-y-4 text-xs text-[#CBD5E1]">
              {/* Detected Device Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#20242E]">
                <div className="text-[11px] text-[#9CA3AF]">
                  Detected system:{' '}
                  <span className="text-[#F1F2F4] font-medium">
                    {deviceInfo.osLabel}
                    {deviceInfo.isMac ? ` · ${deviceInfo.archLabel}` : ''}
                  </span>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#8E96A6]">
                  Screen {deviceInfo.screenW}×{deviceInfo.screenH} · {deviceInfo.orientation}
                </div>
              </div>

              {/* Recommended Option */}
              <div className="p-4 bg-[#151D2B] border border-[#2D4A78] rounded-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#93C5FD]">
                    {recommended.badge}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-[#BFDBFE]">
                    {loadingRelease ? 'Checking size…' : recommendedSizeLabel}
                  </span>
                </div>

                <div>
                  <div className="text-sm font-semibold text-white">
                    {recommended.title}
                  </div>
                  <p className="text-[11px] text-[#B8C6DC] mt-1 leading-relaxed">
                    {recommended.subtitle}
                  </p>
                </div>

                {isInstalled && (recommended.id === 'pwa-android' || recommended.id === 'pwa-ios' || recommended.id === 'pwa-desktop') ? (
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#4ADE80] pt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Already installed on this device
                  </div>
                ) : isInstallable && (recommended.id === 'pwa-android' || recommended.id === 'pwa-desktop') ? (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors flex items-center gap-2 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Install Now ({recommended.approxSize})
                  </button>
                ) : recommended.id === 'pwa-ios' ? (
                  <div className="p-2.5 bg-[#0E131D] border border-[#26324A] rounded text-[11px] text-[#CBD5E1] leading-relaxed">
                    1. Tap the <strong>Share</strong> icon in Safari&rsquo;s toolbar.
                    <br />
                    2. Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </div>
                ) : recommended.id === 'pwa-android' ? (
                  <div className="p-2.5 bg-[#0E131D] border border-[#26324A] rounded text-[11px] text-[#CBD5E1] leading-relaxed">
                    Open in <strong>Chrome</strong> &rarr; tap the <strong>&#8942;</strong> menu &rarr; select{' '}
                    <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {recommendedDownloadUrl ? (
                      <a
                        href={recommendedDownloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download for {deviceInfo.shortOsLabel}
                      </a>
                    ) : (
                      <a
                        href={releaseInfo?.tag ? releaseInfo.releaseUrl : GITHUB_ACTIONS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        {releaseInfo?.tag ? 'Open GitHub Release' : 'Build Installer on GitHub'}
                      </a>
                    )}
                    {isInstallable && (
                      <button
                        type="button"
                        onClick={() => void install()}
                        className="h-9 px-3.5 text-xs font-medium bg-[#171B24] hover:bg-[#232A38] text-[#E5E7EB] border border-[#2E384D] rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        Instant Web App ({recommended.approxSize === '~1.8 MB' ? recommended.approxSize : '~1.8 MB'})
                      </button>
                    )}
                  </div>
                )}

                {releaseInfo?.tag && (
                  <div className="text-[10px] font-mono tabular-nums text-[#8FA8CF]">
                    Latest release: {releaseInfo.tag}
                  </div>
                )}
              </div>

              {/* All Platforms List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[#E5E7EB]">
                    All Platforms &amp; Sizes
                  </h3>
                  <a
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-[#93C5FD] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    GitHub Releases
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="divide-y divide-[#20242E] border border-[#232732] rounded-md bg-[#0E1015] overflow-hidden">
                  {/* Android / Tablet */}
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F2F4]">
                        Android Phone &amp; Tablet
                        {deviceInfo.isAndroid && (
                          <span className="ml-2 text-[10px] text-[#4ADE80] font-normal">
                            · Your device
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8E96A6]">
                        Responsive PWA · Auto portrait &amp; landscape · Chrome / Edge
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                        ~1.8 MB
                      </span>
                      {isInstallable && deviceInfo.isAndroid && (
                        <button
                          type="button"
                          onClick={() => void install()}
                          className="h-7 px-2.5 text-[11px] font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded whitespace-nowrap"
                        >
                          Install
                        </button>
                      )}
                    </div>
                  </div>

                  {/* iPad / iPhone */}
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F2F4]">
                        iPad &amp; iPhone (iOS / iPadOS)
                        {deviceInfo.isIOS && (
                          <span className="ml-2 text-[10px] text-[#4ADE80] font-normal">
                            · Your device
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8E96A6]">
                        Safari Share &rarr; Add to Home Screen
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF] shrink-0">
                      ~1.8 MB
                    </span>
                  </div>

                  {/* macOS */}
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F2F4]">
                        macOS (.dmg · Apple Silicon &amp; Intel)
                        {deviceInfo.isMac && (
                          <span className="ml-2 text-[10px] text-[#4ADE80] font-normal">
                            · Your device
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8E96A6]">
                        {bestMacAsset ? bestMacAsset.name : 'Native desktop app · GitHub Actions build'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                        {bestMacAsset ? formatFileSize(bestMacAsset.sizeBytes) : '~110–165 MB'}
                      </span>
                      {bestMacAsset && (
                        <a
                          href={bestMacAsset.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-7 px-2.5 text-[11px] font-medium bg-[#1D2433] hover:bg-[#273145] text-[#93C5FD] border border-[#2C374F] rounded inline-flex items-center whitespace-nowrap"
                        >
                          Get
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Windows */}
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="font-medium text-[#F1F2F4]">
                        Windows (.msi / .exe · 64-bit)
                        {deviceInfo.isWindows && (
                          <span className="ml-2 text-[10px] text-[#4ADE80] font-normal">
                            · Your device
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8E96A6]">
                        {winMsiAsset
                          ? winMsiAsset.name
                          : winExeAsset
                            ? winExeAsset.name
                            : 'Native desktop app · GitHub Actions build'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-mono tabular-nums text-[#9CA3AF]">
                        {winMsiAsset
                          ? formatFileSize(winMsiAsset.sizeBytes)
                          : winExeAsset
                            ? formatFileSize(winExeAsset.sizeBytes)
                            : '~95 MB'}
                      </span>
                      {(winMsiAsset || winExeAsset) && (
                        <a
                          href={(winMsiAsset || winExeAsset)!.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-7 px-2.5 text-[11px] font-medium bg-[#1D2433] hover:bg-[#273145] text-[#93C5FD] border border-[#2C374F] rounded inline-flex items-center whitespace-nowrap"
                        >
                          Get
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {!releaseInfo?.tag && !loadingRelease && (
                <p className="text-[11px] text-[#7D8596] leading-relaxed">
                  Exact file sizes appear automatically once a version tag (e.g.{' '}
                  <span className="font-mono text-[#CBD5E1]">v1.0.0</span>) is built by the{' '}
                  <a
                    href={GITHUB_ACTIONS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#93C5FD] hover:underline"
                  >
                    Build Desktop Installers
                  </a>{' '}
                  workflow on GitHub.
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-[#232732] bg-[#0F1116] shrink-0">
              <span className="text-[11px] text-[#7D8596] truncate">
                Auto-responsive for Phone, Tablet &amp; Mac
              </span>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-8 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors whitespace-nowrap shrink-0"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
