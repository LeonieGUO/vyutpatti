import { useEffect, useMemo, useReducer } from 'react';
import { BookMarked, Loader2, Search } from 'lucide-react';
import { classifyExampleProvenance } from '../../../shared/provenanceAndCitation';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';

type ShelfId = 'suijin' | 'leilin' | 'ezang15' | 'juyongguan';

interface AncientBookJson {
  book: {
    id: string;
    title: string;
    titleEn?: string;
    tangutTitle?: string;
    subtitle?: string;
    citation?: string;
    description?: string;
  };
  entries: Array<{
    key: string;
    status?: string;
    engine?: string;
    textSnippet: string;
    sentences?: Array<{
      num?: string;
      ex: string;
      tokens?: Array<{ gla: string; glb: string; glc: string }>;
      ft?: string;
    }>;
  }>;
}

interface JuyongguanJson {
  title: string;
  titleEn?: string;
  citation?: string;
  gloss: Array<{
    n: string;
    ex: string;
    t: Array<[string, string, string]>;
    ft: string;
    ftEn?: string;
    p?: Array<[string, string, string]>;
  }>;
}

interface State {
  shelf: ShelfId;
  query: string;
  limit: number;
  loading: boolean;
  error: string | null;
  books: Partial<Record<'suijin' | 'leilin' | 'ezang15', AncientBookJson>>;
  juyongguan: JuyongguanJson | null;
}

type Action =
  | { type: 'SELECT_SHELF'; shelf: ShelfId }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'SHOW_MORE' }
  | { type: 'LOAD_START' }
  | { type: 'BOOK_LOADED'; id: 'suijin' | 'leilin' | 'ezang15'; data: AncientBookJson }
  | { type: 'JYG_LOADED'; data: JuyongguanJson }
  | { type: 'ERROR'; message: string };

const SHELF_FILES: Record<ShelfId, { file: string; zh: string; en: string }> = {
  suijin: { file: 'suijin_ancient_book.json', zh: '《碎金》', en: 'Suijin' },
  juyongguan: { file: 'juyongguan_corpus.json', zh: '《居庸關造塔功德記》', en: 'Juyongguan Inscription' },
  ezang15: { file: 'ezang15_ancient_book.json', zh: '《俄藏15》', en: 'TK/Ezang 15' },
  leilin: { file: 'leilin_ancient_book.json', zh: '《類林》', en: 'Leilin' },
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SELECT_SHELF':
      return { ...state, shelf: action.shelf, limit: 30, error: null };
    case 'SET_QUERY':
      return { ...state, query: action.query, limit: 30 };
    case 'SHOW_MORE':
      return { ...state, limit: state.limit + 40 };
    case 'LOAD_START':
      return { ...state, loading: true, error: null };
    case 'BOOK_LOADED':
      return { ...state, loading: false, books: { ...state.books, [action.id]: action.data } };
    case 'JYG_LOADED':
      return { ...state, loading: false, juyongguan: action.data };
    case 'ERROR':
      return { ...state, loading: false, error: action.message };
  }
}

