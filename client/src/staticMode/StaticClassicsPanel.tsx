import { useEffect, useMemo, useReducer } from 'react';
import { BookMarked, Columns, List, Loader2, Search } from 'lucide-react';
import { classifyExampleProvenance } from '../../../shared/provenanceAndCitation';
import { AncientBookVerticalViewer } from '../components/AncientBookVerticalViewer';
import { TangutCorpusTierGuide } from '../components/TangutCorpusTierBadge';
import { PROJECT_STATS, webdataUrl } from '../generated/projectStats';
import { useI18n } from '../i18n';
import type { AncientBookColumn, AncientBookEdition } from '../types';
import { classifyTangutCorpusTier, type TangutCorpusTier } from '../utils/tangutCorpusTier';
import {
  StaticAncientEntryCard,
  StaticJuyongguanList,
  StaticTinbreakerList,
  type JuyongguanJson,
  type StaticAncientBookEntry,
  type TinbreakerJson,
} from './StaticClassicsSubpanels';
import { StaticJuyongguanParallelList } from './StaticJuyongguanParallel';

type ShelfId = 'leilin' | 'suijin' | 'ezang15' | 'juyongguan' | 'juyongguan_parallel' | 'tinbreaker';

interface AncientBookJson {
  book: AncientBookEdition & { titleEn?: string; subtitleEn?: string; citationEn?: string };
  entries: StaticAncientBookEntry[];
}

interface State {
  shelf: ShelfId;
  viewMode: 'vertical' | 'list';
  folioIndex: number;
  selectedColumnId: string | null;
  selectedEntryKeys: string[];
  query: string;
  tbSource: string;
  tbTier: TangutCorpusTier | 'all';
  limit: number;
  loading: boolean;
  error: string | null;
  books: Partial<Record<'leilin' | 'suijin' | 'ezang15', AncientBookJson>>;
  juyongguan: JuyongguanJson | null;
  tinbreaker: TinbreakerJson | null;
}

type Action =
  | { type: 'SELECT_SHELF'; shelf: ShelfId }
  | { type: 'SET_VIEW'; viewMode: 'vertical' | 'list' }
  | { type: 'SET_FOLIO'; index: number }
  | { type: 'SELECT_COL'; colId: string; entryKeys: string[] }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'SET_TB_SOURCE'; source: string }
  | { type: 'SET_TB_TIER'; tier: TangutCorpusTier | 'all' }
  | { type: 'SHOW_MORE' }
  | { type: 'LOAD_START' }
  | { type: 'BOOK_LOADED'; id: 'leilin' | 'suijin' | 'ezang15'; data: AncientBookJson }
  | { type: 'JYG_LOADED'; data: JuyongguanJson }
  | { type: 'TB_LOADED'; data: TinbreakerJson }
  | { type: 'ERROR'; message: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SELECT_SHELF':
      return { ...state, shelf: action.shelf, query: '', tbSource: 'all', tbTier: 'all', limit: 30, folioIndex: 0, selectedColumnId: null, selectedEntryKeys: [], error: null };
    case 'SET_VIEW': return { ...state, viewMode: action.viewMode };
    case 'SET_FOLIO': return { ...state, folioIndex: action.index, selectedColumnId: null, selectedEntryKeys: [] };
    case 'SELECT_COL': return { ...state, selectedColumnId: action.colId, selectedEntryKeys: action.entryKeys };
    case 'SET_QUERY': return { ...state, query: action.query, limit: 30 };
    case 'SET_TB_SOURCE': return { ...state, tbSource: action.source, limit: 30 };
    case 'SET_TB_TIER': return { ...state, tbTier: action.tier, limit: 30 };
    case 'SHOW_MORE': return { ...state, limit: state.limit + 30 };
    case 'LOAD_START': return { ...state, loading: true, error: null };
    case 'BOOK_LOADED': return { ...state, loading: false, books: { ...state.books, [action.id]: action.data } };
    case 'JYG_LOADED': return { ...state, loading: false, juyongguan: action.data };
    case 'TB_LOADED': return { ...state, loading: false, tinbreaker: action.data };
    case 'ERROR': return { ...state, loading: false, error: action.message };
  }
}

