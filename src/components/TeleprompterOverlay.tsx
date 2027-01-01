import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Eye,
  FlipHorizontal2,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  ScrollText,
  Trash2,
  X,
} from 'lucide-react';

interface TeleprompterOverlayProps {
  open: boolean;
  onClose: () => void;
  /** True when main video recording OR Voice Studio recorder is actively recording */
  recordingActive: boolean;
  /** True when the active recording is paused */
  recordingPaused: boolean;
}

interface TeleprompterConfig {
  script: string;
  speedPxPerSec: number;
  fontSize: number;
  opacity: number;
  mirror: boolean;
  showGuide: boolean;
  autoStartWithRecord: boolean;
}

const STORAGE_KEY = 'airstage_teleprompter_v1';

const DEFAULT_SCRIPT = `Welcome everyone! In today's video, I'm going to break this down step by step so it's crystal clear.

Take a slow breath, look right into the camera lens, and speak with curiosity and warmth.

You can paste your English or ಕನ್ನಡ script here anytime. This teleprompter floats only on your screen — it is never recorded in your video or MP4 file.

Toggle "Auto-scroll on Rec" to start scrolling automatically the moment you hit Record!`;

const DEFAULT_CONFIG: TeleprompterConfig = {
  script: DEFAULT_SCRIPT,
  speedPxPerSec: 36,
  fontSize: 28,
  opacity: 0.88,
  mirror: false,
  showGuide: true,
  autoStartWithRecord: true,
};

function loadConfig(): TeleprompterConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TeleprompterConfig>;
      return {
        script: typeof parsed.script === 'string' ? parsed.script : DEFAULT_SCRIPT,
        speedPxPerSec:
          typeof parsed.speedPxPerSec === 'number'
            ? Math.max(10, Math.min(140, parsed.speedPxPerSec))
            : DEFAULT_CONFIG.speedPxPerSec,
        fontSize:
          typeof parsed.fontSize === 'number'
            ? Math.max(18, Math.min(56, parsed.fontSize))
            : DEFAULT_CONFIG.fontSize,
        opacity:
          typeof parsed.opacity === 'number'
            ? Math.max(0.45, Math.min(0.98, parsed.opacity))
            : DEFAULT_CONFIG.opacity,
        mirror: Boolean(parsed.mirror),
        showGuide: parsed.showGuide !== false,
        autoStartWithRecord: parsed.autoStartWithRecord !== false,
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CONFIG;
}

