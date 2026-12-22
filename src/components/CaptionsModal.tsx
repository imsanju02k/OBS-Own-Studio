import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Mic,
  MicOff,
  Plus,
  Send,
  Subtitles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CaptionLanguage,
  CaptionSegment,
  CaptionSettings,
} from '../types/studio';
import {
  applyCaptionCorrections,
  buildSrtFromSegments,
  buildTxtFromSegments,
  CAPTION_STYLE_PRESETS,
} from '../lib/captions';
import {
  ensureStudioFontLoaded,
  STUDIO_FONT_OPTIONS,
} from '../lib/studioFonts';
import { drawLiveCaptions } from '../lib/canvasCompositor';

interface CaptionsModalProps {
  open: boolean;
  onClose: () => void;
  settings: CaptionSettings;
  onChangeSettings: (patch: Partial<CaptionSettings>) => void;
  liveText: string;
  listening: boolean;
  speechSupported: boolean;
  speechError: string | null;
  onToggleListening: () => void;
  onPushManualCaption: (text: string) => void;
  onClearCaption: () => void;
  segments: CaptionSegment[];
  onUpdateSegment: (id: string, nextText: string) => void;
  onDeleteSegment: (id: string) => void;
  onClearSegments: () => void;
  onApplyRulesToSegments: () => void;
}

