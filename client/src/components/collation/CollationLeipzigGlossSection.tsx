import type { RefObject } from 'react';
import { BookOpen, FileCode2, FileText, Layers, Loader2, Search, X } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { AncientBookColumn, AncientBookEdition, AncientBookFolio, GlossCorpusEntry } from '../../types';
import { MarkdownRenderer } from '../MarkdownRenderer';
import type { CollationEntryMeta } from './types';

interface CollationLeipzigGlossSectionProps {
  sectionRef: RefObject<HTMLDivElement | null>;
  book: AncientBookEdition;
  currentFolio: AncientBookFolio | null;
  displayedEntries: GlossCorpusEntry[];
  orderedBookEntriesCount: number;
  selectedColumn: { col: AncientBookColumn; folio: AncientBookFolio } | null;
  glossScope: 'folio' | 'all';
  glossQuery: string;
  exportingTex: boolean;
  entryMetaByKey: Map<string, CollationEntryMeta>;
  onClearSelectedColumn: () => void;
  onGlossQueryChange: (q: string) => void;
  onSelectScope: (scope: 'folio' | 'all') => void;
  onExportAllLeipzigTex: () => void;
  onExportAllAlignedTxt: () => void;
  onJumpToEntryColumn: (meta: CollationEntryMeta) => void;
}

