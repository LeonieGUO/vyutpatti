import { useEffect, useMemo, useReducer } from 'react';
import { History, Keyboard, Loader2, Search, SlidersHorizontal } from 'lucide-react';
import type { DictShardPayload, HanIndexRow, PreglossTuple } from '../../../shared/contracts/philologyAdapter';
import { staticPhilologyAdapter } from '../adapters/staticAdapter';
import { useI18n } from '../i18n';
import { clearRecentLookups, loadRecentLookups, pushRecentLookup } from '../utils/recentLookups';
import { loadTangutPhilologyExt, type TangutPhilologyExtStore } from '../utils/tangutPhilologyExt';
import { StaticDictDetailPane } from './StaticDictDetailPane';
import { StaticMiniImePopover } from './StaticDictLinkedCards';

function foldPhon(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f¹²³⁴⁵⁶⁷⁸⁹⁰₀₁₂₃₄₅₆₇₈₉·\-\s]/g, '')
    .toLowerCase();
}

interface State {
  index: HanIndexRow[] | null;
  ext: TangutPhilologyExtStore | null;
  query: string;
  fuzzy: boolean;
  showMiniIme: boolean;
  recent: string[];
  selected: HanIndexRow | null;
  shard: DictShardPayload | null;
  loadingShard: boolean;
  preglossMap: Record<string, PreglossTuple | null>;
  error: string | null;
}

type Action =
  | { type: 'INDEX_LOADED'; index: HanIndexRow[] }
  | { type: 'EXT_LOADED'; ext: TangutPhilologyExtStore }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'TOGGLE_FUZZY' }
  | { type: 'TOGGLE_MINI_IME' }
  | { type: 'SET_RECENT'; recent: string[] }
  | { type: 'SELECT'; row: HanIndexRow }
  | { type: 'SHARD_LOADED'; shard: DictShardPayload }
  | { type: 'PREGLOSS_LOADED'; key: string; value: PreglossTuple | null }
  | { type: 'ERROR'; message: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'INDEX_LOADED':
      return { ...state, index: action.index, error: null };
    case 'EXT_LOADED':
      return { ...state, ext: action.ext };
    case 'SET_QUERY':
      return { ...state, query: action.query };
    case 'TOGGLE_FUZZY':
      return { ...state, fuzzy: !state.fuzzy };
    case 'TOGGLE_MINI_IME':
      return { ...state, showMiniIme: !state.showMiniIme };
    case 'SET_RECENT':
      return { ...state, recent: action.recent };
    case 'SELECT':
      return { ...state, selected: action.row, shard: null, loadingShard: true, error: null };
    case 'SHARD_LOADED':
      return { ...state, shard: action.shard, loadingShard: false };
    case 'PREGLOSS_LOADED':
      return { ...state, preglossMap: { ...state.preglossMap, [action.key]: action.value } };
    case 'ERROR':
      return { ...state, loadingShard: false, error: action.message };
  }
}