const SHELF_META: Record<ShelfId, { file: 'leilin_ancient_book.json' | 'suijin_ancient_book.json' | 'ezang15_ancient_book.json' | 'juyongguan_corpus.json' | 'tinbreaker_corpus.json'; zh: string; en: string }> = {
  leilin: { file: 'leilin_ancient_book.json', zh: '《類林》刻本 (217 葉)', en: 'Leilin (217 folios)' },
  suijin: { file: 'suijin_ancient_book.json', zh: '《碎金》刻本 (12 葉)', en: 'Suijin (12 folios)' },
  ezang15: { file: 'ezang15_ancient_book.json', zh: '《俄藏15》刻本 (7 葉)', en: 'Ezang 15 (7 folios)' },
  juyongguan: { file: 'juyongguan_corpus.json', zh: '《居庸關》萊比錫標註 (26)', en: 'Juyongguan Glosses (26)' },
  juyongguan_parallel: { file: 'juyongguan_corpus.json', zh: '《居庸關》四語平行對勘 (264)', en: 'Juyongguan 4-Lang Parallel (264)' },
  tinbreaker: { file: 'tinbreaker_corpus.json', zh: `tinbreaker 原典 (${PROJECT_STATS.counts.tinbreakerEntries.toLocaleString()})`, en: `tinbreaker (${PROJECT_STATS.counts.tinbreakerEntries.toLocaleString()})` },
};

