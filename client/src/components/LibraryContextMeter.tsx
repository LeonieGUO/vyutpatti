import { useMemo, useState } from 'react';
import { Grid2x2, Layers, Palette, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n';
import type { LibraryCompositionSummary, LibraryMeterSegment } from '../types';

export interface LibraryContextMeterProps {
  summary: LibraryCompositionSummary | null;
  loading?: boolean;
  onRefresh?: () => void;
  onNavigate?: (target: NonNullable<LibraryMeterSegment['navTarget']>) => void;
}

const COLOUR_PALETTE = ['#3d7bff', '#d77bf2', '#ff7a1a', '#ffbe1a', '#34c759'];
// Bencho Mono ink steps (ordered by visual hierarchy)
const MONO_STEPS = [36, 54, 76, 100, 22];
const DOT_TOTAL = 200; // 20 x 10 dot matrix

function formatRecordCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(2)}K`;
  return String(Math.round(n));
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

/** Allocate exactly 200 dots across segments using largest-remainder, guaranteeing >=1 dot for any non-zero segment. */
function allocateDots(segments: LibraryMeterSegment[], total: number): number[] {
  if (!segments.length || total <= 0) return Array.from<number>({ length: DOT_TOTAL }).fill(-1);
  const nonZeroIdxs = segments.map((s, i) => (s.value > 0 ? i : -1)).filter((i) => i >= 0);
  if (!nonZeroIdxs.length) return Array.from<number>({ length: DOT_TOTAL }).fill(-1);

  const exact = segments.map((s) => (s.value / total) * DOT_TOTAL);
  const counts = segments.map((s, i) => (s.value > 0 ? Math.max(1, Math.floor(exact[i])) : 0));
  let used = counts.reduce((a, b) => a + b, 0);

  if (used < DOT_TOTAL) {
    const order = nonZeroIdxs
      .slice()
      .sort((a, b) => (exact[b] - Math.floor(exact[b])) - (exact[a] - Math.floor(exact[a])));
    let p = 0;
    while (used < DOT_TOTAL) {
      counts[order[p % order.length]] += 1;
      used += 1;
      p += 1;
    }
  } else if (used > DOT_TOTAL) {
    const order = nonZeroIdxs.slice().sort((a, b) => counts[b] - counts[a]);
    let p = 0;
    while (used > DOT_TOTAL && p < 400) {
      const idx = order[p % order.length];
      if (counts[idx] > 1) {
        counts[idx] -= 1;
        used -= 1;
      }
      p += 1;
    }
  }

  const out: number[] = [];
  for (let i = 0; i < counts.length; i++) {
    for (let k = 0; k < counts[i]; k++) out.push(i);
  }
  while (out.length < DOT_TOTAL) out.push(-1);
  return out.slice(0, DOT_TOTAL);
}

export function LibraryContextMeter({
  summary,
  loading,
  onRefresh,
  onNavigate,
}: LibraryContextMeterProps) {
  const { isEn, t } = useI18n();
  const [metric, setMetric] = useState<'records' | 'storage'>('records');
  const [styleMode, setStyleMode] = useState<'bar' | 'field'>('bar');
  const [mono, setMono] = useState(false);
  const [hotId, setHotId] = useState<string | null>(null);
  const [wave, setWave] = useState<'a' | 'b'>('a');

  const activeSlice = useMemo(() => {
    if (!summary) return { total: 0, segments: [] as LibraryMeterSegment[] };
    if (metric === 'records') {
      return { total: summary.records.total, segments: summary.records.segments };
    }
    return { total: summary.storage.totalBytes, segments: summary.storage.segments };
  }, [summary, metric]);

  const segments = activeSlice.segments;
  const total = activeSlice.total;
  const visibleSegments = useMemo(() => segments.filter((s) => s.value > 0), [segments]);
  const hotSeg = useMemo(
    () => (hotId ? segments.find((s) => s.id === hotId) || null : null),
    [hotId, segments],
  );

  const dotOwners = useMemo(() => allocateDots(segments, total), [segments, total]);

  const heroPrimary = useMemo(() => {
    if (hotSeg) {
      return metric === 'records' ? formatRecordCount(hotSeg.value) : formatByteSize(hotSeg.value);
    }
    return metric === 'records' ? formatRecordCount(total) : formatByteSize(total);
  }, [hotSeg, metric, total]);

  const heroSuffix = useMemo(() => {
    if (hotSeg) {
      const label = isEn ? hotSeg.labelEn : hotSeg.labelZh;
      return `${label} · ${hotSeg.sharePct.toFixed(1)}%`;
    }
    return metric === 'records'
      ? t('總語料與辭書條目', 'total records')
      : t('全庫磁碟佔用', 'total library size');
  }, [hotSeg, isEn, metric, t]);

  const toggleMetric = () => {
    setHotId(null);
    setWave((w) => (w === 'a' ? 'b' : 'a'));
    setMetric((m) => (m === 'records' ? 'storage' : 'records'));
  };

  return (
    <div
      className="ctx-card"
      data-mono={mono ? 'true' : undefined}
      data-wave={wave}
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-hairline)',
        backdropFilter: 'blur(var(--glass-blur))',
        WebkitBackdropFilter: 'blur(var(--glass-blur))',
      }}
    >
      {/* Header: Title + Style/Colour Icons + Bencho High-Contrast Action Pill */}
      <div className="ctx-head">
        <div className="min-w-0 flex items-center gap-2">
          <span className="ctx-title truncate">
            {t('資料庫數據佔比', 'Library Composition')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Style toggle: Bar vs 20x10 Field */}
          <button
            type="button"
            onClick={() => {
              setHotId(null);
              setStyleMode((m) => (m === 'bar' ? 'field' : 'bar'));
            }}
            className="ctx-icon-btn"
            title={
              styleMode === 'bar'
                ? t('切換為 20×10 點陣視圖（Field）', 'Switch to 20×10 Dot Matrix (Field)')
                : t('切換為比例條視圖（Bar）', 'Switch to Segmented Bar')
            }
            aria-label="Toggle Bar or Field view"
          >
            {styleMode === 'bar' ? <Grid2x2 className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
          </button>

          {/* Colour vs Mono toggle */}
          <button
            type="button"
            onClick={() => setMono((v) => !v)}
            className="ctx-icon-btn"
            title={
              mono
                ? t('切換為彩色調色盤', 'Switch to Colour Palette')
                : t('切換為單色水墨模式', 'Switch to Monochrome Ink')
            }
            aria-label="Toggle Colour or Mono"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="ctx-icon-btn"
              title={t('重新掃描統計', 'Refresh library stats')}
              aria-label="Refresh library composition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}

          {/* Bencho signature high-contrast pill toggle: Records <-> Storage */}
          <button
            type="button"
            className="ctx-act"
            data-quiet={metric === 'storage' ? 'true' : undefined}
            onClick={toggleMetric}
            title={
              metric === 'records'
                ? t('切換查看磁碟體積佔比', 'Switch to disk storage breakdown')
                : t('切回條目數量佔比', 'Switch back to record count breakdown')
            }
          >
            {metric === 'records' ? t('看體積', 'Storage') : t('看條目', 'Records')}
          </button>
        </div>
      </div>

      {/* Rolling Primary Figure */}
      <div className="ctx-figure" aria-live="polite">
        <span className="ctx-num" key={`${metric}-${hotId || 'all'}-${heroPrimary}`}>
          {heroPrimary.split('').map((ch, idx) => (
            <span
              key={`${idx}-${ch}`}
              className="ctx-digit"
              style={{ ['--i' as string]: idx }}
            >
              {ch === ' ' ? '\u00A0' : ch}
            </span>
          ))}
        </span>
        <span className="ctx-of truncate">{heroSuffix}</span>
      </div>

      {/* Meter Track: Bar (40px segmented horizontal bar) OR Field (20x10 dot matrix) */}
      {styleMode === 'bar' ? (
        <div
          className="ctx-bar"
          role="img"
          aria-label={t('Vyutpatti 資料庫組成比例條', 'Vyutpatti library composition bar')}
          onPointerLeave={() => setHotId(null)}
        >
          {visibleSegments.length === 0 ? (
            <div className="ctx-seg ctx-seg-room" style={{ flexGrow: 1, borderRadius: '6px' }} />
          ) : (
            visibleSegments.map((seg, idx) => {
              const colorIdx = segments.findIndex((s) => s.id === seg.id);
              const color = COLOUR_PALETTE[colorIdx % COLOUR_PALETTE.length];
              const monoPct = MONO_STEPS[colorIdx % MONO_STEPS.length];
              const isFirst = idx === 0;
              const isLast = idx === visibleSegments.length - 1;
              const radius = isFirst && isLast
                ? '6px'
                : isFirst
                  ? '6px 2px 2px 6px'
                  : isLast
                    ? '2px 6px 6px 2px'
                    : '2px';
              const isDim = hotId !== null && hotId !== seg.id;

              return (
                <button
                  key={seg.id}
                  type="button"
                  className="ctx-seg"
                  data-dim={isDim ? 'true' : undefined}
                  data-first={isFirst ? 'true' : undefined}
                  style={{
                    flexGrow: Math.max(0.015, seg.value / Math.max(1, total)),
                    borderRadius: radius,
                    ['--c' as string]: color,
                    ['--mono' as string]: `${monoPct}%`,
                    ['--n' as string]: idx,
                  }}
                  onPointerEnter={() => setHotId(seg.id)}
                  onFocus={() => setHotId(seg.id)}
                  onBlur={() => setHotId(null)}
                  onClick={() => {
                    if (seg.navTarget && onNavigate) onNavigate(seg.navTarget);
                  }}
                  title={`${isEn ? seg.labelEn : seg.labelZh}: ${
                    metric === 'records' ? formatRecordCount(seg.value) : formatByteSize(seg.value)
                  } (${seg.sharePct.toFixed(1)}%)`}
                />
              );
            })
          )}
        </div>
      ) : (
        <div
          className="ctx-grid"
          role="img"
          aria-label={t('Vyutpatti 資料庫 20×10 點陣圖', 'Vyutpatti library 20×10 dot field')}
          onPointerLeave={() => setHotId(null)}
        >
          {dotOwners.map((ownerIdx, dotIdx) => {
            const seg = ownerIdx >= 0 ? segments[ownerIdx] : null;
            const isDim = hotId !== null && (!seg || seg.id !== hotId);
            const color = ownerIdx >= 0 ? COLOUR_PALETTE[ownerIdx % COLOUR_PALETTE.length] : undefined;
            const monoPct = ownerIdx >= 0 ? MONO_STEPS[ownerIdx % MONO_STEPS.length] : 8;
            return (
              <div
                key={dotIdx}
                className={`ctx-dot ${seg ? '' : 'is-empty'}`}
                data-dim={isDim ? 'true' : undefined}
                style={{
                  ['--c' as string]: color || 'transparent',
                  ['--mono' as string]: `${monoPct}%`,
                  ['--d' as string]: `${(dotIdx % 20) * 8}ms`,
                }}
                onPointerEnter={() => setHotId(seg ? seg.id : null)}
                onClick={() => {
                  if (seg?.navTarget && onNavigate) onNavigate(seg.navTarget);
                }}
              />
            );
          })}
        </div>
      )}

      {/* Interactive Category Filter Chips (Bencho exact 32px rounded pills with 8x8 swatches) */}
      <div className="ctx-chips" onPointerLeave={() => setHotId(null)}>
        {segments.map((seg, idx) => {
          const color = COLOUR_PALETTE[idx % COLOUR_PALETTE.length];
          const monoPct = MONO_STEPS[idx % MONO_STEPS.length];
          const isOn = hotId === seg.id;
          return (
            <button
              key={seg.id}
              type="button"
              className="ctx-chip"
              data-on={isOn ? 'true' : undefined}
              onPointerEnter={() => setHotId(seg.id)}
              onFocus={() => setHotId(seg.id)}
              onBlur={() => setHotId(null)}
              onClick={() => {
                if (seg.navTarget && onNavigate) onNavigate(seg.navTarget);
              }}
            >
              <span
                className="ctx-swatch"
                style={{
                  ['--c' as string]: color,
                  ['--mono' as string]: `${monoPct}%`,
                }}
              />
              <span>{isEn ? seg.labelEn : seg.labelZh}</span>
              <span className="ctx-chip-pct">{seg.sharePct.toFixed(0)}%</span>
            </button>
          );
        })}
      </div>

      {/* Live Contextual Detail Footnote */}
      <div className="ctx-footnote">
        {hotSeg ? (
          <span>{isEn ? hotSeg.detailEn : hotSeg.detailZh}</span>
        ) : (
          <span>
            {metric === 'records'
              ? t(
                  '懸停色條或分類膠囊查看各數據庫明細；點擊右上「看體積」切換磁碟佔比。',
                  'Hover any segment or chip for dataset details; toggle Storage for disk footprint.',
                )
              : t(
                  '涵蓋辭書原書掃描頁 SQLite、個人書庫 PDF／正文與內建語料模板。',
                  'Covers dictionary scan DBs, imported reader PDFs/text, and bundled corpus assets.',
                )}
          </span>
        )}
      </div>
    </div>
  );
}
