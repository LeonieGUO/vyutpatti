import { useMemo, useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  Moon,
  Printer,
  ScrollText,
  Sun,
} from 'lucide-react';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  AncientBookLayoutConfig,
} from '../types';
import {
  buildPrintableAncientBookHtml,
  hasTibetanChars,
  parseVrainInlineSegments,
} from '../utils/ancientBookTypesetter';

interface AncientBookVerticalViewerProps {
  book: AncientBookEdition;
  activeFolioIndex: number; // -1 = cover leaf, 0..N-1 = folio index
  onChangeFolioIndex: (idx: number) => void;
  selectedColumnId?: string | null;
  onSelectColumn?: (col: AncientBookColumn, folio: AncientBookFolio) => void;
}

function FishtailMark({
  inverted = false,
  hollow = false,
}: {
  inverted?: boolean;
  hollow?: boolean;
}) {
  return (
    <svg
      width="22"
      height="12"
      viewBox="0 0 22 12"
      className="shrink-0"
      style={{
        transform: inverted ? 'rotate(180deg)' : undefined,
        color: 'var(--ab-border)',
      }}
      aria-hidden="true"
    >
      <path
        d="M1 1 H21 V11 L11 6.5 L1 11 Z"
        fill={hollow ? 'none' : 'currentColor'}
        stroke={hollow ? 'currentColor' : undefined}
        strokeWidth={hollow ? 1.6 : undefined}
        opacity="0.88"
      />
    </svg>
  );
}

function renderColumnTextNodes(
  text: string,
  layout?: AncientBookLayoutConfig,
): ReactNode {
  const enableMarkup = layout ? layout.enableVrainMarkup : false;
  const punctMode = layout ? layout.punctuationMode : 'keep';
  const hasSpecialChars = /[□▢▫\u2460-\u2473\u0F00-\u0FFF]/.test(text);
  if (!enableMarkup && punctMode !== 'floating' && !hasSpecialChars) {
    return text;
  }
  const segs = parseVrainInlineSegments(text, enableMarkup, punctMode);
  if (segs.length === 1 && segs[0].type === 'text') return text;
  return segs.map((seg, idx) => {
    if (seg.type === 'lacuna') {
      return (
        <span
          key={idx}
          className="ab-lacuna"
          title="殘缺字框（原件漫漶／缺字）"
          aria-label="殘缺字框"
        />
      );
    }
    if (seg.type === 'warichu' || seg.type === 'warichu_red') {
      const arr = Array.from(seg.text);
      const half = Math.ceil(arr.length / 2);
      const rightTrack = arr.slice(0, half).join('');
      const leftTrack = arr.slice(half).join('');
      const isRed = seg.type === 'warichu_red';
      const boCls = hasTibetanChars(seg.text) ? ' ab-tibetan-run' : '';
      return (
        <span
          key={idx}
          className={`ab-warichu${isRed ? ' ab-vermilion' : ''}`}
          title={`${isRed ? '硃批雙行小注' : '雙行小注'}：${seg.text}`}
        >
          <span className={`ab-warichu-track${boCls}`}>{rightTrack}</span>
          <span className={`ab-warichu-track${boCls}`}>{leftTrack}</span>
        </span>
      );
    }
    if (seg.type === 'vermilion') {
      return (
        <span key={idx} className="ab-vermilion" title={`硃批／紅筆正文：${seg.text}`}>
          {renderColumnTextNodes(seg.text, layout)}
        </span>
      );
    }
    if (seg.type === 'emend') {
      return (
        <span key={idx} className="ab-emend" title={`校勘擬補字：${seg.text}`}>
          {seg.text}
        </span>
      );
    }
    if (seg.type === 'deletion') {
      return (
        <span key={idx} className="ab-del" title={`衍文／塗乙刪削：${seg.text}`}>
          {seg.text}
        </span>
      );
    }
    if (seg.type === 'collation_num') {
      return (
        <span key={idx} className="ab-collation-num" title={`校勘記編號 ${seg.text}`}>
          {seg.text}
        </span>
      );
    }
    if (seg.type === 'crit_mark') {
      return (
        <span key={idx} className="ab-crit-mark" title={`校記符號 ${seg.text}`}>
          {seg.text}
        </span>
      );
    }
    if (seg.type === 'tibetan_gutter' || seg.type === 'tibetan_gutter_red') {
      const isRed = seg.type === 'tibetan_gutter_red';
      return (
        <span key={idx} className="ab-tibetan-anchor">
          <span
            className={`ab-tibetan-gutter${isRed ? ' ab-vermilion' : ''}`}
            lang="bo"
            title={`${isRed ? '硃筆夾縫藏語批注' : '夾縫藏語批注'}：${seg.text}`}
          >
            {seg.text}
          </span>
        </span>
      );
    }
    if (seg.type === 'tibetan_inline') {
      return (
        <span key={idx} className="ab-tibetan-inline" lang="bo" title={`藏文：${seg.text}`}>
          {seg.text}
        </span>
      );
    }
    if (seg.type === 'bookline') return <span key={idx} className="ab-bookline">{seg.text}</span>;
    if (seg.type === 'rectframe') return <span key={idx} className="ab-rectframe">{seg.text}</span>;
    if (seg.type === 'circleframe') return <span key={idx} className="ab-circleframe">{seg.text}</span>;
    if (seg.type === 'circlenote') return <span key={idx} className="ab-circlenote">{seg.text}</span>;
    if (seg.type === 'pointnote') return <span key={idx} className="ab-pointnote">{seg.text}</span>;
    if (seg.type === 'linenote') return <span key={idx} className="ab-linenote">{seg.text}</span>;
    if (seg.type === 'float_punct') return <span key={idx} className="ab-float-punct">{seg.text}</span>;
    return <span key={idx}>{seg.text}</span>;
  });
}

