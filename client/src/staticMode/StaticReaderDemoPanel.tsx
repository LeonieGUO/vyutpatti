import { useEffect, useMemo, useState } from 'react';
import { BookOpenText, ExternalLink, Loader2, Search } from 'lucide-react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';

interface ReaderBodyItem {
  id: string;
  idx: number;
  kind?: string;
  headingLevel?: number;
  pageRange?: string;
  source: string;
  translation: string;
  glossMarkdown?: string;
}

interface ReaderFootnoteItem {
  id: string;
  pageRange?: string;
  source: string;
  translation?: string;
}

interface ReaderDemoJson {
  id: string;
  title: string;
  authors: string;
  citation: string;
  sourceUrl?: string;
  totalPages: number;
  body: ReaderBodyItem[];
  footnoteList?: ReaderFootnoteItem[];
}

type ViewMode = 'bilingual' | 'source' | 'translation';

let cachedDemo: ReaderDemoJson | null = null;

export function StaticReaderDemoPanel() {
  const { t } = useI18n();
  const [doc, setDoc] = useState<ReaderDemoJson | null>(cachedDemo);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<ViewMode>('bilingual');
  const [showFootnotes, setShowFootnotes] = useState(false);
  const [limit, setLimit] = useState(40);

  useEffect(() => {
    if (cachedDemo) return;
    let alive = true;
    void fetch(webdataUrl('reader_ma_2025.json'))
      .then((r) => r.json() as Promise<ReaderDemoJson>)
      .then((d) => {
        cachedDemo = d;
        if (alive) setDoc(d);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!doc) return [];
    const q = query.trim().toLowerCase();
    if (!q) return doc.body;
    return doc.body.filter(
      (p) =>
        p.source.toLowerCase().includes(q) ||
        p.translation.toLowerCase().includes(q) ||
        (p.glossMarkdown || '').toLowerCase().includes(q),
    );
  }, [doc, query]);

  if (!doc) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入雙語論文示範（Ma 2025）中…', 'Loading bilingual paper demo (Ma 2025)…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-4 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold m-0 flex items-center gap-2">
              <BookOpenText className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              {doc.title}
            </h2>
            <p className="text-xs m-0 mt-1" style={{ color: 'var(--text-muted)' }}>
              {doc.citation}
            </p>
          </div>
          {doc.sourceUrl && (
            <a
              href={doc.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}
            >
              <span>OA PDF</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            {(['bilingual', 'source', 'translation'] as ViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                style={{
                  backgroundColor: mode === m ? 'var(--accent-soft)' : 'transparent',
                  borderColor: mode === m ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: mode === m ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {m === 'bilingual'
                  ? t('雙語對照', 'Bilingual')
                  : m === 'source'
                    ? t('僅原文', 'Source')
                    : t('僅譯文', 'Translation')}
              </button>
            ))}
          </div>
          {doc.footnoteList && doc.footnoteList.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFootnotes((v) => !v)}
              className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              {showFootnotes
                ? t('隱藏註腳', 'Hide Footnotes')
                : t(`檢視註腳 (${doc.footnoteList.length})`, `Footnotes (${doc.footnoteList.length})`)}
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('檢索段落、西夏詞或阿底峽（Atiśa）文獻…', 'Search paragraphs, Tangut terms, or Atiśa passages…')}
          className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
        />
      </div>

      <div className="space-y-3">
        {filtered.slice(0, limit).map((para) => (
          <article
            key={para.id}
            className="rounded-xl p-4 border space-y-2"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>#{para.idx + 1}</span>
              {para.pageRange && <span>{para.pageRange}</span>}
            </div>
            {(mode === 'bilingual' || mode === 'source') && (
              <div className="text-sm leading-relaxed whitespace-pre-wrap script-safe">{para.source}</div>
            )}
            {(mode === 'bilingual' || mode === 'translation') && para.translation && (
              <div
                className={`text-sm leading-relaxed whitespace-pre-wrap script-safe ${mode === 'bilingual' ? 'pt-2 border-t' : ''}`}
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
              >
                {para.translation}
              </div>
            )}
            {para.glossMarkdown && (
              <pre
                className="text-xs overflow-x-auto p-2.5 rounded-lg script-safe m-0"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
              >
                {para.glossMarkdown}
              </pre>
            )}
          </article>
        ))}

        {filtered.length > limit && (
          <button
            type="button"
            onClick={() => setLimit((n) => n + 40)}
            className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            {t(`載入更多段落（尚餘 ${filtered.length - limit} 段）`, `Load more (${filtered.length - limit} remaining)`)}
          </button>
        )}
      </div>

      {showFootnotes && doc.footnoteList && (
        <section className="rounded-2xl p-4 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
          <h3 className="text-sm font-semibold m-0">{t('論文註腳', 'Footnotes')}</h3>
          {doc.footnoteList.slice(0, 60).map((fn) => (
            <div key={fn.id} className="text-xs pt-2 border-t space-y-1" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="font-mono text-[11px]" style={{ color: 'var(--accent)' }}>
                [{fn.id}] {fn.pageRange || ''}
              </div>
              <div className="script-safe">{fn.source}</div>
              {fn.translation && <div style={{ color: 'var(--text-secondary)' }}>{fn.translation}</div>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
