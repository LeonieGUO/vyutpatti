import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  GitBranch,
  Globe2,
  Loader2,
  Play,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  compareUdTreebanksApi,
  deleteCustomUdTreebankApi,
  fetchUdCrossLinguisticApi,
  fetchUdTreebanksApi,
  searchUdTreebankApi,
  uploadCustomUdTreebankApi,
} from '../api';
import { useI18n } from '../i18n';
import type {
  ConlluSentence,
  GrewSearchMatch,
  GrewSearchResponse,
  UdCompareResponse,
  UdCrossLinguisticResponse,
  UdTreebankMeta,
} from '../types';
import { DependencyTreeSvg } from './DependencyTreeSvg';

type SyntaxTab = 'search' | 'compare' | 'tree' | 'cross';

const GREW_PRESETS: Array<{
  label: string;
  desc: string;
  query: string;
}> = [
  {
    label: 'OV 動詞論元 (obj)',
    desc: '搜尋所有動詞與直接賓語依存關係，統計賓前／賓後比例',
    query: 'pattern { H [upos=VERB]; D [upos=NOUN|PRON]; H -[obj]-> D }',
  },
  {
    label: '後置格標記 (N-ADP)',
    desc: '搜尋名詞／代詞所附帶的格助詞與後置詞 (case)',
    query: 'pattern { N [upos=NOUN|PRON]; P [upos=ADP]; N -[case]-> P }',
  },
  {
    label: '形容詞修飾語序 (amod)',
    desc: '檢索名詞與形容詞定語的前置／後置語序分布',
    query: 'pattern { N [upos=NOUN]; A [upos=ADJ]; N -[amod]-> A }',
  },
  {
    label: '領屬修飾 (nmod)',
    desc: '檢索名詞領屬與限定修飾結構 (nmod)',
    query: 'pattern { H [upos=NOUN]; M [upos=NOUN|PRON]; H -[nmod]-> M }',
  },
  {
    label: '斜格論元 + 格標記',
    desc: '動詞支配斜格論元 (obl) 且該論元帶有格標記 (case)',
    query: 'pattern { V [upos=VERB]; O [upos=NOUN|PRON]; C [upos=ADP]; V -[obl]-> O; O -[case]-> C }',
  },
  {
    label: '副詞從句 (advcl)',
    desc: '檢索主句動詞與副詞性連帶從句結構',
    query: 'pattern { V [upos=VERB]; S [upos=VERB]; V -[advcl]-> S }',
  },
  {
    label: '關係子句 (acl)',
    desc: '檢索修飾名詞的動詞性關係子句 (acl)',
    query: 'pattern { N [upos=NOUN]; V [upos=VERB]; N -[acl]-> V }',
  },
  {
    label: '指示詞語序 (det)',
    desc: '檢索指示代詞／限定詞修飾名詞之語序',
    query: 'pattern { N [upos=NOUN]; D [upos=DET]; N -[det]-> D }',
  },
];

const UPOS_OPTIONS = [
  '',
  'VERB',
  'NOUN',
  'PROPN',
  'ADJ',
  'ADP',
  'ADV',
  'PRON',
  'DET',
  'AUX',
  'PART',
  'NUM',
  'CCONJ',
  'SCONJ',
];

const DEPREL_OPTIONS = [
  '',
  'nsubj',
  'obj',
  'iobj',
  'obl',
  'case',
  'amod',
  'nmod',
  'det',
  'advcl',
  'acl',
  'ccomp',
  'xcomp',
  'aux',
  'mark',
  'advmod',
  'compound',
  'conj',
  'vocative',
];

