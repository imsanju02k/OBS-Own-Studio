import { useState } from 'react';
import {
  Camera,
  Download,
  ExternalLink,
  PictureInPicture2,
  Upload,
  X,
} from 'lucide-react';

interface VirtualCameraModalProps {
  open: boolean;
  onClose: () => void;
  onOpenCleanOutput: () => void;
  onTogglePip: () => void;
  pipActive: boolean;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  outputLabel: string;
}

export function VirtualCameraModal({
  open,
  onClose,
  onOpenCleanOutput,
  onTogglePip,
  pipActive,
  onExportJson,
  onImportJson,
  outputLabel,
}: VirtualCameraModalProps) {
  const [osTab, setOsTab] = useState<'windows' | 'mac'>('windows');

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232732]">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#93C5FD]" />
            <h2 className="text-sm font-semibold text-white">
              Virtual Camera Output (Windows &amp; Mac)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close virtual camera dialog"
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#222733]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenCleanOutput}
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] rounded-md text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              Enter Clean Feed (Fullscreen)
            </button>
            <button
              type="button"
              onClick={onTogglePip}
              className="flex items-center justify-center gap-2 py-2.5 px-4 bg-[#1D2433] hover:bg-[#273145] border border-[#2E3A54] rounded-md text-xs font-semibold text-[#E5E7EB] transition-colors whitespace-nowrap"
            >
              <PictureInPicture2 className="w-4 h-4" />
              {pipActive ? 'Exit Picture-in-Picture' : 'Floating Output (PiP)'}
            </button>
          </div>

          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Active output canvas: <span className="font-mono text-[#E5E7EB]">{outputLabel}</span>.
            The Clean Feed Window displays your exact composited Program stream with zero buttons or borders, ready to route into Zoom, Google Meet, Microsoft Teams, or Discord.
          </p>

          <div className="border border-[#232732] rounded-md overflow-hidden">
            <div className="flex border-b border-[#232732] bg-[#0F1116]">
              <button
                type="button"
                onClick={() => setOsTab('windows')}
                className={`flex-1 py-2 text-xs font-medium transition-colors ${
                  osTab === 'windows'
                    ? 'bg-[#1A1F2A] text-white'
                    : 'text-[#8E96A6] hover:text-white'
                }`}
              >
                Windows 10 / 11
              </button>
              <button
                type="button"
                onClick={() => setOsTab('mac')}
                className={`flex-1 py-2 text-xs font-medium transition-colors ${
                  osTab === 'mac'
                    ? 'bg-[#1A1F2A] text-white'
                    : 'text-[#8E96A6] hover:text-white'
                }`}
              >
                macOS (Ventura / Sonoma / Sequoia)
              </button>
            </div>

            <div className="p-4 bg-[#161922] text-xs text-[#CBD5E1] space-y-2 leading-relaxed">
              {osTab === 'windows' ? (
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    Click <strong className="text-white">Open Clean Feed Window</strong> above.
                  </li>
                  <li>
                    In OBS Studio (or vMix / ManyCam), add a <strong className="text-white">Window Capture</strong> source targeting <span className="font-mono text-[#93C5FD]">AirStage Clean Output</span>.
                  </li>
                  <li>
                    Click <strong className="text-white">Start Virtual Camera</strong> inside OBS — it registers the DirectShow camera across Zoom, Teams, Meet, and Discord.
                  </li>
                  <li>
                    Alternatively, screen-share the Clean Feed window directly in Google Meet or Discord with zero extra drivers.
                  </li>
                </ol>
              ) : (
                <ol className="list-decimal list-inside space-y-1.5">
                  <li>
                    Click <strong className="text-white">Open Clean Feed Window</strong> above.
                  </li>
                  <li>
                    In OBS Studio for Mac, add a <strong className="text-white">macOS Screen Capture</strong> source pointing to the AirStage Clean Output window.
                  </li>
                  <li>
                    Click <strong className="text-white">Start Virtual Camera</strong> (uses Apple CoreMediaIO Camera Extension) so FaceTime, Zoom, Meet, and Slack see it as a camera.
                  </li>
                  <li>
                    For instant zero-setup calls, share the Floating Output (PiP) or Clean Feed window directly.
                  </li>
                </ol>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[#232732] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#8E96A6]">
              Backup or move scenes between Windows &amp; Mac
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1C212C] hover:bg-[#262D3B] border border-[#2C3344] rounded text-[#E5E7EB]"
              >
                <Download className="w-3.5 h-3.5" />
                Export Scenes
              </button>
              <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1C212C] hover:bg-[#262D3B] border border-[#2C3344] rounded text-[#E5E7EB] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Import Scenes
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportJson(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