export function WoodblockFolioSpread({
  book,
  folio,
  selectedColumnId,
  onSelectColumn,
  alwaysShowColumnBadges = false,
  halfFilter = 'both',
  compact = false,
}: {
  book: AncientBookEdition;
  folio: AncientBookFolio;
  selectedColumnId?: string | null;
  onSelectColumn?: (col: AncientBookColumn, folio: AncientBookFolio) => void;
  alwaysShowColumnBadges?: boolean;
  halfFilter?: 'both' | 'right' | 'left';
  compact?: boolean;
}) {
  const colsPerHalf = book.columnsPerHalfPage || 5;
  const layout = book.layoutConfig;

  const padHalf = (cols: AncientBookColumn[]): Array<AncientBookColumn | null> => {
    const out: Array<AncientBookColumn | null> = [...cols];
    while (out.length < colsPerHalf) out.push(null);
    return out;
  };

  const rightCols = padHalf(folio.rightHalf);
  const leftCols = padHalf(folio.leftHalf);

  const colPaddingStyle = layout
    ? {
        paddingTop: `${layout.marginTopPx}px`,
        paddingBottom: `${layout.marginBottomPx}px`,
        minWidth: `${compact ? Math.min(layout.colMinWidthPx, 36) : layout.colMinWidthPx}px`,
      }
    : compact
      ? { paddingTop: '14px', paddingBottom: '22px', minWidth: '34px' }
      : undefined;

  const renderColumn = (col: AncientBookColumn | null, slotKey: string) => {
    if (!col || !col.text) {
      return <div key={slotKey} className="ancient-col" style={colPaddingStyle} aria-hidden="true" />;
    }
    const isActive = selectedColumnId === col.id;
    const interactive = Boolean(onSelectColumn && (col.entryKeys.length > 0 || alwaysShowColumnBadges));
    return (
      <div
        key={col.id}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        onClick={() => interactive && onSelectColumn?.(col, folio)}
        onKeyDown={(e) => {
          if (interactive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelectColumn?.(col, folio);
          }
        }}
        className={`ancient-col ${interactive ? 'ancient-col-interactive' : ''} ${
          isActive ? 'ancient-col-active' : ''
        }`}
        style={colPaddingStyle}
        title={
          [col.label, col.folioRef, interactive ? '點擊檢視或校勘此列與對應萊比錫標註' : '']
            .filter(Boolean)
            .join(' · ')
        }
      >
        <div
          className="ancient-vertical-text"
          style={{
            ...(col.kind === 'preface_title' || col.kind === 'main_title' ? { fontWeight: 500 } : {}),
            ...(layout
              ? {
                  fontSize: `${compact ? Math.min(layout.fontSizeRem, 1.32) : layout.fontSizeRem}rem`,
                  letterSpacing: `${layout.letterSpacingEm}em`,
                }
              : compact
                ? { fontSize: '1.28rem', letterSpacing: '0.11em' }
                : (book.charsPerColumn || 11) > 14
                  ? { fontSize: '1.22rem', letterSpacing: '0.1em' }
                  : {}),
          }}
        >
          {renderColumnTextNodes(col.text, layout)}
        </div>
        {col.subText && <div className="ancient-vertical-subtext">{col.subText}</div>}
        {col.label && (
          <span className={`ancient-col-badge${alwaysShowColumnBadges ? ' ancient-col-badge-always' : ''}`}>
            {col.label}
          </span>
        )}
      </div>
    );
  };

  const showBanxinBase =
    layout !== undefined
      ? Boolean(layout.hasCenterSpine)
      : book.hasCenterSpine !== undefined
        ? Boolean(book.hasCenterSpine)
        : Boolean(book.runningTitle && book.runningTitle.trim().length > 0);
  const showBanxin = halfFilter === 'both' && showBanxinBase;
  const hasRight = (folio.rightHalf || []).length > 0;
  const hasLeft = (folio.leftHalf || []).length > 0;
  const renderRight = halfFilter === 'right' || (halfFilter === 'both' && (showBanxin || hasRight));
  const renderLeft = halfFilter === 'left' || (halfFilter === 'both' && (showBanxin || hasLeft || !hasRight));
  const singleHalfOnly = !showBanxin && renderRight !== renderLeft;
  const fishtailStyle = layout?.fishtailStyle || 'double';
  const outerBorderCls =
    layout?.borderStyle === 'single'
      ? ' ancient-border-single'
      : layout?.borderStyle === 'left_right_double'
        ? ' ancient-border-lr-double'
        : '';
  const gridCls = layout && !layout.showGridLines ? ' ancient-nogrid' : '';

  return (
    <div className={`ancient-folio-outer rounded-sm${outerBorderCls}${gridCls}${compact ? ' ancient-folio-compact' : ''}`}>
      <div
        className={`ancient-folio-inner${
          showBanxin
            ? ''
            : singleHalfOnly
              ? ' ancient-folio-inner-single'
              : ' ancient-folio-inner-nobanxin'
        }`}
        style={
          showBanxin && layout?.banxinWidthPx
            ? { gridTemplateColumns: `1fr ${layout.banxinWidthPx}px 1fr` }
            : undefined
        }
      >
        {/* Left half-leaf (左半葉 b面 — visually on the left, read right-to-left) */}
        {renderLeft && (
          <div className="ancient-half-leaf">
            {leftCols.map((c, idx) => renderColumn(c, `${folio.folioNumber}-L-${idx}`))}
          </div>
        )}

        {/* Center Banxin (版心 — rendered ONLY when the original edition has a center spine) */}
        {showBanxin && (
          <div className="ancient-banxin">
            <div className="flex flex-col items-center gap-3">
              {fishtailStyle !== 'none' && <FishtailMark hollow={fishtailStyle === 'white'} />}
              <div className="ancient-banxin-title">{book.runningTitle}</div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <div className="ancient-banxin-num">{folio.folioLabel}</div>
              {(fishtailStyle === 'double' || fishtailStyle === 'white') && (
                <FishtailMark inverted hollow={fishtailStyle === 'white'} />
              )}
            </div>
          </div>
        )}

        {/* Right half-leaf (右半葉 a面 — visually on the right, read right-to-left) */}
        {renderRight && (
          <div className="ancient-half-leaf">
            {rightCols.map((c, idx) => renderColumn(c, `${folio.folioNumber}-R-${idx}`))}
          </div>
        )}
      </div>
    </div>
  );
}

