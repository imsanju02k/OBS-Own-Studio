import { ArrowRightLeft } from 'lucide-react';
import type { TransitionConfig, TransitionEasing, TransitionType } from '../types/studio';

interface TransitionPanelProps {
  config: TransitionConfig;
  onChange: (patch: Partial<TransitionConfig>) => void;
  onTriggerTransition: () => void;
  canTransition: boolean;
}

const TRANSITION_OPTIONS: Array<{ value: TransitionType; label: string }> = [
  { value: 'cut', label: 'Cut (Instant)' },
  { value: 'fade', label: 'Cross Fade' },
  { value: 'dip-black', label: 'Dip to Black' },
  { value: 'slide-left', label: 'Slide Left' },
  { value: 'slide-right', label: 'Slide Right' },
  { value: 'slide-up', label: 'Slide Up' },
  { value: 'wipe-left', label: 'Wipe Left' },
  { value: 'wipe-right', label: 'Wipe Right' },
  { value: 'iris', label: 'Radial Iris' },
  { value: 'stinger', label: 'Stinger Sweep' },
];

export function TransitionPanel({
  config,
  onChange,
  onTriggerTransition,
  canTransition,
}: TransitionPanelProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#232732] shrink-0">
        <h3 className="text-xs font-semibold text-[#E5E7EB] whitespace-nowrap">
          Scene Transitions
        </h3>
      </div>

      <div className="p-3 space-y-3 overflow-y-auto studio-scroll flex-1">
        <label className="block">
          <span className="block text-[11px] text-[#8E96A6] mb-1">Effect</span>
          <select
            value={config.type}
            onChange={(e) =>
              onChange({ type: e.target.value as TransitionType })
            }
            className="w-full h-8 px-2 text-xs bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4] focus:outline-none focus:border-[#3B82F6]"
          >
            {TRANSITION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-[#8E96A6]">Duration</span>
            <span className="text-[11px] font-mono tabular-nums text-[#C9D0DC]">
              {config.type === 'cut' ? '0 ms' : `${config.durationMs} ms`}
            </span>
          </div>
          <input
            type="range"
            min={150}
            max={2000}
            step={50}
            disabled={config.type === 'cut'}
            value={config.durationMs}
            onChange={(e) => onChange({ durationMs: Number(e.target.value) })}
            className="studio-slider w-full disabled:opacity-40"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="block text-[11px] text-[#8E96A6] mb-1">Easing</span>
            <select
              value={config.easing}
              onChange={(e) =>
                onChange({ easing: e.target.value as TransitionEasing })
              }
              className="w-full h-8 px-2 text-xs bg-[#171A21] border border-[#282D3B] rounded text-[#F1F2F4]"
            >
              <option value="ease-out">Ease Out</option>
              <option value="ease-in-out">In-Out</option>
              <option value="linear">Linear</option>
            </select>
          </label>

          {config.type === 'stinger' && (
            <label className="block">
              <span className="block text-[11px] text-[#8E96A6] mb-1">
                Stinger Color
              </span>
              <input
                type="color"
                value={config.stingerColor}
                onChange={(e) => onChange({ stingerColor: e.target.value })}
                className="w-full h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
              />
            </label>
          )}
        </div>

        <button
          type="button"
          onClick={onTriggerTransition}
          disabled={!canTransition}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#1F2430] disabled:text-[#6B7280] text-white transition-colors whitespace-nowrap"
        >
          <ArrowRightLeft className="w-3.5 h-3.5" />
          Transition to Program
        </button>
      </div>
    </div>
  );
}
