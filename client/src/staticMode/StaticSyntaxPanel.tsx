import { useEffect, useMemo, useReducer } from 'react';
import { GitBranch, Loader2, Search } from 'lucide-react';
import { DependencyTreeSvg } from '../components/DependencyTreeSvg';
import { useI18n } from '../i18n';
import type { ConlluSentence } from '../types';
import {
  computeQuickTypology,
  GREW_PRESETS,
  loadStaticUdTreebank,
  runStaticGrewSearch,
  STATIC_UD_TREEBANKS,
  type UdTreebankId,
} from './staticUdEngine';

interface State {
  treebankId: UdTreebankId;
  sentences: Partial<Record<UdTreebankId, ConlluSentence[]>>;
  grewQuery: string;
  textFilter: string;
  selectedIdx: number;
  loading: boolean;
  error: string | null;
}

type Action =
  | { type: 'SELECT_TB'; id: UdTreebankId }
  | { type: 'LOAD_START' }
  | { type: 'LOADED'; id: UdTreebankId; data: ConlluSentence[] }
  | { type: 'ERROR'; message: string }
  | { type: 'SET_GREW'; query: string }
  | { type: 'SET_TEXT'; text: string }
  | { type: 'SELECT_IDX'; idx: number };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SELECT_TB': return { ...state, treebankId: action.id, selectedIdx: 0, error: null };
    case 'LOAD_START': return { ...state, loading: true, error: null };
    case 'LOADED': return { ...state, loading: false, sentences: { ...state.sentences, [action.id]: action.data } };
    case 'ERROR': return { ...state, loading: false, error: action.message };
    case 'SET_GREW': return { ...state, grewQuery: action.query, selectedIdx: 0 };
    case 'SET_TEXT': return { ...state, textFilter: action.text, selectedIdx: 0 };
    case 'SELECT_IDX': return { ...state, selectedIdx: action.idx };
  }
}

