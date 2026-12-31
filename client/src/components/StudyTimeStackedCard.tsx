import { useEffect, useMemo, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  ArrowUpRight,
  BookOpen,
  Clock,
  Flame,
  Palette,
  RotateCcw,
} from 'lucide-react';
import { useI18n } from '../i18n';
import type {
  StackedSeriesBar,
  StudyBucketKey,
  StudyTimeSummary,
} from '../types';

export interface StudyTimeStackedCardProps {
  summary: StudyTimeSummary | null;
  loading?: boolean;
  compact?: boolean;
  onOpenDocument?: (docId: string) => void;
  onNavigateModule?: (bucket: StudyBucketKey) => void;
  onReset?: () => void;
}

const CH = 110; // Above-baseline height (px)
const BH = 22; // Below-baseline height (px)
const LIFT = 2; // Gap above & below the 1px baseline
const SEG_GAP = 2; // Vertical gap between stacked segments
const TIP_W = 166; // Floating tooltip width (px)

const MODULE_META: Record<
  StudyBucketKey,
  { zh: string; en: string; color: string; monoPct: number; below?: boolean }
> = {
  reader: { zh: '文本閱讀器', en: 'Reader', color: '#3d7bff', monoPct: 100 },
  lexicon: { zh: '西夏辭書', en: 'Lexicon', color: '#d77bf2', monoPct: 78 },
  corpus: { zh: '語料與古籍', en: 'Corpus', color: '#ff7a1a', monoPct: 60 },
  gloss_syntax: { zh: '標註與句法', en: 'Gloss & UD', color: '#ffbe1a', monoPct: 44 },
  kb_notes: { zh: '筆記與知識庫', en: 'Notes & KB', color: '#34c759', monoPct: 30 },
  tools: { zh: '工具與檢索', en: 'Tools', color: '#e5484d', monoPct: 100, below: true },
};

const MODULE_ORDER: StudyBucketKey[] = [
  'reader',
  'lexicon',
  'corpus',
  'gloss_syntax',
  'kb_notes',
];

const DOC_COLORS = ['#3d7bff', '#d77bf2', '#ff7a1a', '#ffbe1a'];
const DOC_MONO_PCTS = [100, 78, 60, 44];
const BELOW_COLOR = '#e5484d';

function formatCompactDuration(seconds: number, isEn: boolean): string {
  const s = Math.max(0, Math.round(seconds));
  if (s === 0) return isEn ? '0m' : '0 分';
  if (s < 60) return isEn ? `${s}s` : `${s} 秒`;
  const totalMin = Math.floor(s / 60);
  if (totalMin < 60) return isEn ? `${totalMin}m` : `${totalMin} 分`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) return isEn ? `${h}h` : `${h} 時`;
  return isEn ? `${h}h ${m}m` : `${h}時${m}分`;
}

function formatHeroFigure(seconds: number, isEn: boolean): { value: string; unit: string } {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) {
    return { value: String(s), unit: isEn ? 'sec' : '秒' };
  }
  if (s < 3600) {
    const mins = Math.round(s / 60);
    return { value: String(mins), unit: isEn ? 'min' : '分鐘' };
  }
  const hrs = s / 3600;
  const val = hrs >= 100 ? Math.round(hrs).toLocaleString() : hrs.toFixed(1);
  return { value: val, unit: isEn ? 'hours' : '小時' };
}

