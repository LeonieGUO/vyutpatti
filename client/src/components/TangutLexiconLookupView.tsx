import { useCallback, useEffect, useMemo, useReducer } from 'react';
import { PROJECT_STATS, formatStatCount } from '../generated/projectStats';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileImage,
  GitBranch,
  Grid2x2,
  Keyboard,
  Languages,
  Link2,
  ListTree,
  Loader2,
  PanelLeftOpen,
  PenTool,
  Scale,
  ScrollText,
  Search,
  Shapes,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import {
  fetchTangutDictBootstrapStatusApi,
  fetchTangutRadicalsApi,
  findSimilarTangutGlyphsApi,
  lookupTangutLexiconApi,
  searchTangutByChineseApi,
  searchTangutByRadicalsApi,
  stepHanXiaomangPageApi,
  triggerTangutDictBootstrapApi,
  updateGlossCorpusEntryApi,
} from '../api';
import {
  buildInitialLexiconState,
  LEXICON_STATE_KEYS,
  lexiconLookupReducer,
  type LexiconLookupState,
} from '../features/lexicon';
import { useReducerSetters } from '../hooks/useReducerSetters';
import { LexiconRadicalPanel } from './lexicon/LexiconRadicalPanel';
import {
  LexiconChineseLookupPanel,
  LexiconSimilarGlyphsPanel,
} from './lexicon/LexiconSimilarAndChinesePanels';
import { useI18n } from '../i18n';
import type { TangutDictEntry } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';
import { InlineTangutImeBar } from './TangutImeView';
import { TangutVoiceControls } from './TangutSpeakButton';
import { TangutWenhaiPanel } from './TangutWenhaiPanel';
import { TangutHandwritingPanel } from './TangutHandwritingPanel';
import { TangutFanqieChainsPanel } from './TangutFanqieChainsPanel';
import { TangutRhymeChartPanel } from './TangutRhymeChartPanel';
import { TangutCorpusTierBadge } from './TangutCorpusTierBadge';
import { clearRecentLookups, loadRecentLookups, pushRecentLookup } from '../utils/recentLookups';
import { classifyTangutCorpusTier } from '../utils/tangutCorpusTier';
import { loadWenhaiStore } from '../utils/wenhaiIndex';
import { loadTangutPhilologyExt, type TangutPhilologyExtEntry } from '../utils/tangutPhilologyExt';
import { TangutPhilologyExtCard } from './TangutPhilologyExtCard';
import { loadTangutBuddhistLexicon, searchBuddhistLexicon } from '../utils/tangutBuddhistLexicon';
import {
  TangutBuddhistEntryCard,
  TangutBuddhistLexiconPanel,
} from './TangutBuddhistLexiconPanel';
import { loadTangutVerbDict, searchTangutVerbs } from '../utils/tangutVerbDict';
import {
  TangutVerbDictPanel,
  TangutVerbEntryCard,
} from './TangutVerbDictPanel';

import {
  GRAMMAR_CATEGORY_LABELS,
  QUICK_EXAMPLES,
  formatHanPageCode,
  stepLiPage,
} from './lexicon/lexiconShared';
import { HanDictEntryCard } from './lexicon/HanDictEntryCard';
import { LiFanwenOcrCard } from './lexicon/LiFanwenOcrCard';
import { LexiconOutlineSidebar } from './lexicon/LexiconOutlineSidebar';
import { LexiconScanLightbox } from './lexicon/LexiconScanLightbox';

interface TangutLexiconLookupViewProps {
  initialQuery?: string;
  onSendToGloss: (tangutText: string) => void;
  onJumpToParagraph?: (docId: string, paragraphId: string) => void;
}