export function StaticSyntaxPanel() {
  const { t } = useI18n();
  const [state, dispatch] = useReducer(reducer, {
    treebankId: 'txg_mica',
    sentences: {},
    grewQuery: GREW_PRESETS[0].query,
    textFilter: '',
    selectedIdx: 0,
    loading: false,
    error: null,
  });

  const activeSentences = state.sentences[state.treebankId] || null;

  useEffect(() => {
    if (activeSentences) return;
    let alive = true;
    dispatch({ type: 'LOAD_START' });
    void loadStaticUdTreebank(state.treebankId)
      .then((data) => {
        if (alive) dispatch({ type: 'LOADED', id: state.treebankId, data });
      })
      .catch((err) => {
        if (alive) dispatch({ type: 'ERROR', message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      alive = false;
    };
  }, [state.treebankId, activeSentences]);

  const typology = useMemo(() => (activeSentences ? computeQuickTypology(activeSentences) : null), [activeSentences]);
  const searchRes = useMemo(
    () => (activeSentences ? runStaticGrewSearch(activeSentences, state.grewQuery, state.textFilter) : { matches: [], orderSummary: null }),
    [activeSentences, state.grewQuery, state.textFilter],
  );

  const activeMatch = searchRes.matches[state.selectedIdx] || searchRes.matches[0] || null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <GitBranch className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            {t('UD 依存句法與 Grew-match 工作台（5 套開源樹庫）', 'UD Dependency Syntax & Grew-match Workbench (5 Open Treebanks)')}
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {t(
              '純前端零後端載入 UD_Tangut-MiCA（503 句）與古漢語、現代漢語、梵語、巴利語開源樹庫，支援 Grew-match 檢索、語序統計與互動 SVG / TikZ 依存樹',
              'Zero-backend UD_Tangut-MiCA (503 trees) + Classical Chinese, Chinese, Sanskrit & Pāli treebanks with Grew-match search & SVG/TikZ trees',
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {STATIC_UD_TREEBANKS.map((tb) => {
            const active = state.treebankId === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                data-ud-tb={tb.id}
                onClick={() => dispatch({ type: 'SELECT_TB', id: tb.id })}
                className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {t(tb.zh, tb.en)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Typology bar */}
      {typology && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{t('樹庫規模', 'Treebank Size')}</div>
            <div className="font-mono font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>{typology.sentences} {t('句', 'sents')} · {typology.tokens.toLocaleString()} {t('詞', 'toks')}</div>
          </div>
          <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{t('賓前比例 (OV)', 'OV Order')}</div>
            <div className="font-mono font-semibold mt-0.5" style={{ color: 'var(--accent)' }}>{typology.ovPct}% <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>({typology.ovTotal})</span></div>
          </div>
          <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{t('後置格標記 (N-ADP)', 'Postpositions')}</div>
            <div className="font-mono font-semibold mt-0.5" style={{ color: '#34d399' }}>{typology.postpPct}% <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>({typology.postpTotal})</span></div>
          </div>
          <div className="rounded-xl p-2.5 border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{t('形容詞前置 (ADJ-N)', 'ADJ-N Order')}</div>
            <div className="font-mono font-semibold mt-0.5" style={{ color: '#c084fc' }}>{typology.adjNPct}% <span className="font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>({typology.adjNTotal})</span></div>
          </div>
        </div>
      )}

      {/* Grew-match presets + query bar */}
      <div className="rounded-2xl p-3.5 border space-y-2.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span style={{ color: 'var(--text-muted)' }}>{t('預設句法模板：', 'Grew Presets:')}</span>
          {GREW_PRESETS.map((p) => (
            <button
              key={p.en}
              type="button"
              onClick={() => dispatch({ type: 'SET_GREW', query: p.query })}
              className="px-2 py-0.5 rounded-md border cursor-pointer"
              style={{
                backgroundColor: state.grewQuery === p.query ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                borderColor: state.grewQuery === p.query ? 'var(--border-accent)' : 'var(--border-hairline)',
                color: state.grewQuery === p.query ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {t(p.zh, p.en)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            value={state.grewQuery}
            onChange={(e) => dispatch({ type: 'SET_GREW', query: e.target.value })}
            placeholder="pattern { H [upos=VERB]; D [upos=NOUN]; H -[obj]-> D }"
            className="md:col-span-2 rounded-xl px-3 py-1.5 text-xs font-mono border focus:outline-none"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
          />
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              value={state.textFilter}
              onChange={(e) => dispatch({ type: 'SET_TEXT', text: e.target.value })}
              placeholder={t('附加原文／譯文關鍵字過濾…', 'Filter by text or ID…')}
              className="w-full rounded-xl pl-8 pr-2.5 py-1.5 text-xs border focus:outline-none"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span>
            {t(`命中 ${searchRes.matches.length} 句（共掃描 ${activeSentences?.length || 0} 句）`, `Matched ${searchRes.matches.length} of ${activeSentences?.length || 0} sentences`)}
          </span>
          {searchRes.orderSummary && (
            <span className="font-mono" style={{ color: 'var(--accent)' }}>
              {t(
                `語序分布：依存詞前置 ${searchRes.orderSummary.depBefore} (${searchRes.orderSummary.pct}%) · 核心前置 ${searchRes.orderSummary.headBefore}`,
                `Order: Dep-before-Head ${searchRes.orderSummary.depBefore} (${searchRes.orderSummary.pct}%) · Head-before-Dep ${searchRes.orderSummary.headBefore}`,
              )}
            </span>
          )}
        </div>
      </div>

      {state.loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>{t('載入開源 UD 依存樹庫中…', 'Loading open UD treebank…')}</span>
        </div>
      )}
      {state.error && <div className="text-xs text-red-500">{state.error}</div>}

      {!state.loading && activeMatch && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-4 space-y-1.5 max-h-[62vh] overflow-y-auto pr-1">
            {searchRes.matches.slice(0, 60).map((m, idx) => {
              const active = idx === state.selectedIdx;
              return (
                <button
                  key={m.sentence.sentId}
                  type="button"
                  onClick={() => dispatch({ type: 'SELECT_IDX', idx })}
                  className="w-full text-left rounded-xl p-2.5 border cursor-pointer transition"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                    borderColor: active ? 'var(--border-accent)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between text-[10.5px] font-mono" style={{ color: 'var(--accent)' }}>
                    <span className="truncate">{m.sentence.sentId}</span>
                    {m.sentence.subcorpus && <span style={{ color: 'var(--text-muted)' }}>{m.sentence.subcorpus}</span>}
                  </div>
                  <div className="text-sm script-safe line-clamp-2 mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {m.sentence.text}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 space-y-3">
            <DependencyTreeSvg sentence={activeMatch.sentence} highlightedTokenIds={activeMatch.highlightedTokenIds} />
          </div>
        </div>
      )}
    </div>
  );
}
