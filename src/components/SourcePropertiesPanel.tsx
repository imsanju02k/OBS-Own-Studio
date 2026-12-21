import { RotateCcw, ExternalLink } from 'lucide-react';
import type { StudioSource } from '../types/studio';

interface SourcePropertiesPanelProps {
  source: StudioSource | null;
  onUpdate: (id: string, patch: Partial<StudioSource>) => void;
  videoDevices: MediaDeviceInfo[];
  onSwitchWebcamDevice: (sourceId: string, deviceId: string) => void;
  onRecaptureScreen: (sourceId: string) => void;
}

export function SourcePropertiesPanel({
  source,
  onUpdate,
  videoDevices,
  onSwitchWebcamDevice,
  onRecaptureScreen,
}: SourcePropertiesPanelProps) {
  if (!source) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-4 text-center">
        <p className="text-xs font-medium text-[#9CA3AF]">No source selected</p>
        <p className="text-[11px] text-[#6B7280] mt-1 max-w-[200px]">
          Click any layer in Sources or on the canvas to adjust layout, opacity, and effects.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto studio-scroll p-3 space-y-3.5 text-xs">
      <div>
        <label className="block text-[11px] text-[#8E96A6] mb-1">Source Name</label>
        <input
          type="text"
          value={source.name}
          onChange={(e) => onUpdate(source.id, { name: e.target.value })}
          className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
        />
      </div>

      {/* Quick Layout Presets */}
      <div>
        <span className="block text-[11px] text-[#8E96A6] mb-1.5">Quick Arrange</span>
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, { x: 0, y: 0, width: 1, height: 1, borderRadius: 0 })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            Fill
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, { x: 0.15, y: 0.15, width: 0.7, height: 0.7 })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            Center
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, {
                x: 0.71,
                y: 0.63,
                width: 0.25,
                height: 0.28,
                borderRadius: 14,
                shadow: true,
              })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            PiP BR
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdate(source.id, {
                x: 0.04,
                y: 0.63,
                width: 0.25,
                height: 0.28,
                borderRadius: 14,
                shadow: true,
              })
            }
            className="py-1.5 text-[11px] font-medium bg-[#181B23] hover:bg-[#232732] border border-[#262B38] rounded text-[#D1D5DB] transition-colors whitespace-nowrap"
          >
            PiP BL
          </button>
        </div>
      </div>

      {/* Hardware Source Specific Controls */}
      {source.type === 'webcam' && (
        <div className="space-y-1.5 pt-2 border-t border-[#222631]">
          <label className="block text-[11px] text-[#8E96A6]">Camera Device</label>
          <select
            value={source.deviceId || ''}
            onChange={(e) => onSwitchWebcamDevice(source.id, e.target.value)}
            className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded text-[#E5E7EB] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="">Default Camera</option>
            {videoDevices.map((dev, idx) => (
              <option key={dev.deviceId || idx} value={dev.deviceId}>
                {dev.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      {source.type === 'screen' && (
        <div className="pt-2 border-t border-[#222631]">
          <button
            type="button"
            onClick={() => onRecaptureScreen(source.id)}
            className="w-full py-2 px-3 bg-[#1D2433] hover:bg-[#253044] border border-[#2D3952] rounded text-[#BFDBFE] font-medium transition-colors"
          >
            Select Screen / Window
          </button>
        </div>
      )}

      {/* Transform Controls */}
      <div className="space-y-2.5 pt-2 border-t border-[#222631]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[#8E96A6]">Opacity</span>
          <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
            {Math.round(source.opacity * 100)}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={source.opacity}
          onChange={(e) => onUpdate(source.id, { opacity: Number(e.target.value) })}
          className="studio-slider w-full"
        />

        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[#8E96A6]">Corner Radius</span>
          <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
            {source.borderRadius}px
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={120}
          step={1}
          value={source.borderRadius}
          onChange={(e) =>
            onUpdate(source.id, { borderRadius: Number(e.target.value) })
          }
          className="studio-slider w-full"
        />

        <div className="grid grid-cols-2 gap-2 pt-1">
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Fit Mode</span>
            <select
              value={source.fit}
              onChange={(e) =>
                onUpdate(source.id, {
                  fit: e.target.value as 'cover' | 'contain' | 'stretch',
                })
              }
              className="w-full h-7 px-2 bg-[#171A21] border border-[#282D3B] rounded text-[#E5E7EB]"
            >
              <option value="cover">Cover</option>
              <option value="contain">Contain</option>
              <option value="stretch">Stretch</option>
            </select>
          </label>
          <div className="flex flex-col justify-end gap-1.5 pb-0.5">
            <label className="flex items-center gap-1.5 text-[11px] text-[#C6CDD9] cursor-pointer">
              <input
                type="checkbox"
                checked={source.mirror}
                onChange={(e) => onUpdate(source.id, { mirror: e.target.checked })}
                className="rounded border-[#394050] bg-[#181B22]"
              />
              Mirror Flip
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-[#C6CDD9] cursor-pointer">
              <input
                type="checkbox"
                checked={source.shadow}
                onChange={(e) => onUpdate(source.id, { shadow: e.target.checked })}
                className="rounded border-[#394050] bg-[#181B22]"
              />
              Drop Shadow
            </label>
          </div>
        </div>
      </div>

      {/* Color / Gradient */}
      {source.type === 'color' && (
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222631]">
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Primary</span>
            <input
              type="color"
              value={source.color || '#11141B'}
              onChange={(e) => onUpdate(source.id, { color: e.target.value })}
              className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Gradient End</span>
            <input
              type="color"
              value={source.gradientEnd || source.color || '#1E2430'}
              onChange={(e) => onUpdate(source.id, { gradientEnd: e.target.value })}
              className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Text / Overlay Content */}
      {(source.type === 'text' || source.type === 'overlay') && (
        <div className="space-y-2.5 pt-2 border-t border-[#222631]">
          {source.overlayWidget === 'browser-url' ? (
            <div>
              <label className="block text-[11px] text-[#8E96A6] mb-1">
                Overlay URL (Alerts / Chat / Widgets)
              </label>
              <input
                type="url"
                placeholder="https://streamlabs.com/alert-box/..."
                value={source.overlayUrl || ''}
                onChange={(e) => onUpdate(source.id, { overlayUrl: e.target.value })}
                className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] font-mono text-[11px] focus:outline-none focus:border-[#3B82F6]"
              />
              {source.overlayUrl && (
                <a
                  href={source.overlayUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 mt-1.5 text-[11px] text-[#93C5FD] hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open overlay URL in tab
                </a>
              )}
            </div>
          ) : (
            <>
              <label className="block">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Primary Text
                </span>
                <input
                  type="text"
                  value={source.text || ''}
                  onChange={(e) => onUpdate(source.id, { text: e.target.value })}
                  className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
              {source.overlayWidget !== 'ticker' &&
                source.overlayWidget !== 'live-badge' &&
                source.overlayWidget !== 'countdown' && (
                  <label className="block">
                    <span className="block text-[11px] text-[#8E96A6] mb-1">
                      Subtitle
                    </span>
                    <input
                      type="text"
                      value={source.subText || ''}
                      onChange={(e) =>
                        onUpdate(source.id, { subText: e.target.value })
                      }
                      className="w-full h-8 px-2.5 bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
                    />
                  </label>
                )}
            </>
          )}

          {source.overlayWidget === 'countdown' && (
            <div className="flex items-center gap-2">
              <label className="flex-1">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Seconds
                </span>
                <input
                  type="number"
                  min={10}
                  max={7200}
                  value={source.countdownSeconds ?? 300}
                  onChange={(e) =>
                    onUpdate(source.id, {
                      countdownSeconds: Number(e.target.value) || 60,
                    })
                  }
                  className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded font-mono tabular-nums text-[#F1F2F4]"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  onUpdate(source.id, {
                    countdownTargetTs:
                      Date.now() + (source.countdownSeconds ?? 300) * 1000,
                  })
                }
                className="mt-5 h-8 px-2.5 bg-[#232732] hover:bg-[#2F3545] rounded text-[#E5E7EB] flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Start
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] text-[#8E96A6] mb-1">
                Text Color
              </span>
              <input
                type="color"
                value={source.textColor || '#F8FAFC'}
                onChange={(e) => onUpdate(source.id, { textColor: e.target.value })}
                className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
              />
            </label>
            {source.type === 'overlay' ? (
              <label className="block">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Accent
                </span>
                <input
                  type="color"
                  value={source.accentColor || '#2563EB'}
                  onChange={(e) =>
                    onUpdate(source.id, { accentColor: e.target.value })
                  }
                  className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
                />
              </label>
            ) : (
              <label className="block">
                <span className="block text-[11px] text-[#8E96A6] mb-1">
                  Font Size
                </span>
                <input
                  type="number"
                  min={18}
                  max={160}
                  value={source.fontSize ?? 56}
                  onChange={(e) =>
                    onUpdate(source.id, { fontSize: Number(e.target.value) || 48 })
                  }
                  className="w-full h-8 px-2 bg-[#171A21] border border-[#282D3B] rounded font-mono tabular-nums text-[#F1F2F4]"
                />
              </label>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
