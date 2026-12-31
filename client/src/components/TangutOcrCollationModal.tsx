import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  FileCode2,
  GitCompareArrows,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { saveTangutCollateFeedbackApi } from '../api';
import { useModalEscape } from '../hooks/useModalEscape';
import type { DualCollateLine, DualCollateResult, DualCollateToken } from '../types';

interface EditableToken extends DualCollateToken {
  resolved: boolean;
}

interface EditableLine extends Omit<DualCollateLine, 'tokens'> {
  tokens: EditableToken[];
  excluded?: boolean;
}

interface TangutOcrCollationModalProps {
  open: boolean;
  sourceName: string;
  data: DualCollateResult | null;
  referenceLines?: Array<{ label?: string; text: string }>;
  confirmLabel?: string;
  exportingTex?: boolean;
  onExportTex?: (
    layoutMode: 'flow' | 'absolute',
    lines: Array<{
      page: number;
      vertical: boolean;
      bbox: [number, number, number, number];
      pageWidth?: number;
      pageHeight?: number;
      text: string;
    }>,
  ) => void | Promise<void>;
  onClose: () => void;
  onConfirm: (finalText: string, stats: { totalChars: number; agreeChars: number; resolvedDiffs: number; savedFeedback?: number }) => void;
}

export function TangutOcrCollationModal({
  open,
  sourceName,
  data,
  referenceLines,
  confirmLabel,
  exportingTex,
  onExportTex,
  onClose,
  onConfirm,
}: TangutOcrCollationModalProps) {
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [activeSlot, setActiveSlot] = useState<{ lineIdx: number; tokIdx: number } | null>(null);
  const [customChar, setCustomChar] = useState('');
  const [saveFeedback, setSaveFeedback] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) {
      setLines([]);
      setActiveSlot(null);
      return;
    }
    const initLines: EditableLine[] = data.lines.map((ln) => ({
      ...ln,
      tokens: ln.tokens.map((tk) => ({
        ...tk,
        resolved: tk.status === 'agree',
      })),
    }));
    setLines(initLines);

    // Auto-focus the very first disagreed token so the scholar can adjudicate immediately
    let firstDiff: { lineIdx: number; tokIdx: number } | null = null;
    for (let li = 0; li < initLines.length && !firstDiff; li += 1) {
      for (let ti = 0; ti < initLines[li].tokens.length; ti += 1) {
        if (initLines[li].tokens[ti].status !== 'agree') {
          firstDiff = { lineIdx: li, tokIdx: ti };
          break;
        }
      }
    }
    setActiveSlot(firstDiff);
    setCustomChar('');
  }, [data]);

  const stats = useMemo(() => {
    let total = 0;
    let agree = 0;
    let totalDiffs = 0;
    let unresolved = 0;
    for (const ln of lines) {
      if (ln.excluded) continue;
      for (const tk of ln.tokens) {
        total += 1;
        if (tk.status === 'agree') agree += 1;
        else {
          totalDiffs += 1;
          if (!tk.resolved) unresolved += 1;
        }
      }
    }
    const agreementPct = total > 0 ? ((agree / total) * 100).toFixed(1) : '0.0';
    return { total, agree, totalDiffs, unresolved, resolvedDiffs: totalDiffs - unresolved, agreementPct };
  }, [lines]);

  const finalText = useMemo(
    () =>
      lines
        .filter((ln) => !ln.excluded)
        .map((ln) => ln.tokens.map((tk) => tk.selected).join(''))
        .filter(Boolean)
        .join('\n'),
    [lines],
  );

  // Rapid keyboard adjudication shortcuts when not typing in an input field
  useEffect(() => {
    if (!open || !data || !activeSlot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const ln = lines[activeSlot.lineIdx];
      const tk = ln?.tokens[activeSlot.tokIdx];
      if (!ln || !tk) return;
      if (e.key === '1') {
        e.preventDefault();
        applyChoice(activeSlot.lineIdx, activeSlot.tokIdx, tk.charA);
      } else if (e.key === '2' && data.mixocrAvailable) {
        e.preventDefault();
        applyChoice(activeSlot.lineIdx, activeSlot.tokIdx, tk.charB);
      } else if (e.key === '0') {
        e.preventDefault();
        applyChoice(activeSlot.lineIdx, activeSlot.tokIdx, '□');
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        applyChoice(activeSlot.lineIdx, activeSlot.tokIdx, '');
      } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
        e.preventDefault();
        const next = findNextUnresolved(lines, activeSlot.lineIdx, activeSlot.tokIdx);
        if (next) {
          setActiveSlot(next);
          setCustomChar('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useModalEscape(open, onClose, saving);

  if (!open || !data) return null;

  const findNextUnresolved = (
    curLines: EditableLine[],
    fromLine: number,
    fromTok: number,
  ): { lineIdx: number; tokIdx: number } | null => {
    for (let li = fromLine; li < curLines.length; li += 1) {
      if (curLines[li].excluded) continue;
      const startT = li === fromLine ? fromTok + 1 : 0;
      for (let ti = startT; ti < curLines[li].tokens.length; ti += 1) {
        if (!curLines[li].tokens[ti].resolved) return { lineIdx: li, tokIdx: ti };
      }
    }
    for (let li = 0; li <= fromLine; li += 1) {
      if (curLines[li].excluded) continue;
      const endT = li === fromLine ? fromTok : curLines[li].tokens.length;
      for (let ti = 0; ti < endT; ti += 1) {
        if (!curLines[li].tokens[ti].resolved) return { lineIdx: li, tokIdx: ti };
      }
    }
    return null;
  };

  const applyChoice = (lineIdx: number, tokIdx: number, value: string) => {
    const nextLines = lines.map((ln, li) => {
      if (li !== lineIdx) return ln;
      return {
        ...ln,
        tokens: ln.tokens.map((tk, ti) =>
          ti === tokIdx ? { ...tk, selected: value, resolved: true } : tk,
        ),
      };
    });
    setLines(nextLines);
    setCustomChar('');
    const next = findNextUnresolved(nextLines, lineIdx, tokIdx);
    setActiveSlot(next);
  };

  const handleBulkPick = (which: 'a' | 'b') => {
    setLines((prev) =>
      prev.map((ln) => ({
        ...ln,
        tokens: ln.tokens.map((tk) =>
          tk.status === 'agree'
            ? tk
            : { ...tk, selected: which === 'a' ? tk.charA : tk.charB, resolved: true },
        ),
      })),
    );
    setActiveSlot(null);
  };

  const handleJumpNextDiff = () => {
    const startL = activeSlot ? activeSlot.lineIdx : 0;
    const startT = activeSlot ? activeSlot.tokIdx : -1;
    const next = findNextUnresolved(lines, startL, startT);
    if (next) {
      setActiveSlot(next);
      setCustomChar('');
    }
  };

  const handleConfirmClick = async () => {
    let savedFeedback: number | undefined;
    if (saveFeedback && lines.length > 0) {
      setSaving(true);
      try {
        const res = await saveTangutCollateFeedbackApi({
          sourceName,
          lines: lines
            .filter((ln) => !ln.excluded)
            .map((ln) => ({
              goldText: ln.tokens.map((tk) => tk.selected).join(''),
              textA: ln.textA,
              textB: ln.textB,
              vertical: ln.vertical,
              cropDataUrl: ln.cropDataUrl,
            })),
        });
        savedFeedback = res.savedLines;
      } catch {
        // Non-blocking: still send finalized text to Gloss Studio
      } finally {
        setSaving(false);
      }
    }
    onConfirm(finalText, {
      totalChars: stats.total,
      agreeChars: stats.agree,
      resolvedDiffs: stats.resolvedDiffs,
      savedFeedback,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.58)', backdropFilter: 'blur(6px)' }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-5xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        {/* Modal Header */}
        <div
          className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm font-bold m-0">
                雙引擎西夏文機器校勘台 · {sourceName}
              </h2>
            </div>
            <p className="text-[11px] m-0" style={{ color: 'var(--text-secondary)' }}>
              {data.engine}（耗時 {data.summary.seconds}s）· 點選任一字位即可比對原圖並裁決 A / B / BiLM 語境推薦 / 手動修訂
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            aria-label="關閉校勘台"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary & Quick Action Bar */}
        <div
          className="px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              共 <b>{stats.total}</b> 字
            </span>
            <span className="inline-flex items-center gap-1" style={{ color: 'var(--emerald)' }}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              共識 <b>{stats.agree}</b>（{stats.agreementPct}%）
            </span>
            <span
              className="inline-flex items-center gap-1"
              style={{ color: stats.unresolved > 0 ? '#ef4444' : 'var(--emerald)' }}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              待校分歧 <b>{stats.unresolved}</b> / {stats.totalDiffs}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {stats.unresolved > 0 && (
              <button
                type="button"
                onClick={handleJumpNextDiff}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.1)',
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                  color: '#ef4444',
                }}
              >
                <span>下一個分歧字</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleBulkPick('a')}
              className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              分歧全選 {data.engineAName || 'Vyutpatti v4.0'}
            </button>
            {data.mixocrAvailable && (
              <button
                type="button"
                onClick={() => handleBulkPick('b')}
                className="px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                分歧全選 tangut-mixocr
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Lines List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {lines.map((ln, li) => {
            const isLineActive = !ln.excluded && activeSlot?.lineIdx === li;
            const activeTok = isLineActive && activeSlot ? ln.tokens[activeSlot.tokIdx] : null;
            const refLine = referenceLines?.[li];
            return (
              <div
                key={`${ln.page}-${ln.lineIndex}`}
                className="rounded-xl border p-3.5 space-y-2.5 transition"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: isLineActive ? 'var(--accent)' : 'var(--border-subtle)',
                  opacity: ln.excluded ? 0.48 : 1,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      第 {ln.page} 頁 · 第 {ln.lineIndex + 1} {ln.vertical ? '列' : '行'}
                      {refLine?.label ? `（${refLine.label}）` : ''}
                    </span>
                    <span>{ln.vertical ? '豎排 · 逐字正立切片' : '橫排 · 逐字切片'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLines((prev) =>
                          prev.map((row, idx) => (idx === li ? { ...row, excluded: !row.excluded } : row)),
                        );
                        if (activeSlot?.lineIdx === li) setActiveSlot(null);
                      }}
                      className="px-2 py-0.5 rounded border text-[10.5px] cursor-pointer hover:opacity-85"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: ln.excluded ? 'rgba(231, 201, 138, 0.16)' : 'transparent',
                        color: ln.excluded ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {ln.excluded ? '恢復此列' : '排除此列'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                    {refLine?.text && (
                      <span style={{ color: 'var(--accent)' }} title="本葉右側既有錄文對照">
                        既有錄文: {refLine.text}
                      </span>
                    )}
                    <span>A({data.engineAName?.match(/v\d+\.\d+/)?.[0] || 'v3.2'}): {ln.textA || '—'}</span>
                    {data.mixocrAvailable && <span>B(mixocr): {ln.textB || '—'}</span>}
                  </div>
                </div>

                {/* Only show horizontal full-line banner if per-character upright slices are absent */}
                {!ln.vertical && ln.cropDataUrl && !ln.tokens.some((tk) => tk.glyphCropDataUrl) && (
                  <div
                    className="rounded-lg border p-2 overflow-x-auto"
                    style={{ backgroundColor: '#ffffff', borderColor: 'var(--border-subtle)' }}
                  >
                    <img
                      src={ln.cropDataUrl}
                      alt={`第 ${ln.page} 頁第 ${ln.lineIndex + 1} 行原圖`}
                      className="max-h-20 block"
                    />
                  </div>
                )}

                {/* Aligned Upright Per-Character Slice Cards */}
                <div className="flex flex-wrap gap-2 items-start">
                  {ln.tokens.map((tk, ti) => {
                    const selectedNow = activeSlot?.lineIdx === li && activeSlot?.tokIdx === ti;
                    const isAgree = tk.status === 'agree';
                    const isResolvedDiff = !isAgree && tk.resolved;

                    let bg = 'rgba(16, 185, 129, 0.08)';
                    let bd = 'rgba(16, 185, 129, 0.32)';
                    let sub = '共識';
                    if (!isAgree && !isResolvedDiff) {
                      bg = 'rgba(239, 68, 68, 0.10)';
                      bd = 'rgba(239, 68, 68, 0.55)';
                      sub = `${tk.charA || '∅'}/${tk.charB || '∅'}`;
                    } else if (isResolvedDiff) {
                      bg = 'rgba(59, 130, 246, 0.12)';
                      bd = 'rgba(59, 130, 246, 0.55)';
                      sub = '已定';
                    }

                    return (
                      <button
                        key={ti}
                        type="button"
                        onClick={() => {
                          setActiveSlot(selectedNow ? null : { lineIdx: li, tokIdx: ti });
                          setCustomChar('');
                        }}
                        className="rounded-lg p-1.5 min-w-[56px] flex flex-col items-center text-center cursor-pointer transition hover:opacity-90"
                        style={{
                          backgroundColor: bg,
                          border: selectedNow ? '2px solid var(--accent)' : `1.5px solid ${bd}`,
                        }}
                        title={`第 ${ti + 1} 字 · A: ${tk.charA || '∅'} | B: ${tk.charB || '∅'}`}
                      >
                        {tk.glyphCropDataUrl && (
                          <div
                            className="w-12 h-12 rounded-md border mb-1 flex items-center justify-center overflow-hidden shrink-0"
                            style={{ backgroundColor: '#ffffff', borderColor: 'rgba(148, 163, 184, 0.35)' }}
                          >
                            <img
                              src={tk.glyphCropDataUrl}
                              alt={`第 ${ti + 1} 字正立原圖切片`}
                              className="max-w-full max-h-full object-contain block"
                            />
                          </div>
                        )}
                        <div className="text-xl leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {tk.selected || '∅'}
                        </div>
                        <div className="text-[10px] leading-tight" style={{ color: 'var(--text-secondary)' }}>
                          {sub}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Inline 4-Way Adjudication Popover with Zoomed Upright Glyph Slice */}
                {activeTok && activeSlot && (
                  <div
                    className="rounded-xl border p-3 space-y-2.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--accent)',
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {activeTok.glyphCropDataUrl && (
                          <div
                            className="w-20 h-20 rounded-xl border flex items-center justify-center overflow-hidden shrink-0 shadow-sm"
                            style={{ backgroundColor: '#ffffff', borderColor: 'rgba(148, 163, 184, 0.45)' }}
                            title="目前選中字位之原件正立放大切片"
                          >
                            <img
                              src={activeTok.glyphCropDataUrl}
                              alt={`第 ${activeSlot.tokIdx + 1} 字放大原圖`}
                              className="max-w-full max-h-full object-contain block"
                            />
                          </div>
                        )}
                        <div className="space-y-1">
                          <div className="text-xs font-semibold">
                            第 {activeSlot.tokIdx + 1} 字裁決
                            <span className="ml-2 font-normal" style={{ color: 'var(--text-secondary)' }}>
                              當前選中：<b className="text-lg">{activeTok.selected || '∅（刪除）'}</b>
                            </span>
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            點擊選項即自動定稿並跳至下一個分歧字 · 快捷鍵：1=v3.2 · 2=mixocr · 0=□ · Del=刪除 · →=下一個
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Engine A */}
                      <button
                        type="button"
                        onClick={() => applyChoice(li, activeSlot.tokIdx, activeTok.charA)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'rgba(231, 201, 138, 0.45)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span className="text-lg font-medium">{activeTok.charA || '∅'}</span>
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                          {data.engineAName || 'Vyutpatti-Tangut-OCR v5.1'}
                        </span>
                      </button>

                      {/* Engine B */}
                      {data.mixocrAvailable && (
                        <button
                          type="button"
                          onClick={() => applyChoice(li, activeSlot.tokIdx, activeTok.charB)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span className="text-lg font-medium">{activeTok.charB || '∅'}</span>
                          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            tangut-mixocr
                          </span>
                        </button>
                      )}

                      {/* Lacuna & Delete */}
                      <button
                        type="button"
                        onClick={() => applyChoice(li, activeSlot.tokIdx, '□')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <span>殘字 □</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => applyChoice(li, activeSlot.tokIdx, '')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>刪除此位</span>
                      </button>
                    </div>

                    {/* BiLM-v4 Bidirectional Contextual Suggestions */}
                    {activeTok.bilmCandidates.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          <Sparkles className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                          BiLM-v4 語境推薦：
                        </span>
                        {activeTok.bilmCandidates.map((cand, ci) => (
                          <button
                            key={`${cand.char}-${ci}`}
                            type="button"
                            onClick={() => applyChoice(li, activeSlot.tokIdx, cand.char)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs cursor-pointer hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <span className="text-base">{cand.char}</span>
                            <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              {Math.round(cand.prob * 100)}%
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Manual Override Input */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        type="text"
                        value={customChar}
                        onChange={(e) => setCustomChar(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customChar.trim()) {
                            applyChoice(li, activeSlot.tokIdx, customChar.trim());
                          }
                        }}
                        placeholder="兩者都不對？直接輸入正確西夏字（Enter 套用）…"
                        className="flex-1 rounded-lg border px-2.5 py-1.5 text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        disabled={!customChar.trim()}
                        onClick={() => applyChoice(li, activeSlot.tokIdx, customChar.trim())}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        套用自訂字
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={saveFeedback}
              onChange={(e) => setSaveFeedback(e.target.checked)}
            />
            <Database className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>同步將本次人工定稿存入本機私密校對集（用於後續微調，絕不上傳）</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {onExportTex && (
              <>
                <button
                  type="button"
                  disabled={Boolean(exportingTex) || !finalText.trim()}
                  onClick={() =>
                    void onExportTex(
                      'flow',
                      lines
                        .filter((ln) => !ln.excluded)
                        .map((ln) => ({
                          page: ln.page,
                          vertical: ln.vertical,
                          bbox: ln.bbox,
                          pageWidth: ln.pageWidth,
                          pageHeight: ln.pageHeight,
                          text: ln.tokens.map((tk) => tk.selected).join(''),
                        })),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer disabled:opacity-45 hover:opacity-90"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.14)',
                    borderColor: 'var(--border-accent)',
                    color: 'var(--accent)',
                  }}
                  title="匯出保留豎排／流式排版的可編譯 XeLaTeX (.tex)"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>{exportingTex ? '匯出中…' : '匯出排版 .tex'}</span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(exportingTex) || !finalText.trim()}
                  onClick={() =>
                    void onExportTex(
                      'absolute',
                      lines
                        .filter((ln) => !ln.excluded)
                        .map((ln) => ({
                          page: ln.page,
                          vertical: ln.vertical,
                          bbox: ln.bbox,
                          pageWidth: ln.pageWidth,
                          pageHeight: ln.pageHeight,
                          text: ln.tokens.map((tk) => tk.selected).join(''),
                        })),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer disabled:opacity-45 hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  title="匯出 1:1 TikZ 絕對座標覆蓋排版 XeLaTeX (.tex)"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>1:1 座標 .tex</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={saving || !finalText.trim()}
              onClick={() => void handleConfirmClick()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50 hover:opacity-90"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? '儲存並匯入中…' : confirmLabel || '確認定稿並送入 Gloss'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