function WoodblockCoverLeaf({
  book,
  paperMode,
}: {
  book: AncientBookEdition;
  paperMode: 'paper' | 'dark';
}) {
  return (
    <div className="ancient-folio-outer rounded-sm">
      <div
        className="border p-6 sm:p-10 flex flex-col items-center justify-center min-h-[380px] gap-4"
        style={{
          borderColor: 'var(--ab-border)',
          backgroundColor: 'var(--ab-bg-inner)',
        }}
      >
        {book.coverImages?.main ? (
          <div className="flex flex-row-reverse items-center justify-center gap-8 sm:gap-12">
            <img
              src={book.coverImages.main}
              alt={book.title}
              className="max-h-[320px] w-auto object-contain select-none"
              style={
                paperMode === 'paper'
                  ? { mixBlendMode: 'multiply' }
                  : { filter: 'invert(0.92) sepia(0.28) hue-rotate(8deg) contrast(1.05)' }
              }
            />
            {book.coverImages.sub && (
              <img
                src={book.coverImages.sub}
                alt="副題"
                className="max-h-[240px] w-auto object-contain select-none self-end"
                style={
                  paperMode === 'paper'
                    ? { mixBlendMode: 'multiply' }
                    : { filter: 'invert(0.92) sepia(0.28) hue-rotate(8deg) contrast(1.05)' }
                }
              />
            )}
          </div>
        ) : (
          <div className="ancient-vertical-text text-3xl">{book.tangutTitle || book.title}</div>
        )}
        <div className="text-[11.5px] tracking-wider" style={{ color: 'var(--ab-ink-muted)' }}>
          {book.coverImages?.caption || `${book.title} · 古籍豎排題頁`}
        </div>
      </div>
    </div>
  );
}

