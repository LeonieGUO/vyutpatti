import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, PenTool, RotateCcw, Trash2 } from 'lucide-react';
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
  type ShapeIndex,
  type Stroke,
  type TangutCharMeta,
} from '../utils/mkpoliData';

interface TangutHandwritingPanelProps {
  onSelectChar: (ch: string) => void;
}

export function TangutHandwritingPanel({ onSelectChar }: TangutHandwritingPanelProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentRef = useRef<Stroke | null>(null);
  const indexesRef = useRef<ShapeIndex[]>([]);

  const [strokeCount, setStrokeCount] = useState(0);
  const [useStrokeWeight, setUseStrokeWeight] = useState(true);
  const [includeComponents, setIncludeComponents] = useState(false);
  const [loadedFaces, setLoadedFaces] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [strokeMap, setStrokeMap] = useState<Map<string, number>>(new Map());
  const [charMeta, setCharMeta] = useState<Map<string, TangutCharMeta>>(new Map());
  const [maskVersion, setMaskVersion] = useState(0);
  const [copiedChar, setCopiedChar] = useState<string | null>(null);
  const maskRef = useRef<Uint8Array>(new Uint8Array(32 * 32));

  // Progressive multi-font template loading + stroke counts + char glosses
  useEffect(() => {
    let alive = true;
    loadStrokeCounts()
      .then((m) => {
        if (alive) setStrokeMap(m);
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
        indexesRef.current = [indexShapes(parseShapes(firstBytes))];
        setLoadedFaces(1);
        setStatus('ready');
      } catch {
        if (alive) setStatus('failed');
        return;
      }
      for (const face of SHAPE_FACES.slice(1)) {
        try {
          const bytes = await loadShapeFaceBytes(face.file);
          if (!alive) return;
          await new Promise((r) => setTimeout(r, 0));
          if (!alive) return;
          indexesRef.current = [...indexesRef.current, indexShapes(parseShapes(bytes))];
          setLoadedFaces((n) => n + 1);
        } catch {
          // Non-fatal: keep already-loaded faces
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Subtle 田字格 guide lines
    ctx.save();
    ctx.strokeStyle = 'rgba(231, 201, 138, 0.14)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(rect.width / 2, 12);
    ctx.lineTo(rect.width / 2, rect.height - 12);
    ctx.moveTo(12, rect.height / 2);
    ctx.lineTo(rect.width - 12, rect.height / 2);
    ctx.stroke();
    ctx.restore();

    // Drawn ink strokes
    const inkColor = getComputedStyle(canvas).color || '#f4efe6';
    ctx.strokeStyle = inkColor;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4.5, rect.width / 44);

    const all = currentRef.current ? [...strokesRef.current, currentRef.current] : strokesRef.current;
    for (const stroke of all) {
      if (!stroke.length) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0][0], stroke[0][1]);
      for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i][0], stroke[i][1]);
      if (stroke.length === 1) ctx.lineTo(stroke[0][0] + 0.1, stroke[0][1]);
      ctx.stroke();
    }
  }, []);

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

  const recomputeMask = useCallback(() => {
    maskRef.current = rasterizeStrokes(strokesRef.current);
    setStrokeCount(strokesRef.current.length);
    setMaskVersion((v) => v + 1);
    paint();
  }, [paint]);

  const finishStroke = useCallback(() => {
    if (!currentRef.current) return;
    strokesRef.current = [...strokesRef.current, currentRef.current];
    currentRef.current = null;
    recomputeMask();
  }, [recomputeMask]);

  const handleUndo = useCallback(() => {
    if (currentRef.current) finishStroke();
    if (!strokesRef.current.length) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    recomputeMask();
  }, [finishStroke, recomputeMask]);

  const handleClear = useCallback(() => {
    currentRef.current = null;
    strokesRef.current = [];
    recomputeMask();
  }, [recomputeMask]);

  // Keyboard shortcuts (Cmd/Ctrl+Z undo, Escape clear)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select, [contenteditable]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (strokesRef.current.length) {
          e.preventDefault();
          handleUndo();
        }
      } else if (e.key === 'Escape' && strokesRef.current.length) {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleUndo, handleClear]);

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
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 2) return;
    currentRef.current.push(pt);
    paint();
  };

  const hits = useMemo(() => {
    void maskVersion;
    void loadedFaces;
    if (status !== 'ready' || !strokeCount || !indexesRef.current.length) return [];
    return rankEveryFace(indexesRef.current, maskRef.current, {
      limit: 60,
      strokes: useStrokeWeight ? strokeCount : 0,
      strokeCounts: strokeMap,
      includeComponents,
    });
  }, [status, strokeCount, maskVersion, loadedFaces, useStrokeWeight, strokeMap, includeComponents]);

  const handleCopy = (e: React.MouseEvent, ch: string) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(ch).catch(() => {});
    setCopiedChar(ch);
    setTimeout(() => setCopiedChar((prev) => (prev === ch ? null : prev)), 1200);
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-4 items-start">
        {/* Left: Drawing Canvas + Controls */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
              <PenTool className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              {t('手寫畫板（滑鼠／觸控板／觸控筆）', 'Drawing Pad (Mouse / Trackpad / Touch)')}
            </span>
            <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {t(`${strokeCount} 畫`, `${strokeCount} strokes`)}
            </span>
          </div>

          <div
            className="relative aspect-square w-full max-w-[310px] rounded-xl overflow-hidden select-none"
            style={{
              backgroundColor: 'rgba(10, 10, 14, 0.52)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'inset 0 2px 12px rgba(0,0,0,0.35)',
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onLostPointerCapture={finishStroke}
              className="block w-full h-full cursor-crosshair"
              style={{ touchAction: 'none', color: 'var(--text-primary)' }}
              aria-label={t('西夏文手寫查字畫板', 'Tangut handwriting drawing canvas')}
            />
            {strokeCount === 0 && (
              <div
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 text-center px-4"
                style={{ color: 'var(--text-muted)' }}
              >
                <span className="text-[12.5px] font-medium opacity-75">
                  {t('在此手寫西夏字', 'Draw a Tangut character here')}
                </span>
                <span className="text-[10.5px] opacity-60">
                  {t('支援多字體 Chamfer 輪廓＋方向場即時辨識', 'Multi-font Chamfer & 8-direction matching')}
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokeCount === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
              style={{
                backgroundColor: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
              title="⌘Z / Ctrl+Z"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('復原一筆', 'Undo')}
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokeCount === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
              style={{
                backgroundColor: 'rgba(255,255,255,0.05)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
              title="Esc"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t('清空畫板', 'Clear')}
            </button>

            <span
              className="ml-auto text-[10.5px] px-2 py-0.5 rounded-md font-mono"
              style={{
                backgroundColor: status === 'ready' ? 'rgba(52, 211, 153, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                color: status === 'ready' ? '#6ee7b7' : '#fcd34d',
              }}
            >
              {status === 'loading' ? (
                <span className="inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {t('載入模板…', 'Loading…')}
                </span>
              ) : status === 'failed' ? (
                t('模板載入失敗', 'Failed')
              ) : (
                t(`${loadedFaces}/${SHAPE_FACES.length} 字體模板`, `${loadedFaces}/${SHAPE_FACES.length} faces`)
              )}
            </span>
          </div>

          {/* Options */}
          <div className="space-y-1.5 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useStrokeWeight}
                onChange={(e) => setUseStrokeWeight(e.target.checked)}
                className="accent-amber-400"
              />
              <span>
                {t(
                  `筆畫數軟加權（當前 ${strokeCount || '—'} 畫，僅調整排序不排除候選）`,
                  `Soft stroke-count weighting (${strokeCount || '—'} strokes)`,
                )}
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeComponents}
                onChange={(e) => setIncludeComponents(e.target.checked)}
                className="accent-amber-400"
              />
              <span>{t('包含西夏部件（U+18800–18AFF）', 'Include Tangut components (U+18800–18AFF)')}</span>
            </label>
          </div>
        </div>

        {/* Right: Live Ranked Candidates */}
        <div className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
            <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
              {t('候選西夏字（點擊即刻進入辭書查詢）', 'Candidate Characters (Click to lookup in lexicon)')}
            </span>
            {hits.length > 0 && (
              <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Top {hits.length}
              </span>
            )}
          </div>

          {hits.length === 0 ? (
            <div
              className="rounded-xl p-8 text-center text-[12px] space-y-1.5"
              style={{
                backgroundColor: 'rgba(255,255,255,0.02)',
                border: '1px dashed var(--border-hairline)',
                color: 'var(--text-muted)',
              }}
            >
              <div>
                {status === 'loading'
                  ? t('正在離線載入並索引 32×32 西夏字形距離場模板…', 'Loading & indexing 32×32 Tangut shape templates…')
                  : t('在左側畫板寫下筆畫，此處將即時呈現最接近的西夏字候選。', 'Draw strokes on the pad to see ranked Tangut character matches.')}
              </div>
              <div className="text-[11px] opacity-75">
                {t('純瀏覽器端運算 · 0 Token · 離線可用', '100% client-side · 0 Token · Works offline')}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2 max-h-[420px] overflow-y-auto pr-1">
              {hits.map((hit, idx) => {
                const meta = charMeta.get(hit.char);
                const strokes = strokeMap.get(hit.char);
                const gloss = meta ? meta.zh || meta.en : '';
                const reading = meta?.gx || meta?.ghc || '';
                return (
                  <div
                    key={hit.char}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectChar(hit.char)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectChar(hit.char);
                      }
                    }}
                    className="group relative rounded-xl p-2 text-center cursor-pointer transition hover:-translate-y-0.5"
                    style={{
                      backgroundColor: idx === 0 ? 'rgba(231, 201, 138, 0.11)' : 'rgba(255, 255, 255, 0.03)',
                      border: idx === 0 ? '1px solid rgba(231, 201, 138, 0.42)' : '1px solid var(--border-hairline)',
                    }}
                    title={`${hit.char}${reading ? ` [${reading}]` : ''}${gloss ? ` · ${gloss}` : ''}${strokes ? ` (${strokes}畫)` : ''}`}
                  >
                    <button
                      type="button"
                      onClick={(e) => handleCopy(e, hit.char)}
                      className="absolute top-1 right-1 p-1 rounded opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      style={{
                        backgroundColor: 'rgba(0,0,0,0.45)',
                        color: copiedChar === hit.char ? '#6ee7b7' : 'var(--text-secondary)',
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
        </div>
      </div>

      {/* Attribution Footer */}
      <div
        className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        style={{ borderTop: '1px solid var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <span>
          {t(
            '手寫辨識演算法與多字體 32×32 輪廓模板移植自 mkpoli/tangut-input（MIT 授權）。',
            'Handwriting matcher & 32×32 multi-font shape templates adapted from mkpoli/tangut-input (MIT License).',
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