export function CollationLeipzigGlossSection({
  sectionRef,
  book,
  currentFolio,
  displayedEntries,
  orderedBookEntriesCount,
  selectedColumn,
  glossScope,
  glossQuery,
  exportingTex,
  entryMetaByKey,
  onClearSelectedColumn,
  onGlossQueryChange,
  onSelectScope,
  onExportAllLeipzigTex,
  onExportAllAlignedTxt,
  onJumpToEntryColumn,
}: CollationLeipzigGlossSectionProps) {
  const { t } = useI18n();

  return (
    <section
      ref={sectionRef}
      className="rounded-2xl border p-4 sm:p-5 space-y-4"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-hairline)',
        backdropFilter: 'blur(var(--glass-blur))',
        WebkitBackdropFilter: 'blur(var(--glass-blur))',
      }}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <h2 className="text-[14.5px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
            {t('萊比錫逐詞標註（Leipzig Interlinear Glossing）', 'Leipzig Interlinear Glossing')}
          </h2>
          <span className="text-[11.5px] font-mono" style={{ color: 'var(--text-muted)' }}>
            {displayedEntries.length} / {orderedBookEntriesCount} {t('條', 'entries')}
          </span>

          {selectedColumn && (
            <button
              type="button"
              onClick={onClearSelectedColumn}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.18)',
                color: 'var(--accent)',
              }}
            >
              <span>
                {t('已定位：', 'Focused: ')}葉{selectedColumn.folio.folioLabel} ·{' '}
                {selectedColumn.col.label || selectedColumn.col.id}
              </span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              value={glossQuery}
              onChange={(e) => onGlossQueryChange(e.target.value)}
              placeholder={t('檢索西夏字、擬音或譯文…', 'Filter glosses…')}
              className="rounded-lg pl-8 pr-2.5 py-1 text-[11.5px] border outline-none w-48 sm:w-56"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="flex items-center gap-1 text-[11.5px]">
            <button
              type="button"
              onClick={() => onSelectScope('folio')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition"
              style={
                !selectedColumn && glossScope === 'folio'
                  ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                  : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
              }
            >
              <BookOpen className="w-3 h-3" />
              <span>
                {t('當前葉', 'Current Folio')}
                {currentFolio ? `（葉${currentFolio.folioLabel}）` : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectScope('all')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer transition"
              style={
                !selectedColumn && glossScope === 'all'
                  ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                  : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
              }
            >
              <Layers className="w-3 h-3" />
              <span>
                {t('全書全部', 'All')} ({orderedBookEntriesCount})
              </span>
            </button>
            <button
              type="button"
              disabled={exportingTex || orderedBookEntriesCount === 0}
              onClick={onExportAllLeipzigTex}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition disabled:opacity-40 hover:opacity-90 ml-1"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.16)',
                border: '1px solid var(--border-accent)',
                color: 'var(--accent)',
              }}
              title={t(
                `將整部寫本共 ${orderedBookEntriesCount} 行萊比錫逐詞標註匯出為可編譯 XeLaTeX (.tex) 或 PDF`,
                `Export all ${orderedBookEntriesCount} Leipzig interlinear glosses of this manuscript to XeLaTeX (.tex) / PDF`,
              )}
            >
              {exportingTex ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileCode2 className="w-3 h-3" />}
              <span>{t('匯出全書萊比錫 .tex', 'Export All Leipzig .tex')}</span>
            </button>
            <button
              type="button"
              disabled={exportingTex || orderedBookEntriesCount === 0}
              onClick={onExportAllAlignedTxt}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition disabled:opacity-40 hover:opacity-90"
              style={{
                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                color: '#6ee7b7',
              }}
              title={t(
                `將整部寫本共 ${orderedBookEntriesCount} 行萊比錫標註匯出為空格排版對齊純文字檔 (.txt：原文／分詞／IPA／字義)`,
                `Export all ${orderedBookEntriesCount} Leipzig glosses as space-aligned plain text (.txt)`,
              )}
            >
              {exportingTex ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileText className="w-3 h-3" />}
              <span>{t('匯出全書對齊 .txt', 'Export Aligned .txt')}</span>
            </button>
          </div>
        </div>
      </div>

      {displayedEntries.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center text-xs"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          {t('此葉或篩選條件下尚無對應之萊比錫標註條目。', 'No matching Leipzig gloss entries for this selection.')}
        </div>
      ) : (
        <div className="space-y-3.5">
          {displayedEntries.map((entry) => {
            const meta = entryMetaByKey.get(entry.key);
            const isSelectedEntry = Boolean(
              selectedColumn && selectedColumn.col.entryKeys.includes(entry.key),
            );
            return (
              <div
                key={entry.key}
                className="rounded-xl p-4 space-y-2.5 transition"
                style={{
                  backgroundColor: isSelectedEntry
                    ? 'rgba(231, 201, 138, 0.07)'
                    : 'rgba(255, 255, 255, 0.022)',
                  border: `1px solid ${isSelectedEntry ? 'var(--border-accent)' : 'var(--border-hairline)'}`,
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {meta && (
                      <button
                        type="button"
                        onClick={() => onJumpToEntryColumn(meta)}
                        className="font-mono font-semibold px-2 py-0.5 rounded cursor-pointer transition hover:opacity-90"
                        style={{
                          backgroundColor: 'rgba(231, 201, 138, 0.16)',
                          color: 'var(--accent)',
                        }}
                        title={t('點擊跳回上方原件圖版與豎排對應列', 'Jump to matching plate & vertical column above')}
                      >
                        葉{meta.folio.folioLabel} · {meta.col.label || meta.col.id}
                      </button>
                    )}
                    <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {entry.sentences[0]?.num || entry.sourceDoc}
                    </span>
                    {entry.status && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded font-mono"
                        style={
                          entry.status === 'verified'
                            ? { backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }
                            : { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }
                        }
                      >
                        {entry.status === 'verified' ? 'Verified' : 'Draft'}
                      </span>
                    )}
                    {entry.reviewerNote && (
                      <span className="truncate max-w-[520px]" style={{ color: 'var(--text-muted)' }}>
                        · {entry.reviewerNote}
                      </span>
                    )}
                  </div>
                </div>

                <MarkdownRenderer content={entry.markdown} />
              </div>
            );
          })}
        </div>
      )}

      {book.citation && (
        <div
          className="text-[11px] pt-2 border-t"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
        >
          {book.citation}
        </div>
      )}
    </section>
  );
}
