import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Layers,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  drawAnimatedSticker,
  drawStudioBackdrop,
  STICKER_PRESETS,
  STUDIO_BACKDROPS,
  type BackdropCategory,
  type StickerPreset,
  type StudioBackdropPreset,
} from '../lib/studioAssets';
import {
  ensureStudioFontLoaded,
  STUDIO_FONT_OPTIONS,
  type QuoteStyleConfig,
} from '../lib/studioFonts';

interface BackdropStickerModalProps {
  open: boolean;
  initialTab?: 'backdrops' | 'stickers';
  onClose: () => void;
  activeBackdropId?: string;
  backdropVisible: boolean;
  channelName: string;
  quoteStyle: QuoteStyleConfig;
  onChangeQuoteStyle: (patch: Partial<QuoteStyleConfig>) => void;
  onChangeChannelName: (name: string) => void;
  onToggleBackdropVisible: () => void;
  onSelectBackdrop: (preset: StudioBackdropPreset, applyAll?: boolean) => void;
  onAddSticker: (preset: StickerPreset) => void;
  onUploadCustomSticker: (file: File) => void;
}

function BackdropThumb({
  preset,
  channelName,
  quoteStyle,
}: {
  preset: StudioBackdropPreset;
  channelName: string;
  quoteStyle: QuoteStyleConfig;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    ensureStudioFontLoaded(quoteStyle.fontFamily, preset.quote || channelName);
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawStudioBackdrop(
      ctx,
      preset.id,
      0,
      0,
      canvas.width,
      canvas.height,
      1200,
      channelName,
      {
        fontFamily: quoteStyle.fontFamily,
        textColor: quoteStyle.textColor,
      }
    );
  }, [preset.id, preset.quote, channelName, quoteStyle.fontFamily, quoteStyle.textColor]);

  return (
    <canvas
      ref={ref}
      width={320}
      height={180}
      className="w-full aspect-video block rounded-sm"
    />
  );
}

function StickerThumb({
  preset,
  channelName,
}: {
  preset: StickerPreset;
  channelName: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let rafId = 0;
    const render = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const padX = canvas.width * 0.1;
      const padY = canvas.height * 0.18;
      drawAnimatedSticker(
        ctx,
        preset.id,
        padX,
        padY,
        canvas.width - padX * 2,
        canvas.height - padY * 2,
        now,
        preset.id === 'sanjaaytechie-neon' ? channelName : undefined
      );
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [preset.id, channelName]);

  return (
    <canvas
      ref={ref}
      width={260}
      height={110}
      className="w-full h-[64px] block"
    />
  );
}

