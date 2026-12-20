import { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Layers,
  Moon,
  ScrollText,
  Sun,
} from 'lucide-react';
import type { AncientBookColumn, AncientBookEdition, AncientBookFolio } from '../types';

interface AncientBookVerticalViewerProps {
  book: AncientBookEdition;
  activeFolioIndex: number; // -1 = cover leaf, 0..N-1 = folio index
  onChangeFolioIndex: (idx: number) => void;
  selectedColumnId?: string | null;
  onSelectColumn?: (col: AncientBookColumn, folio: AncientBookFolio) => void;
}

function FishtailMark({ inverted = false }: { inverted?: boolean }) {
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
      <path d="M1 1 H21 V11 L11 6.5 L1 11 Z" fill="currentColor" opacity="0.88" />
    </svg>
  );
}

function WoodblockFolioSpread({
  book,
  folio,
  selectedColumnId,
  onSelectColumn,
}: {
  book: AncientBookEdition;
  folio: AncientBookFolio;
  selectedColumnId?: string | null;
  onSelectColumn?: (col: AncientBookColumn, folio: AncientBookFolio) => void;
}) {
  const colsPerHalf = book.columnsPerHalfPage || 5;

  const padHalf = (cols: AncientBookColumn[]): Array<AncientBookColumn | null> => {
    const out: Array<AncientBookColumn | null> = [...cols];
    while (out.length < colsPerHalf) out.push(null);
    return out;
  };

  const rightCols = padHalf(folio.rightHalf);
  const leftCols = padHalf(folio.leftHalf);

  const renderColumn = (col: AncientBookColumn | null, slotKey: string) => {
    if (!col) {
      return <div key={slotKey} className="ancient-col" aria-hidden="true" />;
    }
    const isActive = selectedColumnId === col.id;
    const interactive = Boolean(onSelectColumn && col.entryKeys.length > 0);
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
        title={
          [col.label, col.folioRef, interactive ? '點擊檢視下方萊比錫標註' : '']
            .filter(Boolean)
            .join(' · ')
        }
      >
        <div
          className="ancient-vertical-text"
          style={{
            ...(col.kind === 'preface_title' || col.kind === 'main_title' ? { fontWeight: 500 } : {}),
            ...((book.charsPerColumn || 11) > 14 ? { fontSize: '1.22rem', letterSpacing: '0.1em' } : {}),
          }}
        >
          {col.text}
        </div>
        {col.subText && <div className="ancient-vertical-subtext">{col.subText}</div>}
        {col.label && <span className="ancient-col-badge">{col.label}</span>}
      </div>
    );
  };

  const showBanxin =
    book.hasCenterSpine !== undefined
      ? Boolean(book.hasCenterSpine)
      : Boolean(book.runningTitle && book.runningTitle.trim().length > 0);
  const hasRight = (folio.rightHalf || []).length > 0;
  const hasLeft = (folio.leftHalf || []).length > 0;
  const singleHalfOnly = !showBanxin && (hasRight !== hasLeft);

  return (
    <div className="ancient-folio-outer rounded-sm">
      <div
        className={`ancient-folio-inner${
          showBanxin
            ? ''
            : singleHalfOnly
              ? ' ancient-folio-inner-single'
              : ' ancient-folio-inner-nobanxin'
        }`}
      >
        {/* Left half-leaf (左半葉 b面 — visually on the left, read right-to-left) */}
        {(showBanxin || hasLeft || !hasRight) && (
          <div className="ancient-half-leaf">
            {leftCols.map((c, idx) => renderColumn(c, `${folio.folioNumber}-L-${idx}`))}
          </div>
        )}

        {/* Center Banxin (版心 — rendered ONLY when the original edition has a center spine) */}
        {showBanxin && (
          <div className="ancient-banxin">
            <div className="flex flex-col items-center gap-3">
              <FishtailMark />
              <div className="ancient-banxin-title">{book.runningTitle}</div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <div className="ancient-banxin-num">{folio.folioLabel}</div>
              <FishtailMark inverted />
            </div>
          </div>
        )}

        {/* Right half-leaf (右半葉 a面 — visually on the right, read right-to-left) */}
        {(showBanxin || hasRight) && (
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
  const [paperMode, setPaperMode] = useState<'paper' | 'dark'>('paper');
  const [viewMode, setViewMode] = useState<'paged' | 'all'>('paged');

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
            onClick={() => setPaperMode((m) => (m === 'paper' ? 'dark' : 'paper'))}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 text-[11.5px] cursor-pointer"
            title="切換宣紙古刻配色或暗色墨箋配色"
          >
            {paperMode === 'paper' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{paperMode === 'paper' ? '墨箋暗色' : '宣紙古刻'}</span>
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
      <div
        className={`overflow-x-auto pb-1 ${
          paperMode === 'paper' ? 'ancient-folio-paper' : 'ancient-folio-dark'
        }`}
      >
        {viewMode === 'paged' ? (
          <div className="min-w-[680px]">
            {clampedIdx === -1 ? (
              <WoodblockCoverLeaf book={book} paperMode={paperMode} />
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
            {hasCover && <WoodblockCoverLeaf book={book} paperMode={paperMode} />}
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
