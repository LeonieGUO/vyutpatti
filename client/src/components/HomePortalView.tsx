import { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowUpRight,
  BookOpen,
  BookOpenText,
  Clock,
  GitBranch,
  Keyboard,
  Languages,
  Library,
  ScrollText,
  Search,
  Sparkles,
  Type,
} from 'lucide-react';
import { fetchHomeSummary, fetchLibraryComposition, fetchStudyTimeSummary, resetStudyTimeApi } from '../api';
import { useI18n } from '../i18n';
import { PROJECT_STATS } from '../generated/projectStats';
import { useWorkspaceUiStore } from '../stores/useWorkspaceUiStore';
import { useConfirm } from './ConfirmDialog';
import type {
  DocumentSummary,
  LibraryCompositionSummary,
  LibraryMeterSegment,
  StudyBucketKey,
  StudyTimeSummary,
  UsageDashboardSummary,
} from '../types';
import { getLocalYmd } from '../utils/useStudyTimeTracker';
import { LibraryContextMeter } from './LibraryContextMeter';
import { StudyTimeStackedCard } from './StudyTimeStackedCard';

interface HomePortalViewProps {
  documentCount: number;
  notesCount: number;
  hmstRuleCount: number;
  recentDocuments?: DocumentSummary[];
  onOpenDocument?: (docId: string) => void;
  onOpenGlobalSearch?: () => void;
  onEnterReader: () => void;
  onEnterTangutCorpus: () => void;
  onEnterManuscriptCollation: () => void;
  onEnterSyntaxWorkbench: () => void;
  onEnterTangutLexicon: () => void;
  onEnterTangutCatalog: () => void;
  onEnterTangutGloss: () => void;
  onEnterOtherGloss: () => void;
  onEnterTangutConverter: () => void;
  onEnterTangutIme: () => void;
  onEnterKnowledgeBase: () => void;
  onEnterReview: () => void;
  onEnterNotes: () => void;
  onOpenUsage: () => void;
}

