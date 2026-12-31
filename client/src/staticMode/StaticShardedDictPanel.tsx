import { useEffect, useMemo, useReducer, useState } from 'react';
import { BookOpen, Loader2, Search } from 'lucide-react';
import type {
  DictShardPayload,
  HanIndexRow,
  PreglossTuple,
} from '../../../shared/contracts/philologyAdapter';
import { staticPhilologyAdapter } from '../adapters/staticAdapter';
import { CopyCitationButton } from '../components/CopyCitationButton';
import { TangutSpeakButton } from '../components/TangutSpeakButton';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import { StaticDictExampleRow } from './StaticDictExampleRow';
import { StaticPhilologyCard, StaticRadicalsStrip } from './StaticPhilologyCard';

interface State {
  index: HanIndexRow[] | null;
  query: string;
  selected: HanIndexRow | null;
  shard: DictShardPayload | null;
  loadingShard: boolean;
  preglossMap: Record<string, PreglossTuple | null>;
  error: string | null;
}

type Action =
  | { type: 'INDEX_LOADED'; index: HanIndexRow[] }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'SELECT'; row: HanIndexRow }
  | { type: 'SHARD_LOADED'; shard: DictShardPayload }
  | { type: 'PREGLOSS_LOADED'; key: string; value: PreglossTuple | null }
  | { type: 'ERROR'; message: string };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'INDEX_LOADED':
      return { ...state, index: action.index, error: null };
    case 'SET_QUERY':
      return { ...state, query: action.query };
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