function truncateLabel(text: string, max = 16): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function StudyTimeStackedCard({
  summary,
  loading,
  compact = false,
  onOpenDocument,
  onNavigateModule,
  onReset,
}: StudyTimeStackedCardProps) {
  const { isEn, t } = useI18n();
  const [st, setters] = useFieldState({
    period: 'day' as 'day' | 'week', dimension: 'modules' as 'modules' | 'docs', colourMode: 'on' as 'on' | 'off', hoveredIdx: null as number | null, plotWidth: 360, mounted: false,
  });
  const { period, dimension, colourMode, hoveredIdx, plotWidth, mounted } = st;
  const { setPeriod, setDimension, setColourMode, setHoveredIdx, setPlotWidth, setMounted } = setters;

  const plotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, [setMounted]);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 80) setPlotWidth(w);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [setPlotWidth]);

  // Build active dataset (bars, series order, colors, labels, totals)
  const dataset = useMemo(() => {
    if (!summary) {
      return {
        bars: [] as StackedSeriesBar[],
        totalSeconds: 0,
        startLabel: '',
        endLabel: '',
        seriesKeys: MODULE_ORDER as string[],
        getColor: (k: string) => MODULE_META[k as StudyBucketKey]?.color || '#3d7bff',
        getMonoPct: (k: string) => MODULE_META[k as StudyBucketKey]?.monoPct || 70,
        getLabel: (k: string) =>
          isEn
            ? MODULE_META[k as StudyBucketKey]?.en || k
            : MODULE_META[k as StudyBucketKey]?.zh || k,
        belowLabel: isEn ? 'Tools' : '工具檢索',
      };
    }

    if (dimension === 'modules') {
      const slice = period === 'day' ? summary.moduleSeries.day : summary.moduleSeries.week;
      return {
        bars: slice.bars,
        totalSeconds: slice.totalSeconds,
        startLabel: slice.startLabel,
        endLabel: slice.endLabel,
        seriesKeys: MODULE_ORDER as string[],
        getColor: (k: string) => MODULE_META[k as StudyBucketKey]?.color || '#3d7bff',
        getMonoPct: (k: string) => MODULE_META[k as StudyBucketKey]?.monoPct || 70,
        getLabel: (k: string) =>
          isEn
            ? MODULE_META[k as StudyBucketKey]?.en || k
            : MODULE_META[k as StudyBucketKey]?.zh || k,
        belowLabel: isEn ? 'Tools' : '工具檢索',
      };
    }

    const slice = period === 'day' ? summary.docSeries.day : summary.docSeries.week;
    const topIds = summary.docSeries.topDocIds;
    const labels = summary.docSeries.topDocLabels;
    return {
      bars: slice.bars,
      totalSeconds: slice.totalSeconds,
      startLabel: slice.startLabel,
      endLabel: slice.endLabel,
      seriesKeys: topIds,
      getColor: (k: string) => {
        const idx = topIds.indexOf(k);
        return DOC_COLORS[idx >= 0 ? idx % DOC_COLORS.length : 0];
      },
      getMonoPct: (k: string) => {
        const idx = topIds.indexOf(k);
        return DOC_MONO_PCTS[idx >= 0 ? idx % DOC_MONO_PCTS.length : 3];
      },
      getLabel: (k: string) => truncateLabel(labels[k] || k, 15),
      belowLabel: isEn ? 'Other papers' : '其他文章',
    };
  }, [summary, period, dimension, isEn]);

  const bars = dataset.bars;
  const n = Math.max(1, bars.length);

  // Adaptive Bencho column geometry
  const gap = Math.max(2, Math.min(6, (plotWidth - 3 * n) / Math.max(1, n - 1)));
  const bw = Math.max(3, (plotWidth - gap * (n - 1)) / n);
  const pitch = bw + gap;
  const radius = Math.min(2.5, bw / 2);

  // Max above & below for vertical scaling
  const { maxAbove, maxBelow } = useMemo(() => {
    let ma = 0;
    let mb = 0;
    for (const b of bars) {
      let sumAbove = 0;
      for (const k of dataset.seriesKeys) sumAbove += b.segments[k] || 0;
      if (sumAbove > ma) ma = sumAbove;
      if (b.belowSeconds > mb) mb = b.belowSeconds;
    }
    return { maxAbove: Math.max(ma, 60), maxBelow: Math.max(mb, 30) };
  }, [bars, dataset.seriesKeys]);

  // Precompute stacked segment geometry per column
  const columns = useMemo(() => {
    const usableAbove = CH - LIFT - 4;
    const usableBelow = BH - LIFT;
    return bars.map((bar, colIdx) => {
      const activeSegs: Array<{ key: string; seconds: number }> = [];
      for (const k of dataset.seriesKeys) {
        const sec = bar.segments[k] || 0;
        if (sec > 0) activeSegs.push({ key: k, seconds: sec });
      }
      const totalSegGaps = activeSegs.length > 1 ? (activeSegs.length - 1) * SEG_GAP : 0;
      const sumAbove = activeSegs.reduce((a, s) => a + s.seconds, 0);
      const rawStackH = sumAbove > 0 ? Math.max(4, (sumAbove / maxAbove) * (usableAbove - totalSegGaps)) : 0;

      let cursorBottom = LIFT;
      const placed = activeSegs.map((s) => {
        const h = Math.max(2.5, (s.seconds / Math.max(1, sumAbove)) * rawStackH);
        const item = {
          key: s.key,
          seconds: s.seconds,
          bottom: cursorBottom,
          height: h,
        };
        cursorBottom += h + SEG_GAP;
        return item;
      });

      const stackTopPx = activeSegs.length > 0 ? cursorBottom - SEG_GAP : 0;
      const belowH =
        bar.belowSeconds > 0
          ? Math.max(3.5, Math.min(usableBelow, (bar.belowSeconds / maxBelow) * usableBelow))
          : 0;

      const left = colIdx * pitch;
      // Ring bounds in plot coordinates (top=0..CH+1+BH)
      const hasAny = stackTopPx > 0 || belowH > 0;
      const topY = stackTopPx > 0 ? Math.max(0, CH - stackTopPx) : CH - 3;
      const botY = belowH > 0 ? CH + 1 + LIFT + belowH : CH + 4;

      return {
        bar,
        colIdx,
        left,
        placed,
        belowH,
        hasAny,
        ringTop: Math.max(0, topY - 3),
        ringHeight: Math.max(14, botY - topY + 6),
      };
    });
  }, [bars, dataset.seriesKeys, maxAbove, maxBelow, pitch]);

  const handlePointer = (clientX: number) => {
    const el = plotRef.current;
    if (!el || bars.length === 0) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const idx = Math.max(0, Math.min(bars.length - 1, Math.floor((x + gap / 2) / pitch)));
    setHoveredIdx(idx);
  };

  const activeCol = hoveredIdx !== null ? columns[hoveredIdx] || null : null;

  // Floating tooltip position (flips cleanly inside plotWidth)
  const tipLeft = useMemo(() => {
    if (!activeCol) return 0;
    const preferRight = activeCol.left + bw + 10;
    if (preferRight + TIP_W <= plotWidth + 4) return preferRight;
    return Math.max(0, activeCol.left - 10 - TIP_W);
  }, [activeCol, bw, plotWidth]);

  // Tooltip top breakdown items (top 3 above-baseline + below-baseline)
  const tooltipRows = useMemo(() => {
    if (!activeCol) return [];
    const rows = activeCol.placed
      .slice()
      .toSorted((a, b) => b.seconds - a.seconds)
      .slice(0, 3)
      .map((s) => ({
        key: s.key,
        label: dataset.getLabel(s.key),
        seconds: s.seconds,
        color: dataset.getColor(s.key),
        monoPct: dataset.getMonoPct(s.key),
        isBelow: false,
      }));
    if (activeCol.bar.belowSeconds > 0) {
      rows.push({
        key: '__below__',
        label: dataset.belowLabel,
        seconds: activeCol.bar.belowSeconds,
        color: BELOW_COLOR,
        monoPct: 100,
        isBelow: true,
      });
    }
    return rows;
  }, [activeCol, dataset]);

  const hero = formatHeroFigure(dataset.totalSeconds, isEn);
  const heroKey = `${dimension}-${period}-${hero.value}`;
  const isEmpty = !summary || dataset.totalSeconds === 0;

  // Right-side breakdown rows
  const moduleRows = useMemo(() => {
    if (!summary) return [];
    const periodTotal = Math.max(
      1,
      summary.modules.reduce(
        (acc, m) => acc + (period === 'day' ? m.periodDaySeconds : m.periodWeekSeconds),
        0,
      ),
    );
    return summary.modules.map((m) => {
      const secs = period === 'day' ? m.periodDaySeconds : m.periodWeekSeconds;
      return {
        ...m,
        periodSeconds: secs,
        pct: Math.round((secs / periodTotal) * 1000) / 10,
      };
    });
  }, [summary, period]);

  const docRows = useMemo(() => {
    if (!summary) return [];
    const periodTotal = Math.max(
      1,
      summary.documents.reduce(
        (acc, d) => acc + (period === 'day' ? d.periodDaySeconds : d.periodWeekSeconds),
        0,
      ),
    );
    return summary.documents
      .map((d) => {
        const secs = period === 'day' ? d.periodDaySeconds : d.periodWeekSeconds;
        const topIdx = summary.docSeries.topDocIds.indexOf(d.docId);
        return {
          ...d,
          periodSeconds: secs,
          pct: Math.round((secs / periodTotal) * 1000) / 10,
          color: topIdx >= 0 ? DOC_COLORS[topIdx % DOC_COLORS.length] : BELOW_COLOR,
          monoPct: topIdx >= 0 ? DOC_MONO_PCTS[topIdx % DOC_MONO_PCTS.length] : 100,
          isBelow: topIdx < 0,
        };
      })
      .toSorted((a, b) => b.periodSeconds - a.periodSeconds || b.totalSeconds - a.totalSeconds)
      .slice(0, compact ? 5 : 7);
  }, [summary, period, compact]);

  return (
    <div
      className="stb-shell"
      data-colour={colourMode}
      data-scrub={hoveredIdx !== null ? '' : undefined}
    >
      <div className={compact ? 'grid grid-cols-1 gap-3.5' : 'grid grid-cols-1 lg:grid-cols-12 gap-3.5'}>
        {/* Left: Bencho-Style Stacked Bars Card */}
        <div
          className={`stb-card ${compact ? '' : 'lg:col-span-7'}`}
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            backdropFilter: 'blur(var(--glass-blur))',
            WebkitBackdropFilter: 'blur(var(--glass-blur))',
          }}
        >
          {/* Card Header */}
          <div className="stb-head">
            <div className="min-w-0 flex-1 flex items-center gap-2">
              <span className="stb-title truncate">
                {dimension === 'modules'
                  ? t('研讀時間', 'Study Time')
                  : t('文章精讀', 'Paper Reading')}
              </span>
              {summary && summary.streakDays > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                  title={t('連續研讀天數', 'Active study streak')}
                >
                  <Flame className="w-3 h-3" />
                  {isEn ? `${summary.streakDays}d` : `${summary.streakDays} 天`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Dimension toggle: Modules / Papers */}
              <div className="stb-seg-ctl" role="tablist" aria-label="Dimension">
                <div
                  className="stb-thumb"
                  style={{
                    transform: dimension === 'docs' ? 'translateX(100%)' : 'translateX(0%)',
                  }}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={dimension === 'modules'}
                  className="stb-tab"
                  onClick={() => {
                    setDimension('modules');
                    setHoveredIdx(null);
                  }}
                >
                  {t('板塊', 'Modules')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dimension === 'docs'}
                  className="stb-tab"
                  onClick={() => {
                    setDimension('docs');
                    setHoveredIdx(null);
                  }}
                >
                  {t('文章', 'Papers')}
                </button>
              </div>

              {/* Period toggle: Day / Week */}
              <div className="stb-seg-ctl" role="tablist" aria-label="Period">
                <div
                  className="stb-thumb"
                  style={{
                    transform: period === 'week' ? 'translateX(100%)' : 'translateX(0%)',
                  }}
                />
                <button
                  type="button"
                  role="tab"
                  aria-selected={period === 'day'}
                  className="stb-tab"
                  onClick={() => {
                    setPeriod('day');
                    setHoveredIdx(null);
                  }}
                >
                  {t('按日', 'Day')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={period === 'week'}
                  className="stb-tab"
                  onClick={() => {
                    setPeriod('week');
                    setHoveredIdx(null);
                  }}
                >
                  {t('按週', 'Week')}
                </button>
              </div>

              {/* Colour / Mono toggle */}
              <button
                type="button"
                onClick={() => setColourMode((c) => (c === 'on' ? 'off' : 'on'))}
                className="stb-icon-btn"
                title={
                  colourMode === 'on'
                    ? t('切換為單色水墨模式', 'Switch to Monochrome Ink')
                    : t('切換為彩色堆疊模式', 'Switch to Colour Palette')
                }
                aria-label="Toggle color mode"
              >
                <Palette className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Animated KPI Figure + Today quick pill */}
          <div className="flex items-end justify-between gap-3">
            <div className="stb-figure" key={heroKey}>
              <span className="stb-num">
                {hero.value.split('').map((ch, idx) => (
                  <span
                    key={`${idx}-${ch}`}
                    className="stb-digit"
                    style={{ ['--i' as string]: idx }}
                  >
                    {ch}
                  </span>
                ))}
              </span>
              <span className="stb-unit">
                {hero.unit}{' '}
                <span className="opacity-70">
                  · {period === 'day' ? t('近 20 日', '20d') : t('近 20 週', '20w')}
                </span>
              </span>
            </div>

            {summary && (
              <div
                className="text-[11px] font-mono tabular-nums shrink-0 pb-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                {t('今日', 'Today')}{' '}
                <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                  {formatCompactDuration(summary.todaySeconds, isEn)}
                </span>
              </div>
            )}
          </div>

          {/* Stacked Bar Plot */}
          <div
            ref={plotRef}
            className="stb-plot"
            style={{
              height: `${CH + 1 + BH}px`,
              ['--stb-r' as string]: `${radius}px`,
              ['--stb-rr' as string]: `${radius + 3}px`,
            }}
            onPointerDown={(e) => handlePointer(e.clientX)}
            onPointerMove={(e) => handlePointer(e.clientX)}
            onPointerLeave={() => setHoveredIdx(null)}
          >
            {/* 1px Baseline */}
            <div className="stb-base" style={{ top: `${CH}px` }} />

            {/* Columns */}
            {columns.map((col) => {
              const isOn = hoveredIdx === col.colIdx;
              return (
                <div
                  key={col.bar.id}
                  className="stb-col"
                  data-on={isOn ? 'true' : undefined}
                  style={{
                    left: `${col.left}px`,
                    width: `${bw}px`,
                    height: `${CH + 1 + BH}px`,
                    ['--i' as string]: col.colIdx,
                  }}
                >
                  {/* Subtle empty placeholder tick when column has 0 activity */}
                  {!col.hasAny && (
                    <div
                      className="stb-idle-tick"
                      style={{
                        bottom: `${BH + 1 + LIFT}px`,
                        height: '2.5px',
                      }}
                    />
                  )}

                  {/* Above-baseline stacked bars */}
                  {col.placed.map((seg) => {
                    const color = dataset.getColor(seg.key);
                    const monoPct = dataset.getMonoPct(seg.key);
                    return (
                      <div
                        key={seg.key}
                        className="stb-bar"
                        style={{
                          bottom: `${BH + 1 + seg.bottom}px`,
                          height: mounted ? `${seg.height}px` : '0px',
                          ['--c' as string]: color,
                          ['--mono' as string]: `${monoPct}%`,
                        }}
                      />
                    );
                  })}

                  {/* Below-baseline segment (Tools or Other Papers) */}
                  {col.belowH > 0 && (
                    <div
                      className="stb-esc"
                      style={{
                        top: `${CH + 1 + LIFT}px`,
                        height: mounted ? `${col.belowH}px` : '0px',
                        ['--c' as string]: BELOW_COLOR,
                      }}
                    />
                  )}
                </div>
              );
            })}

            {/* Gliding Selection Ring */}
            {activeCol && (
              <div
                className="stb-ring"
                style={{
                  width: `${bw + 6}px`,
                  height: `${activeCol.ringHeight}px`,
                  transform: `translate3d(${activeCol.left - 3}px, ${activeCol.ringTop}px, 0)`,
                }}
              />
            )}

            {/* Floating Hover Tooltip */}
            {activeCol && (
              <div
                className="stb-tip"
                style={{
                  width: `${TIP_W}px`,
                  transform: `translate3d(${tipLeft}px, 4px, 0)`,
                }}
              >
                <div className="stb-tip-head">
                  <span className="truncate">{activeCol.bar.label}</span>
                  <b>{formatCompactDuration(activeCol.bar.totalSeconds, isEn)}</b>
                </div>
                {tooltipRows.length > 0 ? (
                  <div className="stb-tip-rows">
                    {tooltipRows.map((row) => (
                      <div key={row.key} className="stb-tip-row">
                        <span
                          className={`stb-swatch ${row.isBelow && colourMode === 'off' ? 'is-hatch' : ''}`}
                          style={{
                            ['--c' as string]: row.color,
                            ['--mono' as string]: `${row.monoPct}%`,
                          }}
                        />
                        <span className="stb-tip-name">{row.label}</span>
                        <b>{formatCompactDuration(row.seconds, isEn)}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] opacity-60 pt-0.5">
                    {t('當日暫無記錄', 'No activity')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Minimal 2-Endpoint Axis Row (exact Bencho style) */}
          <div className="stb-axis">
            <span>{dataset.startLabel || '—'}</span>
            {isEmpty && !loading && (
              <span className="text-[10.5px] opacity-75">
                {t('瀏覽各板塊與文章將自動累計時長', 'Tracks active reading automatically')}
              </span>
            )}
            <span>{dataset.endLabel || '—'}</span>
          </div>
        </div>

        {/* Right: Clean Companion Breakdown List (Modules or Top Papers) */}
        <div
          className={`stb-card ${compact ? '' : 'lg:col-span-5'}`}
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-hairline)',
            backdropFilter: 'blur(var(--glass-blur))',
            WebkitBackdropFilter: 'blur(var(--glass-blur))',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              {dimension === 'modules' ? (
                <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              ) : (
                <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              )}
              <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                {dimension === 'modules'
                  ? t('各板塊分佈', 'By Workspace')
                  : t('精讀文章排行', 'Top Papers')}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {t('累計', 'Total')}{' '}
                {summary ? formatCompactDuration(summary.allTimeSeconds, isEn) : '0m'}
              </span>
              {onReset && summary && summary.allTimeSeconds > 0 && (
                <button
                  type="button"
                  onClick={onReset}
                  className="p-1 rounded-md opacity-45 hover:opacity-100 transition cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={t('清空研讀時間紀錄', 'Reset study time log')}
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {dimension === 'modules' ? (
            <div className="space-y-1.5 flex-1">
              {moduleRows.map((row) => {
                const meta = MODULE_META[row.key];
                const clickable = Boolean(onNavigateModule);
                return (
                  <button
                    key={row.key}
                    type="button"
                    disabled={!clickable}
                    onClick={() => onNavigateModule?.(row.key)}
                    className={`group w-full text-left rounded-lg px-2.5 py-1.5 transition flex items-center gap-2.5 ${
                      clickable ? 'cursor-pointer hover:bg-white/[0.04]' : 'cursor-default'
                    }`}
                  >
                    <span
                      className={`stb-swatch shrink-0 ${meta.below && colourMode === 'off' ? 'is-hatch' : ''}`}
                      style={{
                        ['--c' as string]: meta.color,
                        ['--mono' as string]: `${meta.monoPct}%`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span
                          className="truncate font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {isEn ? meta.en : meta.zh}
                          {meta.below && (
                            <span
                              className="ml-1.5 text-[10px] font-normal opacity-55"
                              title={t('顯示於基線下方', 'Shown below baseline')}
                            >
                              ↓
                            </span>
                          )}
                        </span>
                        <span
                          className="font-mono tabular-nums text-[11.5px] shrink-0"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {formatCompactDuration(row.periodSeconds, isEn)}
                        </span>
                      </div>
                      <div
                        className="mt-1 h-[3px] rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, row.pct)}%`,
                            backgroundColor:
                              colourMode === 'on'
                                ? meta.color
                                : `color-mix(in srgb, var(--text-primary) ${meta.monoPct}%, transparent)`,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : docRows.length === 0 ? (
            <div
              className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3 text-[12px] gap-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              <BookOpen className="w-5 h-5 opacity-40" />
              <p className="m-0">
                {t('尚未記錄單篇文章閱讀時長', 'No per-paper reading logged yet')}
              </p>
              <p className="m-0 text-[11px] opacity-75">
                {t(
                  '在文本閱讀器中打開論文並研讀 15 秒以上即會自動出現於此。',
                  'Open any paper in the Reader to start tracking reading time.',
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 flex-1">
              {docRows.map((doc) => {
                const clickable = Boolean(onOpenDocument);
                return (
                  <button
                    key={doc.docId}
                    type="button"
                    disabled={!clickable}
                    onClick={() => onOpenDocument?.(doc.docId)}
                    className={`group w-full text-left rounded-lg px-2.5 py-1.5 transition flex items-center gap-2.5 ${
                      clickable ? 'cursor-pointer hover:bg-white/[0.04]' : 'cursor-default'
                    }`}
                  >
                    <span
                      className={`stb-swatch shrink-0 ${doc.isBelow && colourMode === 'off' ? 'is-hatch' : ''}`}
                      style={{
                        ['--c' as string]: doc.color,
                        ['--mono' as string]: `${doc.monoPct}%`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span
                          className="truncate font-medium script-safe"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {doc.title}
                        </span>
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span
                            className="font-mono tabular-nums text-[11.5px]"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {formatCompactDuration(doc.periodSeconds, isEn)}
                          </span>
                          {clickable && (
                            <ArrowUpRight
                              className="w-3 h-3 opacity-0 group-hover:opacity-80 transition-opacity"
                              style={{ color: 'var(--accent)' }}
                            />
                          )}
                        </span>
                      </div>
                      <div
                        className="mt-1 h-[3px] rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, doc.pct)}%`,
                            backgroundColor:
                              colourMode === 'on'
                                ? doc.color
                                : `color-mix(in srgb, var(--text-primary) ${doc.monoPct}%, transparent)`,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
