import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Delete,
  ExternalLink,
  Grid3x3,
  History,
  ImagePlus,
  Layers,
  Loader2,
  PenTool,
  Redo2,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import {
  indexShapes,
  loadShapeFaceBytes,
  loadStrokeCounts,
  loadTangutCharMeta,
  parseShapes,
  rankEveryFace,
  rasterizeStrokes,
  SHAPE_FACES,
  SHAPE_SIZE,
  type ShapeHit,
  type ShapeIndex,
  type Stroke,
  type TangutCharMeta,
} from '../utils/mkpoliData';

interface TangutHandwritingPanelProps {
  onSelectChar: (ch: string) => void;
  onSendToGloss?: (tangutText: string) => void;
}

type GuideStyle = 'nine' | 'cross' | 'none';
type StrokeFilterMode = 'all' | 'tight' | 'loose';

const HISTORY_KEY = 'vyutpatti:hw-history-v1';

function readHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 12) : [];
  } catch {
    return [];
  }
}

function writeHistory(list: string[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 12)));
  } catch {
    // ignore
  }
}

/** Tiny 32x32 ghost overlay rendering the user's normalized strokes on top of a candidate glyph */
function GhostOverlayCanvas({ mask }: { mask: Uint8Array | null }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, SHAPE_SIZE, SHAPE_SIZE);
    if (!mask || mask.length !== SHAPE_SIZE * SHAPE_SIZE) return;
    ctx.fillStyle = 'rgba(231, 201, 138, 0.42)';
    for (let y = 0; y < SHAPE_SIZE; y++) {
      for (let x = 0; x < SHAPE_SIZE; x++) {
        if (mask[y * SHAPE_SIZE + x]) ctx.fillRect(x, y, 1, 1);
      }
    }
  }, [mask]);
  return (
    <canvas
      ref={ref}
      width={SHAPE_SIZE}
      height={SHAPE_SIZE}
      className="pointer-events-none absolute inset-0 w-full h-full"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

export function TangutHandwritingPanel({ onSelectChar, onSendToGloss }: TangutHandwritingPanelProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const redoRef = useRef<Stroke[]>([]);
  const clearedBackupRef = useRef<Stroke[] | null>(null);
  const currentRef = useRef<Stroke | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const fallbackIndexesRef = useRef<ShapeIndex[]>([]);
  const reqIdRef = useRef(0);
  const canvasCssSizeRef = useRef(300);

  const [strokeCount, setStrokeCount] = useState(0);
  const [canRedo, setCanRedo] = useState(false);
  const [canRestoreClear, setCanRestoreClear] = useState(false);
  const [useStrokeWeight, setUseStrokeWeight] = useState(true);
  const [includeComponents, setIncludeComponents] = useState(false);
  const [partialMode, setPartialMode] = useState(false);
  const [guideStyle, setGuideStyle] = useState<GuideStyle>('nine');
  const [strokeFilter, setStrokeFilter] = useState<StrokeFilterMode>('all');

  // Tracing underlay (paste ⌘V / drop / upload manuscript crop)
  const [traceUrl, setTraceUrl] = useState<string | null>(null);
  const [traceOpacity, setTraceOpacity] = useState(0.38);
  const [showGhostOverlay, setShowGhostOverlay] = useState(true);

  // Compound builder mode (multi-char handwriting)
  const [compoundMode, setCompoundMode] = useState(false);
  const [compoundBuffer, setCompoundBuffer] = useState('');
  const [copiedBuffer, setCopiedBuffer] = useState(false);

  // Engine state
  const [loadedFaces, setLoadedFaces] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [ranking, setRanking] = useState(false);
  const [strokeMap, setStrokeMap] = useState<Map<string, number>>(new Map());
  const [charMeta, setCharMeta] = useState<Map<string, TangutCharMeta>>(new Map());
  const [rawHits, setRawHits] = useState<ShapeHit[]>([]);
  const [drawnMask, setDrawnMask] = useState<Uint8Array | null>(null);
  const [hoveredChar, setHoveredChar] = useState<string | null>(null);
  const [copiedChar, setCopiedChar] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>(() => readHistory());

  // Clean up object URL on unmount / change
  useEffect(() => {
    return () => {
      if (traceUrl) URL.revokeObjectURL(traceUrl);
    };
  }, [traceUrl]);

  // Progressive multi-font template loading inside off-thread Web Worker (with main-thread fallback)
  useEffect(() => {
    let alive = true;
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../utils/handwritingWorker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (e: MessageEvent) => {
        if (!alive) return;
        const msg = e.data;
        if (msg.type === 'faceLoaded') {
          setLoadedFaces(msg.loadedFaces);
          setStatus('ready');
        } else if (msg.type === 'ranked') {
          if (msg.reqId === reqIdRef.current) {
            setRawHits(msg.hits || []);
            setDrawnMask(msg.mask || null);
            setRanking(false);
          }
        }
      };
      worker.onerror = () => {
        workerRef.current = null;
      };
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }

    loadStrokeCounts()
      .then((m) => {
        if (!alive) return;
        setStrokeMap(m);
        if (workerRef.current) {
          workerRef.current.postMessage({ type: 'setStrokeCounts', entries: [...m.entries()] });
        }
      })
      .catch(() => {});

    loadTangutCharMeta()
      .then((m) => {
        if (alive) setCharMeta(m);
      })
      .catch(() => {});

    void (async () => {
      try {
        const firstBytes = await loadShapeFaceBytes(SHAPE_FACES[0].file);
        if (!alive) return;
        if (workerRef.current) {
          const copy = firstBytes.slice();
          workerRef.current.postMessage({ type: 'addFace', bytes: copy.buffer }, [copy.buffer]);
        } else {
          fallbackIndexesRef.current = [indexShapes(parseShapes(firstBytes))];
          setLoadedFaces(1);
          setStatus('ready');
        }
      } catch {
        if (alive) setStatus('failed');
        return;
      }

      for (const face of SHAPE_FACES.slice(1)) {
        try {
          const bytes = await loadShapeFaceBytes(face.file);
          if (!alive) return;
          if (workerRef.current) {
            const copy = bytes.slice();
            workerRef.current.postMessage({ type: 'addFace', bytes: copy.buffer }, [copy.buffer]);
          } else {
            await new Promise((r) => setTimeout(r, 0));
            if (!alive) return;
            fallbackIndexesRef.current = [
              ...fallbackIndexesRef.current,
              indexShapes(parseShapes(bytes)),
            ];
            setLoadedFaces((n) => n + 1);
          }
        } catch {
          // Non-fatal: keep already-loaded faces
        }
      }
    })();

    return () => {
      alive = false;
      if (worker) {
        worker.terminate();
      }
      workerRef.current = null;
    };
  }, []);

  // Trigger off-thread (or fallback) ranking whenever strokes / options / loadedFaces change
  const requestRank = useCallback(
    (strokes: Stroke[]) => {
      const nextId = ++reqIdRef.current;
      if (!strokes.length || status !== 'ready') {
        setRawHits([]);
        setDrawnMask(null);
        setRanking(false);
        return;
      }
      if (workerRef.current) {
        setRanking(true);
        workerRef.current.postMessage({
          type: 'rank',
          reqId: nextId,
          strokes,
          canvasSize: canvasCssSizeRef.current || 300,
          useStrokeWeight,
          includeComponents,
          partial: partialMode,
          limit: 60,
        });
      } else if (fallbackIndexesRef.current.length) {
        const mask = rasterizeStrokes(strokes, undefined, {
          partial: partialMode,
          canvasSize: canvasCssSizeRef.current || 300,
        });
        const ranked = rankEveryFace(fallbackIndexesRef.current, mask, {
          limit: 60,
          strokes: useStrokeWeight ? strokes.length : 0,
          strokeCounts: strokeMap,
          includeComponents,
          partial: partialMode,
        });
        setRawHits(ranked);
        setDrawnMask(mask);
      }
    },
    [status, useStrokeWeight, includeComponents, partialMode, strokeMap],
  );

  useEffect(() => {
    if (strokesRef.current.length > 0 && status === 'ready') {
      requestRank(strokesRef.current);
    }
  }, [loadedFaces, status, useStrokeWeight, includeComponents, partialMode, strokeMap, requestRank]);

  // Smooth Quadratic Bézier canvas renderer + 9-Grid / Rice-Grid guide
  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    canvasCssSizeRef.current = rect.width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const w = rect.width;
    const h = rect.height;
    const pad = 10;

    // Guide Grid (Nine-Palace + Rice diagonals | Cross | None)
    if (guideStyle !== 'none') {
      ctx.save();
      const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e7c98a';
      ctx.strokeStyle = accentColor;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (guideStyle === 'nine') {
        // 3×3 九宮格 (ideal for Tangut left-middle-right & top-middle-bottom structure)
        ctx.moveTo(w / 3, pad);
        ctx.lineTo(w / 3, h - pad);
        ctx.moveTo((w * 2) / 3, pad);
        ctx.lineTo((w * 2) / 3, h - pad);
        ctx.moveTo(pad, h / 3);
        ctx.lineTo(w - pad, h / 3);
        ctx.moveTo(pad, (h * 2) / 3);
        ctx.lineTo(w - pad, (h * 2) / 3);
      } else {
        ctx.moveTo(w / 2, pad);
        ctx.lineTo(w / 2, h - pad);
        ctx.moveTo(pad, h / 2);
        ctx.lineTo(w - pad, h / 2);
      }
      ctx.stroke();

      // Subtle diagonals (米字線) in nine-grid mode for Tangut oblique strokes
      if (guideStyle === 'nine') {
        ctx.globalAlpha = 0.09;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        ctx.moveTo(pad, pad);
        ctx.lineTo(w - pad, h - pad);
        ctx.moveTo(w - pad, pad);
        ctx.lineTo(pad, h - pad);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Drawn ink strokes (smooth quadratic Bézier curves; latest finished stroke subtly accented)
    const inkColor = getComputedStyle(canvas).color || '#f4efe6';
    const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e7c98a';
    const committed = strokesRef.current;
    const all = currentRef.current ? [...committed, currentRef.current] : committed;
    const baseWidth = Math.max(4.2, w / 48);

    all.forEach((stroke, sIdx) => {
      if (!stroke.length) return;
      const isLastCommitted = !currentRef.current && sIdx === committed.length - 1 && committed.length > 1;
      ctx.save();
      ctx.strokeStyle = isLastCommitted ? accentColor : inkColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = baseWidth;
      ctx.beginPath();
      if (stroke.length === 1) {
        ctx.moveTo(stroke[0][0], stroke[0][1]);
        ctx.lineTo(stroke[0][0] + 0.15, stroke[0][1]);
      } else if (stroke.length === 2) {
        ctx.moveTo(stroke[0][0], stroke[0][1]);
        ctx.lineTo(stroke[1][0], stroke[1][1]);
      } else {
        ctx.moveTo(stroke[0][0], stroke[0][1]);
        for (let i = 1; i < stroke.length - 1; i++) {
          const midX = (stroke[i][0] + stroke[i + 1][0]) / 2;
          const midY = (stroke[i][1] + stroke[i + 1][1]) / 2;
          ctx.quadraticCurveTo(stroke[i][0], stroke[i][1], midX, midY);
        }
        const last = stroke[stroke.length - 1];
        ctx.lineTo(last[0], last[1]);
      }
      ctx.stroke();
      ctx.restore();
    });
  }, [guideStyle]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    paint();
  }, [paint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(canvas);
    resizeCanvas();
    return () => ro.disconnect();
  }, [resizeCanvas]);

  useEffect(() => {
    paint();
  }, [guideStyle, paint]);

  const syncAfterStrokeChange = useCallback(() => {
    setStrokeCount(strokesRef.current.length);
    setCanRedo(redoRef.current.length > 0);
    paint();
    requestRank(strokesRef.current);
  }, [paint, requestRank]);

  const finishStroke = useCallback(() => {
    if (!currentRef.current) return;
    strokesRef.current = [...strokesRef.current, currentRef.current];
    currentRef.current = null;
    redoRef.current = [];
    clearedBackupRef.current = null;
    setCanRestoreClear(false);
    syncAfterStrokeChange();
  }, [syncAfterStrokeChange]);

  const handleUndo = useCallback(() => {
    if (currentRef.current) finishStroke();
    if (!strokesRef.current.length) return;
    const popped = strokesRef.current[strokesRef.current.length - 1];
    strokesRef.current = strokesRef.current.slice(0, -1);
    redoRef.current = [...redoRef.current, popped];
    syncAfterStrokeChange();
  }, [finishStroke, syncAfterStrokeChange]);

  const handleRedo = useCallback(() => {
    if (!redoRef.current.length) return;
    const restored = redoRef.current[redoRef.current.length - 1];
    redoRef.current = redoRef.current.slice(0, -1);
    strokesRef.current = [...strokesRef.current, restored];
    syncAfterStrokeChange();
  }, [syncAfterStrokeChange]);

  const handleClear = useCallback(() => {
    if (strokesRef.current.length > 0) {
      clearedBackupRef.current = strokesRef.current;
      setCanRestoreClear(true);
    }
    currentRef.current = null;
    strokesRef.current = [];
    redoRef.current = [];
    setHoveredChar(null);
    setStrokeFilter('all');
    syncAfterStrokeChange();
  }, [syncAfterStrokeChange]);

  const handleRestoreClear = useCallback(() => {
    if (!clearedBackupRef.current?.length) return;
    strokesRef.current = clearedBackupRef.current;
    clearedBackupRef.current = null;
    redoRef.current = [];
    setCanRestoreClear(false);
    syncAfterStrokeChange();
  }, [syncAfterStrokeChange]);

  // Apply secondary stroke-range filter on candidates
  const visibleHits = useMemo(() => {
    if (strokeFilter === 'all' || partialMode || strokeCount < 3) return rawHits;
    const tol = strokeFilter === 'tight' ? 1 : 3;
    return rawHits.filter((h) => {
      const rec = strokeMap.get(h.char);
      return !rec || Math.abs(rec - strokeCount) <= tol;
    });
  }, [rawHits, strokeFilter, partialMode, strokeCount, strokeMap]);

  const pushHistory = useCallback((ch: string) => {
    setHistory((prev) => {
      const next = [ch, ...prev.filter((x) => x !== ch)].slice(0, 12);
      writeHistory(next);
      return next;
    });
  }, []);

  const handlePickCandidate = useCallback(
    (ch: string) => {
      pushHistory(ch);
      if (compoundMode) {
        setCompoundBuffer((prev) => prev + ch);
        handleClear();
      } else {
        onSelectChar(ch);
      }
    },
    [compoundMode, handleClear, onSelectChar, pushHistory],
  );

  // Paste image for tracing underlay (⌘V / Ctrl+V)
  const applyTraceFile = useCallback((file: File | null) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    setTraceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, [contenteditable]')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            applyTraceFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [applyTraceFile]);

  // Keyboard shortcuts: ⌘Z undo, ⌘⇧Z redo, Esc clear, 1-9 quick pick candidate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select, [contenteditable]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          if (redoRef.current.length) {
            e.preventDefault();
            handleRedo();
          }
        } else if (strokesRef.current.length) {
          e.preventDefault();
          handleUndo();
        }
      } else if (e.key === 'Escape' && strokesRef.current.length) {
        e.preventDefault();
        handleClear();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key) && visibleHits.length > 0) {
        const idx = Number(e.key) - 1;
        if (visibleHits[idx]) {
          e.preventDefault();
          handlePickCandidate(visibleHits[idx].char);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleRedo, handleClear, visibleHits, handlePickCandidate]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !e.isPrimary || currentRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    currentRef.current = [getPoint(e)];
    paint();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!currentRef.current) return;
    const pt = getPoint(e);
    const last = currentRef.current[currentRef.current.length - 1];
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 2.2) return;
    currentRef.current.push(pt);
    paint();
  };

  const handleCopy = (e: React.MouseEvent, ch: string) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(ch).catch(() => {});
    setCopiedChar(ch);
    setTimeout(() => setCopiedChar((prev) => (prev === ch ? null : prev)), 1200);
  };

  const inspectedChar = hoveredChar && visibleHits.some((h) => h.char === hoveredChar)
    ? hoveredChar
    : visibleHits[0]?.char || null;
  const inspectedMeta = inspectedChar ? charMeta.get(inspectedChar) : undefined;
  const inspectedStrokes = inspectedChar ? strokeMap.get(inspectedChar) : undefined;

  return (
    <div className="space-y-3 pt-1">
      {/* Optional Multi-Character Compound Builder Strip */}
      {(compoundMode || compoundBuffer.length > 0) && (
        <div
          className="rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 border"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-accent)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[11px] font-medium shrink-0" style={{ color: 'var(--accent)' }}>
              {t('組詞暫存：', 'Compound:')}
            </span>
            {compoundBuffer ? (
              <span
                className="text-xl leading-none tracking-wider truncate"
                style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
              >
                {compoundBuffer}
              </span>
            ) : (
              <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                {t('點擊右側候選字可連續組詞並自動清板寫下一字', 'Click candidates to build a multi-character word')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!compoundBuffer}
              onClick={() => onSelectChar(compoundBuffer)}
              className="soft-cta inline-flex items-center gap-1 px-2.5 py-1 text-[11.5px] font-medium cursor-pointer disabled:opacity-40"
            >
              <Search className="w-3 h-3" />
              <span>{t('查複詞', 'Lookup')}</span>
            </button>
            {onSendToGloss && (
              <button
                type="button"
                disabled={!compoundBuffer}
                onClick={() => onSendToGloss(compoundBuffer)}
                className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11.5px] border cursor-pointer disabled:opacity-40"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <Sparkles className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                <span>Gloss</span>
              </button>
            )}
            <button
              type="button"
              disabled={!compoundBuffer}
              onClick={() => {
                navigator.clipboard?.writeText(compoundBuffer).catch(() => {});
                setCopiedBuffer(true);
                setTimeout(() => setCopiedBuffer(false), 1200);
              }}
              className="ghost-btn p-1.5 cursor-pointer disabled:opacity-40"
              title={t('複製組詞', 'Copy compound')}
            >
              {copiedBuffer ? (
                <Check className="w-3.5 h-3.5" style={{ color: 'var(--status-verified-fg)' }} />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              disabled={!compoundBuffer}
              onClick={() => setCompoundBuffer((s) => [...s].slice(0, -1).join(''))}
              className="ghost-btn p-1.5 cursor-pointer disabled:opacity-40"
              title={t('退格一字', 'Backspace')}
            >
              <Delete className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!compoundBuffer}
              onClick={() => setCompoundBuffer('')}
              className="ghost-btn p-1.5 cursor-pointer disabled:opacity-40"
              title={t('清空暫存', 'Clear buffer')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[316px_minmax(0,1fr)] gap-4 items-start">
        {/* Left: Drawing Canvas + Tracing + Controls */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
              <PenTool className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {t('手寫畫板', 'Drawing Pad')}
            </span>
            <div className="flex items-center gap-1.5">
              {/* Guide Grid Switcher */}
              <button
                type="button"
                onClick={() =>
                  setGuideStyle((g) => (g === 'nine' ? 'cross' : g === 'cross' ? 'none' : 'nine'))
                }
                className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] cursor-pointer"
                title={t('切換輔助格線（九宮格米字／田字格／無格線）', 'Cycle grid (9-palace / Cross / None)')}
              >
                <Grid3x3 className="w-3 h-3 opacity-75" />
                <span>
                  {guideStyle === 'nine'
                    ? t('九宮格', '9-Grid')
                    : guideStyle === 'cross'
                      ? t('田字格', 'Cross')
                      : t('無格', 'Blank')}
                </span>
              </button>
              <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {t(`${strokeCount} 畫`, `${strokeCount} str.`)}
              </span>
            </div>
          </div>

          {/* Theme-Safe Drawing Canvas (Supports Drag-and-Drop / ⌘V Tracing Underlay!) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0] || null;
              applyTraceFile(file);
            }}
            className="relative aspect-square w-full max-w-[316px] rounded-xl overflow-hidden select-none"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.14)',
            }}
          >
            {traceUrl && (
              <img
                src={traceUrl}
                alt="Tracing reference"
                className="pointer-events-none absolute inset-0 w-full h-full object-contain p-2"
                style={{ opacity: traceOpacity }}
              />
            )}
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onLostPointerCapture={finishStroke}
              className="relative z-10 block w-full h-full cursor-crosshair"
              style={{ touchAction: 'none', color: 'var(--text-primary)' }}
              aria-label={t('西夏文手寫查字畫板', 'Tangut handwriting drawing canvas')}
            />
            {strokeCount === 0 && !traceUrl && (
              <div
                className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center gap-1 text-center px-5"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="text-[12.5px] font-medium opacity-80">
                  {partialMode
                    ? t('在對應位置描寫殘字或局部部件', 'Draw the visible fragment in position')
                    : t('在此手寫西夏字', 'Draw a Tangut character here')}
                </span>
                <span className="text-[10.5px] opacity-65">
                  {t('支援滑鼠／觸控筆，或按 ⌘V 貼上寫本截圖臨摹', 'Mouse / stylus, or press ⌘V to paste a manuscript crop')}
                </span>
              </div>
            )}
          </div>

          {/* Tracing Underlay Opacity Control (when an image is loaded) */}
          {traceUrl && (
            <div
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11px] border"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <span className="shrink-0">{t('臨摹底圖', 'Underlay')}</span>
              <input
                type="range"
                min={15}
                max={80}
                value={Math.round(traceOpacity * 100)}
                onChange={(e) => setTraceOpacity(Number(e.target.value) / 100)}
                className="flex-1 accent-amber-400"
              />
              <span className="font-mono text-[10px] w-7 text-right">{Math.round(traceOpacity * 100)}%</span>
              <button
                type="button"
                onClick={() => setTraceUrl(null)}
                className="ghost-btn p-0.5 cursor-pointer"
                title={t('移除臨摹底圖', 'Remove underlay')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Action Toolbar: Undo / Redo / Clear / Restore / Trace Upload */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokeCount === 0}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
              title="⌘Z / Ctrl+Z"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{t('復原', 'Undo')}</span>
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="ghost-btn p-1.5 border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
              title={t('重做一筆 (⌘⇧Z)', 'Redo (⌘⇧Z)')}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokeCount === 0}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-subtle)' }}
              title="Esc"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('清空', 'Clear')}</span>
            </button>
            {canRestoreClear && strokeCount === 0 && (
              <button
                type="button"
                onClick={handleRestoreClear}
                className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border cursor-pointer"
                style={{
                  borderColor: 'var(--border-accent)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
                title={t('恢復剛才清空的畫稿', 'Restore cleared drawing')}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('恢復畫稿', 'Restore')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-medium border cursor-pointer"
              style={{
                borderColor: traceUrl ? 'var(--border-accent)' : 'var(--border-hairline)',
                backgroundColor: traceUrl ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                color: traceUrl ? 'var(--accent)' : 'var(--text-secondary)',
              }}
              title={t('上傳或按 ⌘V 貼上寫本字圖墊底臨摹', 'Upload or paste (⌘V) a manuscript image as tracing underlay')}
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{t('臨摹圖', 'Trace')}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                applyTraceFile(e.target.files?.[0] || null);
                e.target.value = '';
              }}
            />

            <span
              className="ml-auto text-[10.5px] px-2 py-0.5 rounded-md font-mono"
              style={{
                backgroundColor:
                  status === 'ready' ? 'var(--status-verified-bg)' : 'var(--status-warn-bg)',
                color: status === 'ready' ? 'var(--status-verified-fg)' : 'var(--status-warn-fg)',
              }}
            >
              {status === 'loading' ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {t('載入…', 'Loading…')}
                </span>
              ) : status === 'failed' ? (
                t('失敗', 'Failed')
              ) : (
                `${loadedFaces}/${SHAPE_FACES.length}`
              )}
            </span>
          </div>

          {/* Mode Toggle: Whole Character vs Partial / Damaged Manuscript Fragment */}
          <div className="apple-segmented grid grid-cols-2 text-[11.5px]">
            <button
              type="button"
              data-active={!partialMode}
              onClick={() => setPartialMode(false)}
              className="apple-segmented-item py-1 font-medium cursor-pointer"
              title={t('標準整字辨識（RRF 四字體融合＋±2 畫容差）', 'Full-character recognition (4-face RRF + ±2 stroke tolerance)')}
            >
              {t('整字辨識', 'Full Character')}
            </button>
            <button
              type="button"
              data-active={partialMode}
              onClick={() => setPartialMode(true)}
              className="apple-segmented-item py-1 font-medium cursor-pointer"
              title={t('殘卷／半字模式：保留畫板相對位置，降低未寫筆畫懲罰', 'Fragment / partial mode: preserves relative position & reduces undrawn-stroke penalty')}
            >
              {t('殘字／局部描摹', 'Partial / Fragment')}
            </button>
          </div>

          {/* Options */}
          <div className="space-y-1.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={compoundMode}
                onChange={(e) => setCompoundMode(e.target.checked)}
                className="accent-amber-400"
              />
              <span>{t('連續組詞模式（點選候選字後繼續寫下一字）', 'Multi-char compound mode')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useStrokeWeight}
                disabled={partialMode}
                onChange={(e) => setUseStrokeWeight(e.target.checked)}
                className="accent-amber-400 disabled:opacity-40"
              />
              <span className={partialMode ? 'opacity-50' : ''}>
                {t('筆畫容差加權（±2 畫內免罰，4 畫起生效）', 'Forgiving stroke weighting (±2 free, ≥4 str.)')}
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeComponents}
                onChange={(e) => setIncludeComponents(e.target.checked)}
                className="accent-amber-400"
              />
              <span>{t('包含西夏部件（U+18800–18AFF）', 'Include Tangut components')}</span>
            </label>
          </div>
        </div>

        {/* Right: Enlarged Inspector + Filter Bar + Live Ranked Candidates */}
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className="font-medium inline-flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <span>
                {compoundMode
                  ? t('候選西夏字（點擊或按 1–9 加入組詞）', 'Candidates (Click or press 1–9 to append)')
                  : t('候選西夏字（點擊或按 1–9 立即查詞）', 'Candidates (Click or press 1–9 to lookup)')}
              </span>
              {ranking && <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />}
            </span>

            {rawHits.length > 0 && !partialMode && strokeCount >= 3 && (
              <div className="flex items-center gap-1 text-[10.5px]">
                {(
                  [
                    { id: 'all' as const, label: t(`全部 (${rawHits.length})`, `All (${rawHits.length})`) },
                    { id: 'tight' as const, label: t(`±1 畫`, `±1 str.`) },
                    { id: 'loose' as const, label: t(`±3 畫`, `±3 str.`) },
                  ]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStrokeFilter(f.id)}
                    className="px-2 py-0.5 rounded-md cursor-pointer border transition"
                    style={{
                      backgroundColor: strokeFilter === f.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor: strokeFilter === f.id ? 'var(--border-accent)' : 'var(--border-hairline)',
                      color: strokeFilter === f.id ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Enlarged Hover / Top-Match Detail Inspector with Live Ghost Stroke Overlay */}
          {inspectedChar && (
            <div
              className="rounded-xl px-3.5 py-2.5 border flex items-center gap-3.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="relative w-14 h-14 rounded-lg flex items-center justify-center shrink-0 overflow-hidden border"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-accent)',
                }}
              >
                <span
                  className="text-[44px] leading-none select-none"
                  style={{
                    fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif",
                    color: 'var(--text-primary)',
                  }}
                >
                  {inspectedChar}
                </span>
                {showGhostOverlay && <GhostOverlayCanvas mask={drawnMask} />}
              </div>

              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  {(inspectedMeta?.gx || inspectedMeta?.ghc) && (
                    <span className="font-mono text-[13px] font-semibold" style={{ color: 'var(--accent)' }}>
                      {inspectedMeta.gx || inspectedMeta.ghc}
                    </span>
                  )}
                  {inspectedMeta?.lfw && (
                    <span
                      className="font-mono text-[10.5px] px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      L{inspectedMeta.lfw}
                    </span>
                  )}
                  {inspectedMeta?.fc && (
                    <span className="font-mono text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t(`四角 ${inspectedMeta.fc}`, `FC ${inspectedMeta.fc}`)}
                    </span>
                  )}
                  {inspectedStrokes && (
                    <span className="font-mono text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      {t(`${inspectedStrokes} 畫`, `${inspectedStrokes} str.`)}
                    </span>
                  )}
                </div>
                <div className="text-[12px] truncate" style={{ color: 'var(--text-primary)' }}>
                  {inspectedMeta?.zh || inspectedMeta?.en || `U+${inspectedChar.codePointAt(0)?.toString(16).toUpperCase()}`}
                </div>
                {inspectedMeta?.zh && inspectedMeta?.en && (
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {inspectedMeta.en}
                  </div>
                )}
              </div>

              <div className="flex flex-col items-end gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handlePickCandidate(inspectedChar)}
                  className="soft-cta px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                >
                  {compoundMode ? t('＋ 加入', '+ Add') : t('查詞 →', 'Lookup →')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGhostOverlay((v) => !v)}
                  className="ghost-btn inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] cursor-pointer"
                  style={{ color: showGhostOverlay ? 'var(--accent)' : 'var(--text-muted)' }}
                  title={t('切換手寫輪廓與標準字形重疊預覽', 'Toggle drawn-stroke ghost overlay')}
                >
                  <Layers className="w-3 h-3" />
                  <span>{showGhostOverlay ? t('疊圖：開', 'Overlay: On') : t('疊圖：關', 'Overlay: Off')}</span>
                </button>
              </div>
            </div>
          )}

          {visibleHits.length === 0 ? (
            <div
              className="rounded-xl p-8 text-center text-[12px] space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                border: '1px dashed var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <div>
                {status === 'loading'
                  ? t('正在背景執行緒載入並索引 4 套西夏字形距離場模板…', 'Loading & indexing 4 Tangut shape faces in Web Worker…')
                  : rawHits.length > 0
                    ? t('目前筆畫篩選條件下無候選字，請切換回「全部」。', 'No candidates within stroke range — switch back to All.')
                    : t('在左側畫板寫下筆畫，此處將即時呈現 RRF 四字體融合排序的西夏字候選。', 'Draw strokes on the pad to see RRF multi-font Tangut matches.')}
              </div>
              <div className="text-[11px] opacity-75">
                {t('Web Worker 背景運算 · IndexedDB 快取 · 0 Token · 離線可用', 'Web Worker · IndexedDB Cache · 0 Token · Offline')}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2 max-h-[380px] overflow-y-auto pr-1">
              {visibleHits.map((hit, idx) => {
                const meta = charMeta.get(hit.char);
                const strokes = strokeMap.get(hit.char);
                const gloss = meta ? meta.zh || meta.en : '';
                const reading = meta?.gx || meta?.ghc || '';
                const isInspected = inspectedChar === hit.char;
                return (
                  <div
                    key={hit.char}
                    role="button"
                    tabIndex={0}
                    onMouseEnter={() => setHoveredChar(hit.char)}
                    onFocus={() => setHoveredChar(hit.char)}
                    onClick={() => handlePickCandidate(hit.char)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePickCandidate(hit.char);
                      }
                    }}
                    className="group relative rounded-xl p-2 text-center cursor-pointer transition hover:-translate-y-0.5"
                    style={{
                      backgroundColor:
                        idx === 0 || isInspected ? 'var(--accent-soft)' : 'var(--bg-card)',
                      border:
                        idx === 0 || isInspected
                          ? '1px solid var(--border-accent)'
                          : '1px solid var(--border-hairline)',
                    }}
                    title={`${hit.char}${reading ? ` [${reading}]` : ''}${gloss ? ` · ${gloss}` : ''}${strokes ? ` (${strokes}畫)` : ''}`}
                  >
                    {idx < 9 && (
                      <span
                        className="absolute top-1 left-1.5 font-mono text-[9.5px] opacity-45"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {idx + 1}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleCopy(e, hit.char)}
                      className="absolute top-1 right-1 p-1 rounded opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        color: copiedChar === hit.char ? 'var(--status-verified-fg)' : 'var(--text-secondary)',
                      }}
                      title={t('複製字形', 'Copy glyph')}
                    >
                      {copiedChar === hit.char ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                    </button>

                    <div
                      className="text-[30px] leading-tight"
                      style={{ fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif", color: 'var(--text-primary)' }}
                    >
                      {hit.char}
                    </div>
                    {reading && (
                      <div className="text-[10.5px] font-mono truncate mt-0.5" style={{ color: 'var(--accent)' }}>
                        {reading}
                      </div>
                    )}
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {gloss || (strokes ? t(`${strokes}畫`, `${strokes} str.`) : `U+${hit.char.codePointAt(0)?.toString(16).toUpperCase()}`)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Recent Handwriting History Strip */}
          {history.length > 0 && (
            <div
              className="flex flex-wrap items-center gap-1.5 pt-2 border-t text-[11px]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span className="inline-flex items-center gap-1 mr-0.5" style={{ color: 'var(--text-muted)' }}>
                <History className="w-3 h-3" />
                <span>{t('最近手寫：', 'Recent:')}</span>
              </span>
              {history.map((ch) => (
                <button
                  key={`hist-${ch}`}
                  type="button"
                  onClick={() => handlePickCandidate(ch)}
                  className="ghost-btn px-2 py-0.5 text-[16px] leading-tight border cursor-pointer"
                  style={{
                    fontFamily: "'TangutN4694', 'Noto Serif Tangut', serif",
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                  title={charMeta.get(ch)?.zh || ch}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Attribution Footer */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <span>
          {t(
            '手寫辨識引擎採用 Vyutpatti 自研 64×64 逆向非線性密度歸一化（Inverse-NLN）＋ Zhang-Suen 中軸骨架四模態模板、Web Worker 異步運算、RRF 融合排名與局部殘字模式（字形源自開源字體 Noto Serif Tangut & Tangut N4694）。',
            'Powered by Vyutpatti 64×64 Inverse-NLN + Zhang-Suen medial-axis 4-mode templates, Web Worker async matching, RRF fusion & partial-fragment mode (open-source fonts: Noto Serif Tangut & Tangut N4694).',
          )}
        </span>
        <a
          href="https://tangut.mkpo.li/draw"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 hover:underline"
          style={{ color: 'var(--accent)' }}
        >
          <span>tangut.mkpo.li/draw</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
