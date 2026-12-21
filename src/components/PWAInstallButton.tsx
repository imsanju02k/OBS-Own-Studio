import { useState } from 'react';
import { Download, Monitor, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        title="Install AirStage Studio as a Windows or Mac desktop app"
        className="flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#171B24] hover:bg-[#202634] border border-[#2A3040] rounded-md transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5 text-[#60A5FA]" />
        <span className="hidden md:inline">Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232732]">
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4 text-[#60A5FA]" />
                <h2 className="text-sm font-semibold text-white">
                  Download Desktop App (Windows &amp; Mac)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="p-1 text-[#9CA3AF] hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs text-[#CBD5E1]">
              {isIOS ? (
                <div className="p-3 bg-[#171B24] border border-[#232732] rounded-md space-y-1">
                  <div className="font-semibold text-white">iPhone / iPad</div>
                  <p className="text-[#9CA3AF] leading-relaxed">
                    Tap the <strong>Share</strong> button in Safari, then choose{' '}
                    <strong>Add to Home Screen</strong> to launch AirStage Studio full-screen.
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-[#171B24] border border-[#232732] rounded-md space-y-1.5">
                  <div className="font-semibold text-white">
                    Instant Desktop App (Zero Warning)
                  </div>
                  <p className="text-[#9CA3AF] leading-relaxed">
                    Open your live GitHub Pages URL in <strong>Chrome</strong> or{' '}
                    <strong>Edge</strong>, then click the <strong>Install icon</strong> in the address bar (or menu &rarr;{' '}
                    <em>Apps &rarr; Install AirStage Studio</em>). It runs in its own Windows / Mac window with offline support.
                  </p>
                </div>
              )}

              <div className="p-3 bg-[#171B24] border border-[#232732] rounded-md space-y-1.5">
                <div className="font-semibold text-white">
                  Native Windows (.msi / .exe) &amp; macOS (.dmg)
                </div>
                <p className="text-[#9CA3AF] leading-relaxed">
                  After pushing to GitHub, open your repo&rsquo;s <strong>Actions</strong> tab and run{' '}
                  <span className="font-mono text-[#E2E8F0]">Build Desktop Installers</span> to download compiled{' '}
                  <span className="font-mono text-[#93C5FD]">.msi</span>,{' '}
                  <span className="font-mono text-[#93C5FD]">.exe</span>, and{' '}
                  <span className="font-mono text-[#93C5FD]">.dmg</span> packages (or push a tag like{' '}
                  <span className="font-mono text-[#E2E8F0]">v1.0.0</span> to publish them to GitHub Releases).
                </p>
              </div>
            </div>
            <div className="flex justify-end px-5 py-3 border-t border-[#232732] bg-[#0F1116]">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="h-8 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
