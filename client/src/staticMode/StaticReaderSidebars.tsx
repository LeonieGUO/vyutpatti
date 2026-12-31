import { BookMarked, ListTree, Search, X } from 'lucide-react';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { useI18n } from '../i18n';

export interface ReaderOutlineItem {
  id: string;
  secNum?: number;
  level: number;
  title: string;
  titleZh?: string;
  pageRange?: string;
}

export interface ReaderFootnoteItem {
  id: string;
  secNum?: number;
  pageRange?: string;
  source: string;
  translation?: string;
  glossMarkdown?: string;
  citedParaId?: string;
  citedSecNum?: number;
}

export function StaticReaderOutlineSidebar({
  outline,
  activeId,
  onJumpToParagraph,
  onClose,
}: {
  outline: ReaderOutlineItem[];
  activeId: string | null;
  onJumpToParagraph: (paraId: string) => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <aside
      aria-label={t('目錄大綱', 'Document Outline')}
      className="rounded-2xl border p-3.5 space-y-2.5 lg:sticky lg:top-20 max-h-[75vh] overflow-y-auto"
      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
          <ListTree className="w-3.5 h-3.5" />
          <span>{t(`目錄大綱 (${outline.length})`, `Outline (${outline.length})`)}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md cursor-pointer bg-transparent border-0"
          style={{ color: 'var(--text-muted)' }}
          title={t('收合目錄', 'Hide outline')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <nav className="space-y-1">
        {outline.map((item) => {
          const isActive = activeId === item.id;
          const indent = Math.min(Math.max((item.level || 1) - 1, 0), 3) * 10;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onJumpToParagraph(item.id)}
              className="w-full text-left rounded-lg px-2 py-1.5 text-xs transition cursor-pointer border"
              style={{
                paddingLeft: `${8 + indent}px`,
                backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                borderColor: isActive ? 'var(--border-accent)' : 'transparent',
                color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <div className="line-clamp-2 leading-snug script-safe">
                {lang === 'zh' ? item.titleZh || item.title : item.title}
              </div>
              {item.pageRange && (
                <div className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {item.pageRange}
                </div>
              )}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

export function StaticReaderFootnoteSidebar({
  footnotes,
  activeNoteId,
  searchQuery,
  onSearchChange,
  onSelectNote,
  onJumpToCitation,
  onClose,
}: {
  footnotes: ReaderFootnoteItem[];
  activeNoteId: string | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectNote: (id: string) => void;
  onJumpToCitation: (paraId: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? footnotes.filter(
        (fn) =>
          fn.id.toLowerCase().includes(q) ||
          fn.source.toLowerCase().includes(q) ||
          (fn.translation || '').toLowerCase().includes(q),
      )
    : footnotes;

  return (
    <aside
      aria-label={t('同步腳註', 'Synchronized Footnotes')}
      className="rounded-2xl border p-3.5 space-y-2.5 lg:sticky lg:top-20 max-h-[75vh] flex flex-col"
      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b shrink-0" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
          <BookMarked className="w-3.5 h-3.5" />
          <span>{t(`同步腳註 (${filtered.length}/${footnotes.length})`, `Footnotes (${filtered.length}/${footnotes.length})`)}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md cursor-pointer bg-transparent border-0"
          style={{ color: 'var(--text-muted)' }}
          title={t('收合腳註欄', 'Hide footnotes')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="relative shrink-0">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
        <input
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('篩選腳註編號或引文…', 'Filter footnotes…')}
          className="w-full rounded-lg pl-8 pr-2.5 py-1.5 text-xs border focus:outline-none"
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        />
      </div>

      <div className="space-y-2 overflow-y-auto pr-0.5 flex-1">
        {filtered.map((fn) => {
          const isActive = activeNoteId === fn.id;
          return (
            <div
              key={fn.id}
              id={`static-reader-fn-${fn.id}`}
              onClick={() => onSelectNote(fn.id)}
              className="rounded-xl p-2.5 border text-xs space-y-1.5 cursor-pointer transition"
              style={{
                backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                borderColor: isActive ? 'var(--border-accent)' : 'var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                  [{fn.id}] {fn.pageRange || ''}
                </span>
                {fn.citedParaId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (fn.citedParaId) onJumpToCitation(fn.citedParaId);
                    }}
                    className="text-[10.5px] px-1.5 py-0.5 rounded border cursor-pointer"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-card)' }}
                  >
                    {t('定位正文 ↑', 'Locate ↑')}
                  </button>
                )}
              </div>
              <div className="script-safe leading-relaxed">
                <MarkdownRenderer content={fn.source} />
              </div>
              {fn.translation && (
                <div className="pt-1.5 border-t script-safe leading-relaxed" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
                  <MarkdownRenderer content={fn.translation} />
                </div>
              )}
              {fn.glossMarkdown && (
                <div className="pt-1">
                  <MarkdownRenderer content={fn.glossMarkdown} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

export interface ReaderBodyItem {
  id: string;
  idx: number;
  secNum?: number;
  kind?: string;
  headingLevel?: number;
  pageRange?: string;
  source: string;
  translation: string;
  glossMarkdown?: string;
}

export type ReaderViewMode = 'vertical' | 'split' | 'source' | 'translation';

export function StaticReaderParagraphCard({
  para,
  paraNotes,
  mode,
  isHighlighted,
  knownNoteIds,
  activeNoteId,
  onFootnoteClick,
}: {
  para: ReaderBodyItem;
  paraNotes: ReaderFootnoteItem[];
  mode: ReaderViewMode;
  isHighlighted: boolean;
  knownNoteIds: Set<string>;
  activeNoteId: string | null;
  onFootnoteClick: (noteId: string) => void;
}) {
  const { t } = useI18n();
  const isSplit = mode === 'split' && Boolean(para.translation);
  return (
    <article
      id={`static-reader-p-${para.id}`}
      className="rounded-xl p-4 border space-y-2.5 transition"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: isHighlighted ? 'var(--border-accent)' : 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        <div className="flex items-center gap-2">
          <span className="font-mono">§{para.secNum ?? para.idx + 1}</span>
          {para.pageRange && <span>{para.pageRange}</span>}
          {paraNotes.map((fn) => (
            <button
              key={fn.id}
              type="button"
              onClick={() => onFootnoteClick(fn.id)}
              className="px-1.5 py-0.5 rounded font-mono text-[10px] border cursor-pointer"
              style={{
                backgroundColor: activeNoteId === fn.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                borderColor: activeNoteId === fn.id ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: 'var(--accent)',
              }}
            >
              fn.{fn.id}
            </button>
          ))}
        </div>
        {para.glossMarkdown?.trim() && (
          <span className="px-1.5 py-0.5 rounded text-[10px]" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
            {t('含萊比錫標註', 'Leipzig Gloss')}
          </span>
        )}
      </div>

      <div className={isSplit ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : 'space-y-2.5'}>
        {(mode === 'vertical' || mode === 'split' || mode === 'source') && (
          <div className="text-sm leading-relaxed script-safe min-w-0">
            <MarkdownRenderer
              content={para.source}
              knownNoteIds={knownNoteIds}
              activeNoteId={activeNoteId}
              onFootnoteClick={onFootnoteClick}
            />
          </div>
        )}
        {(mode === 'vertical' || mode === 'split' || mode === 'translation') && para.translation && (
          <div
            className={`text-sm leading-relaxed script-safe min-w-0 ${mode === 'vertical' ? 'pt-2.5 border-t' : 'md:pl-4 md:border-l'}`}
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
          >
            <MarkdownRenderer
              content={para.translation}
              knownNoteIds={knownNoteIds}
              activeNoteId={activeNoteId}
              onFootnoteClick={onFootnoteClick}
            />
          </div>
        )}
      </div>

      {para.glossMarkdown?.trim() && (
        <div className="pt-2 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <MarkdownRenderer content={para.glossMarkdown} />
        </div>
      )}
    </article>
  );
}