export function StaticClassicsPanel() {
  const { t, lang } = useI18n();
  const [state, dispatch] = useReducer(reducer, {
    shelf: 'leilin',
    viewMode: 'vertical',
    folioIndex: 0,
    selectedColumnId: null,
    selectedEntryKeys: [],
    query: '',
    tbSource: 'all',
    tbTier: 'all',
    limit: 30,
    loading: false,
    error: null,
    books: {},
    juyongguan: null,
    tinbreaker: null,
  });

  const bookShelf: 'leilin' | 'suijin' | 'ezang15' | null =
    state.shelf === 'leilin' || state.shelf === 'suijin' || state.shelf === 'ezang15' ? state.shelf : null;
  const cachedLoaded = bookShelf
    ? Boolean(state.books[bookShelf])
    : state.shelf === 'tinbreaker'
      ? Boolean(state.tinbreaker)
      : Boolean(state.juyongguan);

  useEffect(() => {
    if (cachedLoaded) return;
    let alive = true;
    dispatch({ type: 'LOAD_START' });
    void fetch(webdataUrl(SHELF_META[state.shelf].file))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!alive) return;
        if (bookShelf) {
          dispatch({ type: 'BOOK_LOADED', id: bookShelf, data: data as AncientBookJson });
        } else if (state.shelf === 'tinbreaker') {
          dispatch({ type: 'TB_LOADED', data: data as TinbreakerJson });
        } else {
          dispatch({ type: 'JYG_LOADED', data: data as JuyongguanJson });
        }
      })
      .catch((err) => {
        if (alive) dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      alive = false;
    };
  }, [state.shelf, bookShelf, cachedLoaded]);

  const activeBook = bookShelf ? state.books[bookShelf] ?? null : null;
  const q = state.query.trim().toLowerCase();

  const entryMap = useMemo(() => {
    const m = new Map<string, StaticAncientBookEntry>();
    if (activeBook) for (const e of activeBook.entries) m.set(e.key, e);
    return m;
  }, [activeBook]);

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
    return state.juyongguan.gloss.filter((g) =>
      `${g.ex} ${g.ft} ${g.ftEn || ''} ${(g.p || []).map((p) => p[2]).join(' ')}`.toLowerCase().includes(q),
    );
  }, [state.juyongguan, q]);

  const filteredTb = useMemo(() => {
    if (!state.tinbreaker) return [];
    return state.tinbreaker.items.filter((it) => {
      if (state.tbSource !== 'all' && it.g !== state.tbSource) return false;
      if (state.tbTier !== 'all' && classifyTangutCorpusTier({ bookId: it.g, sourceDoc: it.n, hasParallels: Boolean(it.p && it.p.length > 0) }) !== state.tbTier) return false;
      if (!q) return true;
      return `${it.n} ${it.ex} ${it.ft || ''}`.toLowerCase().includes(q);
    });
  }, [state.tinbreaker, state.tbSource, state.tbTier, q]);

  const handleSelectColumn = (col: AncientBookColumn) => {
    dispatch({ type: 'SELECT_COL', colId: col.id, entryKeys: col.entryKeys || [] });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
          <BookMarked className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          {t('西夏古籍豎排與原典語料書架', 'Tangut Vertical Classics & Primary Corpus Shelf')}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(SHELF_META) as ShelfId[]).map((id) => {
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
                {t(SHELF_META[id].zh, SHELF_META[id].en)}
              </button>
            );
          })}
        </div>
      </div>

      <TangutCorpusTierGuide />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={state.query}
            onChange={(e) => dispatch({ type: 'SET_QUERY', query: e.target.value })}
            placeholder={t('在當前典籍中檢索西夏原文、漢藏譯文或編號…', 'Filter passages by Tangut text, translation, or ID…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        {activeBook && (
          <div className="inline-flex rounded-xl border overflow-hidden text-xs" style={{ borderColor: 'var(--border-hairline)' }}>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_VIEW', viewMode: 'vertical' })}
              className="inline-flex items-center gap-1 px-2.5 py-2 cursor-pointer"
              style={{
                backgroundColor: state.viewMode === 'vertical' ? 'var(--accent-soft)' : 'var(--bg-card)',
                color: state.viewMode === 'vertical' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <Columns className="w-3.5 h-3.5" />
              <span>{t('古籍豎排', 'Woodblock')}</span>
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: 'SET_VIEW', viewMode: 'list' })}
              className="inline-flex items-center gap-1 px-2.5 py-2 cursor-pointer"
              style={{
                backgroundColor: state.viewMode === 'list' ? 'var(--accent-soft)' : 'var(--bg-card)',
                color: state.viewMode === 'list' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <List className="w-3.5 h-3.5" />
              <span>{t('條目列表', 'List')}</span>
            </button>
          </div>
        )}
      </div>

      {state.loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>{t('載入古籍語料中…', 'Loading classical text…')}</span>
        </div>
      )}
      {state.error && <div className="text-xs text-red-500">{state.error}</div>}

      {!state.loading && state.shelf === 'juyongguan' && state.juyongguan && (
        <StaticJuyongguanList doc={state.juyongguan} items={filteredJyg} limit={state.limit} onShowMore={() => dispatch({ type: 'SHOW_MORE' })} />
      )}

      {!state.loading && state.shelf === 'juyongguan_parallel' && state.juyongguan && (
        <StaticJuyongguanParallelList
          units={state.juyongguan.parallel || []}
          query={state.query}
          limit={state.limit}
          onShowMore={() => dispatch({ type: 'SHOW_MORE' })}
        />
      )}

      {!state.loading && state.shelf === 'tinbreaker' && state.tinbreaker && (
        <StaticTinbreakerList
          doc={state.tinbreaker}
          items={filteredTb}
          sourceFilter={state.tbSource}
          tierFilter={state.tbTier}
          limit={state.limit}
          onSelectSource={(source) => dispatch({ type: 'SET_TB_SOURCE', source })}
          onSelectTier={(tier) => dispatch({ type: 'SET_TB_TIER', tier })}
          onShowMore={() => dispatch({ type: 'SHOW_MORE' })}
        />
      )}

      {!state.loading && activeBook && (() => {
        const sampleEntry = activeBook.entries[0];
        const bookProv = classifyExampleProvenance({ status: sampleEntry?.status || 'draft', model: sampleEntry?.engine || 'V4 MLX' });
        const selectedEntries = state.selectedEntryKeys.map((k) => entryMap.get(k)).filter((e): e is StaticAncientBookEntry => Boolean(e));
        return (
          <div className="space-y-3">
            <div className="rounded-xl p-3.5 border space-y-1.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm">{lang === 'en' ? activeBook.book.titleEn || activeBook.book.title : activeBook.book.title}</span>
                {activeBook.book.tangutTitle && <span className="script-safe text-base" style={{ color: 'var(--accent)' }}>{activeBook.book.tangutTitle}</span>}
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-medium" style={bookProv.tier === 'verified' ? { backgroundColor: 'rgba(52, 211, 153, 0.14)', color: '#6ee7b7' } : { backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }}>
                  {lang === 'en' ? bookProv.labelEn : bookProv.labelZh}
                </span>
              </div>
              {bookProv.tier === 'machine' && <div className="text-[11px]" style={{ color: '#fbbf24' }}>{lang === 'en' ? bookProv.tooltipEn : bookProv.tooltipZh}</div>}
            </div>

            {state.viewMode === 'vertical' && !q ? (
              <div className="space-y-3">
                <AncientBookVerticalViewer
                  book={activeBook.book}
                  activeFolioIndex={state.folioIndex}
                  onChangeFolioIndex={(idx) => dispatch({ type: 'SET_FOLIO', index: idx })}
                  selectedColumnId={state.selectedColumnId}
                  onSelectColumn={handleSelectColumn}
                />
                {selectedEntries.length > 0 ? (
                  <div className="space-y-2">{selectedEntries.map((e) => <StaticAncientEntryCard key={e.key} entry={e} />)}</div>
                ) : (
                  <div className="text-xs text-center py-2" style={{ color: 'var(--text-muted)' }}>
                    {t('點擊上方任一古籍豎欄即可查看對應之萊比錫逐詞標註與譯文', 'Click any woodblock column above to inspect its synchronized Leipzig gloss')}
                  </div>
                )}
              </div>
            ) : (
              <>
                {filteredBookEntries.slice(0, state.limit).map((e) => <StaticAncientEntryCard key={e.key} entry={e} />)}
                {filteredBookEntries.length > state.limit && (
                  <button type="button" onClick={() => dispatch({ type: 'SHOW_MORE' })} className="px-4 py-1.5 rounded-lg text-xs border cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
                    {t(`載入更多（尚餘 ${filteredBookEntries.length - state.limit} 條）`, `Load more (${filteredBookEntries.length - state.limit} remaining)`)}
                  </button>
                )}
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}
