import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  BookMarked,
  BookText,
  Check,
  CheckCircle2,
  Columns,
  FolderOpen,
  GitBranch,
  Languages,
  LayoutGrid,
  Library,
  Loader2,
  MessageSquarePlus,
  MessageSquareQuote,
  Pencil,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  addCorpusInterpretationApi,
  clearRuntimeGlossCacheApi,
  deleteCorpusInterpretationApi,
  deleteGlossCorpusEntryApi,
  fetchAncientBookDetailApi,
  fetchAncientBooksApi,
  fetchGlossCorpus,
  fetchGrammarKb,
  updateGlossCorpusEntryApi,
} from '../api';
import { useI18n } from '../i18n';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookSummary,
  CorpusVerificationStatus,
  GlossCorpusEntry,
  GlossCorpusResponse,
  GrammarKbRecord,
  InterpretationStance,
} from '../types';
import { ActiveReviewQueuePanel } from './ActiveReviewQueuePanel';
import { AncientBookCorpusPanel } from './AncientBookCorpusPanel';
import { AncientBookVerticalViewer } from './AncientBookVerticalViewer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ParallelEditionPanel } from './ParallelEditionPanel';
import { TangutConcordancePanel } from './TangutConcordancePanel';
import { TangutDictionaryPanel } from './TangutDictionaryPanel';
import {
  TangutCorpusTierBadge,
  TangutCorpusTierGuide,
  TangutCorpusTierNotice,
} from './TangutCorpusTierBadge';
import {
  classifyTangutCorpusTier,
  getTangutTierMeta,
  TANGUT_TIER_ORDER,
  type TangutCorpusTier,
} from '../utils/tangutCorpusTier';

type CorpusSourceCategoryId = 'ancient' | 'secular' | 'buddhist' | 'grammar' | 'dict';

const CORPUS_SOURCE_CATEGORIES: Array<{
  id: CorpusSourceCategoryId;
  label: string;
  desc: string;
  accent: string;
}> = [
  {
    id: 'ancient',
    label: '古籍原典與黑水城寫本',
    desc: '俄藏寫本、刻本與豎排原典',
    accent: 'var(--accent)',
  },
  {
    id: 'secular',
    label: '碑刻與世俗歷史文獻',
    desc: '居庸關石刻、《十二國》、《論語》等',
    accent: '#34d399',
  },
  {
    id: 'buddhist',
    label: '佛典專著與論文精校',
    desc: '華嚴、法華、般若、真實名經與藏傳密教研究',
    accent: '#38bdf8',
  },
  {
    id: 'grammar',
    label: '西夏語語法專著與語言學',
    desc: '語法教科書、句法論文與形態研究',
    accent: '#c084fc',
  },
  {
    id: 'dict',
    label: '辭書預標註例句與個人筆記',
    desc: '韓小忙、李範文詞典預標註與工作台語料',
    accent: '#f59e0b',
  },
];

function classifyCorpusSource(
  name: string,
  ancientSourceSet: Set<string>,
): CorpusSourceCategoryId {
  const n = name || '';
  if (ancientSourceSet.has(n) || /俄藏|Инв\.|碎金/.test(n)) {
    return 'ancient';
  }
  if (/韓小忙|李範文|工作台即時標註|個人閱讀器標註/.test(n)) {
    return 'dict';
  }
  if (/居庸關|十二國|論語/.test(n)) {
    return 'secular';
  }
  if (
    /Grammaire|Tangut Primer|西夏文初阶|西夏語語法|applicative|Question Particle|Rime|Xun Gong|龔勳|Yue Ji|姬越.*Tangut|Beaudoin|Solonin.*語法/.test(
      n,
    )
  ) {
    return 'grammar';
  }
  return 'buddhist';
}

interface TangutCorpusViewProps {
  onOpenTangutGloss: (prefillText?: string) => void;
  onOpenSyntaxWorkbench?: () => void;
}

const GRAMMAR_CATEGORY_LABELS: Record<string, string> = {
  all: '全部類別',
  directional_prefix: '趨向前綴',
  verb_stem: '動詞詞幹交替',
  person_agreement: '人稱一致',
  case_marker: '格標記',
  converb: '連動詞與從句',
  negation_modality: '否定與情態',
  nominalization: '名物化',
  syntax: '句法與虛詞',
  lexicon: '詞彙與語素',
};

const STATUS_META: Record<
  CorpusVerificationStatus,
  { label: string; dot: string; bg: string; fg: string }
> = {
  verified: {
    label: '已審定 Verified',
    dot: 'var(--status-verified-fg)',
    bg: 'var(--status-verified-bg)',
    fg: 'var(--status-verified-fg)',
  },
  imported: {
    label: '文獻摘錄 Imported',
    dot: 'var(--status-info-fg)',
    bg: 'var(--status-info-bg)',
    fg: 'var(--status-info-fg)',
  },
  draft: {
    label: '未校對 Draft',
    dot: 'var(--status-warn-fg)',
    bg: 'var(--status-warn-bg)',
    fg: 'var(--status-warn-fg)',
  },
};

const STANCE_META: Record<
  InterpretationStance,
  { label: string; color: string; bg: string }
> = {
  consensus: { label: '學界通說', color: 'var(--status-verified-fg)', bg: 'var(--status-verified-bg)' },
  alternative: { label: '異說並陳', color: 'var(--status-info-fg)', bg: 'var(--status-info-bg)' },
  critique: { label: '批判存疑', color: 'var(--status-danger-fg)', bg: 'var(--status-danger-bg)' },
  personal: { label: '個人按語', color: 'var(--status-warn-fg)', bg: 'var(--status-warn-bg)' },
};