export function BackdropStickerModal({
  open,
  initialTab = 'backdrops',
  onClose,
  activeBackdropId,
  backdropVisible,
  channelName,
  quoteStyle,
  onChangeQuoteStyle,
  onChangeChannelName,
  onToggleBackdropVisible,
  onSelectBackdrop,
  onAddSticker,
  onUploadCustomSticker,
}: BackdropStickerModalProps) {
  const [tab, setTab] = useState<'backdrops' | 'stickers'>(initialTab);
  const [bgFilter, setBgFilter] = useState<'all' | BackdropCategory>('all');
  const [stickerFilter, setStickerFilter] = useState<'all' | StickerPreset['category']>('all');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  const filteredBackdrops =
    bgFilter === 'all'
      ? STUDIO_BACKDROPS
      : STUDIO_BACKDROPS.filter((b) => b.category === bgFilter);

  const filteredStickers =
    stickerFilter === 'all'
      ? STICKER_PRESETS
      : STICKER_PRESETS.filter((s) => s.category === stickerFilter);

  const selectedPreset = STUDIO_BACKDROPS.find((b) => b.id === activeBackdropId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90dvh] flex flex-col bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#232732] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1 p-0.5 bg-[#0C0E13] border border-[#232732] rounded-md shrink-0">
              <button
                type="button"
                onClick={() => setTab('backdrops')}
                className={`flex items-center gap-1.5 h-7 px-3 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  tab === 'backdrops'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Backgrounds ({STUDIO_BACKDROPS.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('stickers')}
                className={`flex items-center gap-1.5 h-7 px-3 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  tab === 'stickers'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Stickers &amp; GIFs ({STICKER_PRESETS.length})
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close backgrounds and stickers panel"
            className="p-1.5 text-[#9CA3AF] hover:text-white rounded transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {tab === 'backdrops' ? (
          <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-5 space-y-4">
            {/* Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#20242E]">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-2 h-8 px-2.5 bg-[#171B24] border border-[#2A3040] rounded text-xs text-[#E5E7EB] cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={backdropVisible}
                    onChange={onToggleBackdropVisible}
                    className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
                  />
                  Studio Background On
                </label>

                <label className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                  <span className="whitespace-nowrap">Neon Sign:</span>
                  <input
                    type="text"
                    value={channelName}
                    maxLength={24}
                    onChange={(e) => onChangeChannelName(e.target.value)}
                    placeholder="SanjaayTechie"
                    className="h-8 w-36 sm:w-44 px-2.5 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#22D3EE]"
                  />
                </label>
              </div>

              {selectedPreset && (
                <button
                  type="button"
                  onClick={() => onSelectBackdrop(selectedPreset, true)}
                  className="h-8 px-3 text-xs font-medium bg-[#1B2230] hover:bg-[#253044] text-[#93C5FD] border border-[#2C374F] rounded transition-colors whitespace-nowrap"
                >
                  Apply to All Scenes
                </button>
              )}
            </div>

            {/* Quote Font Style (English & Kannada), Text Color & Custom Quote */}
            <div className="p-3 rounded-md bg-[#0E1015] border border-[#232732] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)] gap-2.5 items-end">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">
                    Quote &amp; Neon Font Style (English + ಕನ್ನಡ)
                  </span>
                  <select
                    value={quoteStyle.fontFamily}
                    onChange={(e) => {
                      ensureStudioFontLoaded(e.target.value);
                      onChangeQuoteStyle({ fontFamily: e.target.value });
                    }}
                    className="w-full h-8 px-2.5 text-xs bg-[#171B24] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {STUDIO_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label} — {f.sample}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">Text Color</span>
                  <input
                    type="color"
                    value={quoteStyle.textColor}
                    onChange={(e) => onChangeQuoteStyle({ textColor: e.target.value })}
                    className="w-12 h-8 bg-[#171B24] border border-[#2A3040] rounded p-0.5 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#9CA3AF]">Custom Author</span>
                  <input
                    type="text"
                    value={quoteStyle.customAuthor}
                    onChange={(e) => onChangeQuoteStyle({ customAuthor: e.target.value })}
                    placeholder="Optional (e.g. SanjaayTechie)"
                    style={{
                      fontFamily:
                        '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                    }}
                    className="w-full h-8 px-2.5 text-xs bg-[#171B24] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] text-[#9CA3AF]">
                  Custom Quote Override (leave blank to use preset quote — English or ಕನ್ನಡ)
                </span>
                <input
                  type="text"
                  value={quoteStyle.customQuote}
                  onChange={(e) => onChangeQuoteStyle({ customQuote: e.target.value })}
                  placeholder="Type your own quote in English or ಕನ್ನಡ..."
                  style={{
                    fontFamily:
                      '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                  }}
                  className="w-full h-8 px-2.5 text-xs bg-[#171B24] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                />
              </label>
            </div>

            {/* Category Filters */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${STUDIO_BACKDROPS.length})` },
                  { id: 'neon', label: 'Neon Channel' },
                  { id: 'studio', label: 'Studio Walls' },
                  { id: 'quotes', label: 'English Quotes' },
                  { id: 'kannada', label: 'ಕನ್ನಡ Quotes' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setBgFilter(f.id)}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                    bgFilter === f.id
                      ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                      : 'bg-[#171B24] border-[#232732] text-[#A4ACB9] hover:text-white hover:bg-[#1E2430]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* 16 Studio Backdrops Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredBackdrops.map((preset) => {
                const isActive = backdropVisible && activeBackdropId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectBackdrop(preset, false)}
                    className={`group text-left p-1.5 rounded-md border transition-colors ${
                      isActive
                        ? 'bg-[#182438] border-[#3B82F6]'
                        : 'bg-[#0E1015] border-[#232732] hover:border-[#3A4357] hover:bg-[#151922]'
                    }`}
                  >
                    <div className="relative">
                      <BackdropThumb
                        preset={preset}
                        channelName={channelName}
                        quoteStyle={quoteStyle}
                      />
                      {isActive && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#2563EB] flex items-center justify-center">
                          <Check className="w-3 h-3 text-white" />
                        </span>
                      )}
                    </div>
                    <div className="px-1 pt-1.5 pb-0.5 flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-[#E5E7EB] truncate">
                        {preset.name}
                      </span>
                      <span className="text-[10px] text-[#7D8596] capitalize shrink-0">
                        {preset.category}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-5 space-y-4">
            {/* Upload Custom Sticker / GIF + Filter */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#20242E]">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${STICKER_PRESETS.length})` },
                    { id: 'engagement', label: 'Like / Sub / Thanks' },
                    { id: 'channel', label: 'Channel' },
                    { id: 'stream', label: 'Live & Alerts' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStickerFilter(f.id)}
                    className={`h-7 px-2.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                      stickerFilter === f.id
                        ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                        : 'bg-[#171B24] border-[#232732] text-[#A4ACB9] hover:text-white hover:bg-[#1E2430]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/gif,image/png,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadCustomSticker(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1.5 h-8 px-3 text-xs font-medium bg-[#1B2230] hover:bg-[#253044] text-[#93C5FD] border border-[#2C374F] rounded transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Custom GIF / PNG
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#8E96A6]">
              Click any sticker to place it on screen. Animated stickers render at 60 FPS inside your final recording and live stream — drag and resize them directly on the stage.
            </p>

            {/* Animated Stickers Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredStickers.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onAddSticker(preset)}
                  className="text-left p-2 rounded-md border border-[#232732] bg-[#0E1015] hover:border-[#3B82F6] hover:bg-[#161C28] transition-colors flex flex-col gap-1"
                >
                  <div className="w-full rounded bg-[#090B10] border border-[#1B202B] overflow-hidden flex items-center justify-center py-1">
                    <StickerThumb preset={preset} channelName={channelName} />
                  </div>
                  <div className="text-[11px] font-medium text-[#E5E7EB] truncate">
                    {preset.name}
                  </div>
                  <div className="text-[10px] text-[#7D8596] truncate">
                    {preset.description}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-[#232732] bg-[#0F1116] shrink-0">
          <span className="text-[11px] text-[#8E96A6] flex items-center gap-1.5 truncate">
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            All backdrops &amp; stickers record straight into your video output
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded transition-colors whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
