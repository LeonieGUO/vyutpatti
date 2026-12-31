import { useEffect, useMemo, useReducer, useState } from 'react';
import { BookMarked, BookOpenText, Check, Columns2, Copy, ExternalLink, ListTree, Loader2, Maximize2, Minimize2, Search, Sparkles } from 'lucide-react';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { StaticReaderFootnoteSidebar, StaticReaderOutlineSidebar, StaticReaderParagraphCard, type ReaderBodyItem, type ReaderFootnoteItem, type ReaderOutlineItem, type ReaderViewMode } from './StaticReaderSidebars';

interface ReaderDemoJson {
  id: string;
  title: string;
  authors: string;
  citation: string;
  sourceUrl?: string;
  totalPages: number;
  outline?: ReaderOutlineItem[];
  body: ReaderBodyItem[];
  footnoteList?: ReaderFootnoteItem[];
}

interface State {
  doc: ReaderDemoJson | null;
  query: string;
  fnQuery: string;
  mode: ReaderViewMode;
  showOutline: boolean;
  showFootnotes: boolean;
  focusMode: boolean;
  glossedOnly: boolean;
  activeParaId: string | null;
  activeNoteId: string | null;
  limit: number;
}

type Action =
  | { type: 'LOADED'; doc: ReaderDemoJson }
  | { type: 'SET_QUERY'; value: string }
  | { type: 'SET_FN_QUERY'; value: string }
  | { type: 'SET_MODE'; mode: ReaderViewMode }
  | { type: 'TOGGLE_OUTLINE' }
  | { type: 'TOGGLE_FOOTNOTES' }
  | { type: 'TOGGLE_FOCUS' }
  | { type: 'TOGGLE_GLOSSED' }
  | { type: 'SELECT_PARA'; id: string; ensureLimit?: number }
  | { type: 'SELECT_NOTE'; id: string }
  | { type: 'SHOW_MORE' };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'LOADED': return { ...state, doc: action.doc };
    case 'SET_QUERY': return { ...state, query: action.value, limit: 60 };
    case 'SET_FN_QUERY': return { ...state, fnQuery: action.value };
    case 'SET_MODE': return { ...state, mode: action.mode };
    case 'TOGGLE_OUTLINE': return { ...state, showOutline: !state.showOutline, focusMode: false };
    case 'TOGGLE_FOOTNOTES': return { ...state, showFootnotes: !state.showFootnotes, focusMode: false };
    case 'TOGGLE_FOCUS': return { ...state, focusMode: !state.focusMode, showOutline: state.focusMode, showFootnotes: state.focusMode };
    case 'TOGGLE_GLOSSED': return { ...state, glossedOnly: !state.glossedOnly, limit: 80 };
    case 'SELECT_PARA': return { ...state, activeParaId: action.id, limit: action.ensureLimit ? Math.max(state.limit, action.ensureLimit) : state.limit };
    case 'SELECT_NOTE': return { ...state, activeNoteId: action.id, showFootnotes: true, focusMode: false };
    case 'SHOW_MORE': return { ...state, limit: state.limit + 60 };
  }
}

let cachedDemo: ReaderDemoJson | null = null;