export function TangutCorpusView({
  onOpenTangutGloss,
  onOpenSyntaxWorkbench,
}: TangutCorpusViewProps) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'corpus' | 'ancient' | 'review' | 'parallel' | 'concordance' | 'dictionary' | 'grammar'>('corpus');
  const [ancientBooks, setAncientBooks] = useState<AncientBookSummary[]>([]);
  const [inlineAncientBook, setInlineAncientBook] = useState<AncientBookEdition | null>(null);
  const [inlineFolioIndex, setInlineFolioIndex] = useState(0);
  const [inlineSelectedCol, setInlineSelectedCol] = useState<AncientBookColumn | null>(null);
  const [selectedLang, setSelectedLang] = useState<'tangut' | 'tibetan' | 'all'>('tangut');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | CorpusVerificationStatus>('all');
  const [onlyApparatus, setOnlyApparatus] = useState(false);
  const [onlyParallels, setOnlyParallels] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [limit, setLimit] = useState(30);
  const [showAllFlat, setShowAllFlat] = useState(false);
  const [dirSearch, setDirSearch] = useState('');
  const [dirCategory, setDirCategory] = useState<'all' | CorpusSourceCategoryId>('all');
  const [dirTierFilter, setDirTierFilter] = useState<'all' | TangutCorpusTier>('all');

  const [corpus, setCorpus] = useState<GlossCorpusResponse | null>(null);
  const [grammarKb, setGrammarKb] = useState<GrammarKbRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [editingEntry, setEditingEntry] = useState<{
    key: string;
    sourceDoc: string;
    reviewerNote: string;
    markdown: string;
  } | null>(null);
  const [addingApparatus, setAddingApparatus] = useState<{
    key: string;
    scholar: string;
    citation: string;
    targetForm: string;
    reading: string;
    stance: InterpretationStance;
    commentary: string;
  } | null>(null);
  const [apparatusError, setApparatusError] = useState('');
  const [editError, setEditError] = useState('');
  const [cacheNotice, setCacheNotice] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(t);
  }, [query]);

  const showCorpusDirectory =
    selectedSource === 'all' &&
    !showAllFlat &&
    !debouncedQuery &&
    selectedStatus === 'all' &&
    !onlyApparatus &&
    !onlyParallels;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const c = await fetchGlossCorpus({
        lang: selectedLang,
        q: debouncedQuery,
        source: selectedSource,
        status: selectedStatus,
        hasApparatus: onlyApparatus,
        hasParallels: onlyParallels,
        limit: showCorpusDirectory ? 1 : limit,
      });
      setCorpus(c);
    } finally {
      setLoading(false);
    }
  }, [selectedLang, debouncedQuery, selectedSource, selectedStatus, onlyApparatus, onlyParallels, showCorpusDirectory, limit]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    void fetchAncientBooksApi()
      .then((res) => setAncientBooks(res.books || []))
      .catch(() => {});
    void fetchGrammarKb()
      .then(setGrammarKb)
      .catch(() => {});
  }, []);

  const ancientSourceSet = useMemo(
    () => new Set(ancientBooks.map((b) => b.sourceDoc)),
    [ancientBooks],
  );

  const categorizedSources = useMemo(() => {
    const raw = corpus?.sources || [];
    const qLower = dirSearch.trim().toLowerCase();
    const searchFiltered = qLower
      ? raw.filter((s) => s.name.toLowerCase().includes(qLower))
      : raw;
    const tierCounts: Record<'all' | TangutCorpusTier, number> = {
      all: searchFiltered.length,
      3: 0,
      2: 0,
      1: 0,
      mixed: 0,
    };
    const withTier = searchFiltered.map((s) => {
      const tier = classifyTangutCorpusTier({ sourceDoc: s.name });
      tierCounts[tier] += 1;
      return { ...s, tier };
    });
    const filtered =
      dirTierFilter === 'all' ? withTier : withTier.filter((s) => s.tier === dirTierFilter);
    const grouped: Record<
      CorpusSourceCategoryId,
      Array<{
        name: string;
        count: number;
        verifiedCount?: number;
        importedCount?: number;
        draftCount?: number;
        tier: TangutCorpusTier;
      }>
    > = {
      ancient: [],
      secular: [],
      buddhist: [],
      grammar: [],
      dict: [],
    };
    for (const s of filtered) {
      const cat = classifyCorpusSource(s.name, ancientSourceSet);
      grouped[cat].push(s);
    }
    // Sort within each shelf: Tier 3 > Tier 2 > Tier 1 > mixed, then by entry count
    const tierRank = (tier: TangutCorpusTier) => (tier === 'mixed' ? 0 : tier);
    for (const key of Object.keys(grouped) as CorpusSourceCategoryId[]) {
      grouped[key].sort((a, b) => tierRank(b.tier) - tierRank(a.tier) || b.count - a.count);
    }
    return { grouped, tierCounts, totalFiltered: filtered.length, totalAll: raw.length };
  }, [corpus?.sources, dirSearch, dirTierFilter, ancientSourceSet]);

  const returnToDirectory = () => {
    setSelectedSource('all');
    setShowAllFlat(false);
    setQuery('');
    setDebouncedQuery('');
    setSelectedStatus('all');
    setOnlyApparatus(false);
    setOnlyParallels(false);
    setInlineSelectedCol(null);
  };

  useEffect(() => {
    const matched = ancientBooks.find((b) => b.sourceDoc === selectedSource);
    if (!matched) {
      setInlineAncientBook(null);
      setInlineSelectedCol(null);
      return;
    }
    let cancelled = false;
    void fetchAncientBookDetailApi(matched.id)
      .then((res) => {
        if (!cancelled) {
          setInlineAncientBook(res.book);
          setInlineFolioIndex(0);
          setInlineSelectedCol(null);
        }
      })
      .catch(() => {
        if (!cancelled) setInlineAncientBook(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSource, ancientBooks]);

  const handleAddApparatus = async () => {
    if (!addingApparatus) return;
    setBusyKey(addingApparatus.key);
    setApparatusError('');
    try {
      await addCorpusInterpretationApi(addingApparatus.key, {
        scholar: addingApparatus.scholar,
        citation: addingApparatus.citation,
        targetForm: addingApparatus.targetForm,
        reading: addingApparatus.reading,
        stance: addingApparatus.stance,
        commentary: addingApparatus.commentary,
      });
      setAddingApparatus(null);
      await loadData();
    } catch (err) {
      setApparatusError(err instanceof Error ? err.message : '新增考異失敗。');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteApparatus = async (entryKey: string, interpId: string) => {
    setBusyKey(entryKey);
    try {
      await deleteCorpusInterpretationApi(entryKey, interpId);
      await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetStatus = async (entry: GlossCorpusEntry, nextStatus: CorpusVerificationStatus) => {
    setBusyKey(entry.key);
    try {
      await updateGlossCorpusEntryApi(entry.key, { status: nextStatus });
      await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEdit = async (targetStatus: CorpusVerificationStatus) => {
    if (!editingEntry) return;
    setBusyKey(editingEntry.key);
    setEditError('');
    try {
      await updateGlossCorpusEntryApi(editingEntry.key, {
        status: targetStatus,
        sourceDoc: editingEntry.sourceDoc,
        reviewerNote: editingEntry.reviewerNote,
        markdown: editingEntry.markdown,
      });
      setEditingEntry(null);
      await loadData();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '儲存校對失敗。');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteEntry = async (key: string) => {
    setBusyKey(key);
    try {
      await deleteGlossCorpusEntryApi(key);
      setConfirmDeleteKey(null);
      if (editingEntry?.key === key) setEditingEntry(null);
      await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearRuntimeCache = async () => {
    try {
      const res = await clearRuntimeGlossCacheApi();
      setCacheNotice(`已清理 ${res.clearedCount} 筆 AI 臨時快取（不影響正式語料庫）`);
      setTimeout(() => setCacheNotice(''), 3200);
    } catch {
      // ignore
    }
  };

  const tangutRules = useMemo(() => {
    const all = (grammarKb?.rules || []).filter((r) => r.language === 'tangut');
    return all.filter((r) => {
      if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;
      if (!debouncedQuery) return true;
      const q = debouncedQuery.toLowerCase();
      return (
        r.title.toLowerCase().includes(q) ||
        r.rule.toLowerCase().includes(q) ||
        (r.glossTag || '').toLowerCase().includes(q) ||
        (r.source || '').toLowerCase().includes(q) ||
        (r.patterns || []).some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [grammarKb, selectedCategory, debouncedQuery]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const r of (grammarKb?.rules || []).filter((x) => x.language === 'tangut')) {
      counts.all += 1;
      counts[r.category] = (counts[r.category] || 0) + 1;
    }
    return counts;
  }, [grammarKb]);

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-12">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Library className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              {t('西夏語語料庫與內建語法知識庫', 'Tangut Corpus & Embedded Grammar KB')}
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              {corpus?.storageEngine === 'sqlite-fts5' ? 'SQLite FTS5 · ' : ''}GX2024.11 · 0 Token
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              `彙整論文與參考語法中之對齊西夏文萊比錫例句（${corpus?.totalSentences || 0} 句）與結構化語法規則（${categoryCounts.all} 條），支援西夏字元、擬音、語法標籤與譯文檢索。`,
              `Curated Leipzig-glossed Tangut sentences (${corpus?.totalSentences || 0}) and structured grammar rules (${categoryCounts.all}) searchable by Tangut glyph, phonetic reconstruction, gloss tags, or translation.`,
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onOpenSyntaxWorkbench && (
            <button
              type="button"
              onClick={onOpenSyntaxWorkbench}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition hover:bg-white/10 cursor-pointer"
              style={{
                backgroundColor: 'rgba(167, 139, 250, 0.14)',
                color: '#c4b5fd',
              }}
              title={t(
                '前往 UD 句法檢索（Grew-match）、佛經對比統計、依存句法樹視覺化與跨語言比對',
                'Open UD Syntax Search (Grew-match), Sūtra Statistics, Dependency Trees & Cross-Linguistic Typology',
              )}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>{t('句法檢索與依存樹 (UD)', 'UD Syntax & Trees')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenTangutGloss()}
            className="soft-cta inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('新增西夏語 Gloss', 'New Tangut Gloss')}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="ghost-btn p-1.5 cursor-pointer"
            title={t('重新整理語料庫', 'Refresh Corpus')}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-navigation Underline Tabs (single-row scrollable, never wraps) + Dedicated Search Bar */}
      <div className="space-y-3">
        <div className="underline-tabs">
          {(
            [
              {
                id: 'corpus' as const,
                icon: Languages,
                label: t(`對齊例句 (${corpus?.totalSentences || 0})`, `Aligned Corpus (${corpus?.totalSentences || 0})`),
              },
              {
                id: 'ancient' as const,
                icon: ScrollText,
                label: t(
                  `古籍豎排${ancientBooks.length > 0 ? ` (${ancientBooks.length})` : ''}`,
                  `Vertical Classics${ancientBooks.length > 0 ? ` (${ancientBooks.length})` : ''}`,
                ),
              },
              { id: 'review' as const, icon: ShieldCheck, label: t('主動審校', 'Active Review') },
              { id: 'parallel' as const, icon: Columns, label: t('多語勘同對照', 'Parallel Witnesses') },
              { id: 'concordance' as const, icon: BookMarked, label: t('語素考釋索引', 'Concordance') },
              { id: 'dictionary' as const, icon: BookText, label: t('詞典例句庫', 'Dict Examples') },
              { id: 'grammar' as const, icon: BookOpen, label: t(`語法知識庫 (${categoryCounts.all})`, `Grammar KB (${categoryCounts.all})`) },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-active={active}
                onClick={() => setSubTab(item.id)}
                className="underline-tab"
              >
                <Icon
                  className="w-3.5 h-3.5"
                  style={{ color: active ? 'var(--accent)' : 'currentColor', opacity: active ? 1 : 0.72 }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div
          className="flex items-center gap-2 rounded-xl px-3.5 py-2"
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              '輸入西夏字（如 𗫂 𘂆）、擬音（如 nio̱w¹ ŋwu²）、標籤（PFV / ERG / CVB）或中文關鍵字…',
              'Search Tangut glyphs, GHC readings, gloss tags (PFV / ERG / CVB), or Chinese keywords…',
            )}
            className="w-full bg-transparent text-[12.5px] outline-none script-safe"
            style={{ color: 'var(--text-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="ghost-btn p-0.5 cursor-pointer"
              title={t('清除', 'Clear')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Tier Epistemic Verifiability Guide (Always Accessible to Readers) */}
      <TangutCorpusTierGuide />

      {subTab === 'corpus' ? (
        <div className="space-y-4">
          {/* Three-State Philological Isolation Bar (Anti Error-Propagation) */}
          <div
            className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.024)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: '全部狀態', count: corpus?.statusCounts?.all ?? corpus?.totalEntries ?? 0, dot: '#a1a1aa' },
                  { id: 'verified', label: '已審定 Verified', count: corpus?.statusCounts?.verified ?? 0, dot: '#34d399' },
                  { id: 'imported', label: '文獻摘錄 Imported', count: corpus?.statusCounts?.imported ?? 0, dot: '#38bdf8' },
                  { id: 'draft', label: '未校對 Draft', count: corpus?.statusCounts?.draft ?? 0, dot: '#f59e0b' },
                ] as const
              ).map((tab) => {
                const active = selectedStatus === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedStatus(tab.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                    style={
                      active
                        ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                        : { backgroundColor: 'rgba(255,255,255,0.025)', color: 'var(--text-muted)' }
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: tab.dot }}
                    />
                    <span>{tab.label}</span>
                    <span className="font-mono opacity-75">{tab.count}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setOnlyParallels((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                style={
                  onlyParallels
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255,255,255,0.025)', color: 'var(--text-muted)' }
                }
                title="篩選含夏・藏・漢多語平行勘同的語料條目"
              >
                <Columns className="w-3 h-3" />
                <span>多語勘同</span>
                <span className="font-mono opacity-75">{corpus?.parallelCount ?? 0}</span>
              </button>

              <select
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value as 'tangut' | 'tibetan' | 'all');
                  setSelectedSource('all');
                }}
                className="px-2 py-1 rounded-lg text-[11.5px] focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
                title="切換檢索語料語言（西夏語／古典藏語／全部語言）"
              >
                <option value="tangut">語言：西夏語</option>
                <option value="tibetan">語言：古典藏語</option>
                <option value="all">語言：全部（夏＋藏）</option>
              </select>
              <button
                type="button"
                onClick={() => setOnlyApparatus((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                style={
                  onlyApparatus
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255,255,255,0.025)', color: 'var(--text-muted)' }
                }
                title="只顯示已附加學者異說／考異按語的語料條目"
              >
                <MessageSquareQuote className="w-3 h-3" />
                <span>含考異</span>
                <span className="font-mono opacity-75">{corpus?.apparatusCount ?? 0}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--emerald)' }} />
              <span>
                {cacheNotice || '僅「已審定／文獻摘錄」會回流 Prompt 記憶與模型訓練；AI 草稿完全隔離'}
              </span>
              <button
                type="button"
                onClick={() => void handleClearRuntimeCache()}
                className="ghost-btn px-2 py-0.5 text-[11px] cursor-pointer shrink-0"
                title="清除獨立存放於 gloss_runtime_cache.json 的臨時 AI 標註快取"
              >
                清快取
              </button>
            </div>
          </div>

          {/* Clean Corpus Directory Home vs. Active Source / Search Breadcrumb Bar */}
          {corpus && corpus.sources.length > 0 && showCorpusDirectory ? (
            <div className="space-y-4">
              {/* Directory Header & Instant Source Search */}
              <div
                className="rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.028)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <LayoutGrid className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <div>
                    <div className="text-[13.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      語料庫文獻來源目錄（{categorizedSources.totalAll} 部來源 · {corpus.totalEntries.toLocaleString()} 條）
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      點擊任意文獻卡片直接進入閱讀與檢索；上方搜尋列隨時支援全語料庫跨文獻 KWIC 檢索。
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5"
                    style={{
                      backgroundColor: 'rgba(0, 0, 0, 0.22)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      value={dirSearch}
                      onChange={(e) => setDirSearch(e.target.value)}
                      placeholder="篩選文獻書名／作者…"
                      className="w-40 sm:w-48 bg-transparent text-[11.5px] outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                    {dirSearch && (
                      <button
                        type="button"
                        onClick={() => setDirSearch('')}
                        className="cursor-pointer opacity-70 hover:opacity-100"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAllFlat(true)}
                    className="ghost-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    <span>瀏覽全部例句流</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Verifiability Tier Filter Tabs (Tier 3 > Tier 2 > Tier 1) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium mr-0.5" style={{ color: 'var(--text-muted)' }}>
                  可驗性分層：
                </span>
                <button
                  type="button"
                  onClick={() => setDirTierFilter('all')}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                  style={
                    dirTierFilter === 'all'
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                      : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                  }
                >
                  全部等級（{categorizedSources.tierCounts.all}）
                </button>
                {([...TANGUT_TIER_ORDER, 'mixed'] as TangutCorpusTier[]).map((tierKey) => {
                  const cnt = categorizedSources.tierCounts[tierKey];
                  if (cnt === 0) return null;
                  const m = getTangutTierMeta(tierKey);
                  const active = dirTierFilter === tierKey;
                  return (
                    <button
                      key={String(tierKey)}
                      type="button"
                      onClick={() => setDirTierFilter(tierKey)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                      style={
                        active
                          ? { backgroundColor: m.bg, color: m.fg, border: `1px solid ${m.border}` }
                          : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)', border: '1px solid transparent' }
                      }
                      title={`${m.fullLabelZh}：${m.priorityZh}`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: m.dot }} />
                      <span>{m.shortLabelZh}</span>
                      <span className="font-mono opacity-80">{cnt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Category Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDirCategory('all')}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                  style={
                    dirCategory === 'all'
                      ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                      : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                  }
                >
                  全部分類（{categorizedSources.totalFiltered}）
                </button>
                {CORPUS_SOURCE_CATEGORIES.map((cat) => {
                  const cnt = categorizedSources.grouped[cat.id].length;
                  if (cnt === 0) return null;
                  const active = dirCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setDirCategory(cat.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition"
                      style={
                        active
                          ? { backgroundColor: 'rgba(255, 255, 255, 0.10)', color: 'var(--text-primary)' }
                          : { backgroundColor: 'rgba(255, 255, 255, 0.03)', color: 'var(--text-muted)' }
                      }
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.accent }}
                      />
                      <span>{cat.label}</span>
                      <span className="font-mono opacity-70">{cnt}</span>
                    </button>
                  );
                })}
              </div>

              {/* Categorized Directory Shelves */}
              {categorizedSources.totalFiltered === 0 ? (
                <div
                  className="rounded-xl p-8 text-center text-xs"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  找不到名稱符合「{dirSearch}」的文獻來源。
                </div>
              ) : (
                <div className="space-y-5">
                  {CORPUS_SOURCE_CATEGORIES.filter(
                    (cat) =>
                      (dirCategory === 'all' || dirCategory === cat.id) &&
                      categorizedSources.grouped[cat.id].length > 0,
                  ).map((cat) => {
                    const list = categorizedSources.grouped[cat.id];
                    return (
                      <section key={cat.id} className="space-y-2.5">
                        <div className="flex items-baseline justify-between gap-2 px-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: cat.accent }}
                            />
                            <h3
                              className="text-[13px] font-semibold m-0"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {cat.label}
                            </h3>
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {cat.desc}
                            </span>
                          </div>
                          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {list.length} 部
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {list.map((src) => {
                            const hasAncientBook = ancientSourceSet.has(src.name);
                            const vCnt = src.verifiedCount ?? 0;
                            const iCnt = src.importedCount ?? 0;
                            const dCnt = src.draftCount ?? 0;
                            return (
                              <button
                                key={src.name}
                                type="button"
                                onClick={() => {
                                  setSelectedSource(src.name);
                                  setShowAllFlat(false);
                                  setLimit(30);
                                }}
                                className="group text-left rounded-xl p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer transition hover:-translate-y-[1px]"
                                style={{
                                  backgroundColor: 'rgba(255, 255, 255, 0.026)',
                                  border: hasAncientBook
                                    ? '1px solid rgba(231, 201, 138, 0.24)'
                                    : '1px solid var(--border-hairline)',
                                }}
                                title={src.name}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div
                                    className="text-[12.5px] font-medium leading-snug line-clamp-2 script-safe group-hover:underline"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {src.name}
                                  </div>
                                  <ArrowUpRight
                                    className="w-3.5 h-3.5 shrink-0 opacity-35 group-hover:opacity-90 transition mt-0.5"
                                    style={{ color: cat.accent }}
                                  />
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t" style={{ borderColor: 'rgba(255, 255, 255, 0.05)' }}>
                                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                                    <TangutCorpusTierBadge tier={src.tier} compact />
                                    <span
                                      className="font-mono font-semibold px-1.5 py-0.5 rounded"
                                      style={{
                                        backgroundColor: 'rgba(255, 255, 255, 0.06)',
                                        color: 'var(--text-primary)',
                                      }}
                                    >
                                      {src.count.toLocaleString()} 條
                                    </span>
                                    {hasAncientBook && (
                                      <span
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-medium"
                                        style={{
                                          backgroundColor: 'rgba(231, 201, 138, 0.14)',
                                          color: 'var(--accent)',
                                        }}
                                      >
                                        <ScrollText className="w-2.5 h-2.5" />
                                        <span>古籍豎排</span>
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    {vCnt > 0 && (
                                      <span style={{ color: '#6ee7b7' }} title="已審定 Verified">
                                        ✓{vCnt}
                                      </span>
                                    )}
                                    {iCnt > 0 && (
                                      <span style={{ color: '#7dd3fc' }} title="文獻摘錄 Imported">
                                        ●{iCnt}
                                      </span>
                                    )}
                                    {dCnt > 0 && (
                                      <span style={{ color: '#fcd34d' }} title="未校對 Draft">
                                        ○{dCnt}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Active Source / Filtered Stream Breadcrumb Bar */}
              {corpus && corpus.sources.length > 0 && (
                <div
                  className="rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.028)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={returnToDirectory}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer transition hover:opacity-90 shrink-0"
                      style={{
                        backgroundColor: 'rgba(231, 201, 138, 0.14)',
                        color: 'var(--accent)',
                      }}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>返回文獻目錄</span>
                    </button>
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <span
                      className="text-[12.5px] font-semibold truncate script-safe"
                      style={{ color: 'var(--text-primary)' }}
                      title={selectedSource === 'all' ? '全部來源' : selectedSource}
                    >
                      {selectedSource === 'all' ? '全部來源（跨文獻檢索／例句流）' : selectedSource}
                    </span>
                    <span
                      className="font-mono text-[11px] px-1.5 py-0.5 rounded shrink-0"
                      style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)' }}
                    >
                      {corpus.filteredEntries.toLocaleString()} 條
                    </span>
                  </div>

                  <select
                    value={selectedSource}
                    onChange={(e) => {
                      const next = e.target.value;
                      setSelectedSource(next);
                      if (next === 'all') setShowAllFlat(true);
                      setLimit(30);
                    }}
                    className="max-w-[260px] px-2.5 py-1 rounded-lg text-[11.5px] focus:outline-none cursor-pointer"
                    style={{
                      backgroundColor: 'rgba(0, 0, 0, 0.25)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--text-secondary)',
                    }}
                    title="快速切換其他文獻來源"
                  >
                    <option value="all">全部來源 ({corpus.totalEntries.toLocaleString()})</option>
                    {corpus.sources.map((src) => (
                      <option key={src.name} value={src.name}>
                        {src.name} ({src.count})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Active Source Verifiability Notice */}
              {selectedSource !== 'all' && (
                <TangutCorpusTierNotice
                  tier={classifyTangutCorpusTier({ sourceDoc: selectedSource })}
                  sourceName={selectedSource}
                />
              )}

              {/* Inline Traditional Vertical Ancient-Book Preview when filtering by an ancient-book corpus source */}
              {inlineAncientBook && (
                <div className="space-y-2">
                  <AncientBookVerticalViewer
                    book={inlineAncientBook}
                    activeFolioIndex={inlineFolioIndex}
                    onChangeFolioIndex={(idx) => {
                      setInlineFolioIndex(idx);
                      setInlineSelectedCol(null);
                    }}
                    selectedColumnId={inlineSelectedCol?.id || null}
                    onSelectColumn={(col) => {
                      setInlineSelectedCol((prev) => (prev?.id === col.id ? null : col));
                      if (col.entryKeys.length > 0) {
                        setLimit((prev) => Math.max(prev, 150));
                      }
                    }}
                  />
                  {inlineSelectedCol && (
                    <div className="flex items-center justify-between text-[11.5px] px-3 py-1.5 rounded-lg" style={{ backgroundColor: 'rgba(231, 201, 138, 0.1)', color: 'var(--accent)' }}>
                      <span>
                        已從古籍豎欄定位：{inlineSelectedCol.label || inlineSelectedCol.id}（僅顯示下方對應萊比錫標註）
                      </span>
                      <button
                        type="button"
                        onClick={() => setInlineSelectedCol(null)}
                        className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        <span>顯示全部</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {loading && !corpus ? (
                <div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>載入西夏語語料庫…</span>
                </div>
              ) : !corpus || corpus.entries.length === 0 ? (
                <div
                  className="rounded-xl p-10 text-center text-xs"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  找不到符合「{query}」的西夏語料條目。
                </div>
              ) : (
                <>
                  <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    顯示 {corpus.entries.length} / {corpus.filteredEntries} 條語料紀錄（每條皆支援一鍵複製為 Obsidian / LaTeX ExPex / Typst）
                  </div>
                  <div className="space-y-4">
                {(inlineSelectedCol && inlineSelectedCol.entryKeys.length > 0
                  ? corpus.entries.filter((e) => inlineSelectedCol.entryKeys.includes(e.key))
                  : corpus.entries
                ).map((entry) => {
                  const stMeta = STATUS_META[entry.status || 'imported'];
                  const entryTier = classifyTangutCorpusTier({
                    sourceDoc: entry.sourceDoc,
                    citation: entry.reviewerNote,
                    hasParallels: (entry.parallels?.length || 0) > 0,
                    parallelLangs: (entry.parallels || []).map((p) => p.lang),
                  });
                  const isEditing = editingEntry?.key === entry.key;
                  const isBusy = busyKey === entry.key;

                  return (
                    <div
                      key={entry.key}
                      className="rounded-xl p-4 space-y-2.5"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.025)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <TangutCorpusTierBadge tier={entryTier} compact />
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-medium shrink-0"
                            style={{ backgroundColor: stMeta.bg, color: stMeta.fg }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: stMeta.dot }}
                            />
                            {stMeta.label}
                          </span>
                          <span className="font-medium truncate" style={{ color: 'var(--accent)' }}>
                            {entry.sourceDoc || '工作台即時標註'}
                          </span>
                          <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                            {entry.sentences.length} 句
                          </span>
                          {entry.engine && (
                            <span
                              className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                              style={{ backgroundColor: 'rgba(255,255,255,0.04)', color: 'var(--text-muted)' }}
                            >
                              {entry.engine}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {entry.status !== 'verified' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSetStatus(entry, 'verified')}
                              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer disabled:opacity-40"
                              style={{ color: '#6ee7b7' }}
                              title="確認標註正確，升級為人工審定（允許回流 Prompt 與模型訓練）"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>標記已審定</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSetStatus(entry, 'draft')}
                              className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer disabled:opacity-40"
                              style={{ color: 'var(--text-muted)' }}
                              title="退回未校對草稿狀態（隔離於 Prompt 與訓練集之外）"
                            >
                              <span>退回草稿</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setApparatusError('');
                              setAddingApparatus(
                                addingApparatus?.key === entry.key
                                  ? null
                                  : {
                                      key: entry.key,
                                      scholar: '',
                                      citation: '',
                                      targetForm: entry.sentences[0]?.tokens[0]?.gla || '',
                                      reading: '',
                                      stance: 'alternative',
                                      commentary: '',
                                    },
                              );
                            }}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                            title="記錄不同學者的考釋異說、批判觀點或個人按語（異說並陳）"
                          >
                            <MessageSquarePlus className="w-3 h-3" />
                            <span>考異</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditError('');
                              setEditingEntry(
                                isEditing
                                  ? null
                                  : {
                                      key: entry.key,
                                      sourceDoc: entry.sourceDoc || '',
                                      reviewerNote: entry.reviewerNote || '',
                                      markdown: entry.markdown,
                                    },
                              );
                            }}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            title="校對修改 Gloss 內容與考異按語"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{isEditing ? '收起' : '校對'}</span>
                          </button>

                          {confirmDeleteKey === entry.key ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDeleteEntry(entry.key)}
                                className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer"
                                style={{ backgroundColor: 'rgba(239,68,68,0.2)', color: '#fca5a5' }}
                              >
                                確認刪除
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="ghost-btn p-1 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteKey(entry.key)}
                              className="ghost-btn p-1 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="刪除此語料條目"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {entry.reviewerNote && !isEditing && (
                        <div
                          className="text-[11.5px] px-2.5 py-1.5 rounded-lg"
                          style={{
                            backgroundColor: 'rgba(231, 201, 138, 0.06)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span className="font-medium mr-1.5" style={{ color: 'var(--accent)' }}>
                            校勘按語：
                          </span>
                          {entry.reviewerNote}
                        </div>
                      )}

                      {isEditing && editingEntry ? (
                        <div
                          className="rounded-lg p-3 space-y-2.5"
                          style={{
                            backgroundColor: 'rgba(0, 0, 0, 0.25)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editingEntry.sourceDoc}
                              onChange={(e) =>
                                setEditingEntry({ ...editingEntry, sourceDoc: e.target.value })
                              }
                              placeholder="文獻來源（如：Beaudoin 2024 p.112）"
                              className="rounded-lg px-2.5 py-1.5 text-[12px] bg-transparent outline-none"
                              style={{
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                            <input
                              type="text"
                              value={editingEntry.reviewerNote}
                              onChange={(e) =>
                                setEditingEntry({ ...editingEntry, reviewerNote: e.target.value })
                              }
                              placeholder="校勘按語／異說備註（選填）"
                              className="rounded-lg px-2.5 py-1.5 text-[12px] bg-transparent outline-none"
                              style={{
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                          </div>
                          <textarea
                            rows={7}
                            value={editingEntry.markdown}
                            onChange={(e) =>
                              setEditingEntry({ ...editingEntry, markdown: e.target.value })
                            }
                            className="w-full rounded-lg p-2.5 text-[12px] font-mono leading-relaxed bg-transparent outline-none resize-y script-safe"
                            style={{
                              border: '1px solid var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          />
                          {editError && (
                            <div className="text-[11.5px]" style={{ color: '#fca5a5' }}>
                              {editError}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingEntry(null)}
                              className="ghost-btn px-2.5 py-1 text-[11.5px] cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveEdit('draft')}
                              className="ghost-btn px-2.5 py-1 text-[11.5px] cursor-pointer"
                              style={{ color: '#fcd34d' }}
                            >
                              存為未校對草稿
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveEdit('verified')}
                              className="soft-cta inline-flex items-center gap-1 px-3 py-1 text-[11.5px] font-medium cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>儲存並標記已審定</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <MarkdownRenderer content={entry.markdown} />
                          {entry.syntaxNote && (
                            <div
                              className="text-[12px] leading-relaxed px-3 py-2 rounded-lg"
                              style={{
                                backgroundColor: 'rgba(231, 201, 138, 0.05)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <span className="font-medium mr-1.5" style={{ color: 'var(--accent)' }}>
                                語法與語文學簡析：
                              </span>
                              {entry.syntaxNote}
                            </div>
                          )}
                        </>
                      )}

                      {/* Multi-Lingual Parallel Witnesses (Tangut ↔ Tibetan ↔ Chinese Collation) */}
                      {entry.parallels && entry.parallels.length > 0 && !isEditing && (
                        <div
                          className="rounded-xl p-3 space-y-2.5"
                          style={{
                            backgroundColor: 'rgba(231, 201, 138, 0.04)',
                            border: '1px solid rgba(231, 201, 138, 0.2)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span
                              className="inline-flex items-center gap-1.5 font-semibold"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Columns className="w-3.5 h-3.5" />
                              <span>多語勘同平行文本（{entry.parallels.length} 語對照）</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setSubTab('parallel')}
                              className="text-[11px] hover:underline cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              開啟全文並排對勘 →
                            </button>
                          </div>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                            {entry.parallels.map((pw, idx) => {
                              const tagStyle =
                                pw.lang === 'tibetan'
                                  ? { bg: 'rgba(96, 165, 250, 0.14)', fg: '#93c5fd', label: '藏' }
                                  : pw.lang === 'chinese'
                                    ? { bg: 'rgba(52, 211, 153, 0.14)', fg: '#6ee7b7', label: '漢' }
                                    : pw.lang === 'tangut'
                                      ? { bg: 'rgba(231, 201, 138, 0.14)', fg: '#e7c98a', label: '夏' }
                                      : { bg: 'rgba(255, 255, 255, 0.08)', fg: '#d4d4d8', label: '他' };
                              return (
                                <div
                                  key={`${pw.lang}-${pw.label}-${idx}`}
                                  className="rounded-lg p-2.5 space-y-1.5 min-w-0"
                                  style={{ backgroundColor: 'rgba(0, 0, 0, 0.24)' }}
                                >
                                  <span
                                    className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                    style={{ backgroundColor: tagStyle.bg, color: tagStyle.fg }}
                                  >
                                    {tagStyle.label} · {pw.label}
                                  </span>
                                  {pw.glossMarkdown ? (
                                    <div className="overflow-x-auto">
                                      <MarkdownRenderer content={pw.glossMarkdown} />
                                    </div>
                                  ) : (
                                    <div
                                      className="text-[13.5px] leading-relaxed script-safe"
                                      style={{ color: 'var(--text-primary)' }}
                                    >
                                      {pw.text}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Structured Philological Apparatus (Multi-Scholar Competing Interpretations) */}
                      {entry.interpretations && entry.interpretations.length > 0 && (
                        <div
                          className="rounded-lg p-3 space-y-2"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.02)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
                            <MessageSquareQuote className="w-3.5 h-3.5" />
                            <span>語文學考異與異說並陳（{entry.interpretations.length}）</span>
                          </div>
                          <div className="space-y-2">
                            {entry.interpretations.map((interp) => {
                              const st = STANCE_META[interp.stance] || STANCE_META.alternative;
                              return (
                                <div
                                  key={interp.id}
                                  className="rounded-lg px-3 py-2 text-[11.5px] space-y-1"
                                  style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                                        style={{ backgroundColor: st.bg, color: st.color }}
                                      >
                                        {st.label}
                                      </span>
                                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                        {interp.scholar}
                                      </span>
                                      {interp.citation && (
                                        <span style={{ color: 'var(--text-muted)' }}>· {interp.citation}</span>
                                      )}
                                      {interp.targetForm && (
                                        <span
                                          className="px-1.5 py-0.5 rounded script-safe"
                                          style={{
                                            backgroundColor: 'rgba(255,255,255,0.06)',
                                            color: 'var(--text-primary)',
                                          }}
                                        >
                                          {interp.targetForm}
                                        </span>
                                      )}
                                      {interp.reading && (
                                        <span className="font-mono" style={{ color: 'var(--accent)' }}>
                                          {interp.reading}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleDeleteApparatus(entry.key, interp.id)}
                                      className="ghost-btn p-1 cursor-pointer opacity-60 hover:opacity-100"
                                      title="刪除此條考異"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <p className="m-0 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                    {interp.commentary}
                                  </p>
                                </div>
                              );
                            })}

              <button
                type="button"
                onClick={() => setOnlyParallels((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                style={
                  onlyParallels
                    ? { backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }
                    : { backgroundColor: 'rgba(255,255,255,0.025)', color: 'var(--text-muted)' }
                }
                title="篩選含夏・藏・漢多語平行勘同的語料條目"
              >
                <Columns className="w-3 h-3" />
                <span>多語勘同</span>
                <span className="font-mono opacity-75">{corpus?.parallelCount ?? 0}</span>
              </button>

              <select
                value={selectedLang}
                onChange={(e) => {
                  setSelectedLang(e.target.value as 'tangut' | 'tibetan' | 'all');
                  setSelectedSource('all');
                }}
                className="px-2 py-1 rounded-lg text-[11.5px] focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.04)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
                title="切換檢索語料語言（西夏語／古典藏語／全部語言）"
              >
                <option value="tangut">語言：西夏語</option>
                <option value="tibetan">語言：古典藏語</option>
                <option value="all">語言：全部（夏＋藏）</option>
              </select>
                          </div>
                        </div>
                      )}

                      {/* Inline Add Scholarly Interpretation / Apparatus Form */}
                      {addingApparatus?.key === entry.key && (
                        <div
                          className="rounded-lg p-3 space-y-2.5"
                          style={{
                            backgroundColor: 'rgba(231, 201, 138, 0.04)',
                            border: '1px solid rgba(231, 201, 138, 0.2)',
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                            <span className="font-medium" style={{ color: 'var(--accent)' }}>
                              新增學者考釋／異說並陳（將自動索引至 FTS5 與語素考釋索引）
                            </span>
                            <div className="flex items-center gap-1">
                              {(Object.keys(STANCE_META) as InterpretationStance[]).map((stId) => {
                                const m = STANCE_META[stId];
                                const active = addingApparatus.stance === stId;
                                return (
                                  <button
                                    key={stId}
                                    type="button"
                                    onClick={() => setAddingApparatus({ ...addingApparatus, stance: stId })}
                                    className="px-2 py-0.5 rounded text-[10.5px] cursor-pointer transition"
                                    style={
                                      active
                                        ? { backgroundColor: m.bg, color: m.color }
                                        : { backgroundColor: 'rgba(255,255,255,0.04)', color: 'var(--text-muted)' }
                                    }
                                  >
                                    {m.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={addingApparatus.scholar}
                              onChange={(e) =>
                                setAddingApparatus({ ...addingApparatus, scholar: e.target.value })
                              }
                              placeholder="學者姓名（如：向柏霖 (Guillaume Jacques) / 個人按語）"
                              className="rounded-lg px-2.5 py-1.5 text-[12px] bg-transparent outline-none"
                              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                            />
                            <input
                              type="text"
                              value={addingApparatus.citation}
                              onChange={(e) =>
                                setAddingApparatus({ ...addingApparatus, citation: e.target.value })
                              }
                              placeholder="HMST 出處頁碼／腳註（如：Beaudoin 2024, p. 112, fn. 45）"
                              className="rounded-lg px-2.5 py-1.5 text-[12px] bg-transparent outline-none"
                              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                            />
                            <input
                              type="text"
                              value={addingApparatus.targetForm}
                              onChange={(e) =>
                                setAddingApparatus({ ...addingApparatus, targetForm: e.target.value })
                              }
                              placeholder="爭議詞形／語素（如：𗫂 或 𘂆-，留空則指整句）"
                              className="rounded-lg px-2.5 py-1.5 text-[12px] bg-transparent outline-none script-safe"
                              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                            />
                            <input
                              type="text"
                              value={addingApparatus.reading}
                              onChange={(e) =>
                                setAddingApparatus({ ...addingApparatus, reading: e.target.value })
                              }
                              placeholder="主張之擬音／語法標註（如：kji¹- = PFV:IN）"
                              className="rounded-lg px-2.5 py-1.5 text-[12px] font-mono bg-transparent outline-none script-safe"
                              style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                            />
                          </div>

                          <textarea
                            rows={3}
                            value={addingApparatus.commentary}
                            onChange={(e) =>
                              setAddingApparatus({ ...addingApparatus, commentary: e.target.value })
                            }
                            placeholder="記下該學者的核心論據、批判對象、與漢／藏對勘證據或您自己的評語…"
                            className="w-full rounded-lg p-2.5 text-[12px] bg-transparent outline-none resize-y"
                            style={{ border: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}
                          />

                          {apparatusError && (
                            <div className="text-[11.5px]" style={{ color: '#fca5a5' }}>
                              {apparatusError}
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setAddingApparatus(null)}
                              className="ghost-btn px-2.5 py-1 text-[11.5px] cursor-pointer"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAddApparatus()}
                              className="soft-cta inline-flex items-center gap-1 px-3 py-1 text-[11.5px] font-medium cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>儲存考異條目</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                  </div>

                  {corpus.entries.length < corpus.filteredEntries && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setLimit((prev) => prev + 30)}
                        className="ghost-btn px-4 py-2 text-[12px] font-medium cursor-pointer"
                      >
                        載入更多語料（尚餘 {corpus.filteredEntries - corpus.entries.length} 條）
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      ) : subTab === 'ancient' ? (
        <AncientBookCorpusPanel query={debouncedQuery} />
      ) : subTab === 'review' ? (
        <ActiveReviewQueuePanel
          sources={corpus?.sources || []}
          onVerifiedChange={() => void loadData()}
        />
      ) : subTab === 'parallel' ? (
        <ParallelEditionPanel onSendToGloss={(text) => onOpenTangutGloss(text)} />
      ) : subTab === 'concordance' ? (
        <TangutConcordancePanel
          query={debouncedQuery}
          onJumpToCorpusSearch={(headword) => {
            setQuery(headword);
            setSelectedSource('all');
            setSelectedStatus('all');
            setOnlyApparatus(false);
            setSubTab('corpus');
          }}
        />
      ) : subTab === 'dictionary' ? (
        <TangutDictionaryPanel
          query={debouncedQuery}
          onSetQuery={setQuery}
          onSendToGloss={(tangutText) => onOpenTangutGloss(tangutText)}
          onOpenDraftsTab={() => {
            setSelectedStatus('draft');
            setSelectedSource('all');
            setOnlyApparatus(false);
            setSubTab('corpus');
            void loadData();
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {Object.entries(GRAMMAR_CATEGORY_LABELS).map(([catId, label]) => {
              const cnt = categoryCounts[catId] || 0;
              if (catId !== 'all' && cnt === 0) return null;
              const active = selectedCategory === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setSelectedCategory(catId)}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] cursor-pointer transition"
                  style={
                    active
                      ? { backgroundColor: 'rgba(255,255,255,0.10)', color: 'var(--text-primary)' }
                      : { backgroundColor: 'rgba(255,255,255,0.03)', color: 'var(--text-muted)' }
                  }
                >
                  {label} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tangutRules.map((rule) => (
              <div
                key={rule.id}
                className="rounded-xl p-4 space-y-2"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-[13.5px] font-semibold m-0 script-safe" style={{ color: 'var(--text-primary)' }}>
                    {rule.title}
                  </h3>
                  {rule.glossTag && (
                    <span
                      className="px-1.5 py-0.5 rounded font-mono text-[10.5px] shrink-0"
                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.14)', color: 'var(--accent)' }}
                    >
                      {rule.glossTag}
                    </span>
                  )}
                </div>

                {rule.patterns && rule.patterns.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {rule.patterns.slice(0, 12).map((p, idx) => (
                      <span
                        key={`${rule.id}-p-${idx}`}
                        className="px-1.5 py-0.5 rounded text-[13px] script-safe"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.05)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                )}

                <p className="text-[12px] leading-relaxed m-0 script-safe" style={{ color: 'var(--text-secondary)' }}>
                  {rule.rule}
                </p>

                <div
                  className="flex items-center justify-between pt-2 border-t text-[10.5px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  <span>{GRAMMAR_CATEGORY_LABELS[rule.category] || rule.category}</span>
                  <span className="truncate max-w-[240px]">{rule.source}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