export function StaticClassicsPanel() {
  const { t, lang } = useI18n();
  const [state, dispatch] = useReducer(reducer, {
    shelf: 'suijin',
    query: '',
    limit: 30,
    loading: false,
    error: null,
    books: {},
    juyongguan: null,
  });

  const cachedLoaded =
    state.shelf === 'juyongguan' ? Boolean(state.juyongguan) : Boolean(state.books[state.shelf]);

  useEffect(() => {
    if (cachedLoaded) return;
    let alive = true;
    dispatch({ type: 'LOAD_START' });
    const file = SHELF_FILES[state.shelf].file;
    void fetch(webdataUrl(file))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!alive) return;
        if (state.shelf === 'juyongguan') {
          dispatch({ type: 'JYG_LOADED', data: data as JuyongguanJson });
        } else {
          dispatch({ type: 'BOOK_LOADED', id: state.shelf, data: data as AncientBookJson });
        }
      })
      .catch((err) => {
        if (alive) dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      alive = false;
    };
  }, [state.shelf, cachedLoaded]);

  const activeBook = state.shelf !== 'juyongguan' ? state.books[state.shelf] : null;
  const q = state.query.trim().toLowerCase();

  const filteredBookEntries = useMemo(() => {
    if (!activeBook) return [];
    if (!q) return activeBook.entries;
    return activeBook.entries.filter((e) => {
      const sentBlob = (e.sentences || []).map((s) => `${s.ex} ${s.ft || ''}`).join(' ');
      return `${e.textSnippet} ${sentBlob}`.toLowerCase().includes(q);
    });
  }, [activeBook, q]);

  const filteredJyg = useMemo(() => {
    if (!state.juyongguan) return [];
    if (!q) return state.juyongguan.gloss;
    return state.juyongguan.gloss.filter((g) => {
      const par = (g.p || []).map((p) => p[2]).join(' ');
      return `${g.ex} ${g.ft} ${g.ftEn || ''} ${par}`.toLowerCase().includes(q);
    });
  }, [state.juyongguan, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
          <BookMarked className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          {t('西夏古籍書架與《居庸關》多語勘同', 'Tangut Classics & Juyongguan Parallel Shelf')}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(SHELF_FILES) as ShelfId[]).map((id) => {
            const active = state.shelf === id;
            return (
              <button
                key={id}
                type="button"
                data-classics-shelf={id}
                onClick={() => dispatch({ type: 'SELECT_SHELF', shelf: id })}
                className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer transition"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {t(SHELF_FILES[id].zh, SHELF_FILES[id].en)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
        <input
          value={state.query}
          onChange={(e) => dispatch({ type: 'SET_QUERY', query: e.target.value })}
          placeholder={t('在當前典籍中檢索西夏原文或譯文…', 'Filter passages by Tangut text or translation…')}
          className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
        />
      </div>

      {state.loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>{t('載入古籍語料中…', 'Loading classical text…')}</span>
        </div>
      )}
      {state.error && <div className="text-xs text-red-500">{state.error}</div>}

      {!state.loading && state.shelf === 'juyongguan' && state.juyongguan && (
        <div className="space-y-3">
          <div className="rounded-xl p-3 border text-xs space-y-1" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="font-semibold text-sm">{lang === 'en' ? state.juyongguan.titleEn || state.juyongguan.title : state.juyongguan.title}</div>
            {state.juyongguan.citation && <div style={{ color: 'var(--text-muted)' }}>{state.juyongguan.citation}</div>}
          </div>
          {filteredJyg.slice(0, state.limit).map((item) => (
            <div key={item.n} className="rounded-xl p-3.5 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  #{item.n}
                </span>
                <TangutSpeakButton text={item.ex} compact />
              </div>
              <div className="text-base script-safe font-medium">{item.ex}</div>
              <div className="flex flex-wrap gap-2">
                {item.t.map(([gla, glb, glc], idx) => (
                  <div key={idx} className="inline-flex flex-col px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <span className="script-safe font-medium">{gla}</span>
                    <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{glb}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{glc}</span>
                  </div>
                ))}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                {lang === 'en' ? item.ftEn || item.ft : item.ft}
              </div>
              {(item.p || []).length > 0 && (
                <div className="pt-1.5 border-t space-y-1 text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}>
                  {(item.p || []).map(([pLang, label, text], idx) => (
                    <div key={idx}>
                      <strong className="uppercase text-[10px] mr-1.5">{label || pLang}:</strong>
                      <span className="script-safe">{text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {filteredJyg.length > state.limit && (
            <button type="button" onClick={() => dispatch({ type: 'SHOW_MORE' })} className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
              {t(`載入更多（尚餘 ${filteredJyg.length - state.limit} 條）`, `Load more (${filteredJyg.length - state.limit} remaining)`)}
            </button>
          )}
        </div>
      )}

      {!state.loading && activeBook && (() => {
        const sampleEntry = activeBook.entries[0];
        const bookProv = classifyExampleProvenance({
          status: sampleEntry?.status || 'draft',
          model: sampleEntry?.engine || 'V4 MLX',
        });
        return (
        <div className="space-y-3">
          <div className="rounded-xl p-3.5 border space-y-1.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-sm">{lang === 'en' ? activeBook.book.titleEn || activeBook.book.title : activeBook.book.title}</span>
              {activeBook.book.tangutTitle && (
                <span className="script-safe text-base" style={{ color: 'var(--accent)' }}>{activeBook.book.tangutTitle}</span>
              )}
              <span
                className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-medium"
                style={
                  bookProv.tier === 'verified'
                    ? { backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' }
                    : bookProv.tier === 'scholar-cited'
                      ? { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
                      : { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }
                }
                title={lang === 'en' ? bookProv.tooltipEn : bookProv.tooltipZh}
              >
                {lang === 'en' ? bookProv.labelEn : bookProv.labelZh}
              </span>
            </div>
            {bookProv.tier === 'machine' && (
              <div className="text-[11px]" style={{ color: '#fbbf24' }}>
                {lang === 'en' ? bookProv.tooltipEn : bookProv.tooltipZh}
              </div>
            )}
            {activeBook.book.citation && <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{activeBook.book.citation}</div>}
          </div>
          {filteredBookEntries.slice(0, state.limit).map((entry) => (
            <div key={entry.key} className="rounded-xl p-3.5 border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
              {(entry.sentences || []).map((sent, sIdx) => (
                <div key={sIdx} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono" style={{ color: 'var(--accent)' }}>{sent.num || `#${sIdx + 1}`}</span>
                    <TangutSpeakButton text={sent.ex} compact />
                  </div>
                  <div className="text-base script-safe font-medium">{sent.ex}</div>
                  {sent.tokens && sent.tokens.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {sent.tokens.map((tok, tIdx) => (
                        <div key={tIdx} className="inline-flex flex-col px-1.5 py-0.5 rounded text-xs" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          <span className="script-safe font-medium">{tok.gla}</span>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>{tok.glb}</span>
                          <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>{tok.glc}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {sent.ft && <div className="text-xs" style={{ color: 'var(--text-primary)' }}>{sent.ft}</div>}
                </div>
              ))}
            </div>
          ))}
          {filteredBookEntries.length > state.limit && (
            <button type="button" onClick={() => dispatch({ type: 'SHOW_MORE' })} className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
              {t(`載入更多（尚餘 ${filteredBookEntries.length - state.limit} 條）`, `Load more (${filteredBookEntries.length - state.limit} remaining)`)}
            </button>
          )}
        </div>
        );
      })()}
    </div>
  );
}