export function StaticShardedDictPanel({
  initialQuery = '',
  onFindSimilar,
  onOpenWenhai,
  onOpenBuddhist,
  onOpenVerbs,
}: {
  initialQuery?: string;
  onFindSimilar?: (ch: string) => void;
  onOpenWenhai?: (ch: string) => void;
  onOpenBuddhist?: (q: string) => void;
  onOpenVerbs?: (q: string) => void;
}) {
  const { t } = useI18n();
  const [state, dispatch] = useReducer(reducer, {
    index: null,
    ext: null,
    query: initialQuery || '𗫂',
    fuzzy: false,
    showMiniIme: false,
    recent: typeof window !== 'undefined' ? loadRecentLookups('static_general') : [],
    selected: null,
    shard: null,
    loadingShard: false,
    preglossMap: {},
    error: null,
  });

  useEffect(() => {
    if (initialQuery) dispatch({ type: 'SET_QUERY', query: initialQuery });
  }, [initialQuery]);

  useEffect(() => {
    let alive = true;
    void staticPhilologyAdapter
      .loadHanIndex()
      .then((index) => {
        if (alive) dispatch({ type: 'INDEX_LOADED', index });
      })
      .catch((err) => {
        if (alive) dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) });
      });
    void loadTangutPhilologyExt()
      .then((ext) => {
        if (alive && ext) dispatch({ type: 'EXT_LOADED', ext });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const tongyinPeers = useMemo(() => {
    const raw = state.query.trim();
    if (!state.ext || !raw) return [];
    return state.ext.byTongyin.get(raw) || state.ext.byTongyin.get(raw.toUpperCase()) || [];
  }, [state.ext, state.query]);

  const matches = useMemo(() => {
    if (!state.index) return [];
    const raw = state.query.trim();
    if (!raw) return state.index.slice(0, 40);
    if (tongyinPeers.length > 0) {
      const peerSet = new Set(tongyinPeers);
      return state.index.filter((r) => r[1] === 0 && peerSet.has(r[0])).slice(0, 60);
    }
    const q = raw.toLowerCase();
    const qFold = state.fuzzy ? foldPhon(raw) : '';
    const exact: HanIndexRow[] = [];
    const partial: HanIndexRow[] = [];
    for (const row of state.index) {
      if (row[0] === raw) {
        exact.push(row);
      } else if (
        row[0].includes(raw) ||
        row[2].toLowerCase().includes(q) ||
        row[3].toLowerCase().includes(q) ||
        row[4].toLowerCase().includes(q) ||
        row[5].toLowerCase().includes(q) ||
        row[8].toLowerCase().includes(q) ||
        (state.fuzzy && qFold.length >= 2 && (foldPhon(row[3]).includes(qFold) || foldPhon(row[2]).includes(qFold)))
      ) {
        partial.push(row);
      }
      if (exact.length + partial.length >= 60) break;
    }
    return [...exact, ...partial].slice(0, 60);
  }, [state.index, state.query, state.fuzzy, tongyinPeers]);

  const selectRow = (row: HanIndexRow) => {
    dispatch({ type: 'SELECT', row });
    if (row[0]) dispatch({ type: 'SET_RECENT', recent: pushRecentLookup('static_general', row[0]) });
    void staticPhilologyAdapter
      .loadDictShard(row[10])
      .then((shard) => dispatch({ type: 'SHARD_LOADED', shard }))
      .catch((err) => dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) }));
  };

  useEffect(() => {
    if (state.index && !state.selected && matches.length > 0) selectRow(matches[0]);
  }, [state.index, state.selected, matches]);

  const handleLoadPregloss = (et: string) => {
    void staticPhilologyAdapter
      .loadPregloss(et)
      .then((val) => dispatch({ type: 'PREGLOSS_LOADED', key: et, value: val }));
  };

  if (!state.index) {
    return (
      <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        <span>{t('載入韓小忙・李范文分片詞典索引中…', 'Loading Han Xiaomang & Li Fanwen sharded index…')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={state.query}
            onChange={(e) => dispatch({ type: 'SET_QUERY', query: e.target.value })}
            placeholder={t(
              '輸入西夏字（𗫂）、GX 擬音（tja）、四角、李碼、漢義或《同音》組號（Ⅵ-101）…',
              'Search Tangut glyph, GX reading, Four-Corner, Li code, gloss, or Tongyin group (Ⅵ-101)…',
            )}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
        </div>
        <button
          type="button"
          onClick={() => dispatch({ type: 'TOGGLE_FUZZY' })}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs border cursor-pointer"
          style={{
            backgroundColor: state.fuzzy ? 'var(--accent-soft)' : 'var(--bg-card)',
            borderColor: state.fuzzy ? 'var(--border-accent)' : 'var(--border-hairline)',
            color: state.fuzzy ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{t('模糊擬音', 'Fuzzy')}</span>
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'TOGGLE_MINI_IME' })}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs border cursor-pointer"
          style={{
            backgroundColor: state.showMiniIme ? 'var(--accent-soft)' : 'var(--bg-card)',
            borderColor: state.showMiniIme ? 'var(--border-accent)' : 'var(--border-hairline)',
            color: state.showMiniIme ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span>{t('內嵌輸入', 'Mini IME')}</span>
        </button>
        <span className="font-mono text-xs px-2 py-1 rounded" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
          {matches.length} {t('筆', 'hits')}
        </span>
      </div>

      {state.showMiniIme && (
        <StaticMiniImePopover
          onInsert={(g) => dispatch({ type: 'SET_QUERY', query: state.query + g })}
          onClose={() => dispatch({ type: 'TOGGLE_MINI_IME' })}
        />
      )}

      {state.recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
            <History className="w-3 h-3" />
            {t('最近查詢：', 'Recent:')}
          </span>
          {state.recent.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => dispatch({ type: 'SET_QUERY', query: item })}
              className="px-2 py-0.5 rounded border script-safe cursor-pointer"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            >
              {item}
            </button>
          ))}
          <button
            type="button"
            onClick={() => dispatch({ type: 'SET_RECENT', recent: clearRecentLookups('static_general') })}
            className="text-[10.5px] bg-transparent border-0 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            {t('清空', 'Clear')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-1.5 max-h-[68vh] overflow-y-auto pr-1">
          {matches.map((row) => {
            const active = state.selected?.[0] === row[0] && state.selected?.[10] === row[10];
            return (
              <button
                key={`${row[0]}-${row[4]}-${row[10]}`}
                type="button"
                onClick={() => selectRow(row)}
                className="w-full text-left rounded-xl p-2.5 border transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg script-safe font-semibold">{row[0]}</span>
                  <span className="font-mono text-xs" style={{ color: 'var(--accent)' }}>{row[3] || row[2]}</span>
                </div>
                <div className="text-xs line-clamp-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>{row[8]}</div>
              </button>
            );
          })}
        </div>

        <StaticDictDetailPane
          selected={state.selected}
          shard={state.shard}
          loadingShard={state.loadingShard}
          error={state.error}
          preglossMap={state.preglossMap}
          onLoadPregloss={handleLoadPregloss}
          onLookupQuery={(q) => dispatch({ type: 'SET_QUERY', query: q })}
          onFindSimilar={onFindSimilar}
          onOpenWenhai={onOpenWenhai}
          onOpenBuddhist={onOpenBuddhist}
          onOpenVerbs={onOpenVerbs}
        />
      </div>
    </div>
  );
}