export function HomePortalView({
  documentCount,
  notesCount,
  hmstRuleCount,
  recentDocuments = [],
  onOpenDocument,
  onOpenGlobalSearch,
  onEnterReader,
  onEnterTangutCorpus,
  onEnterManuscriptCollation,
  onEnterSyntaxWorkbench,
  onEnterTangutLexicon,
  onEnterTangutCatalog,
  onEnterTangutGloss,
  onEnterOtherGloss,
  onEnterTangutConverter,
  onEnterTangutIme,
  onEnterKnowledgeBase,
  onOpenUsage,
}: HomePortalViewProps) {
  const { t, isEn } = useI18n();
  const confirm = useConfirm();
  const [corpusStats, setCorpusStats] = useState<{
    entries: number;
    sentences: number;
    tangutRules: number;
    catalogEntries: number;
  }>({ entries: 0, sentences: 0, tangutRules: 0, catalogEntries: 0 });
  const [usage, setUsage] = useState<UsageDashboardSummary | null>(null);
  const [studyTime, setStudyTime] = useState<StudyTimeSummary | null>(null);
  const [studyTimeLoading, setStudyTimeLoading] = useState(true);
  const [libComposition, setLibComposition] = useState<LibraryCompositionSummary | null>(null);
  const [libCompositionLoading, setLibCompositionLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void fetchHomeSummary()
      .then((summary) => {
        if (!alive) return;
        setCorpusStats({
          entries: summary.corpusEntries || 0,
          sentences: summary.corpusSentences || 0,
          tangutRules: summary.tangutRules || 0,
          catalogEntries: summary.catalogEntries || 0,
        });
        if (summary.usage) setUsage(summary.usage);
      })
      .catch(() => {});
    void fetchStudyTimeSummary(getLocalYmd())
      .then((st) => {
        if (alive) setStudyTime(st);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setStudyTimeLoading(false);
      });
    void fetchLibraryComposition(false)
      .then((comp) => {
        if (alive) setLibComposition(comp);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLibCompositionLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleRefreshLibComposition = async () => {
    setLibCompositionLoading(true);
    try {
      const comp = await fetchLibraryComposition(true);
      setLibComposition(comp);
    } catch {
      // ignore
    } finally {
      setLibCompositionLoading(false);
    }
  };

  const handleNavigateMeterTarget = (target: NonNullable<LibraryMeterSegment['navTarget']>) => {
    switch (target) {
      case 'reader':
        onEnterReader();
        break;
      case 'lexicon':
        onEnterTangutLexicon();
        break;
      case 'corpus':
        onEnterTangutCorpus();
        break;
      case 'catalog':
        onEnterTangutCatalog();
        break;
      case 'gloss':
        onEnterTangutGloss();
        break;
      case 'ime':
        onEnterTangutIme();
        break;
    }
  };

  const handleNavigateStudyBucket = (bucket: StudyBucketKey) => {
    switch (bucket) {
      case 'reader':
        onEnterReader();
        break;
      case 'lexicon':
        onEnterTangutLexicon();
        break;
      case 'corpus':
        onEnterTangutCorpus();
        break;
      case 'gloss_syntax':
        onEnterTangutGloss();
        break;
      case 'kb_notes':
        onEnterKnowledgeBase();
        break;
      case 'tools':
        onEnterTangutIme();
        break;
    }
  };

  const handleResetStudyTime = async () => {
    if (
      !(await confirm({
        title: t('清空研讀時間紀錄', 'Reset Reading Time Logs'),
        message: t(
          '確定要清空所有板塊與文章的研讀時間紀錄嗎？',
          'Reset all workspace and paper reading time logs?',
        ),
        confirmLabel: t('清空', 'Reset'),
      }))
    ) {
      return;
    }
    try {
      const res = await resetStudyTimeApi();
      setStudyTime(res.summary);
    } catch {
      // ignore
    }
  };

  const sub = usage?.subscription;
  const showExperimentalModules = useWorkspaceUiStore((s) => s.showExperimentalModules);
  const toggleExperimentalModules = useWorkspaceUiStore((s) => s.toggleExperimentalModules);
  const totalLexiconEntries =
    PROJECT_STATS.counts.hanEntries +
    4505 +
    PROJECT_STATS.counts.buddhistEntries +
    PROJECT_STATS.counts.verbEntries;

  // Tier 1: Core Daily Research Workspaces (Row 1: Reader + Plate Collation; Row 2: Corpus + Lexicon)
  const primaryWorkspaces = [
    {
      id: 'reader',
      title: t('文本閱讀器', 'Bilingual Academic Reader'),
      subtitle: t('論文精讀 · 腳註同步 · 筆記 · 知識庫', 'Close Reading · Footnotes · Notes · KB'),
      description: t(
        '多語言論文與專著精讀，內建萊比錫逐詞標註、同步腳註與 HMST 引著規範。',
        'Close reading of multilingual papers & monographs with built-in Leipzig glossing, live footnotes & HMST citation standards.',
      ),
      icon: BookOpenText,
      metric: t(
        `${documentCount} 篇文獻 · ${notesCount} 筆筆記`,
        `${documentCount} papers · ${notesCount} notes`,
      ),
      badge:
        hmstRuleCount > 0
          ? t(`HMST ${hmstRuleCount} 條`, `HMST ${hmstRuleCount}`)
          : t('主工作台', 'Primary'),
      accentDot: '#e7c98a',
      onClick: onEnterReader,
    },
    {
      id: 'manuscript-collation',
      title: t('圖版對校', 'Plate Collation'),
      subtitle: t('原件圖版 · 豎排對校 · 萊比錫標註', 'Original Plates · Vertical Collation · Leipzig Gloss'),
      description: t(
        '本機古籍圖版對校三欄工作台（通用寫本與刻本）：左列卷葉目錄、中置高解析原件圖版（支援縮放／拖曳／墨跡增強），右接 Vyutpatti 逐列豎排原典與即時編校，下方同步對齊萊比錫逐詞標註。',
        'Local three-pane plate collation workbench for both manuscripts and woodblock prints: collapsible folio TOC, zoomable high-res original plate viewer, Vyutpatti RTL column-aligned vertical edition with live editing, and synced Leipzig glosses below.',
      ),
      icon: ScrollText,
      metric: t('本機圖版直連 · 寫本刻本通用', 'Local high-res plates · Manuscripts & prints'),
      badge: t('圖版 ＋ 豎排 ＋ 萊比錫', 'Plates + Vertical + Leipzig'),
      accentDot: '#f59e0b',
      onClick: onEnterManuscriptCollation,
    },
    {
      id: 'tangut-corpus',
      title: t('西夏語語料庫', 'Tangut Corpus & Grammar KB'),
      subtitle: 'Aligned Corpus · Vertical Classics · Grammar KB',
      description: t(
        '檢索經核查的萊比錫標註語料、古籍豎排原典、多語勘同對照與語法知識庫。',
        'Search verified Leipzig-glossed Tangut corpora, vertical classics, parallel witnesses & embedded grammar KB.',
      ),
      icon: Library,
      metric:
        corpusStats.sentences > 0
          ? t(
              `${corpusStats.sentences.toLocaleString()} 句語料 · ${corpusStats.tangutRules} 條規則`,
              `${corpusStats.sentences.toLocaleString()} sentences · ${corpusStats.tangutRules} rules`,
            )
          : t('對齊語料與語法知識庫', 'Aligned corpus & grammar KB'),
      badge: 'SQLite FTS5',
      accentDot: '#34d399',
      onClick: onEnterTangutCorpus,
    },
    {
      id: 'tangut-lexicon',
      title: t('西夏語字詞檢索', 'Tangut Lexicon & Verbinator'),
      subtitle: 'Han · Li · Buddhist · Verbinator · Wenhai',
      description: t(
        '整合韓小忙《西夏文詞典》、李範文《簡明夏漢字典》、西夏語佛教詞彙庫與 Verbinator 動詞檢索（涵蓋意願性、及物性、詞幹交替與格框結構），並支援手寫查字、部首形近字、《文海》反切鏈與韻圖聯查。',
        'Integrates Han Xiaomang & Li Fanwen dictionaries, Tangut Buddhist compounds, and Verbinator (verb volitionality, transitivity, stem alternations & case frames), plus handwriting, radicals, Wenhai fanqie chains & rhyme chart.',
      ),
      icon: BookOpen,
      metric: t(
        `${totalLexiconEntries.toLocaleString()} 詞條 · 支援本機自備掃描庫`,
        `${totalLexiconEntries.toLocaleString()} entries · Local user scans`,
      ),
      badge: t('辭書 ＋ 佛教 ＋ 動詞 ＋ 文海', 'Lexicon + Buddhist + Verbs + Wenhai'),
      accentDot: '#60a5fa',
      onClick: onEnterTangutLexicon,
    },
  ];

  // Tier 2: Core Reference Tools vs Optional / Experimental Modules
  const specializedTools: Array<{
    id: string;
    tier: 'core' | 'experimental';
    title: string;
    description: string;
    meta: string;
    icon: typeof ScrollText;
    accentDot: string;
    onClick: () => void;
  }> = [
    {
      id: 'tangut-catalog',
      tier: 'core',
      title: t('存世西夏文獻檢索', 'Extant Tangut Catalogs'),
      description: t(
        '統合俄日英中十一套西夏文獻目錄，支援特藏號、入藏號與多語書題對檢。',
        'Unified search across 11 Russian, Japanese, English & Chinese Tangut manuscript catalogs.',
      ),
      meta:
        corpusStats.catalogEntries > 0
          ? t(`${corpusStats.catalogEntries.toLocaleString()} 條目錄`, `${corpusStats.catalogEntries.toLocaleString()} entries`)
          : t(`${PROJECT_STATS.counts.catalogTotalEntries.toLocaleString()} 條目錄`, `${PROJECT_STATS.counts.catalogTotalEntries.toLocaleString()} entries`),
      icon: Archive,
      accentDot: '#f472b6',
      onClick: onEnterTangutCatalog,
    },
    {
      id: 'tangut-ime',
      tier: 'core',
      title: t('西夏文在線輸入法', 'Online Tangut IME'),
      description: t(
        '四角號碼、夏漢序號、龔煌城擬音與漢字詞義輸入',
        'Four-Corner, XHZD ID, GHC & meaning input',
      ),
      meta: t('6,090 字 · 0 Token', '6,090 glyphs · offline'),
      icon: Keyboard,
      accentDot: '#2dd4bf',
      onClick: onEnterTangutIme,
    },
    {
      id: 'tangut-converter',
      tier: 'core',
      title: t('西夏語字體轉換器', 'Tangut Font Converter'),
      description: t(
        '景永時、台灣 tangut、新明細黑與 Unicode 互轉',
        'JYS, TW Tangut, XMXH ↔ Unicode (.docx / PDF)',
      ),
      meta: t('保留表格腳註 · 離線', 'Preserves tables · offline'),
      icon: Type,
      accentDot: '#38bdf8',
      onClick: onEnterTangutConverter,
    },
    {
      id: 'tangut-gloss',
      tier: 'experimental',
      title: t('西夏語萊比錫標註器', 'Tangut Leipzig Glosser'),
      description: t(
        '整合 Vyutpatti-Tangut-4B 開源大模型與本機 MLX，輸出 LaTeX / Obsidian / Typst 標註',
        'Vyutpatti-Tangut-4B & local MLX 1:1 Leipzig glosses for LaTeX, Obsidian & Typst',
      ),
      meta: t(`Vyutpatti-Tangut-4B · ${corpusStats.tangutRules || 236} 條規則`, `Vyutpatti-Tangut-4B · ${corpusStats.tangutRules || 236} rules`),
      icon: ScrollText,
      accentDot: '#f59e0b',
      onClick: onEnterTangutGloss,
    },
    {
      id: 'syntax-workbench',
      tier: 'experimental',
      title: t('UD 句法與依存樹', 'UD Syntax & Trees'),
      description: t(
        'Grew-match 句法檢索、佛經統計與 SVG 依存樹',
        'Grew-match queries, sūtra stats & SVG trees',
      ),
      meta: 'UD_Tangut-MiCA · 503',
      icon: GitBranch,
      accentDot: '#a78bfa',
      onClick: onEnterSyntaxWorkbench,
    },
    {
      id: 'other-gloss',
      tier: 'experimental',
      title: t('梵藏語文學標註器', 'Sanskrit & Tibetan Glosser'),
      description: t(
        '梵語、古典藏語與多語混排原典 OCR 逐詞標註',
        'Sanskrit, Classical Tibetan & mixed OCR glossing',
      ),
      meta: 'DharmaMitra · Leipzig',
      icon: Languages,
      accentDot: '#818cf8',
      onClick: onEnterOtherGloss,
    },
  ];
  const visibleSpecializedTools = showExperimentalModules
    ? specializedTools
    : specializedTools.filter((tool) => tool.tier === 'core');

  return (
    <div className="min-h-full flex flex-col justify-between max-w-6xl mx-auto px-2 sm:px-4 py-7 sm:py-10 space-y-9">
      {/* Hero (Qomolangma Ume + Cormorant Garamond Epigraph) + Quick Command Trigger */}
      <div className="relative text-center max-w-4xl mx-auto w-full">
        <div
          className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full text-[12px] tracking-wide mb-4"
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
          }}
        >
          <span className="script-safe tracking-normal text-[14px]" style={{ color: 'var(--accent)' }}>
            व्युत्पत्ति · བོད་ཡིག · 𗼇𗟲
          </span>
          <span className="opacity-30">|</span>
          <span>Vyutpatti · Tangut Digital Philology Workbench · Philological Suite (HMST)</span>
        </div>

        <p lang="bo" title="tshig don rig pa" className="vakbod-hero-eyebrow">
          ཚིག་དོན་རིག་པ།
        </p>

        <h1 className="vakbod-hero-headline">
          Man treibt Philosophie, weil man es will.
          <span className="line-philology">Man treibt Philologie, weil man es muss.</span>
        </h1>

        <p className="vakbod-hero-subtitle">
          {t('語文學標準依據', 'Philological standard following')} Dorji Wangchuk,{' '}
          <em>Hamburg Manual of Style for Tibetology (HMST)</em>, version of November 3, 2026
          (Hamburg: Universität Hamburg, 2026).
        </p>

        {onOpenGlobalSearch && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={onOpenGlobalSearch}
              className="w-full max-w-md flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-left text-[12.5px] transition cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
                backdropFilter: 'blur(var(--glass-blur))',
                WebkitBackdropFilter: 'blur(var(--glass-blur))',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-accent)';
                e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'var(--border-subtle)';
                e.currentTarget.style.backgroundColor = 'var(--bg-card)';
              }}
            >
              <span className="inline-flex items-center gap-2.5 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="truncate">
                  {t('檢索論文、作者、全文關鍵詞，或跳轉工具…', 'Search papers, full text, or jump to any tool…')}
                </span>
              </span>
              <kbd
                className="text-[10.5px] font-mono px-1.5 py-0.5 rounded shrink-0"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                ⌘K
              </kbd>
            </button>
          </div>
        )}
      </div>

      {/* Continue Reading Strip (Only when documents exist) */}
      {recentDocuments.length > 0 && onOpenDocument && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>{t('繼續精讀', 'Continue Reading')}</span>
            </div>
            <button
              type="button"
              onClick={onEnterReader}
              className="text-[11.5px] hover:underline cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {t(`查看全部 ${documentCount} 篇 →`, `All ${documentCount} papers →`)}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {recentDocuments.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onOpenDocument(doc.id)}
                className="group text-left rounded-xl px-4 py-3 border transition cursor-pointer flex items-start justify-between gap-3"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-hairline)',
                  backdropFilter: 'blur(var(--glass-blur))',
                  WebkitBackdropFilter: 'blur(var(--glass-blur))',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                  e.currentTarget.style.borderColor = 'var(--border-accent)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-card)';
                  e.currentTarget.style.borderColor = 'var(--border-hairline)';
                }}
              >
                <div className="min-w-0 flex-1">
                  <div
                    className="text-[13px] font-medium leading-snug line-clamp-1 script-safe"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {doc.title}
                  </div>
                  <div
                    className="text-[11px] mt-1 truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {[
                      doc.authors,
                      t(`${doc.paragraphCount} 段`, `${doc.paragraphCount} paras`),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <ArrowUpRight
                  className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-35 group-hover:opacity-90 transition-opacity"
                  style={{ color: 'var(--accent)' }}
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Tier 1: Core Research Workspaces (3 Primary Cards) */}
      <section className="space-y-3">
        <div
          className="px-1 text-[11px] font-medium uppercase tracking-wider"
          style={{ color: 'var(--text-muted)' }}
        >
          {t('工作台', 'Workspaces')}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {primaryWorkspaces.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={card.onClick}
                className="group text-left rounded-2xl p-5 sm:p-6 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-5"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                  backdropFilter: 'blur(var(--glass-blur))',
                  WebkitBackdropFilter: 'blur(var(--glass-blur))',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                  e.currentTarget.style.borderColor = 'var(--border-accent)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-card)';
                  e.currentTarget.style.borderColor = 'var(--border-subtle)';
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="portal-card-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: card.accentDot,
                        }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2
                          className="text-[15.5px] font-semibold leading-snug m-0"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {card.title}
                        </h2>
                        <div
                          className="text-[11px] tracking-wide mt-0.5 truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {card.subtitle}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight
                      className="w-4 h-4 shrink-0 opacity-35 group-hover:opacity-90 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all"
                      style={{ color: 'var(--accent)' }}
                    />
                  </div>

                  <p
                    className="text-[12.5px] leading-relaxed m-0"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {card.description}
                  </p>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[11px]"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: card.accentDot }}
                    />
                    <span>{card.metric}</span>
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-[10.5px]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {card.badge}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tier 2: Compact Specialized Philological Tools Grid (Core + toggleable Experimental) */}
      <section className="space-y-3">
        <div className="px-1 flex flex-wrap items-center justify-between gap-2">
          <div
            className="text-[11px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {t('語文學工具（核心 ＋ 實驗性擴展）', 'Philological Tools (Core + Optional Experimental)')}
          </div>
          <button
            type="button"
            onClick={toggleExperimentalModules}
            className="text-[11px] px-2.5 py-0.5 rounded-full cursor-pointer transition hover:opacity-90"
            style={{
              backgroundColor: showExperimentalModules ? 'var(--bg-subtle)' : 'var(--accent-soft)',
              border: `1px solid ${showExperimentalModules ? 'var(--border-hairline)' : 'var(--border-accent)'}`,
              color: showExperimentalModules ? 'var(--text-secondary)' : 'var(--accent)',
            }}
          >
            {showExperimentalModules
              ? t('僅顯示核心模組', 'Core Modules Only')
              : t('顯示實驗性擴展 (+3)', 'Show Experimental (+3)')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleSpecializedTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={tool.onClick}
                className="group text-left rounded-xl px-4 py-3.5 transition-all duration-150 cursor-pointer flex items-start gap-3"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-hairline)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-card-hover)';
                  e.currentTarget.style.borderColor = 'var(--border-accent)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-card)';
                  e.currentTarget.style.borderColor = 'var(--border-hairline)';
                }}
              >
                <div
                  className="portal-card-icon w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: tool.accentDot,
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3
                        className="text-[13.5px] font-semibold leading-snug m-0 truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {tool.title}
                      </h3>
                      {tool.tier === 'experimental' && (
                        <span
                          className="px-1.5 py-0.5 rounded text-[9.5px] font-mono shrink-0"
                          style={{
                            backgroundColor: 'var(--status-warn-bg)',
                            color: 'var(--status-warn-fg)',
                          }}
                        >
                          {t('實驗', 'Exp')}
                        </span>
                      )}
                    </div>
                    <ArrowUpRight
                      className="w-3.5 h-3.5 shrink-0 opacity-25 group-hover:opacity-85 transition-opacity"
                      style={{ color: 'var(--accent)' }}
                    />
                  </div>
                  <p
                    className="text-[11.5px] leading-snug m-0 line-clamp-1"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {tool.description}
                  </p>
                  <div
                    className="text-[10.5px] font-mono pt-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {tool.meta}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tier 3: Bencho-Style Reading & Workspace Time Statistics */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div
            className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t('研讀時間統計', 'Study & Reading Time')}</span>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t('懸停柱狀圖檢視各日／各週細目', 'Scrub bars to inspect daily / weekly breakdown')}
          </span>
        </div>

        <StudyTimeStackedCard
          summary={studyTime}
          loading={studyTimeLoading}
          onOpenDocument={onOpenDocument}
          onNavigateModule={handleNavigateStudyBucket}
          onReset={() => void handleResetStudyTime()}
        />

        <LibraryContextMeter
          summary={libComposition}
          loading={libCompositionLoading}
          onRefresh={() => void handleRefreshLibComposition()}
          onNavigate={handleNavigateMeterTarget}
        />
      </section>

      {/* Tier 4: Friendly Links · Tangut Script & Philology Resources */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div
            className="text-[11px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            {t('友情鏈接 · 西夏文字與語文學工具', 'Friendly Links · Tangut Script & Philology')}
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t('精選西夏學公開學術資源', 'Curated Open Tangut Resources')}
          </span>
        </div>

        <div
          className="rounded-2xl p-3.5 flex flex-wrap items-center gap-2"
          style={{
            backgroundColor: 'var(--bg-card)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {[
            {
              zh: '古今文字集成（西夏文）',
              en: 'CCAMC · Ancient & Modern Characters (Tangut)',
              host: 'ccamc.co',
              href: 'https://ccamc.co/tangut_intro.php',
            },
            {
              zh: '魏安（BabelStone）《文海》與西夏文檢索',
              en: 'Andrew West (BabelStone) · Wenhai & Tangut',
              host: 'babelstone.co.uk',
              href: 'https://www.babelstone.co.uk/Tangut/Wenhai.html',
            },
            {
              zh: '番漢合時掌中珠 · voue.cn（Abinius/Tangut）',
              en: 'Tangut Dictionary · voue.cn (Abinius/Tangut)',
              host: 'voue.cn',
              href: 'https://voue.cn',
            },
            {
              zh: 'tinbreaker/tangut-text 西夏文開源語料',
              en: 'tinbreaker/tangut-text Open Tangut Corpus',
              host: 'github.com',
              href: 'https://github.com/tinbreaker/tangut-text',
            },
            {
              zh: 'TangutTranslator（西夏字英文釋義）',
              en: 'TangutTranslator (English Glosses · tangut.info)',
              host: 'github.com',
              href: 'https://github.com/C27Ezx/TangutTranslator',
            },
            {
              zh: 'rime_tangutcjkk（河崎啓剛西夏倉頡）',
              en: 'rime_tangutcjkk (Tangut Cangjie)',
              host: 'github.com',
              href: 'https://github.com/Hulenkius/rime_tangutcjkk',
            },
            {
              zh: 'mkpoli/tangut-input（倉頡／手寫／反切鏈／韻圖）',
              en: 'mkpoli/tangut-input (Cangjie / Draw / Chains / Chart)',
              host: 'github.com',
              href: 'https://github.com/mkpoli/tangut-input',
            },
            {
              zh: 'Tangut-Dhvani（西夏語發音合成器）',
              en: 'Tangut-Dhvani (Open-Source Tangut Speech Synth)',
              host: 'tangut-dhvani',
              href: 'https://leonieguo.github.io/tangut-dhvani/',
            },
            {
              zh: 'Vyutpatti-Tangut-OCR（西夏文寫本草書與社科院四行對譯表開源 OCR）',
              en: 'Vyutpatti-Tangut-OCR (Open-Source Cursive & Academic Table Tangut OCR)',
              host: 'github.com',
              href: 'https://github.com/LeonieGUO/vyutpatti-tangut-ocr',
            },
            {
              zh: '嚴實（polyhedron）党項語拼音與擬音方案（2026）',
              en: 'Yan Shi (polyhedron) · Tangut Pinyin & Reconstruction (2026)',
              host: 'ngiam.cn',
              href: 'https://www.ngiam.cn/tangut/tangut_phone20260416.html',
            },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] transition-colors hover:opacity-90"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <span>{t(link.zh, link.en)}</span>
              <span className="text-[10.5px] opacity-65 font-mono">{link.host}</span>
              <ArrowUpRight className="w-3 h-3 opacity-65 shrink-0" />
            </a>
          ))}
        </div>
      </section>

      {/* Quiet Footer Strip: Keyboard Hint + Live AI Quota */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t text-[11.5px]"
        style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
      >
        <div className="flex flex-wrap items-center gap-3">
          <span>
            <kbd className="font-mono px-1.5 py-0.5 rounded mr-1" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              ⌘K
            </kbd>
            {t('全局檢索與跳轉', 'Search & Jump')}
          </span>
          <span>
            <kbd className="font-mono px-1.5 py-0.5 rounded mr-1" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              ⌘.
            </kbd>
            {t('專注精讀模式', 'Focus Reading')}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenUsage}
          className="ghost-btn inline-flex items-center gap-2 px-2.5 py-1 text-[11.5px] cursor-pointer"
          title={t('查看 Google 訂閱方案與 API 用量監控', 'Inspect Google AI Subscription & API Usage')}
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>
            {sub?.planLabel || 'Google AI Ultra'}
          </span>
          {typeof sub?.geminiWeeklyRemainingPct === 'number' && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--status-verified-fg)' }}>
              {isEn
                ? `Gemini Weekly ${sub.geminiWeeklyRemainingPct}%`
                : `Gemini 週餘 ${sub.geminiWeeklyRemainingPct}%`}
            </span>
          )}
          <Activity className="w-3.5 h-3.5 opacity-55" />
        </button>
      </div>
    </div>
  );
}