export function StaticReaderDemoPanel() {
  const { t } = useI18n();
  const [copiedCite, setCopiedCite] = useState(false);
  const [state, dispatch] = useReducer(reducer, {
    doc: cachedDemo,
    query: '',
    fnQuery: '',
    mode: 'vertical',
    showOutline: true,
    showFootnotes: true,
    focusMode: false,
    glossedOnly: false,
    activeParaId: null,
    activeNoteId: null,
    limit: 60,
  });

  useEffect(() => {
    if (cachedDemo) return;
    let alive = true;
    void fetch(webdataUrl('reader_ma_2025.json'))
      .then((r) => r.json() as Promise<ReaderDemoJson>)
      .then((d) => {
        cachedDemo = d;
        if (alive) dispatch({ type: 'LOADED', doc: d });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const knownNoteIds = useMemo(() => {
    const ids = new Set<string>();
    for (const fn of state.doc?.footnoteList || []) ids.add(fn.id);
    return ids;
  }, [state.doc]);

  const notesByPara = useMemo(() => {
    const map = new Map<string, ReaderFootnoteItem[]>();
    for (const fn of state.doc?.footnoteList || []) {
      if (!fn.citedParaId) continue;
      const list = map.get(fn.citedParaId) || [];
      list.push(fn);
      map.set(fn.citedParaId, list);
    }
    return map;
  }, [state.doc]);

  const glossedCount = useMemo(
    () => (state.doc?.body || []).filter((p) => Boolean(p.glossMarkdown?.trim())).length,
    [state.doc],
  );

  const filtered = useMemo(() => {
    if (!state.doc) return [];
    const q = state.query.trim().toLowerCase();
    return state.doc.body.filter((p) => {
      if (state.glossedOnly && !p.glossMarkdown?.trim()) return false;
      if (!q) return true;
      return `${p.source} ${p.translation} ${p.glossMarkdown || ''}`.toLowerCase().includes(q);
    });
  }, [state.doc, state.query, state.glossedOnly]);

  const jumpToParagraph = (paraId: string) => {
    const idx = filtered.findIndex((p) => p.id === paraId);
    dispatch({ type: 'SELECT_PARA', id: paraId, ensureLimit: idx >= 0 ? idx + 15 : undefined });
    requestAnimationFrame(() => {
      document.getElementById(`static-reader-p-${paraId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleFootnoteClick = (noteId: string) => {
    dispatch({ type: 'SELECT_NOTE', id: noteId });
    requestAnimationFrame(() => {
      document.getElementById(`static-reader-fn-${noteId}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  if (!state.doc) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入雙語論文示範（Ma 2025 JAOS）中…', 'Loading bilingual paper demo (Ma 2025 JAOS)…')}</span>
      </div>
    );
  }

  const outline = state.doc.outline || [];
  const footnotes = state.doc.footnoteList || [];
  const hasLeft = state.showOutline && !state.focusMode && outline.length > 0;
  const hasRight = state.showFootnotes && !state.focusMode && footnotes.length > 0;
  const gridCols =
    hasLeft && hasRight
      ? 'lg:grid-cols-[220px_minmax(0,1fr)_280px]'
      : hasLeft
        ? 'lg:grid-cols-[220px_minmax(0,1fr)]'
        : hasRight
          ? 'lg:grid-cols-[minmax(0,1fr)_280px]'
          : 'lg:grid-cols-1';

  const viewModes: Array<{ id: ReaderViewMode; zh: string; en: string }> = [
    { id: 'vertical', zh: '縱排對照', en: 'Vertical' },
    { id: 'split', zh: '左右並排', en: 'Side-by-Side' },
    { id: 'source', zh: '僅原文', en: 'Source Only' },
    { id: 'translation', zh: '僅譯文', en: 'Translation Only' },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl p-4 border space-y-3" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <BookOpenText className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              {state.doc.title}
            </h2>
            <p className="text-xs m-0 mt-1" style={{ color: 'var(--text-muted)' }}>{state.doc.citation}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!state.doc) return;
                void navigator.clipboard.writeText(state.doc.citation).then(() => {
                  setCopiedCite(true);
                  setTimeout(() => setCopiedCite(false), 1500);
                });
              }}
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-subtle)' }}
            >
              {copiedCite ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCite ? t('已複製引文', 'Copied') : t('複製 HMST 引文', 'Copy Citation')}</span>
            </button>
            {state.doc.sourceUrl && (
              <a href={state.doc.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border" style={{ borderColor: 'var(--border-hairline)', color: 'var(--accent)' }}>
                <span>OA PDF (JAOS)</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        {/* Reading progress bar */}
        {(() => {
          const total = state.doc.body.length || 1;
          const activeIdx = state.activeParaId ? state.doc.body.findIndex((p) => p.id === state.activeParaId) : 0;
          const currentPos = Math.max(1, (activeIdx >= 0 ? activeIdx : 0) + 1);
          const pct = Math.round((currentPos / total) * 100);
          return (
            <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span className="font-mono shrink-0">{t(`閱讀進度 §${currentPos}/${total} (${pct}%)`, `Progress §${currentPos}/${total} (${pct}%)`)}</span>
              <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }} />
              </div>
            </div>
          );
        })()}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {viewModes.map((m) => (
              <button
                key={m.id}
                type="button"
                data-reader-mode={m.id}
                onClick={() => dispatch({ type: 'SET_MODE', mode: m.id })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                style={{
                  backgroundColor: state.mode === m.id ? 'var(--accent-soft)' : 'transparent',
                  borderColor: state.mode === m.id ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: state.mode === m.id ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {m.id === 'split' && <Columns2 className="w-3 h-3" />}
                <span>{t(m.zh, m.en)}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" data-reader-glossed-only="1" onClick={() => dispatch({ type: 'TOGGLE_GLOSSED' })} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer" style={{ backgroundColor: state.glossedOnly ? 'var(--accent-soft)' : 'transparent', borderColor: state.glossedOnly ? 'var(--border-accent)' : 'var(--border-hairline)', color: state.glossedOnly ? 'var(--accent)' : 'var(--text-secondary)' }}>
              <Sparkles className="w-3 h-3" />
              <span>{t(`僅含萊比錫標註 (${glossedCount})`, `Glossed Only (${glossedCount})`)}</span>
            </button>
            {outline.length > 0 && (
              <button type="button" onClick={() => dispatch({ type: 'TOGGLE_OUTLINE' })} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer" style={{ backgroundColor: hasLeft ? 'var(--accent-soft)' : 'transparent', borderColor: hasLeft ? 'var(--border-accent)' : 'var(--border-hairline)', color: hasLeft ? 'var(--accent)' : 'var(--text-secondary)' }}>
                <ListTree className="w-3 h-3" />
                <span>{t(`目錄 (${outline.length})`, `Outline (${outline.length})`)}</span>
              </button>
            )}
            {footnotes.length > 0 && (
              <button type="button" onClick={() => dispatch({ type: 'TOGGLE_FOOTNOTES' })} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer" style={{ backgroundColor: hasRight ? 'var(--accent-soft)' : 'transparent', borderColor: hasRight ? 'var(--border-accent)' : 'var(--border-hairline)', color: hasRight ? 'var(--accent)' : 'var(--text-secondary)' }}>
                <BookMarked className="w-3 h-3" />
                <span>{t(`同步腳註 (${footnotes.length})`, `Footnotes (${footnotes.length})`)}</span>
              </button>
            )}
            <button type="button" onClick={() => dispatch({ type: 'TOGGLE_FOCUS' })} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border cursor-pointer" style={{ backgroundColor: state.focusMode ? 'var(--accent-soft)' : 'transparent', borderColor: state.focusMode ? 'var(--border-accent)' : 'var(--border-hairline)', color: state.focusMode ? 'var(--accent)' : 'var(--text-secondary)' }}>
              {state.focusMode ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
              <span>{t('專注模式', 'Focus')}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
        <input
          value={state.query}
          onChange={(e) => dispatch({ type: 'SET_QUERY', value: e.target.value })}
          placeholder={t('檢索段落、西夏詞、萊比錫逐詞標註或阿底峽（Atiśa）文獻…', 'Search paragraphs, Tangut terms, Leipzig glosses, or Atiśa passages…')}
          className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
        />
      </div>

      <div className={`grid grid-cols-1 ${gridCols} gap-4 items-start`}>
        {hasLeft && (
          <StaticReaderOutlineSidebar
            outline={outline}
            activeId={state.activeParaId}
            onJumpToParagraph={jumpToParagraph}
            onClose={() => dispatch({ type: 'TOGGLE_OUTLINE' })}
          />
        )}

        <div className="space-y-3 min-w-0">
          {filtered.slice(0, state.limit).map((para) => (
            <StaticReaderParagraphCard
              key={para.id}
              para={para}
              paraNotes={notesByPara.get(para.id) || []}
              mode={state.mode}
              isHighlighted={state.activeParaId === para.id}
              knownNoteIds={knownNoteIds}
              activeNoteId={state.activeNoteId}
              onFootnoteClick={handleFootnoteClick}
            />
          ))}
          {filtered.length > state.limit && (
            <button type="button" onClick={() => dispatch({ type: 'SHOW_MORE' })} className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
              {t(`載入更多段落（尚餘 ${filtered.length - state.limit} 段）`, `Load more (${filtered.length - state.limit} remaining)`)}
            </button>
          )}
        </div>

        {hasRight && (
          <StaticReaderFootnoteSidebar
            footnotes={footnotes}
            activeNoteId={state.activeNoteId}
            searchQuery={state.fnQuery}
            onSearchChange={(value) => dispatch({ type: 'SET_FN_QUERY', value })}
            onSelectNote={handleFootnoteClick}
            onJumpToCitation={jumpToParagraph}
            onClose={() => dispatch({ type: 'TOGGLE_FOOTNOTES' })}
          />
        )}
      </div>
    </div>
  );
}