export function StaticShardedDictPanel({ initialQuery = '' }: { initialQuery?: string }) {
  const { t } = useI18n();
  const [showRadicals, setShowRadicals] = useState(false);
  const [state, dispatch] = useReducer(reducer, {
    index: null,
    query: initialQuery || '𗫂',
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
        if (!alive) return;
        dispatch({ type: 'INDEX_LOADED', index });
      })
      .catch((err) => {
        if (alive) dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      alive = false;
    };
  }, []);

  const matches = useMemo(() => {
    if (!state.index) return [];
    const q = state.query.trim().toLowerCase();
    if (!q) return state.index.slice(0, 40);
    const exact: HanIndexRow[] = [];
    const partial: HanIndexRow[] = [];
    for (const row of state.index) {
      if (row[0] === state.query.trim()) {
        exact.push(row);
      } else if (
        row[0].includes(state.query.trim()) ||
        row[2].toLowerCase().includes(q) ||
        row[3].toLowerCase().includes(q) ||
        row[4].toLowerCase().includes(q) ||
        row[5].toLowerCase().includes(q) ||
        row[8].toLowerCase().includes(q)
      ) {
        partial.push(row);
      }
      if (exact.length + partial.length >= 60) break;
    }
    return [...exact, ...partial].slice(0, 60);
  }, [state.index, state.query]);

  const selectRow = (row: HanIndexRow) => {
    dispatch({ type: 'SELECT', row });
    void staticPhilologyAdapter
      .loadDictShard(row[10])
      .then((shard) => dispatch({ type: 'SHARD_LOADED', shard }))
      .catch((err) => dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) }));
  };

  useEffect(() => {
    if (state.index && !state.selected && matches.length > 0) {
      selectRow(matches[0]);
    }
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

  const hw = state.selected?.[0] || '';
  const hanEntries = (hw && state.shard?.h?.[hw]) || [];
  const liEntries = (hw && state.shard?.l?.[hw]) || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            {t('西夏文綜合詞典（韓小忙 × 李范文分片庫）', 'General Tangut Lexicon (Han × Li Shards)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              `收錄 ${state.index.length.toLocaleString()} 個詞條索引，支援西夏字、GX2024.11 擬音、四角號碼、李碼與漢義即時檢索`,
              `${state.index.length.toLocaleString()} indexed headwords — search by Tangut, GX2024.11 reading, four-corner, Li code, or gloss`,
            )}
          </p>
        </div>
        <span className="font-mono text-xs px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          {matches.length} {t('筆匹配', 'hits')}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            value={state.query}
            onChange={(e) => dispatch({ type: 'SET_QUERY', query: e.target.value })}
            placeholder={t('輸入西夏字（如 𗫂、𗃣）、擬音（tja、do）、四角號碼或釋義…', 'Search Tangut glyph, GX reading, four-corner, or meaning…')}
            className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
          />
        </div>
        <button
          type="button"
          onClick={() => setShowRadicals((v) => !v)}
          className="px-3 py-2 rounded-xl text-xs border cursor-pointer"
          style={{
            backgroundColor: showRadicals ? 'var(--accent-soft)' : 'var(--bg-card)',
            borderColor: showRadicals ? 'var(--border-accent)' : 'var(--border-hairline)',
            color: showRadicals ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          {t(`方位構件 (${PROJECT_STATS.counts.radicals})`, `Radicals (${PROJECT_STATS.counts.radicals})`)}
        </button>
      </div>

      {showRadicals && (
        <StaticRadicalsStrip onPickRadical={(rad) => dispatch({ type: 'SET_QUERY', query: rad })} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-1.5 max-h-[65vh] overflow-y-auto pr-1">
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
                  <span className="font-mono text-xs" style={{ color: 'var(--accent)' }}>
                    {row[3] || row[2]}
                  </span>
                </div>
                <div className="text-xs line-clamp-2 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {row[8]}
                </div>
              </button>
            );
          })}
        </div>

        <div
          className="lg:col-span-8 rounded-2xl border p-4 space-y-4 min-h-[280px]"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
        >
          {state.error && <div className="text-xs text-red-500">{state.error}</div>}
          {state.loadingShard && (
            <div className="py-10 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
              <span>{t('載入詞典分片…', 'Loading dictionary shard…')}</span>
            </div>
          )}
          {!state.loadingShard && state.selected && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-3">
                  <span className="text-3xl script-safe font-bold">{hw}</span>
                  <div>
                    <div className="font-mono text-sm font-medium" style={{ color: 'var(--accent)' }}>
                      {state.selected[3] || state.selected[2]}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {state.selected[4] ? `K/L/S ${state.selected[4]}` : ''}
                      {state.selected[5] ? ` · 四角 ${state.selected[5]}` : ''}
                      {state.selected[6] ? ` · ${state.selected[6]} 畫` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <TangutSpeakButton text={hw} reading={state.selected[3] || state.selected[2]} />
                  <CopyCitationButton
                    kind="han"
                    headword={hw}
                    entryId={hw}
                    title={`${hw} (${state.selected[3] || state.selected[2]})`}
                    sourceLabel="韓小忙《西夏文詞典》/ 李范文《夏漢字典》"
                    datasetVersion={`v${PROJECT_STATS.appVersion}`}
                    compact
                  />
                </div>
              </div>

              {hw && <StaticPhilologyCard headword={hw} />}

              {hanEntries.map((rec, idx) => (
                <div key={idx} className="space-y-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                    {t('韓小忙《西夏文詞典》', 'Han Xiaomang Tangut Dictionary')} {rec.sp ? `· ${rec.sp}` : ''}
                  </div>
                  {rec.gs && <p className="text-sm m-0">{rec.gs}</p>}
                  {rec.sh && (
                    <div className="text-xs script-safe" style={{ color: 'var(--text-secondary)' }}>
                      <strong>{t('字形：', 'Glyph: ')}</strong>
                      {rec.sh}
                    </div>
                  )}
                  {rec.ph && (
                    <div className="text-xs script-safe" style={{ color: 'var(--text-secondary)' }}>
                      <strong>{t('音韻：', 'Phonology: ')}</strong>
                      {rec.ph}
                    </div>
                  )}
                  {(rec.d?.sn || []).map((sn, sIdx) => (
                    <div key={sIdx} className="space-y-1.5 pl-2 border-l-2" style={{ borderColor: 'var(--border-accent)' }}>
                      <div className="text-xs font-medium">
                        {sn.num ? `${sn.num} ` : ''}
                        {sn.text}
                      </div>
                      {(sn.examples || []).slice(0, 4).map((ex, eIdx) => {
                        const et = (ex.et || ex.tangut || '').trim();
                        return (
                          <StaticDictExampleRow
                            key={eIdx}
                            ex={ex}
                            pregloss={et ? state.preglossMap[et] : undefined}
                            onLoadPregloss={handleLoadPregloss}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              ))}

              {liEntries.length > 0 && (
                <div className="space-y-2 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                    {t('李范文《夏漢字典》', 'Li Fanwen Tangut–Chinese Dictionary')}
                  </div>
                  {liEntries.map((li, idx) => (
                    <div key={idx} className="space-y-1.5 text-xs">
                      {li.cn && <div>{li.cn}</div>}
                      {li.en && <div className="italic" style={{ color: 'var(--text-secondary)' }}>{li.en}</div>}
                      {(li.ex || []).slice(0, 3).map((ex, eIdx) => {
                        const et = (ex.et || ex.tangut || '').trim();
                        return (
                          <StaticDictExampleRow
                            key={eIdx}
                            ex={ex}
                            pregloss={et ? state.preglossMap[et] : undefined}
                            onLoadPregloss={handleLoadPregloss}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
