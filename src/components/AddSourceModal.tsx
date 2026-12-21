import {
  Camera,
  Clock,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Mic,
  Monitor,
  Palette,
  Radio,
  Type,
  X,
} from 'lucide-react';
import type { OverlayWidgetType, SourceType } from '../types/studio';

export interface AddSourceChoice {
  type: SourceType;
  overlayWidget?: OverlayWidgetType;
  label: string;
}

interface AddSourceModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (choice: AddSourceChoice) => void;
}

const INPUT_SOURCES: Array<AddSourceChoice & { desc: string; icon: typeof Monitor }> = [
  {
    type: 'screen',
    label: 'Display / Window Capture',
    desc: 'Share full screen, app window, or browser tab with system audio.',
    icon: Monitor,
  },
  {
    type: 'webcam',
    label: 'Video Capture Device',
    desc: 'Add webcam, DSLR capture card, or USB HDMI camera input.',
    icon: Camera,
  },
  {
    type: 'audio-input',
    label: 'Audio Input (Microphone)',
    desc: 'Connect extra USB, headset, wireless, or virtual mics simultaneously.',
    icon: Mic,
  },
  {
    type: 'video',
    label: 'Media / Video File',
    desc: 'Load local MP4, WebM, or MOV video clips on loop.',
    icon: Film,
  },
  {
    type: 'image',
    label: 'Image / Graphic',
    desc: 'Import logos, frames, PNG overlays, or studio backgrounds.',
    icon: ImageIcon,
  },
  {
    type: 'text',
    label: 'Text Title',
    desc: 'Live editable headline, presenter label, or callout text.',
    icon: Type,
  },
  {
    type: 'color',
    label: 'Color / Gradient Backdrop',
    desc: 'Solid color or smooth studio gradient background layer.',
    icon: Palette,
  },
];

const OVERLAY_SOURCES: Array<AddSourceChoice & { desc: string; icon: typeof Globe }> = [
  {
    type: 'overlay',
    overlayWidget: 'lower-third',
    label: 'Lower Third Banner',
    desc: 'Host name & role broadcast graphic burned into the output.',
    icon: Layers,
  },
  {
    type: 'overlay',
    overlayWidget: 'ticker',
    label: 'Scrolling News Ticker',
    desc: 'Smooth continuous ticker bar for updates or sponsor notes.',
    icon: Radio,
  },
  {
    type: 'overlay',
    overlayWidget: 'countdown',
    label: 'Countdown Timer',
    desc: 'Live tabular countdown clock for Starting Soon scenes.',
    icon: Clock,
  },
  {
    type: 'overlay',
    overlayWidget: 'live-badge',
    label: 'On-Air Badge',
    desc: 'Minimal broadcast corner indicator burned into your feed.',
    icon: Radio,
  },
  {
    type: 'overlay',
    overlayWidget: 'browser-url',
    label: 'Browser URL Overlay',
    desc: 'Attach Streamlabs, StreamElements, chat, or custom web overlay URL.',
    icon: Globe,
  },
];

export function AddSourceModal({ open, onClose, onSelect }: AddSourceModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232732]">
          <div>
            <h2 className="text-sm font-semibold text-white">Add Source to Scene</h2>
            <p className="text-xs text-[#8E96A6]">
              Choose a capture device, media layer, or live broadcast overlay.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded text-[#9CA3AF] hover:text-white hover:bg-[#222733] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto studio-scroll">
          <div>
            <h3 className="text-xs font-medium text-[#A1A9B8] mb-2.5">
              Inputs &amp; Media Sources
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {INPUT_SOURCES.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      onSelect({
                        type: item.type,
                        overlayWidget: item.overlayWidget,
                        label: item.label,
                      });
                      onClose();
                    }}
                    className="flex items-start gap-3 p-3 text-left bg-[#171B24] hover:bg-[#1E2431] border border-[#242A37] hover:border-[#3B82F6]/60 rounded-md transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#93C5FD] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F1F2F4]">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#8E96A6] mt-0.5 leading-snug">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-[#222631]">
            <h3 className="text-xs font-medium text-[#A1A9B8] mb-2.5">
              Browser &amp; Broadcast Overlays
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {OVERLAY_SOURCES.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      onSelect({
                        type: item.type,
                        overlayWidget: item.overlayWidget,
                        label: item.label,
                      });
                      onClose();
                    }}
                    className="flex items-start gap-3 p-3 text-left bg-[#171B24] hover:bg-[#1E2431] border border-[#242A37] hover:border-[#3B82F6]/60 rounded-md transition-colors"
                  >
                    <Icon className="w-4 h-4 text-[#6EE7B7] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F1F2F4]">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#8E96A6] mt-0.5 leading-snug">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