function fmtChipGloss(gs: string): string {
  const s = (gs || '').trim();
  if (!s) return '';
  const clipped = s.length > 16 ? `${s.slice(0, 16)}…` : s;
  return /^[（(].*[）)]$/.test(clipped) ? clipped : `（${clipped}）`;
}
export function TangutLexiconLookupView({
  initialQuery,
  onSendToGloss,
  onJumpToParagraph,
}: TangutLexiconLookupViewProps) {
  const { t } = useI18n();
  const [state, dispatch] = useReducer(
    lexiconLookupReducer,
    initialQuery,
    (q) => buildInitialLexiconState(q, loadRecentLookups('general')),
  );
  const {
    lookupTool, showInlineIme, wenhaiStore, philExtStore, buddhistStore, buddhistJumpQuery,
    verbStore, verbJumpQuery, wenhaiJumpQuery, wenhaiJumpNonce, chainsJumpQuery, chainsJumpNonce,
    query, debouncedQuery, fuzzy, result, loading, activeScan, steppingPage, showDraftExamples,
    verifyingKey, activeSection, radicalPos, radicals, radicalsLimit, selectedComponents,
    radicalStrokes, radicalMatches, radicalTotal, radicalLoading, similarChar, similarTargetInfo,
    similarMatches, similarLoading, chineseQuery, chineseMatches, chineseTotal, chineseLoading,
    quickChineseMatches, bootstrapStatus, tocOpen, mobileTocOpen, activeAnchorId,
    forceExpandHanMap, forceExpandCompsMap, recentGeneral,
  } = state;
  const {
    setLookupTool, setShowInlineIme, setWenhaiStore, setPhilExtStore, setBuddhistStore,
    setBuddhistJumpQuery, setVerbStore, setVerbJumpQuery, setWenhaiJumpQuery, setWenhaiJumpNonce,
    setChainsJumpQuery, setChainsJumpNonce, setQuery, setDebouncedQuery, setFuzzy, setResult,
    setLoading, setActiveScan, setSteppingPage, setShowDraftExamples, setVerifyingKey,
    setActiveSection, setRadicalPos, setRadicals, setRadicalsLimit, setSelectedComponents,
    setRadicalStrokes, setRadicalMatches, setRadicalTotal, setRadicalLoading, setSimilarChar,
    setSimilarTargetInfo, setSimilarMatches, setSimilarLoading, setChineseQuery,
    setChineseMatches, setChineseTotal, setChineseLoading, setQuickChineseMatches,
    setBootstrapStatus, setTocOpen, setMobileTocOpen, setActiveAnchorId,
    setForceExpandHanMap, setForceExpandCompsMap, setRecentGeneral,
  } = useReducerSetters<LexiconLookupState>(LEXICON_STATE_KEYS, dispatch);

  useEffect(() => {
    dispatch({ type: 'RESET_TOC_ON_QUERY' });
  }, [result?.query]);

  const { primaryHanEntries, secondaryHanEntries } = useMemo(() => {
    if (!result) return { primaryHanEntries: [] as TangutDictEntry[], secondaryHanEntries: [] as TangutDictEntry[] };
    const exactMatches = result.entries.filter((e) => e.headword === result.query);
    return {
      primaryHanEntries: exactMatches.length > 0 ? exactMatches : result.entries,
      secondaryHanEntries:
        exactMatches.length > 0 ? result.entries.filter((e) => e.headword !== result.query) : [],
    };
  }, [result]);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q || lookupTool !== 'general') return;
    setRecentGeneral(pushRecentLookup('general', q));
  }, [debouncedQuery, lookupTool, setRecentGeneral]);

  const buddhistMatches = useMemo(() => {
    if (!buddhistStore || !debouncedQuery) return [];
    return searchBuddhistLexicon(buddhistStore, debouncedQuery, 8);
  }, [buddhistStore, debouncedQuery]);

  const verbMatches = useMemo(() => {
    if (!verbStore || !debouncedQuery) return [];
    return searchTangutVerbs(verbStore, debouncedQuery, 4);
  }, [verbStore, debouncedQuery]);

  const extEntries = useMemo(() => {
    if (!philExtStore || !result) return [] as TangutPhilologyExtEntry[];
    const candidateChars = Array.from(
      new Set(
        [
          ...primaryHanEntries.map((e) => e.headword),
          ...(result.liEntries || []).map((l) => l.headword),
        ].filter((hw) => Array.from(hw).length === 1 && philExtStore.byChar.has(hw)),
      ),
    ).slice(0, 2);
    return candidateChars.map((ch) => philExtStore.byChar.get(ch)!);
  }, [philExtStore, result, primaryHanEntries]);

  const handleTocJump = useCallback(
    (anchorId: string, opts?: { expandHanIdx?: number; expandCompoundsHanIdx?: number }) => {
      setActiveAnchorId(anchorId);
      setMobileTocOpen(false);
      let needsDelay = false;
      if (opts?.expandHanIdx !== undefined) {
        setForceExpandHanMap((prev) => ({ ...prev, [opts.expandHanIdx!]: true }));
        needsDelay = true;
      }
      if (opts?.expandCompoundsHanIdx !== undefined) {
        setForceExpandCompsMap((prev) => ({ ...prev, [opts.expandCompoundsHanIdx!]: true }));
        needsDelay = true;
      }
      const doScroll = () => {
        const el = document.getElementById(anchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      if (needsDelay) {
        window.setTimeout(doScroll, 60);
      } else {
        doScroll();
      }
    },
    [setActiveAnchorId, setForceExpandCompsMap, setForceExpandHanMap, setMobileTocOpen],
  );

  // Scroll-spy for Lexicon Outline Sidebar
  useEffect(() => {
    if (lookupTool !== 'general' || !result) return;
    if (activeSection !== 'dict' && activeSection !== 'all') return;
    const ids: string[] = [];
    extEntries.forEach((_r, extIdx) => {
      ids.push(`lex-ext-${extIdx}`);
    });
    if (verbMatches.length > 0) ids.push('lex-verb-section');
    if (buddhistMatches.length > 0) ids.push('lex-buddhist-section');
    primaryHanEntries.forEach((e, idx) => {
      const p = `lex-han-${idx}`;
      ids.push(p);
      if (e.shapeNote) ids.push(`${p}-shape`);
      if (e.phonNote) ids.push(`${p}-phon`);
      const senses = e.richDetail?.senses || [];
      if (senses.length > 0 || e.glossSummary) ids.push(`${p}-senses`);
      senses.forEach((_, sIdx) => ids.push(`${p}-sense-${sIdx}`));
      const comps = e.richDetail?.compounds || [];
      if (comps.length > 0) ids.push(`${p}-compounds`);
      comps.forEach((_, cIdx) => ids.push(`${p}-comp-${cIdx}`));
      if ((e.richDetail?.editorNotes || []).length > 0) ids.push(`${p}-notes`);
    });
    if ((result.liEntries || []).length > 0) {
      ids.push('lex-li-section');
      (result.liEntries || []).forEach((_, lIdx) => ids.push(`lex-li-${lIdx}`));
    }
    if (secondaryHanEntries.length > 0) ids.push('lex-han-secondary');
    if (result.relatedCompounds.length > 0) ids.push('lex-related-compounds');
    if (activeSection === 'all') {
      ids.push('lex-sec-grammar', 'lex-sec-corpus');
    }

    const targets = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .toSorted((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveAnchorId(visible[0].target.id);
        }
      },
      { rootMargin: '-8% 0px -72% 0px', threshold: 0 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [lookupTool, result, activeSection, primaryHanEntries, secondaryHanEntries, extEntries, buddhistMatches.length, verbMatches.length, forceExpandHanMap, forceExpandCompsMap, setActiveAnchorId]);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let prevTextReady = false;

    const poll = async () => {
      try {
        const st = await fetchTangutDictBootstrapStatusApi();
        if (cancelled) return;
        setBootstrapStatus(st);
        if (st.textDbReady && !prevTextReady && debouncedQuery) {
          void lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 })
            .then((refreshed) => {
              if (!cancelled) setResult(refreshed);
            })
            .catch(() => {});
        }
        prevTextReady = st.textDbReady;
        if (st.phase === 'downloading') {
          timer = window.setTimeout(() => void poll(), 1500);
        }
      } catch {
        // ignore
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [debouncedQuery, fuzzy, setBootstrapStatus, setResult]);

  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      setLookupTool('general');
      setQuery(initialQuery.trim());
    }
  }, [initialQuery, setLookupTool, setQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 240);
    return () => window.clearTimeout(timer);
  }, [query, setDebouncedQuery]);

  useEffect(() => {
    if (lookupTool !== 'general') return;
    if (!debouncedQuery) {
      setResult(null);
      setQuickChineseMatches([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    let effectiveQ = debouncedQuery;
    if (philExtStore) {
      const compact = debouncedQuery.replace(/\s+/g, '');
      const polyExplicit =
        compact.match(/^<([A-Za-z']+)>$/)?.[1] ||
        compact.match(/^poly:([A-Za-z']+)$/i)?.[1];
      const idHit = philExtStore.byId.get(compact.toUpperCase());
      if (polyExplicit) {
        const polyHits = philExtStore.byPolyPinyin.get(polyExplicit.toLowerCase());
        if (polyHits && polyHits.length > 0) effectiveQ = polyHits.slice(0, 8).join('');
      } else if (idHit) {
        effectiveQ = idHit;
      } else if (/^[a-z]{2,10}$/i.test(compact)) {
        const cjHits = philExtStore.byCangjie.get(compact.toLowerCase());
        if (cjHits && cjHits.length > 0) effectiveQ = cjHits[0];
      }
    }
    void lookupTangutLexiconApi({ q: effectiveQ, fuzzy, limit: 16 })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // If user typed pure Chinese in general search, also surface instant semantic jump pills!
    if (/^[\u4e00-\u9fff]+$/.test(debouncedQuery)) {
      void searchTangutByChineseApi({ q: debouncedQuery, limit: 16 }).then((sem) => {
        if (!cancelled) setQuickChineseMatches(sem.matches);
      });
    } else {
      setQuickChineseMatches([]);
    }
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, fuzzy, lookupTool, philExtStore, setLoading, setQuickChineseMatches, setResult]);

  // Load radicals list when radical mode opens
  useEffect(() => {
    if (lookupTool !== 'radical') return;
    let cancelled = false;
    void fetchTangutRadicalsApi({ position: radicalPos, limit: radicalsLimit }).then((d) => {
      if (!cancelled) setRadicals(d.radicals);
    });
    return () => {
      cancelled = true;
    };
  }, [lookupTool, radicalPos, radicalsLimit, setRadicals]);

  // Query characters matching selected components
  useEffect(() => {
    if (lookupTool !== 'radical') return;
    if (selectedComponents.length === 0) {
      setRadicalMatches([]);
      setRadicalTotal(0);
      return;
    }
    let cancelled = false;
    setRadicalLoading(true);
    const st = Number.parseInt(radicalStrokes, 10) || 0;
    void searchTangutByRadicalsApi({
      components: selectedComponents,
      position: radicalPos,
      strokes: st > 0 ? st : undefined,
      limit: 100,
    })
      .then((res) => {
        if (!cancelled) {
          setRadicalMatches(res.matches);
          setRadicalTotal(res.total);
        }
      })
      .finally(() => {
        if (!cancelled) setRadicalLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lookupTool, selectedComponents, radicalPos, radicalStrokes, setRadicalLoading, setRadicalMatches, setRadicalTotal]);

  // Query visually similar glyphs
  useEffect(() => {
    if (lookupTool !== 'similar') return;
    const ch = similarChar.trim();
    if (!ch) {
      setSimilarTargetInfo(null);
      setSimilarMatches([]);
      return;
    }
    let cancelled = false;
    setSimilarLoading(true);
    void findSimilarTangutGlyphsApi({ char: ch, limit: 30 })
      .then((res) => {
        if (!cancelled) {
          setSimilarTargetInfo(res.targetInfo);
          setSimilarMatches(res.similar);
        }
      })
      .finally(() => {
        if (!cancelled) setSimilarLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lookupTool, similarChar, setSimilarLoading, setSimilarMatches, setSimilarTargetInfo]);

  // Query Chinese -> semantically related Tangut characters
  useEffect(() => {
    if (lookupTool !== 'chinese') return;
    const q = chineseQuery.trim();
    if (!q) {
      setChineseMatches([]);
      setChineseTotal(0);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setChineseLoading(true);
      void searchTangutByChineseApi({ q, limit: 48 })
        .then((res) => {
          if (!cancelled) {
            setChineseMatches(res.matches);
            setChineseTotal(res.total);
          }
        })
        .finally(() => {
          if (!cancelled) setChineseLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lookupTool, chineseQuery, setChineseLoading, setChineseMatches, setChineseTotal]);

  // Preload lightweight Wenhai index (~113 KB) & Abinius/Tangut 6-scholar philology pack (~617 KB gz)
  useEffect(() => {
    let cancelled = false;
    loadWenhaiStore()
      .then((s) => {
        if (!cancelled) setWenhaiStore(s);
      })
      .catch(() => {});
    loadTangutPhilologyExt()
      .then((s) => {
        if (!cancelled) setPhilExtStore(s);
      })
      .catch(() => {});
    loadTangutBuddhistLexicon()
      .then((s) => {
        if (!cancelled) setBuddhistStore(s);
      })
      .catch(() => {});
    loadTangutVerbDict()
      .then((s) => {
        if (!cancelled) setVerbStore(s);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [setBuddhistStore, setPhilExtStore, setVerbStore, setWenhaiStore]);

  const jumpToTangutEntry = (tangutChar: string) => {
    setLookupTool('general');
    setActiveSection('dict');
    setQuery(tangutChar);
    setDebouncedQuery(tangutChar);
  };

  const openSimilarForChar = (tangutChar: string) => {
    setLookupTool('similar');
    setSimilarChar(tangutChar);
  };

  const openWenhaiForChar = (tangutChar: string) => {
    setWenhaiJumpQuery(tangutChar);
    setWenhaiJumpNonce((n) => n + 1);
    setLookupTool('wenhai');
  };

  const openChainsForChar = (tangutChar: string) => {
    setChainsJumpQuery(tangutChar);
    setChainsJumpNonce((n) => n + 1);
    setLookupTool('chains');
  };

  const handleVerifyDraft = async (key: string) => {
    setVerifyingKey(key);
    try {
      await updateGlossCorpusEntryApi(key, { status: 'verified' });
      const refreshed = await lookupTangutLexiconApi({ q: debouncedQuery, fuzzy, limit: 16 });
      setResult(refreshed);
    } finally {
      setVerifyingKey(null);
    }
  };

  const handleStepScan = async (delta: number) => {
    if (!activeScan || steppingPage) return;
    if (activeScan.dict === 'li') {
      const next = stepLiPage(activeScan.pageId, delta);
      if (next) setActiveScan({ ...activeScan, pageId: next, label: next });
      return;
    }
    setSteppingPage(true);
    try {
      const next = await stepHanXiaomangPageApi(activeScan.pageId, delta);
      if (next) {
        setActiveScan({
          ...activeScan,
          pageId: next,
          label: formatHanPageCode(next),
        });
      }
    } finally {
      setSteppingPage(false);
    }
  };

  const directHanPages = result?.directHanPages || [];

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-16">
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <h1 className="text-lg font-semibold tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
              {t('西夏語字詞檢索', 'Tangut Lexicon & Verbinator')}
            </h1>
            <span
              className="px-2 py-0.5 rounded-md font-mono text-[11px]"
              style={{ backgroundColor: 'rgba(52, 211, 153, 0.12)', color: 'var(--emerald)' }}
            >
              SQLite FTS5 · 0 Token
            </span>
          </div>
          <p className="text-[12px] m-0" style={{ color: 'var(--text-muted)' }}>
            {t(
              `一站整合韓小忙《西夏文詞典》（含全 8 冊 4,872 頁原書掃描頁）、李範文《簡明夏漢字典》（730 頁原書掃描頁）、西夏語佛教詞彙庫（${formatStatCount(PROJECT_STATS.counts.buddhistEntries)} 佛教術語與漢藏梵對譯）、Verbinator 動詞檢索（${formatStatCount(PROJECT_STATS.counts.verbEntries)} 動詞多維剖析）、手寫查字、《文海》查字與反切鏈、西夏韻圖，以及語法規則與全語料庫對齊例句。`,
              `Integrates Han Xiaomang’s Tangut Dictionary (4,872 scans), Li Fanwen’s Dictionary (730 scans), Tangut Buddhist Lexicon (${formatStatCount(PROJECT_STATS.counts.buddhistEntries)}), Tangut Verbinator (${formatStatCount(PROJECT_STATS.counts.verbEntries)} verbs), Handwriting Lookup, Wenhai Facsimile & Fanqie Chains, Tangut Rhyme Chart, grammar rules & corpus examples.`,
            )}
          </p>
        </div>
      </div>

      {/* Primary View Tabs (5 Philological Views) */}
      <div className="underline-tabs">
          {(
            [
              {
                id: 'general' as const,
                label: t('綜合辭書檢索', 'Dictionary Lookup'),
                icon: Search,
                active:
                  lookupTool === 'general' ||
                  lookupTool === 'draw' ||
                  lookupTool === 'radical' ||
                  lookupTool === 'similar' ||
                  lookupTool === 'chinese',
              },
              {
                id: 'buddhist' as const,
                label: t(
                  `《西夏語佛教詞彙庫》${buddhistStore ? ` (${buddhistStore.meta.totalEntries})` : ''}`,
                  `Buddhist Lexicon${buddhistStore ? ` (${buddhistStore.meta.totalEntries})` : ''}`,
                ),
                icon: Sparkles,
                active: lookupTool === 'buddhist',
              },
              {
                id: 'verbs' as const,
                label: t(
                  `西夏語動詞檢索 Verbinator${verbStore ? ` (${verbStore.meta.totalEntries})` : ''}`,
                  `Tangut Verbinator${verbStore ? ` (${verbStore.meta.totalEntries})` : ''}`,
                ),
                icon: GitBranch,
                active: lookupTool === 'verbs',
              },
              { id: 'wenhai' as const, label: t('《文海》查字', 'Wenhai Facsimile'), icon: ScrollText, active: lookupTool === 'wenhai' },
              { id: 'chains' as const, label: t('反切鏈', 'Fanqie Chains'), icon: Link2, active: lookupTool === 'chains' },
              { id: 'chart' as const, label: t('西夏韻圖', 'Rhyme Chart'), icon: Table2, active: lookupTool === 'chart' },
            ]
          ).map((tabItem) => {
            const Icon = tabItem.icon;
            return (
              <button
                key={tabItem.id}
                type="button"
                data-active={tabItem.active}
                onClick={() => setLookupTool(tabItem.id)}
                className="underline-tab"
              >
                <Icon
                  className="w-3.5 h-3.5"
                  style={{ color: tabItem.active ? 'var(--accent)' : 'currentColor', opacity: tabItem.active ? 1 : 0.72 }}
                />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>

      <div
        className="rounded-2xl p-4 space-y-3"
        style={{
          backgroundColor: 'var(--bg-card)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        {/* Lookup Input Assistants (Auxiliary character discovery modes + Inline IME) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span className="text-[11px] mr-0.5" style={{ color: 'var(--text-muted)' }}>
              {t('查字輔助：', 'Assist:')}
            </span>
            {(
              [
                { id: 'general' as const, label: t('字音詞義', 'Standard'), icon: Search },
                { id: 'draw' as const, label: t('手寫查字', 'Handwriting'), icon: PenTool },
                { id: 'radical' as const, label: t('部首部件', 'Radicals'), icon: Grid2x2 },
                { id: 'similar' as const, label: t('形近字', 'Similar'), icon: Shapes },
                { id: 'chinese' as const, label: t('漢字反查', 'By Chinese'), icon: Languages },
              ]
            ).map((toolItem) => {
              const Icon = toolItem.icon;
              const isActive = lookupTool === toolItem.id;
              return (
                <button
                  key={toolItem.id}
                  type="button"
                  data-active={isActive}
                  onClick={() => setLookupTool(toolItem.id)}
                  className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer border"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: isActive ? 'var(--border-accent)' : 'var(--border-hairline)',
                    color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{toolItem.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowInlineIme((v) => !v)}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer border"
            style={
              showInlineIme
                ? {
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                    borderColor: 'var(--border-accent)',
                  }
                : {
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                    borderColor: 'var(--border-hairline)',
                  }
            }
            title={t(
              '展開內嵌西夏文在線輸入法（四角號碼／夏漢序號／擬音／漢字義）',
              'Toggle inline Unicode Tangut IME (Four-Corner / Li ID / GHC / Meaning)',
            )}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>{showInlineIme ? t('收合在線輸入法', 'Hide Tangut IME') : t('在線西夏輸入法', 'Tangut IME')}</span>
          </button>
        </div>

        {/* Optional Collapsible Inline Tangut IME Bar */}
        {showInlineIme && (
          <InlineTangutImeBar
            compact
            onCommitChar={(ch) => {
              if (lookupTool === 'similar') {
                setSimilarChar(ch);
              } else if (lookupTool === 'wenhai') {
                openWenhaiForChar(ch);
              } else if (lookupTool === 'chains') {
                openChainsForChar(ch);
              } else {
                setLookupTool('general');
                setQuery((prev) => prev + ch);
              }
            }}
          />
        )}

        {/* Optional Automatic Dictionary Data Pack Download Progress / Retry Banner */}
        {bootstrapStatus &&
          (bootstrapStatus.phase === 'downloading' ||
            !bootstrapStatus.textDbReady ||
            bootstrapStatus.phase === 'error') && (
            <div
              className="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-[12px]"
              style={{
                backgroundColor:
                  bootstrapStatus.phase === 'error'
                    ? 'rgba(239, 68, 68, 0.08)'
                    : 'rgba(231, 201, 138, 0.08)',
                border:
                  bootstrapStatus.phase === 'error'
                    ? '1px solid rgba(248, 113, 113, 0.3)'
                    : '1px solid rgba(231, 201, 138, 0.25)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                {bootstrapStatus.phase === 'downloading' ? (
                  <Loader2 className="w-4 h-4 shrink-0 animate-spin" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Download className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                )}
                <div className="min-w-0">
                  {bootstrapStatus.phase === 'downloading' ? (
                    <span>
                      正在從 GitHub Release 自動下載辭書數據：{bootstrapStatus.currentLabel || '辭書資料庫'}
                      {bootstrapStatus.totalBytes > 0
                        ? `（${(bootstrapStatus.downloadedBytes / (1024 * 1024)).toFixed(1)} / ${(bootstrapStatus.totalBytes / (1024 * 1024)).toFixed(1)} MB · ${bootstrapStatus.percent}%）`
                        : '…'}
                    </span>
                  ) : bootstrapStatus.phase === 'error' ? (
                    <span style={{ color: 'var(--status-danger-fg)' }}>
                      自動下載辭書數據中斷（{bootstrapStatus.error || '網路連線逾時'}），可點擊右側重試或在終端機執行{' '}
                      <code className="font-mono text-[11px]">npm run download-dicts</code>。
                    </span>
                  ) : (
                    <span>
                      本機尚未安裝完整辭書資料庫，點擊右側即可從 GitHub Release 自動下載韓小忙與李範文辭書數據與原書圖頁。
                    </span>
                  )}
                </div>
              </div>
              {bootstrapStatus.phase !== 'downloading' && (
                <button
                  type="button"
                  onClick={() => {
                    void triggerTangutDictBootstrapApi().then(setBootstrapStatus);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'rgba(231, 201, 138, 0.18)',
                    color: 'var(--accent)',
                    border: '1px solid rgba(231, 201, 138, 0.35)',
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>一鍵下載完整辭書數據</span>
                </button>
              )}
            </div>
          )}

        {/* Tool 1: General Search Input */}
        {lookupTool === 'general' && (
          <>
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className="flex-1 min-w-[240px] flex items-center gap-2.5 rounded-xl px-3.5 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="輸入西夏字／複詞（如 𗫂、𗏁𗴮）、模糊擬音（如 do、ngwu）、漢字釋義（如 泣、智慧）、四角號碼或 K/L/S 編號…"
                  className="w-full bg-transparent text-[14px] outline-none script-safe"
                  style={{ color: 'var(--text-primary)' }}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="ghost-btn p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setFuzzy((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-[12px] font-medium cursor-pointer transition"
                style={
                  fuzzy
                    ? {
                        backgroundColor: 'rgba(231, 201, 138, 0.14)',
                        color: 'var(--accent)',
                        border: '1px solid rgba(231, 201, 138, 0.28)',
                      }
                    : {
                        backgroundColor: 'rgba(255, 255, 255, 0.03)',
                        color: 'var(--text-muted)',
                        border: '1px solid var(--border-hairline)',
                      }
                }
                title="開啟模糊查詢：自動忽略聲調與 IPA 附加符號（如 ngwu → ŋwu̱²），並對多字詞自動拆字檢索"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: fuzzy ? 'var(--accent)' : '#71717a' }}
                />
                <span>模糊查詢：{fuzzy ? '開' : '關'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <span style={{ color: 'var(--text-muted)' }}>快速檢索範例：</span>
              {QUICK_EXAMPLES.map((ex) => (
                <button
                  key={ex.q}
                  type="button"
                  onClick={() => setQuery(ex.q)}
                  className="px-2.5 py-1 rounded-lg cursor-pointer transition hover:opacity-90 script-safe"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {recentGeneral.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                  <Clock className="w-3 h-3" />
                  <span>{t('最近查詢：', 'Recent:')}</span>
                </span>
                {recentGeneral.map((rq) => (
                  <button
                    key={rq}
                    type="button"
                    onClick={() => setQuery(rq)}
                    className="px-2 py-0.5 rounded-md cursor-pointer transition hover:opacity-90 script-safe"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-hairline)',
                    }}
                  >
                    {rq}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRecentGeneral(clearRecentLookups('general'))}
                  className="text-[10.5px] cursor-pointer hover:underline ml-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t('清除', 'Clear')}
                </button>
              </div>
            )}

            <TangutVoiceControls />

            {/* Instant Chinese -> Tangut Semantic Jump Strip when user types Chinese in General Search */}
            {quickChineseMatches.length > 0 && (
              <div
                className="rounded-xl p-2.5 space-y-1.5"
                style={{
                  backgroundColor: 'rgba(56, 189, 248, 0.05)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span style={{ color: '#7dd3fc' }}>
                    與漢字「{debouncedQuery}」意思相近的西夏字（點擊直接跳轉完整詞條）：
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setChineseQuery(debouncedQuery);
                      setLookupTool('chinese');
                    }}
                    className="underline cursor-pointer"
                    style={{ color: '#7dd3fc' }}
                  >
                    查看全部 →
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {quickChineseMatches.slice(0, 12).map((m) => (
                    <button
                      key={`qzh-${m.headword}`}
                      type="button"
                      onClick={() => jumpToTangutEntry(m.headword)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] cursor-pointer transition hover:opacity-90 script-safe"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        color: 'var(--text-primary)',
                      }}
                      title={`${m.headword} ${m.gongReading} — ${m.matchedGloss}`}
                    >
                      <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '18px' }}>
                        {m.headword}
                      </span>
                      <span className="font-mono text-[10.5px]" style={{ color: 'var(--accent)' }}>
                        {m.gongReading}
                      </span>
                      <span className="text-[10.5px] max-w-[80px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {m.matchedGloss}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* Tool 2: Radical / Component Lookup */}
        {lookupTool === 'radical' && (
          <LexiconRadicalPanel
            radicalPos={radicalPos}
            setRadicalPos={setRadicalPos}
            radicalStrokes={radicalStrokes}
            setRadicalStrokes={setRadicalStrokes}
            selectedComponents={selectedComponents}
            setSelectedComponents={setSelectedComponents}
            radicals={radicals}
            radicalsLimit={radicalsLimit}
            setRadicalsLimit={setRadicalsLimit}
            radicalLoading={radicalLoading}
            radicalTotal={radicalTotal}
            radicalMatches={radicalMatches}
            onJumpToTangutEntry={jumpToTangutEntry}
          />
        )}

        {/* Tool 3: Visually Similar / Confusable Glyph Lookup */}
        {lookupTool === 'similar' && (
          <LexiconSimilarGlyphsPanel
            similarChar={similarChar}
            setSimilarChar={setSimilarChar}
            similarTargetInfo={similarTargetInfo}
            similarLoading={similarLoading}
            similarMatches={similarMatches}
            onJumpToTangutEntry={jumpToTangutEntry}
          />
        )}

        {/* Tool 4: Chinese Semantic -> Tangut Jump */}
        {lookupTool === 'chinese' && (
          <LexiconChineseLookupPanel
            chineseQuery={chineseQuery}
            setChineseQuery={setChineseQuery}
            chineseLoading={chineseLoading}
            chineseTotal={chineseTotal}
            chineseMatches={chineseMatches}
            onJumpToTangutEntry={jumpToTangutEntry}
          />
        )}

        {/* Tool 5b: 《西夏語佛教詞彙庫》 Tangut Buddhist Lexicon */}
        {lookupTool === 'buddhist' && (
          <TangutBuddhistLexiconPanel
            store={buddhistStore}
            initialQuery={buddhistJumpQuery}
            onJumpToLexicon={jumpToTangutEntry}
            onSendToGloss={onSendToGloss}
            onJumpToParagraph={onJumpToParagraph}
            onStoreUpdated={(nextStore) => setBuddhistStore(nextStore)}
          />
        )}

        {/* Tool 5c: 《西夏語動詞詞典》 Multi-Dimensional Tangut Verb Dictionary */}
        {lookupTool === 'verbs' && (
          <TangutVerbDictPanel
            store={verbStore}
            initialQuery={verbJumpQuery}
            onJumpToLexicon={jumpToTangutEntry}
            onSendToGloss={onSendToGloss}
            onJumpToParagraph={onJumpToParagraph}
            onStoreUpdated={(nextStore) => setVerbStore(nextStore)}
          />
        )}

        {/* Tool 5: Wenhai (《文海》) Facsimile Lookup & 97-Rhyme Browser */}
        {lookupTool === 'wenhai' && (
          <TangutWenhaiPanel
            externalQuery={wenhaiJumpQuery}
            externalQueryNonce={wenhaiJumpNonce}
            onJumpToLexicon={jumpToTangutEntry}
          />
        )}

        {/* Tool 6: Tangut Handwriting Lookup (Web Worker + RRF + Tracing + Partial Mode) */}
        {lookupTool === 'draw' && (
          <TangutHandwritingPanel
            onSelectChar={jumpToTangutEntry}
            onSendToGloss={onSendToGloss}
          />
        )}

        {/* Tool 7: Digital Wenhai Fanqie Chains */}
        {lookupTool === 'chains' && (
          <TangutFanqieChainsPanel
            externalQuery={chainsJumpQuery}
            externalQueryNonce={chainsJumpNonce}
            onSelectChar={jumpToTangutEntry}
          />
        )}

        {/* Tool 8: Tangut Rhyme Chart (Rhyme × 9 Initial Classes + Upper × Lower Fanqie Grid) */}
        {lookupTool === 'chart' && (
          <TangutRhymeChartPanel onSelectChar={jumpToTangutEntry} />
        )}
      </div>

      {/* Sticky Section Switcher Bar (shown in general dictionary lookup mode) */}
      {lookupTool === 'general' && (
      <div
        className="sticky top-2 z-20 rounded-xl p-1.5 flex flex-wrap items-center justify-between gap-1.5 backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(18, 18, 22, 0.86)',
          border: '1px solid var(--border-hairline)',
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.28)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1 flex-1 min-w-0">
          {(
            [
              {
                id: 'dict' as const,
                label: '辭書讀音與釋義（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》）',
                shortLabel: '辭書讀音與釋義（韓小忙＋李範文）',
                icon: BookOpen,
                accent: 'var(--accent)',
                count: result ? result.entries.length + (result.liEntries?.length || 0) : null,
              },
              {
                id: 'grammar' as const,
                label: '語法功能與語言學現象',
                shortLabel: '語法功能與語言學現象',
                icon: Scale,
                accent: '#f59e0b',
                count: result ? result.grammarRules.length : null,
              },
              {
                id: 'corpus' as const,
                label: '全語料庫對齊例句',
                shortLabel: '全語料庫對齊例句',
                icon: Languages,
                accent: 'var(--emerald)',
                count: result ? result.corpusTrustedTotal + result.corpusDraftTotal : null,
              },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                title={tab.label}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition"
                style={
                  active
                    ? {
                        backgroundColor: 'rgba(255, 255, 255, 0.11)',
                        color: 'var(--text-primary)',
                      }
                    : {
                        backgroundColor: 'transparent',
                        color: 'var(--text-muted)',
                      }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: active ? tab.accent : 'currentColor' }} />
                <span className="hidden lg:inline">{tab.label}</span>
                <span className="lg:hidden">{tab.shortLabel}</span>
                {tab.count !== null && (
                  <span
                    className="px-1.5 py-0.5 rounded-md font-mono text-[10px]"
                    style={{
                      backgroundColor: active ? 'rgba(255, 255, 255, 0.10)' : 'rgba(255, 255, 255, 0.04)',
                      color: active ? tab.accent : 'var(--text-muted)',
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setActiveSection('all')}
          className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition shrink-0"
          style={
            activeSection === 'all'
              ? {
                  backgroundColor: 'rgba(255, 255, 255, 0.11)',
                  color: 'var(--text-primary)',
                }
              : {
                  backgroundColor: 'transparent',
                  color: 'var(--text-muted)',
                }
          }
          title="同時展開全部三個欄目"
        >
          全部展開
        </button>
      </div>
      )}

      {lookupTool === 'general' && loading && (
        <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>檢索詞典、語法知識庫與 16,900+ 條全語料庫…</span>
        </div>
      )}

      {lookupTool === 'general' && !loading && !result && (
        <div
          className="rounded-2xl p-10 text-center space-y-2 text-xs"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.018)',
            border: '1px dashed var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            輸入任意西夏字、詞語、模糊讀音或漢語關鍵字開始查詢
          </div>
          <p className="m-0">
            系統依序呈現：① 韓小忙《西夏文詞典》＋李範文《簡明夏漢字典》釋義與原書掃描頁 ② 語法功能與語言學現象 ③ 全語料庫對齊例句。
          </p>
        </div>
      )}

      {lookupTool === 'general' && !loading && result && (() => {
        const showDictOutline =
          (activeSection === 'dict' || activeSection === 'all') &&
          (primaryHanEntries.length > 0 || (result.liEntries || []).length > 0 || extEntries.length > 0);
        const corpusTotalCount = result.corpusTrustedTotal + result.corpusDraftTotal;
        return (
        <div className={showDictOutline ? 'flex flex-col lg:flex-row items-start gap-5' : 'space-y-6'}>
          {/* Mobile Collapsible Outline Bar */}
          {showDictOutline && (
            <div className="w-full lg:hidden space-y-2">
              <button
                type="button"
                onClick={() => setMobileTocOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-[12px] font-medium cursor-pointer transition"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.032)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--accent)',
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ListTree className="w-3.5 h-3.5" />
                  <span>{t('條目快速導航（音韻快速導覽 · 韓小忙 · 李範文）', 'Entry Outline (Phonology Quick Guide · Han · Li)')}</span>
                </span>
                {mobileTocOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              {mobileTocOpen && (
                <LexiconOutlineSidebar
                  primaryHanEntries={primaryHanEntries}
                  liEntries={result.liEntries || []}
                  secondaryHanEntries={secondaryHanEntries}
                  relatedCompoundsCount={result.relatedCompounds.length}
                  extEntries={extEntries}
                  verbCount={verbMatches.length}
                  buddhistCount={buddhistMatches.length}
                  activeSection={activeSection}
                  grammarRulesCount={result.grammarRules.length}
                  corpusTotalCount={corpusTotalCount}
                  activeAnchorId={activeAnchorId}
                  onJump={handleTocJump}
                  isMobile
                />
              )}
            </div>
          )}

          {/* Desktop Sticky Sidebar (or compact reopen button when collapsed) */}
          {showDictOutline && (
            tocOpen ? (
              <aside className="hidden lg:block w-[238px] shrink-0">
                <LexiconOutlineSidebar
                  primaryHanEntries={primaryHanEntries}
                  liEntries={result.liEntries || []}
                  secondaryHanEntries={secondaryHanEntries}
                  relatedCompoundsCount={result.relatedCompounds.length}
                  extEntries={extEntries}
                  verbCount={verbMatches.length}
                  buddhistCount={buddhistMatches.length}
                  activeSection={activeSection}
                  grammarRulesCount={result.grammarRules.length}
                  corpusTotalCount={corpusTotalCount}
                  activeAnchorId={activeAnchorId}
                  onJump={handleTocJump}
                  onCollapse={() => setTocOpen(false)}
                />
              </aside>
            ) : (
              <div className="hidden lg:block shrink-0 sticky top-4">
                <button
                  type="button"
                  onClick={() => setTocOpen(true)}
                  className="inline-flex flex-col items-center gap-1.5 px-2 py-2.5 rounded-xl text-[11px] font-medium cursor-pointer transition hover:opacity-90"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.032)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--accent)',
                  }}
                  title={t('展開條目側邊導航欄', 'Expand entry outline sidebar')}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                  <span style={{ writingMode: 'vertical-rl' }}>{t('導航', 'TOC')}</span>
                </button>
              </div>
            )
          )}

          <div className={showDictOutline ? 'flex-1 min-w-0 w-full space-y-6' : 'space-y-6'}>
          {/* ================================================================= */}
          {/* SECTION 1 (TOP): DICTIONARY DEFINITIONS + HAN & LI ORIGINAL SCANS */}
          {/* ================================================================= */}
          {(activeSection === 'dict' || activeSection === 'all') && (
          <section className="space-y-3">
            {/* Phonology Quick Guide (音韻快速導覽) — First slot matching Entry Outline */}
            {philExtStore && extEntries.length > 0 && (
              <div className="space-y-2.5">
                {extEntries.map((extEntry, extIdx) => (
                  <TangutPhilologyExtCard
                    key={extEntry.ch}
                    entry={extEntry}
                    store={philExtStore}
                    anchorPrefix={`lex-ext-${extIdx}`}
                    onSelectChar={(nextCh) => setQuery(nextCh)}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  辭書讀音與釋義（韓小忙《西夏文詞典》＋ 李範文《簡明夏漢字典》）
                </h2>
              </div>
              {(directHanPages.length > 0 || result.directLiPages.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {directHanPages.slice(0, 1).map((p) => (
                    <button
                      key={`direct-han-${p.pageId}`}
                      type="button"
                      onClick={() =>
                        setActiveScan({
                          dict: 'han',
                          pageId: p.pageId,
                          label: p.label,
                          siblingPages: directHanPages.map((h) => ({
                            pageId: h.pageId,
                            label: h.label,
                          })),
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
                      style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                    >
                      <FileImage className="w-3 h-3" />
                      <span>
                        韓小忙原書頁 {p.label}
                        {directHanPages.length > 1 ? `（共 ${directHanPages.length} 頁）` : ''}
                      </span>
                    </button>
                  ))}
                  {result.directLiPages.map((p) => (
                    <button
                      key={`direct-li-${p.pageId}`}
                      type="button"
                      onClick={() =>
                        setActiveScan({
                          dict: 'li',
                          pageId: p.pageId,
                          label: p.pageId,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono cursor-pointer transition hover:opacity-90"
                      style={{ backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }}
                    >
                      <FileImage className="w-3 h-3" />
                      <span>李範文原書頁 {p.pageId}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 《西夏語動詞詞典》 Multi-Dimensional Verb Profile Card */}
            {verbMatches.length > 0 && (
              <div
                id="lex-verb-section"
                className="rounded-xl p-3.5 space-y-2.5 scroll-mt-6"
                style={{
                  backgroundColor: 'rgba(52, 211, 153, 0.04)',
                  border: '1px solid rgba(52, 211, 153, 0.24)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#6ee7b7' }}>
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>
                      {t(
                        `西夏語動詞檢索 Verbinator 多維剖析（意願性・及物性・詞幹交替・支配格框）`,
                        `Tangut Verbinator Profile (${verbMatches.length})`,
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setVerbJumpQuery(debouncedQuery);
                      setLookupTool('verbs');
                    }}
                    className="ghost-btn text-[11px] px-2 py-0.5 cursor-pointer"
                    style={{ color: '#6ee7b7' }}
                  >
                    {t('在「西夏語動詞檢索 Verbinator」中展開完整篩選 →', 'Open in Tangut Verbinator →')}
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {verbMatches.map((vEntry) => (
                    <TangutVerbEntryCard
                      key={`gen-verb-${vEntry.a}`}
                      entry={vEntry}
                      store={verbStore}
                      compact
                      onSelectVerb={(ch) => setQuery(ch)}
                      onJumpToLexicon={jumpToTangutEntry}
                      onSendToGloss={onSendToGloss}
                      onJumpToParagraph={onJumpToParagraph}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* 《西夏語佛教詞彙庫》 Live Compound Matches (bridges secular Han Xiaomang gap) */}
            {buddhistMatches.length > 0 && (
              <div
                id="lex-buddhist-section"
                className="rounded-xl p-3.5 space-y-2.5 scroll-mt-6"
                style={{
                  backgroundColor: 'rgba(245, 158, 11, 0.04)',
                  border: '1px solid rgba(245, 158, 11, 0.24)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold" style={{ color: '#fbbf24' }}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {t(
                        `《西夏語佛教詞彙庫》匹配（${buddhistMatches.length} 條佛教複合詞／漢藏雙譯）`,
                        `Tangut Buddhist Lexicon Matches (${buddhistMatches.length})`,
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBuddhistJumpQuery(debouncedQuery);
                      setLookupTool('buddhist');
                    }}
                    className="ghost-btn text-[11px] px-2 py-0.5 cursor-pointer"
                    style={{ color: '#fbbf24' }}
                  >
                    {t('在《西夏語佛教詞彙庫》中檢索更多 →', 'Explore in Buddhist Lexicon →')}
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {buddhistMatches.map((bEntry) => (
                    <TangutBuddhistEntryCard
                      key={`gen-bud-${bEntry.t}`}
                      entry={bEntry}
                      store={buddhistStore}
                      compact
                      onSelectPair={(pairTangut) => setQuery(pairTangut)}
                      onJumpToLexicon={jumpToTangutEntry}
                      onSendToGloss={onSendToGloss}
                      onJumpToParagraph={onJumpToParagraph}
                    />
                  ))}
                </div>
              </div>
            )}

            {result.entries.length === 0 && (result.liEntries || []).length === 0 ? (
              buddhistMatches.length === 0 ? (
                <div
                  className="rounded-xl px-4 py-4 text-xs"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  詞典中未找到「{result.query}」的直接詞條。
                </div>
              ) : null
            ) : (
                  <div className="space-y-4">
                    {/* 1. Primary Han Xiaomang Entry */}
                    {primaryHanEntries.length > 0 && (
                      <div className="space-y-3">
                        {primaryHanEntries.map((e, idx) => (
                          <HanDictEntryCard
                            key={e.id}
                            entry={e}
                            isPrimary={idx === 0 || e.headword === result.query}
                            anchorPrefix={`lex-han-${idx}`}
                            forceExpandDetail={Boolean(forceExpandHanMap[idx])}
                            forceShowAllCompounds={Boolean(forceExpandCompsMap[idx])}
                            verifyingKey={verifyingKey}
                            onVerify={(key) => void handleVerifyDraft(key)}
                            onSelectQuery={(nextQ) => setQuery(nextQ)}
                            onFindSimilar={openSimilarForChar}
                            onOpenWenhai={openWenhaiForChar}
                            wenhaiEntry={e.entryType === 'head' ? wenhaiStore?.byChar.get(e.headword) || null : null}
                            onSendToGloss={onSendToGloss}
                            onOpenScan={(scan) => setActiveScan(scan)}
                          />
                        ))}
                      </div>
                    )}

                    {/* 2. Li Fanwen 《簡明夏漢字典》 Entry & Aligned Examples */}
                    {(result.liEntries || []).length > 0 && (
                      <div id="lex-li-section" className="space-y-2.5 pt-1 scroll-mt-6">
                        <div className="flex items-center justify-between gap-2 text-[12.5px] font-semibold" style={{ color: '#7dd3fc' }}>
                          <span>李範文《簡明夏漢字典》詞條與對齊例句（{result.liEntries!.length} 條）</span>
                        </div>
                        {result.liEntries!.map((li, lIdx) => (
                          <LiFanwenOcrCard
                            key={`li-card-${li.id}`}
                            anchorId={`lex-li-${lIdx}`}
                            entry={li}
                            verifyingKey={verifyingKey}
                            onVerify={(key) => void handleVerifyDraft(key)}
                            onSendToGloss={onSendToGloss}
                            onOpenScan={(scan) => setActiveScan(scan)}
                            onOpenWenhai={openWenhaiForChar}
                            wenhaiEntry={wenhaiStore?.byChar.get(li.headword) || null}
                          />
                        ))}
                      </div>
                    )}

                    {/* 3. Secondary / Incidental Mentions in Other Han Xiaomang Entries (moved below Li Fanwen) */}
                    {secondaryHanEntries.length > 0 && (
                      <div
                        id="lex-han-secondary"
                        className="space-y-2.5 pt-2 border-t scroll-mt-6"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          其他字頭〔形〕／〔音〕／釋義提及「{result.query}」的相關詞條（{secondaryHanEntries.length} 條）：
                        </div>
                        <div className="space-y-2.5">
                          {secondaryHanEntries.map((e) => (
                            <HanDictEntryCard
                              key={e.id}
                              entry={e}
                              isPrimary={false}
                              verifyingKey={verifyingKey}
                              onVerify={(key) => void handleVerifyDraft(key)}
                              onSelectQuery={(nextQ) => setQuery(nextQ)}
                              onFindSimilar={openSimilarForChar}
                              onOpenWenhai={openWenhaiForChar}
                              wenhaiEntry={e.entryType === 'head' ? wenhaiStore?.byChar.get(e.headword) || null : null}
                              onSendToGloss={onSendToGloss}
                              onOpenScan={(scan) => setActiveScan(scan)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
            )}

            {/* Related Compounds Family */}
            {result.relatedCompounds.length > 0 && (() => {
              const hasGlossHeadings = result.relatedCompounds.some(
                (c) => c.headword.endsWith('𗫂') && /者[：:]/.test(c.glossSummary || '')
              );
              return (
                <div id="lex-related-compounds" className="space-y-2 scroll-mt-6">
                  <div className="text-[11.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    {hasGlossHeadings
                      ? t(
                          '《合編》／《文海》「X𗫂」訓釋標題與關聯詞條（點擊可切換查詢）：',
                          'Hebian / Wenhai Gloss Headings ("X + 𗫂") & Related Entries (click to inspect):'
                        )
                      : t('關聯構詞與複詞詞條（點擊可切換查詢）：', 'Related compounds & entries (click to inspect):')}
                  </div>
                  {hasGlossHeadings && (
                    <div
                      className="text-[11.5px] leading-relaxed rounded-lg px-2.5 py-2"
                      style={{
                        backgroundColor: 'rgba(212, 168, 83, 0.06)',
                        border: '1px solid rgba(212, 168, 83, 0.22)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {t(
                        '註：下列「X＋𗫂」詞條源自韓小忙《西夏文詞典》轉錄《合編》／《文海》的西夏文訓釋標題（仿漢文「X 者，Y 之謂也」釋義句式，𗫂 為主題標記 TOP），並非一般構詞意義上的複合詞；括號內為對應中文釋義。',
                        'Note: "X + 𗫂" entries below are Tangut gloss-definition headings ("X-TOP [means] ...") excerpted from the Hebian / Wenhai in Han Xiaomang’s dictionary (where 𗫂 is the topic marker =TOP), not lexical compounds; Chinese meanings are shown in parentheses.'
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {result.relatedCompounds.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.glossSummary || c.headword}
                        onClick={() => setQuery(c.headword)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] cursor-pointer transition hover:opacity-85 script-safe"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span style={{ fontFamily: "'TangutN4694', 'BabelStone Tangut', serif", fontSize: '15px' }}>
                          {c.headword}
                        </span>
                        {c.glossSummary && (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {fmtChipGloss(c.glossSummary)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </section>
          )}

          {/* ================================================================= */}
          {/* SECTION 2 (MIDDLE): GRAMMAR & LINGUISTIC PHENOMENA DETECTION      */}
          {/* ================================================================= */}
          {(activeSection === 'grammar' || activeSection === 'all') && (
          <section id="lex-sec-grammar" className="space-y-2.5 scroll-mt-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4" style={{ color: '#f59e0b' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  語法功能與語言學現象（{result.grammarRules.length} 條相關規則）
                </h2>
              </div>
              {result.corpusGlossDistribution.length > 0 && (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  語料庫常見標註功能：
                </span>
              )}
            </div>

            {result.corpusGlossDistribution.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {result.corpusGlossDistribution.map((g) => (
                  <span
                    key={g.glc}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11.5px] font-mono script-safe"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.12)',
                      color: '#fcd34d',
                    }}
                  >
                    <span>{g.glc}</span>
                    <span className="opacity-65 text-[10px]">×{g.count}</span>
                  </span>
                ))}
              </div>
            )}

            {result.grammarRules.length === 0 ? (
              <div
                className="rounded-xl px-4 py-3 text-[12px]"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                內建西夏語語法知識庫中未偵測到該詞條作為專用虛詞／形態標記之規則（多屬實詞，請參考上方詞典釋義與下方語料例句）。
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {result.grammarRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="rounded-xl p-3.5 space-y-2"
                    style={{
                      backgroundColor: 'rgba(245, 158, 11, 0.05)',
                      border: '1px solid rgba(245, 158, 11, 0.2)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-semibold script-safe" style={{ color: 'var(--text-primary)' }}>
                        {rule.title}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}
                        >
                          {GRAMMAR_CATEGORY_LABELS[rule.category] || rule.category}
                        </span>
                        {rule.glossTag && (
                          <span
                            className="px-1.5 py-0.5 rounded font-mono text-[10.5px]"
                            style={{ backgroundColor: 'rgba(231, 201, 138, 0.16)', color: 'var(--accent)' }}
                          >
                            {rule.glossTag}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-[12px] leading-relaxed m-0 script-safe" style={{ color: 'var(--text-secondary)' }}>
                      {rule.rule}
                    </p>
                    {rule.source && (
                      <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        來源：{rule.source}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
          )}

          {/* ================================================================= */}
          {/* SECTION 3 (BOTTOM): WHOLE-CORPUS ALIGNED LEIPZIG EXAMPLES         */}
          {/* ================================================================= */}
          {(activeSection === 'corpus' || activeSection === 'all') && (
          <section id="lex-sec-corpus" className="space-y-3 scroll-mt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4" style={{ color: 'var(--emerald)' }} />
                <h2 className="text-[14px] font-semibold m-0" style={{ color: 'var(--text-primary)' }}>
                  全語料庫對齊例句（人工審定／專著 {result.corpusTrustedTotal} 條 · 詞典預標註草稿 {result.corpusDraftTotal} 條）
                </h2>
              </div>
            </div>

            {result.corpusTrustedExamples.length === 0 && result.corpusDraftExamples.length === 0 && (
              <div
                className="rounded-xl px-4 py-4 text-xs"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.02)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                全語料庫中暫未檢索到包含「{result.query}」的對齊例句。
              </div>
            )}

            {result.corpusTrustedExamples.length > 0 && (
              <div className="space-y-3">
                <div className="text-[11.5px] font-medium" style={{ color: '#6ee7b7' }}>
                  已審定與學界專著語料（顯示 {result.corpusTrustedExamples.length} / {result.corpusTrustedTotal}）
                </div>
                {result.corpusTrustedExamples.map((entry) => (
                  <div
                    key={entry.key}
                    className="rounded-xl p-4 space-y-2"
                    style={{
                      backgroundColor: 'rgba(52, 211, 153, 0.03)',
                      border: '1px solid rgba(52, 211, 153, 0.16)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <TangutCorpusTierBadge
                          tier={classifyTangutCorpusTier({
                            sourceDoc: entry.sourceDoc,
                            citation: entry.reviewerNote,
                            hasParallels: (entry.parallels?.length || 0) > 0,
                          })}
                          compact
                        />
                        <span className="font-medium" style={{ color: 'var(--accent)' }}>
                          {entry.sourceDoc}
                        </span>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded font-medium"
                        style={
                          entry.status === 'verified'
                            ? { backgroundColor: 'rgba(52, 211, 153, 0.16)', color: '#6ee7b7' }
                            : { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#7dd3fc' }
                        }
                      >
                        {entry.status === 'verified' ? '已審定 Verified' : '文獻摘錄 Imported'}
                      </span>
                    </div>
                    <MarkdownRenderer content={entry.markdown} />
                  </div>
                ))}
              </div>
            )}

            {result.corpusDraftExamples.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-medium" style={{ color: '#fcd34d' }}>
                    詞典 AI 預標註草稿例句（顯示 {result.corpusDraftExamples.length} / {result.corpusDraftTotal}，未審定前已隔離）
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDraftExamples((v) => !v)}
                    className="ghost-btn px-2 py-0.5 text-[11px] cursor-pointer"
                  >
                    {showDraftExamples ? '收合草稿例句' : '展開草稿例句'}
                  </button>
                </div>

                {showDraftExamples &&
                  result.corpusDraftExamples.map((entry) => (
                    <div
                      key={entry.key}
                      className="rounded-xl p-4 space-y-2"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.022)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <TangutCorpusTierBadge
                            tier={classifyTangutCorpusTier({
                              sourceDoc: entry.sourceDoc,
                              citation: entry.reviewerNote,
                              hasParallels: (entry.parallels?.length || 0) > 0,
                            })}
                            compact
                          />
                          <span
                            className="px-1.5 py-0.5 rounded text-[10.5px]"
                            style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#fcd34d' }}
                          >
                            未校對 Draft
                          </span>
                          <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                            {entry.reviewerNote || entry.sourceDoc}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={verifyingKey === entry.key}
                            onClick={() => void handleVerifyDraft(entry.key)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: '#6ee7b7' }}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>標記已審定</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToGloss(entry.sentences[0]?.ex || entry.textSnippet)}
                            className="ghost-btn inline-flex items-center gap-1 px-2 py-1 text-[11px] cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>重標</span>
                          </button>
                        </div>
                      </div>
                      <MarkdownRenderer content={entry.markdown} />
                    </div>
                  ))}
              </div>
            )}
          </section>
          )}
          </div>
        </div>
        );
      })()}

      <LexiconScanLightbox
        activeScan={activeScan}
        steppingPage={steppingPage}
        hanPagesAvailable={Boolean(result?.hanPagesAvailable)}
        liPagesAvailable={Boolean(result?.liPagesAvailable)}
        onClose={() => setActiveScan(null)}
        onSelectScan={(scan) => setActiveScan(scan)}
        onStepScan={handleStepScan}
      />
    </div>
  );
}