export function SyntaxWorkbenchView() {
  const { t } = useI18n();
  const [tab, setTab] = useState<SyntaxTab>('search');
  const [treebanks, setTreebanks] = useState<UdTreebankMeta[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Tab 1: Search state
  const [selectedTb, setSelectedTb] = useState('txg_mica');
  const [grewQuery, setGrewQuery] = useState(GREW_PRESETS[0].query);
  const [headUpos, setHeadUpos] = useState('');
  const [depUpos, setDepUpos] = useState('');
  const [deprel, setDeprel] = useState('');
  const [orderFilter, setOrderFilter] = useState<'any' | 'dep_before_head' | 'head_before_dep'>('any');
  const [keyword, setKeyword] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<GrewSearchResponse | null>(null);
  const [searchError, setSearchError] = useState('');

  // Tab 2: Compare state (default: Lotus Sūtra vs Avataṃsaka Sūtra)
  const [compareA, setCompareA] = useState('txg_lotus');
  const [compareB, setCompareB] = useState('txg_avatamsaka');
  const [comparing, setComparing] = useState(false);
  const [compareData, setCompareData] = useState<UdCompareResponse | null>(null);

  // Tab 3: Tree visualizer + Custom CoNLL-U upload state
  const [activeSentence, setActiveSentence] = useState<ConlluSentence | null>(null);
  const [activeHighlights, setActiveHighlights] = useState<Record<number, string>>({});
  const [treePool, setTreePool] = useState<GrewSearchMatch[]>([]);
  const [treeIdx, setTreeIdx] = useState(0);
  const [showRawConllu, setShowRawConllu] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadLang, setUploadLang] = useState('Classical Tibetan');
  const [uploadFamily, setUploadFamily] = useState('Sino-Tibetan / Tibetic');
  const [uploadText, setUploadText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState('');

  // Tab 4: Cross-linguistic matrix state
  const [crossLoading, setCrossLoading] = useState(false);
  const [crossData, setCrossData] = useState<UdCrossLinguisticResponse | null>(null);

  const loadTreebanks = async () => {
    setLoadingMeta(true);
    try {
      const res = await fetchUdTreebanksApi();
      setTreebanks(res.treebanks || []);
    } finally {
      setLoadingMeta(false);
    }
  };

  const runSearch = async (opts?: {
    tb?: string;
    grew?: string;
    hPos?: string;
    dPos?: string;
    rel?: string;
    ord?: 'any' | 'dep_before_head' | 'head_before_dep';
    kw?: string;
  }) => {
    const tb = opts?.tb ?? selectedTb;
    const grew = opts?.grew !== undefined ? opts.grew : grewQuery;
    setSearching(true);
    setSearchError('');
    try {
      const res = await searchUdTreebankApi({
        treebankId: tb,
        grewQuery: grew.trim() || undefined,
        headUpos: (opts?.hPos ?? headUpos) || undefined,
        depUpos: (opts?.dPos ?? depUpos) || undefined,
        deprel: (opts?.rel ?? deprel) || undefined,
        order: opts?.ord ?? orderFilter,
        keyword: (opts?.kw ?? keyword).trim() || undefined,
        limit: 80,
      });
      setSearchResult(res);
      if (res.parseError) setSearchError(res.parseError);
      if (res.matches.length > 0) {
        setTreePool(res.matches);
        if (!activeSentence) {
          setActiveSentence(res.matches[0]);
          setActiveHighlights(res.matches[0].highlightedTokenIds || {});
          setTreeIdx(0);
        }
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : '句法檢索失敗。');
    } finally {
      setSearching(false);
    }
  };

  const runCompare = async (a = compareA, b = compareB) => {
    setComparing(true);
    try {
      const res = await compareUdTreebanksApi(a, b);
      setCompareData(res);
    } finally {
      setComparing(false);
    }
  };

  const loadCrossLinguistic = async () => {
    setCrossLoading(true);
    try {
      const res = await fetchUdCrossLinguisticApi();
      setCrossData(res);
    } finally {
      setCrossLoading(false);
    }
  };

  const initSearchRef = useRef(runSearch);
  initSearchRef.current = runSearch;
  const runCompareRef = useRef(runCompare);
  runCompareRef.current = runCompare;
  const comparePairRef = useRef({ a: compareA, b: compareB });
  comparePairRef.current = { a: compareA, b: compareB };
  const tabLoadedRef = useRef({ compare: false, cross: false });
  tabLoadedRef.current = { compare: Boolean(compareData), cross: Boolean(crossData) };

  useEffect(() => {
    void loadTreebanks();
    void initSearchRef.current({ tb: 'txg_mica', grew: GREW_PRESETS[0].query });
  }, []);

  useEffect(() => {
    if (tab === 'compare' && !tabLoadedRef.current.compare) {
      void runCompareRef.current(comparePairRef.current.a, comparePairRef.current.b);
    } else if (tab === 'cross' && !tabLoadedRef.current.cross) {
      void loadCrossLinguistic();
    }
  }, [tab]);

  const handleInspectTree = (match: GrewSearchMatch, idx: number) => {
    setActiveSentence(match);
    setActiveHighlights(match.highlightedTokenIds || {});
    setTreeIdx(idx);
    setTab('tree');
  };

  const handleNavigateTree = (delta: number) => {
    if (treePool.length === 0) return;
    const nextIdx = (treeIdx + delta + treePool.length) % treePool.length;
    const item = treePool[nextIdx];
    setTreeIdx(nextIdx);
    setActiveSentence(item);
    setActiveHighlights(item.highlightedTokenIds || {});
  };

  const handleUploadFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    setUploadText(txt);
    if (!uploadName.trim()) {
      setUploadName(file.name.replace(/\.conllu$/i, ''));
    }
  };

  const handleSubmitCustomTreebank = async () => {
    if (!uploadName.trim() || !uploadText.trim()) return;
    setUploading(true);
    setUploadFeedback('');
    try {
      const res = await uploadCustomUdTreebankApi({
        name: uploadName.trim(),
        language: uploadLang.trim() || 'Custom',
        family: uploadFamily.trim() || 'Sino-Tibetan / Custom',
        conlluContent: uploadText,
      });
      setTreebanks(res.treebanks);
      setSelectedTb(res.treebank.id);
      setUploadFeedback(
        `✓ 已匯入自訂樹庫「${res.treebank.name}」（共 ${res.treebank.sentenceCount} 句、${res.treebank.tokenCount} 詞次），已自動同步雲端並加入全站跨語言比對！`,
      );
      setUploadName('');
      setUploadText('');
      setCrossData(null);
      void runSearch({ tb: res.treebank.id, grew: '' });
    } catch (err) {
      setUploadFeedback(err instanceof Error ? `✗ ${err.message}` : '✗ 匯入失敗。');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCustomTb = async (id: string) => {
    const res = await deleteCustomUdTreebankApi(id);
    setTreebanks(res.treebanks);
    setCrossData(null);
    if (selectedTb === id) setSelectedTb('txg_mica');
  };

  const jumpSearchFromDeprel = (tbId: string, rel: string) => {
    const q = `pattern { H; D; H -[${rel}]-> D }`;
    setSelectedTb(tbId);
    setGrewQuery(q);
    setDeprel(rel);
    setTab('search');
    void runSearch({ tb: tbId, grew: q, rel });
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header & Segmented Navigation */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-wider mb-1.5 text-zinc-400">
            <GitBranch className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>Universal Dependencies · Grew-match · Comparative Sino-Tibetan Syntax</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {t('句法檢索、統計與依存樹視覺化', 'UD Syntax Search, Statistics & Dependency Trees')}
          </h1>
          <p className="text-xs sm:text-[13px] mt-1 text-zinc-400">
            {t(
              '支援 Grew-match 模式檢索、西夏兩部佛經句法差異統計、論文級 SVG／LaTeX 依存句法樹繪製，以及漢藏語系與梵巴經典跨語言 UD 類型學比對。',
              'Grew-match structural search, dual-sūtra syntactic divergence statistics, publication-grade SVG/LaTeX dependency trees, and cross-linguistic Sino-Tibetan / Indic UD typology.',
            )}
          </p>
        </div>

        {/* Apple-style Segmented Control */}
        <div
          className="inline-flex items-center p-1 rounded-xl self-start lg:self-auto"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)' }}
        >
          {(
            [
              { id: 'search', label: t('Grew-match 檢索', 'Grew-match Search'), icon: Search },
              { id: 'compare', label: t('佛經對比統計', 'Subcorpus Compare'), icon: BarChart3 },
              { id: 'tree', label: t('依存樹視覺化', 'Dependency Tree'), icon: GitBranch },
              { id: 'cross', label: t('跨語言比對', 'Cross-Linguistic'), icon: Globe2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="w-3.5 h-3.5" style={active ? { color: 'var(--accent)' } : undefined} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Treebank Overview Strip */}
      {!loadingMeta && treebanks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {treebanks.map((tb) => {
            const active = selectedTb === tb.id && tab === 'search';
            return (
              <div
                key={tb.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition"
                style={{
                  backgroundColor: active ? 'rgba(231, 201, 138, 0.14)' : 'rgba(255, 255, 255, 0.035)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTb(tb.id);
                    if (tab === 'search') void runSearch({ tb: tb.id });
                  }}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                  title={tb.description}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor:
                        tb.languageCode === 'txg'
                          ? '#34d399'
                          : tb.languageCode === 'lzh' || tb.languageCode === 'zh'
                            ? '#60a5fa'
                            : tb.source === 'custom'
                              ? '#f472b6'
                              : '#f59e0b',
                    }}
                  />
                  <span className="font-medium">{tb.shortName}</span>
                  <span className="text-zinc-500 font-mono">{tb.sentenceCount}句</span>
                </button>
                {tb.source === 'custom' && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCustomTb(tb.id)}
                    className="ml-0.5 text-zinc-500 hover:text-red-400 cursor-pointer"
                    title="移除此自訂樹庫"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setTab('tree');
              setUploadOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] transition hover:bg-white/10 cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.05)', color: 'var(--accent)' }}
            title="上傳藏語、嘉絨語或 ArboratorGrew 編輯後的 .conllu 樹庫"
          >
            <Upload className="w-3 h-3" />
            <span>匯入 .conllu 樹庫</span>
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: GREW-MATCH SYNTAX SEARCH                                       */}
      {/* ===================================================================== */}
      {tab === 'search' && (
        <div className="space-y-4">
          {/* Query Card */}
          <div
            className="rounded-2xl p-4 sm:p-5 space-y-4"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.028)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            {/* Preset Linguistic Queries */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500 mr-1">常用句法模板：</span>
              {GREW_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setGrewQuery(preset.query);
                    setHeadUpos('');
                    setDepUpos('');
                    setDeprel('');
                    setOrderFilter('any');
                    void runSearch({ grew: preset.query, hPos: '', dPos: '', rel: '', ord: 'any' });
                  }}
                  className="px-2.5 py-1 rounded-lg text-[11px] transition hover:bg-white/10 cursor-pointer"
                  style={{
                    backgroundColor:
                      grewQuery.trim() === preset.query
                        ? 'rgba(231, 201, 138, 0.16)'
                        : 'rgba(255, 255, 255, 0.045)',
                    color:
                      grewQuery.trim() === preset.query ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                  title={preset.desc}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Grew-match Editor Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              <div className="lg:col-span-9 space-y-1.5">
                <label className="block text-[11px] text-zinc-400">
                  Grew-match 模式檢索式（支援 <code className="text-zinc-300">pattern {'{ ... }'}</code>、<code className="text-zinc-300">without {'{ ... }'}</code>、<code className="text-zinc-300">H -[obj|obl]-&gt; D</code>、<code className="text-zinc-300">D &lt;&lt; H</code>、<code className="text-zinc-300">gloss=/.../</code>）
                </label>
                <textarea
                  rows={2}
                  value={grewQuery}
                  onChange={(e) => setGrewQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      void runSearch();
                    }
                  }}
                  placeholder="例如：pattern { H [upos=VERB]; D [upos=NOUN]; H -[obj]-> D; D << H }"
                  className="w-full rounded-xl px-3.5 py-2.5 text-xs font-mono leading-relaxed focus:outline-none"
                  style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.35)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <div className="lg:col-span-3 flex flex-col justify-between gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1.5">目標 UD 樹庫</label>
                  <select
                    value={selectedTb}
                    onChange={(e) => {
                      setSelectedTb(e.target.value);
                      void runSearch({ tb: e.target.value });
                    }}
                    className="w-full rounded-xl px-3 py-2 text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'rgba(24, 24, 28, 0.95)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {treebanks.map((tb) => (
                      <option key={tb.id} value={tb.id}>
                        {tb.name} ({tb.sentenceCount} 句)
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={searching}
                  onClick={() => void runSearch()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition hover:opacity-90 cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  <span>執行句法檢索 (⌘↵)</span>
                </button>
              </div>
            </div>

            {/* Structured Quick Filters (when Grew box is cleared or combined with keyword) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 border-t border-white/[0.05]">
              <select
                value={headUpos}
                onChange={(e) => {
                  const v = e.target.value;
                  setHeadUpos(v);
                  setGrewQuery('');
                  void runSearch({ grew: '', hPos: v });
                }}
                className="rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--text-secondary)',
                }}
              >
                <option value="">支配詞 UPOS（全部）</option>
                {UPOS_OPTIONS.filter(Boolean).map((u) => (
                  <option key={u} value={u}>
                    Head: {u}
                  </option>
                ))}
              </select>

              <select
                value={deprel}
                onChange={(e) => {
                  const v = e.target.value;
                  setDeprel(v);
                  setGrewQuery('');
                  void runSearch({ grew: '', rel: v });
                }}
                className="rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--text-secondary)',
                }}
              >
                <option value="">依存關係 DEPREL（全部）</option>
                {DEPREL_OPTIONS.filter(Boolean).map((r) => (
                  <option key={r} value={r}>
                    Rel: {r}
                  </option>
                ))}
              </select>

              <select
                value={depUpos}
                onChange={(e) => {
                  const v = e.target.value;
                  setDepUpos(v);
                  setGrewQuery('');
                  void runSearch({ grew: '', dPos: v });
                }}
                className="rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--text-secondary)',
                }}
              >
                <option value="">從屬詞 UPOS（全部）</option>
                {UPOS_OPTIONS.filter(Boolean).map((u) => (
                  <option key={u} value={u}>
                    Dep: {u}
                  </option>
                ))}
              </select>

              <select
                value={orderFilter}
                onChange={(e) => {
                  const v = e.target.value as 'any' | 'dep_before_head' | 'head_before_dep';
                  setOrderFilter(v);
                  setGrewQuery('');
                  void runSearch({ grew: '', ord: v });
                }}
                className="rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--text-secondary)',
                }}
              >
                <option value="any">線性語序（不限）</option>
                <option value="dep_before_head">從屬詞在前 (Dep ≺ Head)</option>
                <option value="head_before_dep">支配詞在前 (Head ≺ Dep)</option>
              </select>

              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void runSearch();
                }}
                placeholder="字詞／擬音／漢文對照篩選…"
                className="rounded-lg px-2.5 py-1.5 text-[11px] focus:outline-none"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {searchError && (
              <div className="text-xs px-3 py-2 rounded-lg bg-red-500/15 text-red-300">
                {searchError}
              </div>
            )}
          </div>

          {/* Search Summary & Word-Order Ratio Bar */}
          {searchResult && !searchResult.parseError && (
            <div
              className="rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.025)',
                border: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  掃描 <strong className="text-zinc-100">{searchResult.totalSentencesScanned.toLocaleString()}</strong> 句
                </span>
                <span className="text-zinc-600">·</span>
                <span>
                  命中 <strong style={{ color: 'var(--accent)' }}>{searchResult.matchedSentenceCount.toLocaleString()}</strong> 句（共{' '}
                  <strong className="text-emerald-300">{searchResult.totalMatchInstances.toLocaleString()}</strong> 處實例）
                </span>
              </div>

              {searchResult.orderSummary && (
                <div className="flex items-center gap-2.5 min-w-[260px]">
                  <span className="text-[11px] text-emerald-300 whitespace-nowrap">
                    Dep ≺ Head {searchResult.orderSummary.depBeforeHeadPct}% ({searchResult.orderSummary.depBeforeHead})
                  </span>
                  <div className="flex-1 h-2 rounded-full overflow-hidden bg-white/10 min-w-[90px]">
                    <div
                      className="h-full bg-emerald-400/80"
                      style={{ width: `${searchResult.orderSummary.depBeforeHeadPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-sky-300 whitespace-nowrap">
                    Head ≺ Dep {(100 - searchResult.orderSummary.depBeforeHeadPct).toFixed(1)}% ({searchResult.orderSummary.headBeforeDep})
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Matched Sentence Cards */}
          <div className="space-y-2.5">
            {searchResult?.matches.map((m, idx) => (
              <div
                key={`${m.treebankId}-${m.sentId}`}
                className="rounded-xl p-4 transition hover:bg-white/[0.04] space-y-2.5"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.024)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono px-2 py-0.5 rounded bg-white/5 text-zinc-300">
                      {m.sentId}
                    </span>
                    {m.subcorpus && (
                      <span
                        className="px-2 py-0.5 rounded"
                        style={{
                          backgroundColor:
                            m.subcorpus === 'lotus_sutra'
                              ? 'rgba(245, 158, 11, 0.14)'
                              : 'rgba(56, 189, 248, 0.14)',
                          color: m.subcorpus === 'lotus_sutra' ? '#fcd34d' : '#7dd3fc',
                        }}
                      >
                        {m.subcorpus === 'lotus_sutra'
                          ? '《法華經》〈普門品〉'
                          : '《華嚴經》卷七十七'}
                      </span>
                    )}
                    <span className="text-zinc-500">{m.tokens.length} tokens</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleInspectTree(m, idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>繪製依存句法樹</span>
                  </button>
                </div>

                {/* Inline highlighted token ribbon */}
                <div className="flex flex-wrap items-end gap-1.5 pt-0.5">
                  {m.tokens.map((tok) => {
                    const role = m.highlightedTokenIds[tok.id];
                    const isHead = role === 'H' || role === 'V' || role === 'N';
                    return (
                      <div
                        key={tok.id}
                        className="inline-flex flex-col items-center px-1.5 py-1 rounded-lg"
                        style={
                          role
                            ? {
                                backgroundColor: isHead
                                  ? 'rgba(231, 201, 138, 0.18)'
                                  : 'rgba(52, 211, 153, 0.16)',
                                border: isHead
                                  ? '1px solid rgba(231, 201, 138, 0.45)'
                                  : '1px solid rgba(52, 211, 153, 0.4)',
                              }
                            : { backgroundColor: 'rgba(255, 255, 255, 0.02)' }
                        }
                        title={`#${tok.id} ${tok.form} | ${tok.upos} | head:#${tok.head} (${tok.deprel}) | ${tok.translit || ''} | ${tok.gloss || ''}`}
                      >
                        {role && (
                          <span
                            className="text-[9px] font-mono font-bold leading-none mb-0.5"
                            style={{ color: isHead ? '#fcd34d' : '#6ee7b7' }}
                          >
                            {role}·{tok.deprel}
                          </span>
                        )}
                        <span className="script-safe text-[17px] leading-snug text-zinc-100">
                          {tok.form}
                        </span>
                        <span className="text-[9px] font-mono text-zinc-500">{tok.upos}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Parallel texts */}
                {(m.textLzh || m.textEn) && (
                  <div className="text-xs space-y-0.5 pt-1 border-t border-white/[0.05]">
                    {m.textLzh && (
                      <div className="text-zinc-300">
                        <span className="text-[10px] text-amber-300/90 mr-1.5">漢文：</span>
                        {m.textLzh}
                      </div>
                    )}
                    {m.textEn && <div className="text-zinc-500 text-[11px]">{m.textEn}</div>}
                  </div>
                )}
              </div>
            ))}

            {searchResult && searchResult.matches.length === 0 && !searchError && (
              <div className="py-12 text-center text-xs text-zinc-500">
                此檢索條件下無命中句法樹，請調整 Grew-match 模式或切換目標樹庫。
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DUAL-SŪTRA / DUAL-TREEBANK STATISTICAL COMPARISON              */}
      {/* ===================================================================== */}
      {tab === 'compare' && (
        <div className="space-y-5">
          {/* Selector Bar */}
          <div
            className="rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.028)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <select
                value={compareA}
                onChange={(e) => {
                  setCompareA(e.target.value);
                  void runCompare(e.target.value, compareB);
                }}
                className="rounded-xl px-3 py-2 text-xs focus:outline-none min-w-[220px]"
                style={{
                  backgroundColor: 'rgba(24, 24, 28, 0.95)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  color: '#fde68a',
                }}
              >
                {treebanks.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    A · {tb.name} ({tb.sentenceCount} 句)
                  </option>
                ))}
              </select>

              <ArrowLeftRight className="w-4 h-4 text-zinc-500 shrink-0" />

              <select
                value={compareB}
                onChange={(e) => {
                  setCompareB(e.target.value);
                  void runCompare(compareA, e.target.value);
                }}
                className="rounded-xl px-3 py-2 text-xs focus:outline-none min-w-[220px]"
                style={{
                  backgroundColor: 'rgba(24, 24, 28, 0.95)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#bae6fd',
                }}
              >
                {treebanks.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    B · {tb.name} ({tb.sentenceCount} 句)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setCompareA('txg_lotus');
                  setCompareB('txg_avatamsaka');
                  void runCompare('txg_lotus', 'txg_avatamsaka');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                法華經 vs. 華嚴經
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompareA('txg_mica');
                  setCompareB('lzh_kyoto');
                  void runCompare('txg_mica', 'lzh_kyoto');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                西夏語 vs. 古漢語
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompareA('txg_mica');
                  setCompareB('sa_ufal');
                  void runCompare('txg_mica', 'sa_ufal');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-zinc-300 cursor-pointer"
              >
                西夏語 vs. 梵語
              </button>
            </div>
          </div>

          {comparing || !compareData ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>正在計算雙語料庫句法統計指標…</span>
            </div>
          ) : (
            <>
              {/* Overview Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  {
                    label: '句數 (Sentences)',
                    a: compareData.a.sentenceCount.toLocaleString(),
                    b: compareData.b.sentenceCount.toLocaleString(),
                  },
                  {
                    label: '詞次 (Tokens)',
                    a: compareData.a.tokenCount.toLocaleString(),
                    b: compareData.b.tokenCount.toLocaleString(),
                  },
                  {
                    label: '平均句長 (Tokens/Sent)',
                    a: `${compareData.a.avgSentenceLength}`,
                    b: `${compareData.b.avgSentenceLength}`,
                  },
                  {
                    label: '平均依存距離 (MDD)',
                    a: `${compareData.a.meanDependencyDistance}`,
                    b: `${compareData.b.meanDependencyDistance}`,
                  },
                  {
                    label: '中心語後置率 (Head-Final)',
                    a: `${compareData.a.headFinalRatio}%`,
                    b: `${compareData.b.headFinalRatio}%`,
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.025)',
                      border: '1px solid rgba(255, 255, 255, 0.06)',
                    }}
                  >
                    <div className="text-[11px] text-zinc-400">{kpi.label}</div>
                    <div className="flex items-baseline justify-between gap-2 font-mono">
                      <span className="text-sm font-semibold text-amber-300">{kpi.a}</span>
                      <span className="text-zinc-600 text-[10px]">vs</span>
                      <span className="text-sm font-semibold text-sky-300">{kpi.b}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Word-Order Typological Comparison */}
              <div
                className="rounded-2xl p-5 space-y-4"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">八維語序類型學對比（Word-Order Profile）</h3>
                  <div className="flex items-center gap-4 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <span className="w-2.5 h-2 rounded-sm bg-amber-400/80" />
                      {compareData.a.shortName}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-sky-300">
                      <span className="w-2.5 h-2 rounded-sm bg-sky-400/80" />
                      {compareData.b.shortName}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {compareData.a.wordOrder.map((woA, idx) => {
                    const woB = compareData.b.wordOrder[idx];
                    return (
                      <div key={woA.key} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-200 font-medium">{woA.label}</span>
                          <span className="text-[11px] text-zinc-400 font-mono">
                            指標：{woA.featureName}
                          </span>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="w-20 text-amber-300 font-mono">
                              {woA.total > 0 ? `${woA.featurePct}%` : 'n=0'}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full bg-amber-400/80 rounded-full"
                                style={{ width: `${woA.featurePct}%` }}
                              />
                            </div>
                            <span className="w-12 text-right text-zinc-500 font-mono">n={woA.total}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="w-20 text-sky-300 font-mono">
                              {woB && woB.total > 0 ? `${woB.featurePct}%` : 'n=0'}
                            </span>
                            <div className="flex-1 h-2 rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full bg-sky-400/80 rounded-full"
                                style={{ width: `${woB?.featurePct || 0}%` }}
                              />
                            </div>
                            <span className="w-12 text-right text-zinc-500 font-mono">n={woB?.total || 0}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Case Markers & Verb Argument Frames */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div
                  className="rounded-2xl p-4 space-y-3"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <h3 className="text-xs font-semibold text-zinc-200">
                    高頻格標記／介詞分布（deprel = case）
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { title: compareData.a.shortName, list: compareData.a.topCaseMarkers, color: 'text-amber-300' },
                      { title: compareData.b.shortName, list: compareData.b.topCaseMarkers, color: 'text-sky-300' },
                    ].map((col) => (
                      <div key={col.title} className="space-y-1.5">
                        <div className={`text-[11px] font-medium ${col.color}`}>{col.title}</div>
                        {col.list.slice(0, 10).map((cm) => (
                          <div
                            key={`${col.title}-${cm.form}`}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/[0.025]"
                          >
                            <div className="min-w-0 truncate">
                              <span className="script-safe text-sm text-zinc-100 mr-1.5">{cm.form}</span>
                              {cm.translit && (
                                <span className="ipa-text text-[10px] text-zinc-400 mr-1">{cm.translit}</span>
                              )}
                              {cm.gloss && (
                                <span className="text-[10px] text-zinc-500">
                                  {cm.gloss.split(/[;,]/)[0].slice(0, 12)}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                              {cm.count} ({cm.pct}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verb Argument Frames */}
                <div
                  className="rounded-2xl p-4 space-y-3"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <h3 className="text-xs font-semibold text-zinc-200">
                    高頻動詞論元結構框架（Verb Argument Frames）
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {[
                      { title: compareData.a.shortName, list: compareData.a.topVerbFrames, color: 'text-amber-300' },
                      { title: compareData.b.shortName, list: compareData.b.topVerbFrames, color: 'text-sky-300' },
                    ].map((col) => (
                      <div key={col.title} className="space-y-1.5">
                        <div className={`text-[11px] font-medium ${col.color}`}>{col.title}</div>
                        {col.list.slice(0, 10).map((vf) => (
                          <div
                            key={`${col.title}-${vf.frame}`}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/[0.025]"
                          >
                            <code className="text-[11px] text-zinc-200 truncate">{vf.frame}</code>
                            <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                              {vf.count} ({vf.pct}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* DEPREL & UPOS Distribution Comparison Tables */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div
                  className="rounded-2xl p-4 space-y-2.5"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-zinc-200">依存關係分布對比 (DEPREL · 點擊即檢索)</h3>
                    <span className="text-[10px] text-zinc-500">Δ = A − B</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1 text-xs">
                    {compareData.deprelDiff.map((row) => (
                      <button
                        key={row.tag}
                        type="button"
                        onClick={() => jumpSearchFromDeprel(compareA, row.tag)}
                        className="w-full grid grid-cols-12 items-center px-2.5 py-1.5 rounded-lg hover:bg-white/[0.06] text-left cursor-pointer"
                      >
                        <code className="col-span-3 text-zinc-200 font-semibold">{row.tag}</code>
                        <span className="col-span-3 font-mono text-[11px] text-amber-300">
                          {row.pctA}% <span className="text-zinc-500">({row.countA})</span>
                        </span>
                        <span className="col-span-3 font-mono text-[11px] text-sky-300">
                          {row.pctB}% <span className="text-zinc-500">({row.countB})</span>
                        </span>
                        <span
                          className={`col-span-3 text-right font-mono text-[11px] ${
                            row.deltaPct > 0
                              ? 'text-emerald-300'
                              : row.deltaPct < 0
                                ? 'text-rose-300'
                                : 'text-zinc-500'
                          }`}
                        >
                          {row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="rounded-2xl p-4 space-y-2.5"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    border: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-zinc-200">詞性分布對比 (UPOS)</h3>
                    <span className="text-[10px] text-zinc-500">Δ = A − B</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1 text-xs">
                    {compareData.uposDiff.map((row) => (
                      <div
                        key={row.tag}
                        className="grid grid-cols-12 items-center px-2.5 py-1.5 rounded-lg bg-white/[0.015]"
                      >
                        <code className="col-span-3 text-zinc-200 font-semibold">{row.tag}</code>
                        <span className="col-span-3 font-mono text-[11px] text-amber-300">
                          {row.pctA}% <span className="text-zinc-500">({row.countA})</span>
                        </span>
                        <span className="col-span-3 font-mono text-[11px] text-sky-300">
                          {row.pctB}% <span className="text-zinc-500">({row.countB})</span>
                        </span>
                        <span
                          className={`col-span-3 text-right font-mono text-[11px] ${
                            row.deltaPct > 0
                              ? 'text-emerald-300'
                              : row.deltaPct < 0
                                ? 'text-rose-300'
                                : 'text-zinc-500'
                          }`}
                        >
                          {row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: INTERACTIVE DEPENDENCY TREE VISUALIZER & CONLL-U IMPORT/EXPORT */}
      {/* ===================================================================== */}
      {tab === 'tree' && (
        <div className="space-y-4">
          {/* Sentence Navigator + ArboratorGrew / ConlluEditor Bridge */}
          <div
            className="rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.028)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavigateTree(-1)}
                disabled={treePool.length <= 1}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                title="上一句"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono text-zinc-200 px-2">
                {activeSentence
                  ? `${activeSentence.sentId} (${treeIdx + 1} / ${Math.max(treePool.length, 1)})`
                  : '尚未選擇句子'}
              </span>
              <button
                type="button"
                onClick={() => handleNavigateTree(1)}
                disabled={treePool.length <= 1}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                title="下一句"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <a
                href={`/api/ud/export/${encodeURIComponent(selectedTb)}`}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-zinc-200"
                title="匯出目前樹庫的完整 .conllu 檔案，供 ArboratorGrew / ConlluEditor / Grew-match 使用"
              >
                <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>匯出整庫 .conllu</span>
              </a>
              <button
                type="button"
                onClick={() => setUploadOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer"
                style={{
                  backgroundColor: uploadOpen ? 'rgba(231, 201, 138, 0.16)' : 'rgba(255, 255, 255, 0.06)',
                  color: uploadOpen ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>匯入自訂 .conllu 樹庫</span>
              </button>
              <a
                href="https://universal.grew.fr/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 text-zinc-400"
              >
                <span>Grew-match Web</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Custom .conllu Upload Panel (Tibetan / rGyalrong / ConlluEditor round-trip) */}
          {uploadOpen && (
            <div
              className="rounded-2xl p-4 sm:p-5 space-y-3"
              style={{
                backgroundColor: 'rgba(231, 201, 138, 0.05)',
                border: '1px solid rgba(231, 201, 138, 0.22)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  匯入自訂 Universal Dependencies (.conllu) 樹庫（如古典藏語、嘉絨語、或 ArboratorGrew / ConlluEditor 校勘結果）
                </h3>
                <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs bg-white/10 hover:bg-white/15 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>選擇 .conllu 檔案</span>
                  <input
                    type="file"
                    accept=".conllu,.txt"
                    onChange={(e) => void handleUploadFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder="樹庫名稱（如：古典藏語 UD 樹庫）"
                  className="rounded-lg px-3 py-1.5 text-xs bg-black/30 border border-white/10 focus:outline-none"
                />
                <input
                  type="text"
                  value={uploadLang}
                  onChange={(e) => setUploadLang(e.target.value)}
                  placeholder="語言（如：Classical Tibetan / Japhug）"
                  className="rounded-lg px-3 py-1.5 text-xs bg-black/30 border border-white/10 focus:outline-none"
                />
                <input
                  type="text"
                  value={uploadFamily}
                  onChange={(e) => setUploadFamily(e.target.value)}
                  placeholder="語系（如：Sino-Tibetan / Tibetic）"
                  className="rounded-lg px-3 py-1.5 text-xs bg-black/30 border border-white/10 focus:outline-none"
                />
              </div>
              <textarea
                rows={4}
                value={uploadText}
                onChange={(e) => setUploadText(e.target.value)}
                placeholder="或直接貼上標準 10 欄 CoNLL-U 句法樹內容…"
                className="w-full rounded-lg p-2.5 text-xs font-mono bg-black/35 border border-white/10 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-400">{uploadFeedback}</span>
                <button
                  type="button"
                  disabled={uploading || !uploadName.trim() || !uploadText.trim()}
                  onClick={() => void handleSubmitCustomTreebank()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-40"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>解析並加入句法庫</span>
                </button>
              </div>
            </div>
          )}

          {/* Main Interactive Dependency Tree Renderer */}
          {activeSentence ? (
            <div
              className="rounded-2xl p-4 sm:p-5 space-y-4"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.025)',
                border: '1px solid rgba(255, 255, 255, 0.06)',
              }}
            >
              <DependencyTreeSvg
                sentence={activeSentence}
                highlightedTokenIds={activeHighlights}
              />

              {/* Raw CoNLL-U Toggle */}
              <div className="pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowRawConllu((v) => !v)}
                  className="text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  {showRawConllu ? '▾ 隱藏原始 CoNLL-U 十欄資料' : '▸ 展開原始 CoNLL-U 十欄資料（相容 ConlluEditor / ArboratorGrew）'}
                </button>
                {showRawConllu && (
                  <pre className="mt-2 p-3 rounded-xl bg-black/40 text-[11px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">
                    {activeSentence.rawConllu}
                  </pre>
                )}
              </div>
            </div>
          ) : (
            <div className="py-16 text-center text-xs text-zinc-500">
              請先於「Grew-match 檢索」分頁點選任一句子的「繪製依存句法樹」。
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CROSS-LINGUISTIC SINO-TIBETAN & INDIC UD TYPOLOGY              */}
      {/* ===================================================================== */}
      {tab === 'cross' && (
        <div className="space-y-5">
          {crossLoading || !crossData ? (
            <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>正在彙算全語系 Universal Dependencies 句法類型學矩陣…</span>
            </div>
          ) : (
            <>
              <div
                className="rounded-2xl p-5 space-y-4 overflow-x-auto"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">
                      跨語言 Universal Dependencies 語序類型學矩陣
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      統一採用 UD 標籤集（UPOS / DEPREL），直接量化西夏語、古漢語、現代漢語、梵語、巴利語及自訂藏語／漢藏樹庫之語序傾向（數值為該類型學特徵之占比 %）。
                    </p>
                  </div>
                </div>

                <table className="w-full text-xs border-collapse min-w-[760px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-zinc-400 text-[11px]">
                      <th className="text-left py-2.5 pr-3 font-medium">語言／樹庫</th>
                      <th className="text-right py-2.5 px-2 font-medium">句數</th>
                      {crossData.metrics.map((m) => (
                        <th key={m.key} className="text-center py-2.5 px-2 font-medium">
                          {m.featureName}
                        </th>
                      ))}
                      <th className="text-right py-2.5 pl-2 font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {crossData.treebanks.map((tb) => {
                      const isTangut = tb.treebankId === 'txg_mica';
                      return (
                        <tr
                          key={tb.treebankId}
                          className="border-b border-white/[0.05] hover:bg-white/[0.03]"
                          style={isTangut ? { backgroundColor: 'rgba(231, 201, 138, 0.06)' } : undefined}
                        >
                          <td className="py-3 pr-3">
                            <div className="font-medium text-zinc-100">{tb.shortName}</div>
                            <div className="text-[10px] text-zinc-500">{tb.family}</div>
                          </td>
                          <td className="py-3 px-2 text-right font-mono text-zinc-400">
                            {tb.sentenceCount.toLocaleString()}
                          </td>
                          {tb.wordOrder.map((wo) => (
                            <td key={wo.key} className="py-3 px-2 text-center">
                              {wo.total > 0 ? (
                                <div className="space-y-1">
                                  <div className="font-mono text-[11px] font-semibold text-zinc-200">
                                    {wo.featurePct}%
                                  </div>
                                  <div className="w-14 mx-auto h-1.5 rounded-full bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full rounded-full"
                                      style={{
                                        width: `${wo.featurePct}%`,
                                        backgroundColor:
                                          wo.featurePct >= 75
                                            ? '#34d399'
                                            : wo.featurePct >= 40
                                              ? '#e7c98a'
                                              : '#60a5fa',
                                      }}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <span className="text-zinc-600 font-mono text-[10px]">—</span>
                              )}
                            </td>
                          ))}
                          <td className="py-3 pl-2 text-right">
                            {!isTangut && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCompareA('txg_mica');
                                  setCompareB(tb.treebankId);
                                  setTab('compare');
                                  void runCompare('txg_mica', tb.treebankId);
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] bg-white/[0.06] hover:bg-white/12 text-amber-200 cursor-pointer"
                              >
                                與西夏對比
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Structural Complexity Comparison */}
              <div
                className="rounded-2xl p-5 space-y-3"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                }}
              >
                <h3 className="text-sm font-semibold">句法結構複雜度與中心語方向對照</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {crossData.treebanks.map((tb) => (
                    <div
                      key={tb.treebankId}
                      className="rounded-xl p-3.5 space-y-2"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.025)',
                        border: '1px solid rgba(255, 255, 255, 0.06)',
                      }}
                    >
                      <div className="text-xs font-semibold text-zinc-100 truncate">{tb.shortName}</div>
                      <div className="space-y-1 text-[11px] text-zinc-400">
                        <div className="flex justify-between">
                          <span>平均句長</span>
                          <span className="font-mono text-zinc-200">{tb.avgSentenceLength} 詞</span>
                        </div>
                        <div className="flex justify-between">
                          <span>平均依存距離 (MDD)</span>
                          <span className="font-mono text-amber-300">{tb.meanDependencyDistance}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>中心語後置率</span>
                          <span className="font-mono text-emerald-300">{tb.headFinalRatio}%</span>
                        </div>
                        <div className="flex justify-between">
                          <span>非投射句比例</span>
                          <span className="font-mono text-sky-300">{tb.nonProjectiveRatio}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