function CaptionPreviewCanvas({
  settings,
  sampleText,
}: {
  settings: CaptionSettings;
  sampleText: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    ensureStudioFontLoaded(settings.fontFamily, sampleText);
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0C121D');
    bg.addColorStop(0.55, '#172235');
    bg.addColorStop(1, '#090D14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle simulated studio stage horizon
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.lineTo(w, h * 0.72);
    ctx.stroke();

    drawLiveCaptions(
      ctx,
      { ...settings, enabled: true, showOnCanvas: true },
      sampleText,
      w,
      h
    );
  }, [settings, sampleText]);

  return (
    <canvas
      ref={ref}
      width={640}
      height={200}
      className="w-full h-[126px] sm:h-[146px] object-cover block rounded border border-[#262B38]"
    />
  );
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function CaptionsModal({
  open,
  onClose,
  settings,
  onChangeSettings,
  liveText,
  listening,
  speechSupported,
  speechError,
  onToggleListening,
  onPushManualCaption,
  onClearCaption,
  segments,
  onUpdateSegment,
  onDeleteSegment,
  onClearSegments,
  onApplyRulesToSegments,
}: CaptionsModalProps) {
  const [tab, setTab] = useState<'live' | 'style' | 'correct'>('live');
  const [draftText, setDraftText] = useState('');
  const [newRuleFrom, setNewRuleFrom] = useState('');
  const [newRuleTo, setNewRuleTo] = useState('');
  const [testInput, setTestInput] = useState(
    'Welcome to sanjay techie in canara and English'
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  if (!open) return null;

  const isKannadaLang = settings.language === 'kn-IN';
  const previewSample =
    liveText.trim() ||
    (isKannadaLang
      ? 'ನಮಸ್ಕಾರ! SanjaayTechie ಕನ್ನಡ ಸ್ಟುಡಿಯೋಗೆ ಸ್ವಾಗತ.'
      : 'Welcome to SanjaayTechie — crystal-clear storytelling & tech.');

  const handleSendDraft = () => {
    const cleaned = applyCaptionCorrections(
      draftText.trim(),
      settings.correctionRules,
      settings.autoCorrectEnabled
    );
    if (!cleaned) return;
    onPushManualCaption(cleaned);
    setDraftText('');
  };

  const handleAddRule = () => {
    const from = newRuleFrom.trim();
    const to = newRuleTo.trim();
    if (!from || !to) return;
    onChangeSettings({
      correctionRules: [
        ...settings.correctionRules,
        {
          id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          from,
          to,
          enabled: true,
        },
      ],
    });
    setNewRuleFrom('');
    setNewRuleTo('');
  };

  const handleExportSrt = () => {
    if (segments.length === 0) return;
    downloadTextFile(
      `airstage-captions-${settings.language}.srt`,
      buildSrtFromSegments(segments),
      'application/x-subrip;charset=utf-8'
    );
  };

  const handleExportTxt = () => {
    if (segments.length === 0) return;
    downloadTextFile(
      `airstage-transcript-${settings.language}.txt`,
      buildTxtFromSegments(segments),
      'text/plain;charset=utf-8'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] flex flex-col bg-[#12151C] border border-[#262B38] rounded-lg overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-[#232732] shrink-0 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <Subtitles className="w-4 h-4 text-[#38BDF8] shrink-0" />
            <div className="flex items-center gap-1 p-0.5 bg-[#0C0E13] border border-[#232732] rounded-md shrink-0">
              {(
                [
                  { id: 'live', label: 'Live & Edit' },
                  { id: 'style', label: 'Style & Color' },
                  { id: 'correct', label: `Auto-Correct (${settings.correctionRules.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`h-7 px-3 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label className="flex items-center gap-2 h-7 px-2.5 rounded border border-[#2A3040] bg-[#171B24] text-xs text-[#E5E7EB] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => onChangeSettings({ enabled: e.target.checked })}
                className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
              />
              Captions On
            </label>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Captions panel"
              className="p-1.5 text-[#9CA3AF] hover:text-white rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Caption Preview */}
        <div className="px-4 sm:px-5 pt-3.5 pb-2 bg-[#0F1116] border-b border-[#1F232E] shrink-0">
          <CaptionPreviewCanvas settings={settings} sampleText={previewSample} />
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto studio-scroll p-4 sm:p-5 space-y-4">
          {tab === 'live' && (
            <>
              {/* Language + Speech Recognition Control */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#20242E]">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-[#9CA3AF]">
                    <span className="whitespace-nowrap">Language:</span>
                    <select
                      value={settings.language}
                      onChange={(e) => {
                        const lang = e.target.value as CaptionLanguage;
                        onChangeSettings({
                          language: lang,
                          ...(lang === 'kn-IN'
                            ? { fontFamily: 'noto-sans-kannada' }
                            : {}),
                        });
                      }}
                      className="h-8 px-2.5 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                    >
                      <option value="en-IN">English (India)</option>
                      <option value="en-US">English (US / Global)</option>
                      <option value="kn-IN">ಕನ್ನಡ (Kannada)</option>
                    </select>
                  </label>

                  <button
                    type="button"
                    disabled={!speechSupported}
                    onClick={onToggleListening}
                    className={`flex items-center gap-1.5 h-8 px-3 rounded text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                      listening
                        ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                        : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                    }`}
                  >
                    {listening ? (
                      <MicOff className="w-3.5 h-3.5" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                    {listening ? 'Stop Live Mic Captions' : 'Start Live Mic Captions'}
                  </button>

                  {liveText && (
                    <button
                      type="button"
                      onClick={onClearCaption}
                      className="h-8 px-2.5 rounded text-xs text-[#CBD5E1] bg-[#171B24] hover:bg-[#232732] border border-[#2A3040]"
                    >
                      Clear Screen
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={handleExportSrt}
                    className="flex items-center gap-1 h-8 px-2.5 text-xs font-medium bg-[#171B24] hover:bg-[#232732] border border-[#2A3040] rounded text-[#93C5FD] disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .SRT
                  </button>
                  <button
                    type="button"
                    disabled={segments.length === 0}
                    onClick={handleExportTxt}
                    className="flex items-center gap-1 h-8 px-2.5 text-xs font-medium bg-[#171B24] hover:bg-[#232732] border border-[#2A3040] rounded text-[#E5E7EB] disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    .TXT
                  </button>
                </div>
              </div>

              {!speechSupported && (
                <p className="text-[11px] text-[#FDE68A] bg-[#261D12] border border-[#5B401A] rounded px-3 py-2">
                  Live microphone speech-to-text requires Chrome or Edge. You can still type, edit, style, and push English or Kannada captions right below!
                </p>
              )}

              {speechError && (
                <p className="text-[11px] text-[#FCA5A5] bg-[#261414] border border-[#5E2626] rounded px-3 py-2">
                  {speechError}
                </p>
              )}

              {/* Manual On-Air Caption Bar (type/paste English or Kannada) */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[#CBD5E1]">
                  Type or Correct Live On-Air Caption (English / ಕನ್ನಡ)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSendDraft();
                      }
                    }}
                    placeholder={
                      isKannadaLang
                        ? 'ಇಲ್ಲಿ ಕನ್ನಡ ಅಥವಾ English ಕ್ಯಾಪ್ಷನ್ ಟೈಪ್ ಮಾಡಿ...'
                        : 'Type English or ಕನ್ನಡ caption and press Enter to show on screen...'
                    }
                    style={{
                      fontFamily:
                        '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                    }}
                    className="flex-1 h-9 px-3 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                  />
                  <button
                    type="button"
                    onClick={handleSendDraft}
                    className="flex items-center gap-1.5 h-9 px-3.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Show Live
                  </button>
                </div>
              </div>

              {/* Editable Transcript & Caption Correction List */}
              <div className="space-y-2 pt-2 border-t border-[#1F232E]">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-[#E5E7EB]">
                    Transcript &amp; Correction Editor ({segments.length})
                  </h3>
                  {segments.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onApplyRulesToSegments}
                        className="flex items-center gap-1 text-[11px] text-[#93C5FD] hover:text-[#BFDBFE]"
                      >
                        <Wand2 className="w-3 h-3" />
                        Run Auto-Correct
                      </button>
                      <button
                        type="button"
                        onClick={onClearSegments}
                        className="text-[11px] text-[#FCA5A5] hover:text-[#FECACA]"
                      >
                        Clear All
                      </button>
                    </div>
                  )}
                </div>

                {segments.length === 0 ? (
                  <p className="text-xs text-[#7D8596] py-6 text-center border border-dashed border-[#262B38] rounded-md">
                    Spoken lines and manual captions appear here so you can fix any English or ಕನ್ನಡ spelling and export clean .SRT subtitles.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-[240px] overflow-y-auto studio-scroll pr-1">
                    {segments.map((seg) => {
                      const isEditing = editingId === seg.id;
                      return (
                        <div
                          key={seg.id}
                          className="flex items-start gap-2 p-2 rounded border border-[#232732] bg-[#0E1015]"
                        >
                          <span className="text-[10px] font-mono tabular-nums text-[#6B7280] pt-1 shrink-0 w-12">
                            {new Date(seg.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </span>

                          {isEditing ? (
                            <input
                              type="text"
                              value={editingText}
                              autoFocus
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  onUpdateSegment(seg.id, editingText.trim() || seg.text);
                                  setEditingId(null);
                                }
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              style={{
                                fontFamily:
                                  '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                              }}
                              className="flex-1 h-7 px-2 text-xs bg-[#171B24] border border-[#3B82F6] rounded text-white focus:outline-none"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(seg.id);
                                setEditingText(seg.text);
                              }}
                              title="Click to edit & fix caption spelling"
                              style={{
                                fontFamily:
                                  '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                              }}
                              className="flex-1 text-left text-xs text-[#E5E7EB] hover:text-white leading-relaxed"
                            >
                              {seg.text}
                            </button>
                          )}

                          <div className="flex items-center gap-1 shrink-0">
                            {isEditing ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateSegment(seg.id, editingText.trim() || seg.text);
                                  setEditingId(null);
                                }}
                                className="p-1 text-[#4ADE80] hover:bg-[#17241D] rounded"
                                aria-label="Save correction"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onPushManualCaption(seg.text)}
                                className="px-1.5 py-0.5 text-[10px] text-[#93C5FD] hover:bg-[#1D2A44] rounded"
                                title="Send corrected line back to live screen"
                              >
                                Live
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteSegment(seg.id)}
                              className="p-1 text-[#8E96A6] hover:text-[#F87171] rounded"
                              aria-label="Delete caption line"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'style' && (
            <div className="space-y-4">
              {/* 8 Style Presets */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#E5E7EB]">
                  Caption Style Presets
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CAPTION_STYLE_PRESETS.map((preset) => {
                    const active = settings.stylePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          ensureStudioFontLoaded(preset.fontFamily);
                          onChangeSettings({
                            stylePreset: preset.id,
                            fontFamily: preset.fontFamily,
                            textColor: preset.textColor,
                            highlightColor: preset.highlightColor,
                            bgColor: preset.bgColor,
                            bgOpacity: preset.bgOpacity,
                            uppercase: preset.uppercase,
                          });
                        }}
                        className={`p-2 rounded border text-left transition-colors ${
                          active
                            ? 'bg-[#1D2A44] border-[#3B82F6] text-white'
                            : 'bg-[#171B24] border-[#232732] text-[#CBD5E1] hover:bg-[#1E2430]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                            style={{ backgroundColor: preset.textColor }}
                          />
                          <span className="text-xs font-semibold truncate">
                            {preset.name}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#8E96A6] line-clamp-1 mt-0.5">
                          {preset.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Family Picker (English + Kannada) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#1F232E]">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#C6CDD9]">
                    Caption Font Style (English &amp; ಕನ್ನಡ)
                  </span>
                  <select
                    value={settings.fontFamily}
                    onChange={(e) => {
                      ensureStudioFontLoaded(e.target.value);
                      onChangeSettings({ fontFamily: e.target.value });
                    }}
                    className="w-full h-9 px-2.5 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {STUDIO_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label} — {f.sample}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#C6CDD9]">Position</span>
                    <select
                      value={settings.position}
                      onChange={(e) =>
                        onChangeSettings({
                          position: e.target.value as CaptionSettings['position'],
                        })
                      }
                      className="w-full h-9 px-2 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white"
                    >
                      <option value="bottom">Bottom</option>
                      <option value="lower-middle">Lower Middle</option>
                      <option value="top">Top</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#C6CDD9]">Max Lines</span>
                    <select
                      value={settings.maxLines}
                      onChange={(e) =>
                        onChangeSettings({
                          maxLines: Number(e.target.value) as 1 | 2 | 3,
                        })
                      }
                      className="w-full h-9 px-2 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white"
                    >
                      <option value={1}>1 Line</option>
                      <option value={2}>2 Lines</option>
                      <option value={3}>3 Lines</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Colors */}
              <div className="grid grid-cols-3 gap-3 pt-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#C6CDD9]">Text Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.textColor}
                      onChange={(e) => onChangeSettings({ textColor: e.target.value })}
                      className="w-10 h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
                    />
                    <span className="text-[11px] font-mono text-[#9CA3AF]">
                      {settings.textColor}
                    </span>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#C6CDD9]">Accent / Border</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.highlightColor}
                      onChange={(e) =>
                        onChangeSettings({ highlightColor: e.target.value })
                      }
                      className="w-10 h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
                    />
                    <span className="text-[11px] font-mono text-[#9CA3AF]">
                      {settings.highlightColor}
                    </span>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-[#C6CDD9]">Box Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={settings.bgColor}
                      onChange={(e) => onChangeSettings({ bgColor: e.target.value })}
                      className="w-10 h-8 bg-[#171A21] border border-[#282D3B] rounded p-0.5 cursor-pointer"
                    />
                    <span className="text-[11px] font-mono text-[#9CA3AF]">
                      {settings.bgColor}
                    </span>
                  </div>
                </label>
              </div>

              {/* Size & Opacity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#C6CDD9]">Caption Font Size</span>
                    <span className="font-mono tabular-nums text-[#93C5FD]">
                      {settings.fontSize} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={22}
                    max={72}
                    step={1}
                    value={settings.fontSize}
                    onChange={(e) =>
                      onChangeSettings({ fontSize: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#C6CDD9]">Background Box Opacity</span>
                    <span className="font-mono tabular-nums text-[#93C5FD]">
                      {Math.round(settings.bgOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={settings.bgOpacity}
                    onChange={(e) =>
                      onChangeSettings({ bgOpacity: Number(e.target.value) })
                    }
                    className="studio-slider w-full"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.showOnCanvas}
                    onChange={(e) =>
                      onChangeSettings({ showOnCanvas: e.target.checked })
                    }
                    className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
                  />
                  Burn into Recorded Video &amp; Live Stream
                </label>

                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.uppercase}
                    onChange={(e) =>
                      onChangeSettings({ uppercase: e.target.checked })
                    }
                    className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
                  />
                  Uppercase English Text
                </label>
              </div>
            </div>
          )}

          {tab === 'correct' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#20242E] flex-wrap">
                <div>
                  <h3 className="text-xs font-semibold text-[#E5E7EB]">
                    English &amp; Kannada Auto-Correction Rules
                  </h3>
                  <p className="text-[11px] text-[#7D8596] mt-0.5">
                    Automatically fix misheard words, channel names, and technical terms as you speak.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#E5E7EB] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={settings.autoCorrectEnabled}
                    onChange={(e) =>
                      onChangeSettings({ autoCorrectEnabled: e.target.checked })
                    }
                    className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
                  />
                  Auto-Correct Active
                </label>
              </div>

              {/* Add new rule */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                <input
                  type="text"
                  value={newRuleFrom}
                  onChange={(e) => setNewRuleFrom(e.target.value)}
                  placeholder="Heard / wrong word (e.g. sanjay tech)"
                  className="h-9 px-3 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                />
                <input
                  type="text"
                  value={newRuleTo}
                  onChange={(e) => setNewRuleTo(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddRule();
                    }
                  }}
                  placeholder="Correct replacement (e.g. SanjaayTechie / ಕನ್ನಡ)"
                  style={{
                    fontFamily:
                      '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                  }}
                  className="h-9 px-3 text-xs bg-[#0E1015] border border-[#2A3040] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="flex items-center justify-center gap-1 h-9 px-3.5 text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Rule
                </button>
              </div>

              {/* Rules list */}
              <div className="space-y-1.5 max-h-[210px] overflow-y-auto studio-scroll pr-1">
                {settings.correctionRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded border border-[#232732] bg-[#0E1015]"
                  >
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) =>
                        onChangeSettings({
                          correctionRules: settings.correctionRules.map((r) =>
                            r.id === rule.id
                              ? { ...r, enabled: e.target.checked }
                              : r
                          ),
                        })
                      }
                      className="rounded border-[#394050] bg-[#171B24] text-[#2563EB] focus:ring-0"
                    />
                    <span className="text-xs font-mono text-[#FCA5A5] truncate flex-1">
                      {rule.from}
                    </span>
                    <span className="text-[11px] text-[#6B7280]">→</span>
                    <span
                      style={{
                        fontFamily:
                          '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                      }}
                      className="text-xs font-medium text-[#86EFAC] truncate flex-1"
                    >
                      {rule.to}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeSettings({
                          correctionRules: settings.correctionRules.filter(
                            (r) => r.id !== rule.id
                          ),
                        })
                      }
                      className="p-1 text-[#8E96A6] hover:text-[#F87171] rounded"
                      aria-label="Remove rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Live rule tester */}
              <div className="p-3 rounded border border-[#232732] bg-[#0F1116] space-y-2">
                <div className="text-[11px] font-medium text-[#9CA3AF]">
                  Test Your Correction Rules
                </div>
                <input
                  type="text"
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs bg-[#0B0C0F] border border-[#262B38] rounded text-white focus:outline-none focus:border-[#3B82F6]"
                />
                <div
                  style={{
                    fontFamily:
                      '"Plus Jakarta Sans", "Noto Sans Kannada", sans-serif',
                  }}
                  className="text-xs text-[#86EFAC]"
                >
                  Result:{' '}
                  {applyCaptionCorrections(
                    testInput,
                    settings.correctionRules,
                    settings.autoCorrectEnabled
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-[#232732] bg-[#0F1116] shrink-0">
          <span className="text-[11px] text-[#8E96A6] truncate">
            {listening
              ? `Listening (${settings.language}) — auto-correcting & burning live`
              : 'Supports English & ಕನ್ನಡ captions with live editing & .SRT export'}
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