export function TeleprompterOverlay({
  open,
  onClose,
  recordingActive,
  recordingPaused,
}: TeleprompterOverlayProps) {
  const [cfg, setCfg] = useState<TeleprompterConfig>(loadConfig);
  const [mode, setMode] = useState<'read' | 'edit'>('read');
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: Math.max(16, Math.round((window.innerWidth - Math.min(680, window.innerWidth - 32)) / 2)),
    y: 56,
  }));

  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollPosRef = useRef<number>(0);
  const lastFrameRef = useRef<number>(0);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const prevRecActiveRef = useRef<boolean>(false);

  // Persist teleprompter script & preferences cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // ignore storage quota errors
    }
  }, [cfg]);

  // Keep panel safely inside viewport on window resize
  useEffect(() => {
    if (!open) return;
    const handleResize = () => {
      const panelW = panelRef.current?.offsetWidth ?? 640;
      const panelH = panelRef.current?.offsetHeight ?? 260;
      setPos((prev) => ({
        x: Math.max(8, Math.min(prev.x, Math.max(8, window.innerWidth - panelW - 8))),
        y: Math.max(8, Math.min(prev.y, Math.max(8, window.innerHeight - Math.min(panelH, 120)))),
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [open]);

  // Auto-sync scrolling with video / voice recording when enabled
  useEffect(() => {
    if (!open || !cfg.autoStartWithRecord) {
      prevRecActiveRef.current = recordingActive;
      return;
    }
    const wasActive = prevRecActiveRef.current;
    prevRecActiveRef.current = recordingActive;

    if (recordingActive && !recordingPaused) {
      if (!wasActive || playing) {
        setMode('read');
        setPlaying(true);
      } else {
        setPlaying(true);
      }
    } else if (recordingActive && recordingPaused) {
      setPlaying(false);
    } else if (wasActive && !recordingActive) {
      setPlaying(false);
    }
  }, [open, recordingActive, recordingPaused, cfg.autoStartWithRecord]);

  // Stop scrolling when closed or entering edit mode
  useEffect(() => {
    if (!open || mode === 'edit') {
      setPlaying(false);
    }
  }, [open, mode]);

  // Smooth 60fps requestAnimationFrame auto-scrolling with fractional accumulator
  useEffect(() => {
    if (!open || !playing || mode !== 'read') return;
    const el = scrollContainerRef.current;
    if (!el) return;

    scrollPosRef.current = el.scrollTop;
    lastFrameRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const node = scrollContainerRef.current;
      if (node) {
        scrollPosRef.current += cfg.speedPxPerSec * dt;
        const maxScroll = Math.max(0, node.scrollHeight - node.clientHeight);
        if (scrollPosRef.current >= maxScroll && maxScroll > 0) {
          node.scrollTop = maxScroll;
          setPlaying(false);
          return;
        }
        node.scrollTop = scrollPosRef.current;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, playing, mode, cfg.speedPxPerSec]);

  // Lightweight keyboard shortcuts while teleprompter is open & not typing
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && mode === 'read') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if ((e.key === 'r' || e.key === 'R') && mode === 'read') {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0;
          scrollPosRef.current = 0;
        }
      } else if (e.key === '+' || e.key === '=') {
        setCfg((prev) => ({
          ...prev,
          speedPxPerSec: Math.min(140, prev.speedPxPerSec + 6),
        }));
      } else if (e.key === '-' || e.key === '_') {
        setCfg((prev) => ({
          ...prev,
          speedPxPerSec: Math.max(10, prev.speedPxPerSec - 6),
        }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, mode]);

  const stats = useMemo(() => {
    const trimmed = cfg.script.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const estSec = Math.round((words / 135) * 60); // ~135 WPM creator pace
    const m = Math.floor(estSec / 60);
    const s = estSec % 60;
    return {
      words,
      readTime: words === 0 ? '0:00' : `${m}:${s.toString().padStart(2, '0')}`,
    };
  }, [cfg.script]);

  if (!open) return null;

  const update = (patch: Partial<TeleprompterConfig>) =>
    setCfg((prev) => ({ ...prev, ...patch }));

  const handleRestart = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
    scrollPosRef.current = 0;
  };

  const handleDragStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input, label, select')) return;
    e.preventDefault();
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const panelW = panelRef.current?.offsetWidth ?? 640;
    setPos({
      x: Math.max(8, Math.min(dragRef.current.origX + dx, Math.max(8, window.innerWidth - panelW - 8))),
      y: Math.max(8, Math.min(dragRef.current.origY + dy, Math.max(8, window.innerHeight - 96))),
    });
  };

  const handleDragEnd = () => {
    dragRef.current = null;
  };

  const panelWidth = expanded ? 'min(92vw, 900px)' : 'min(92vw, 680px)';
  const viewerHeight = expanded ? 'min(54vh, 460px)' : '220px';

  return (
    <div
      ref={panelRef}
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: panelWidth,
        backgroundColor: `rgba(11, 13, 18, ${cfg.opacity})`,
      }}
      className="fixed z-[60] flex flex-col rounded-lg border border-[#2F374A] shadow-2xl backdrop-blur-sm overflow-hidden select-none"
      role="dialog"
      aria-label="Teleprompter Script Overlay"
    >
      {/* Drag Header */}
      <div
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className="flex items-center justify-between gap-2 px-3 py-2 bg-[#121620]/95 border-b border-[#252B3B] cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
          <ScrollText className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
          <span className="text-xs font-semibold text-white truncate">
            Teleprompter
          </span>
          <span className="hidden sm:inline text-[10px] font-mono tabular-nums text-[#8E96A6] shrink-0">
            {stats.words}w · ~{stats.readTime}
          </span>
          {recordingActive && (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#DC2626]/20 text-[#FCA5A5] border border-[#DC2626]/40 whitespace-nowrap shrink-0">
              {recordingPaused ? 'Rec Paused' : 'On Rec · Hidden in video'}
            </span>
          )}
          {!recordingActive && (
            <span className="hidden md:inline text-[10px] text-[#6B7280] whitespace-nowrap shrink-0">
              Not recorded
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'read' ? 'edit' : 'read'))}
            className={`flex items-center gap-1 h-6 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
              mode === 'edit'
                ? 'bg-[#2563EB]/25 text-[#93C5FD] border-[#3B82F6]/50'
                : 'bg-[#191E2A] text-[#CBD5E1] border-[#2A3142] hover:bg-[#222938]'
            }`}
          >
            <Pencil className="w-3 h-3" />
            {mode === 'edit' ? 'Done Editing' : 'Edit Script'}
          </button>
          <button
            type="button"
            onClick={() => setShowControls((v) => !v)}
            title={showControls ? 'Hide controls bar' : 'Show controls bar'}
            aria-label="Toggle teleprompter controls"
            className="p-1 text-[#9CA3AF] hover:text-white rounded transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? 'Compact size' : 'Expand teleprompter'}
            aria-label="Toggle teleprompter size"
            className="p-1 text-[#9CA3AF] hover:text-white rounded transition-colors"
          >
            {expanded ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Teleprompter"
            className="p-1 text-[#9CA3AF] hover:text-white rounded transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Script Area */}
      {mode === 'edit' ? (
        <div className="flex flex-col p-3 gap-2">
          <textarea
            value={cfg.script}
            onChange={(e) => update({ script: e.target.value })}
            placeholder="Paste or type your English or ಕನ್ನಡ script here…"
            style={{
              height: viewerHeight,
              fontFamily:
                "'Inter', 'Noto Sans Kannada', system-ui, -apple-system, sans-serif",
            }}
            className="w-full p-3 text-sm leading-relaxed text-[#F1F5F9] bg-[#0B0D12]/90 border border-[#2A3142] rounded focus:outline-none focus:border-[#3B82F6] resize-y select-text studio-scroll"
          />
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#8E96A6]">
            <span>Saved automatically on this device. Supports English &amp; ಕನ್ನಡ.</span>
            <button
              type="button"
              onClick={() => update({ script: '' })}
              className="flex items-center gap-1 h-6 px-2 text-[#9CA3AF] hover:text-[#FCA5A5] hover:bg-[#1E2430] rounded transition-colors"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          </div>
        </div>
      ) : (
        <div className="relative" style={{ height: viewerHeight }}>
          {/* Eye-line reading band near the top so presenter looks toward the webcam lens */}
          {cfg.showGuide && (
            <div className="pointer-events-none absolute left-0 right-0 top-[28%] h-14 border-y border-[#38BDF8]/40 bg-[#38BDF8]/8 z-10" />
          )}

          {/* Soft top & bottom fade masks */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-[#0B0D12] to-transparent z-10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#0B0D12] to-transparent z-10" />

          <div
            ref={scrollContainerRef}
            onScroll={(e) => {
              // Keep fractional accumulator synced with manual wheel/scrollbar position
              scrollPosRef.current = e.currentTarget.scrollTop;
            }}
            className="h-full overflow-y-auto studio-scroll px-6 sm:px-8 select-text"
          >
            <div
              style={{
                fontSize: `${cfg.fontSize}px`,
                lineHeight: 1.55,
                transform: cfg.mirror ? 'scaleX(-1)' : undefined,
                fontFamily:
                  "'Inter', 'Noto Sans Kannada', system-ui, -apple-system, sans-serif",
              }}
              className="pt-14 pb-44 text-[#F8FAFC] font-medium whitespace-pre-wrap text-center tracking-[-0.01em]"
            >
              {cfg.script.trim() ||
                'Click "Edit Script" above to paste your English or ಕನ್ನಡ script.'}
            </div>
          </div>
        </div>
      )}

      {/* Playback & Tuning Controls */}
      {showControls && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 bg-[#121620]/95 border-t border-[#252B3B] shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMode('read');
                setPlaying((p) => !p);
              }}
              className={`flex items-center gap-1.5 h-7 px-2.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                playing
                  ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              }`}
            >
              {playing ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              {playing ? 'Pause' : 'Start Scroll'}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              title="Restart script from top (R)"
              aria-label="Restart teleprompter"
              className="flex items-center justify-center h-7 w-7 rounded bg-[#191E2A] hover:bg-[#232A3A] text-[#CBD5E1] border border-[#2A3142] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-[#B8C0CC]">
            <span>Speed</span>
            <input
              type="range"
              min={10}
              max={140}
              step={2}
              value={cfg.speedPxPerSec}
              onChange={(e) => update({ speedPxPerSec: Number(e.target.value) })}
              className="studio-slider w-16 sm:w-20"
            />
            <span className="font-mono tabular-nums text-[#E5E7EB] w-7 text-right">
              {cfg.speedPxPerSec}
            </span>
          </label>

          <label className="flex items-center gap-1.5 text-[11px] text-[#B8C0CC]">
            <span>Size</span>
            <input
              type="range"
              min={18}
              max={56}
              step={2}
              value={cfg.fontSize}
              onChange={(e) => update({ fontSize: Number(e.target.value) })}
              className="studio-slider w-14 sm:w-16"
            />
            <span className="font-mono tabular-nums text-[#E5E7EB] w-6 text-right">
              {cfg.fontSize}
            </span>
          </label>

          <label className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#B8C0CC]">
            <span>Opacity</span>
            <input
              type="range"
              min={0.45}
              max={0.98}
              step={0.02}
              value={cfg.opacity}
              onChange={(e) => update({ opacity: Number(e.target.value) })}
              className="studio-slider w-14"
            />
          </label>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => update({ showGuide: !cfg.showGuide })}
              title="Toggle eye-line reading highlight"
              className={`h-7 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                cfg.showGuide
                  ? 'bg-[#2563EB]/20 text-[#93C5FD] border-[#3B82F6]/45'
                  : 'bg-[#191E2A] text-[#9CA3AF] border-[#2A3142] hover:text-white'
              }`}
            >
              Guide
            </button>

            <button
              type="button"
              onClick={() => update({ mirror: !cfg.mirror })}
              title="Flip horizontally for glass teleprompter mirror"
              aria-label="Toggle mirror flip"
              className={`flex items-center gap-1 h-7 px-2 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                cfg.mirror
                  ? 'bg-[#2563EB]/20 text-[#93C5FD] border-[#3B82F6]/45'
                  : 'bg-[#191E2A] text-[#9CA3AF] border-[#2A3142] hover:text-white'
              }`}
            >
              <FlipHorizontal2 className="w-3 h-3" />
              Mirror
            </button>

            <label
              className="flex items-center gap-1.5 text-[11px] text-[#C6CDD9] cursor-pointer select-none pl-1 whitespace-nowrap"
              title="Automatically scroll script when you start video or voice recording"
            >
              <input
                type="checkbox"
                checked={cfg.autoStartWithRecord}
                onChange={(e) => update({ autoStartWithRecord: e.target.checked })}
                className="rounded border-[#394050] bg-[#0F1116] text-[#2563EB] focus:ring-0"
              />
              Auto-scroll on Rec
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