export function AncientBookVerticalViewer({
  book,
  activeFolioIndex,
  onChangeFolioIndex,
  selectedColumnId,
  onSelectColumn,
}: AncientBookVerticalViewerProps) {
  const [paperModeOverride, setPaperModeOverride] = useState<'paper' | 'dark' | null>(null);
  const [viewMode, setViewMode] = useState<'paged' | 'all'>('paged');

  const resolvedThemeClass = (() => {
    if (paperModeOverride === 'dark') return 'ancient-folio-dark';
    if (paperModeOverride === 'paper') {
      if (book.layoutConfig?.paperTheme === 'xuan_red') return 'ancient-folio-red';
      if (book.layoutConfig?.paperTheme === 'bamboo_green') return 'ancient-folio-bamboo';
      return 'ancient-folio-paper';
    }
    switch (book.layoutConfig?.paperTheme) {
      case 'xuan_red':
        return 'ancient-folio-red';
      case 'bamboo_green':
        return 'ancient-folio-bamboo';
      case 'dark_gold':
        return 'ancient-folio-dark';
      default:
        return 'ancient-folio-paper';
    }
  })();
  const isDarkTheme = resolvedThemeClass === 'ancient-folio-dark';

  const handlePrintPdf = () => {
    const html = buildPrintableAncientBookHtml(book);
    const win = window.open('', '_blank', 'width=1180,height=820');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const hasCover = Boolean(book.coverImages?.main);
  const minIdx = hasCover ? -1 : 0;
  const maxIdx = Math.max(0, book.folios.length - 1);
  const clampedIdx = Math.max(minIdx, Math.min(maxIdx, activeFolioIndex));

  const currentFolio = useMemo(
    () => (clampedIdx >= 0 ? book.folios[clampedIdx] || null : null),
    [book.folios, clampedIdx],
  );

  return (
    <div
      className="rounded-xl p-4 space-y-3.5"
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.025)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ScrollText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2
              className="text-[14.5px] font-semibold m-0 script-safe"
              style={{ color: 'var(--text-primary)' }}
            >
              {book.title}
            </h2>
            {book.tangutTitle && (
              <span
                className="text-[15px] px-2 py-0.5 rounded script-safe"
                style={{
                  fontFamily: '"TangutN4694", serif',
                  backgroundColor: 'rgba(231, 201, 138, 0.12)',
                  color: 'var(--accent)',
                }}
              >
                {book.tangutTitle}
              </span>
            )}
            <span
              className="text-[11px] px-2 py-0.5 rounded-md"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                color: 'var(--text-muted)',
              }}
            >
              右起豎排 · 筒子頁古籍版式 · 共 {book.folios.length} 葉
            </span>
          </div>
          {book.subtitle && (
            <p className="text-[11.5px] m-0" style={{ color: 'var(--text-muted)' }}>
              {book.subtitle}（點擊任一豎欄即可定位下方對應之萊比錫標註）
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'paged' ? 'all' : 'paged'))}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] cursor-pointer"
            title="切換逐葉翻閱或全書古籍展開"
          >
            {viewMode === 'paged' ? <Layers className="w-3.5 h-3.5" /> : <BookOpen className="w-3.5 h-3.5" />}
            <span>{viewMode === 'paged' ? '展開全書' : '逐葉翻閱'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] cursor-pointer"
            title="開啟橫向古籍列印視窗，可直接另存向量 PDF"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>列印 / PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setPaperModeOverride(isDarkTheme ? 'paper' : 'dark')}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] cursor-pointer"
            title="切換宣紙古刻配色或暗色墨箋配色"
          >
            {!isDarkTheme ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{!isDarkTheme ? '墨箋暗色' : '宣紙古刻'}</span>
          </button>
        </div>
      </div>

      {/* Folio Navigation Strip (only in paged mode) */}
      {viewMode === 'paged' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {hasCover && (
              <button
                type="button"
                onClick={() => onChangeFolioIndex(-1)}
                className="px-2.5 py-1 rounded-md text-[11.5px] cursor-pointer transition"
                style={
                  clampedIdx === -1
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-muted)' }
                }
              >
                封面題頁
              </button>
            )}
            {book.folios.map((f, idx) => {
              const active = clampedIdx === idx;
              return (
                <button
                  key={f.folioNumber}
                  type="button"
                  onClick={() => onChangeFolioIndex(idx)}
                  className="px-2 py-1 rounded-md text-[11.5px] cursor-pointer transition"
                  style={
                    active
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.2)', color: 'var(--accent)' }
                      : { backgroundColor: 'rgba(255, 255, 255, 0.04)', color: 'var(--text-muted)' }
                  }
                  title={`第${f.folioLabel}葉 · ${f.section}`}
                >
                  葉{f.folioLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 text-[11.5px]">
            <button
              type="button"
              disabled={clampedIdx <= minIdx}
              onClick={() => onChangeFolioIndex(Math.max(minIdx, clampedIdx - 1))}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 cursor-pointer disabled:opacity-35"
              title="上一葉（右翻）"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>上一葉</span>
            </button>
            <span className="px-2 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {clampedIdx === -1
                ? '封面'
                : `第 ${currentFolio?.folioLabel || ''} 葉 · ${currentFolio?.section || ''}`}
            </span>
            <button
              type="button"
              disabled={clampedIdx >= maxIdx}
              onClick={() => onChangeFolioIndex(Math.min(maxIdx, clampedIdx + 1))}
              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 cursor-pointer disabled:opacity-35"
              title="下一葉（左翻）"
            >
              <span>下一葉</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Woodblock Book Canvas */}
      <div className={`overflow-x-auto pb-1 ${resolvedThemeClass}`}>
        {viewMode === 'paged' ? (
          <div className="min-w-[680px]">
            {clampedIdx === -1 ? (
              <WoodblockCoverLeaf book={book} paperMode={isDarkTheme ? 'dark' : 'paper'} />
            ) : currentFolio ? (
              <WoodblockFolioSpread
                book={book}
                folio={currentFolio}
                selectedColumnId={selectedColumnId}
                onSelectColumn={onSelectColumn}
              />
            ) : null}
          </div>
        ) : (
          <div className="space-y-6 min-w-[680px]">
            {hasCover && <WoodblockCoverLeaf book={book} paperMode={isDarkTheme ? 'dark' : 'paper'} />}
            {book.folios.map((folio) => (
              <div key={folio.folioNumber} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>
                    第 {folio.folioLabel} 葉 · {folio.section}
                  </span>
                  <span>右起豎排（右半葉 → 左半葉）</span>
                </div>
                <WoodblockFolioSpread
                  book={book}
                  folio={folio}
                  selectedColumnId={selectedColumnId}
                  onSelectColumn={onSelectColumn}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {book.citation && (
        <div className="text-[11px] pt-1" style={{ color: 'var(--text-muted)' }}>
          {book.citation}
        </div>
      )}
    </div>
  );
}
