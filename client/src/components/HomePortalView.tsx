import { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowUpRight,
  BookOpen,
  BookOpenText,
  Database,
  GitBranch,
  Keyboard,
  Languages,
  Library,
  Network,
  ScrollText,
  Sparkles,
  StickyNote,
  Type,
} from 'lucide-react';
import {
  fetchGlossCorpus,
  fetchGrammarKb,
  fetchTangutCatalogMetaApi,
  fetchUsageSummary,
} from '../api';
import { LanguageSwitcher, useI18n } from '../i18n';
import type { UsageDashboardSummary } from '../types';

interface HomePortalViewProps {
  documentCount: number;
  notesCount: number;
  hmstRuleCount: number;
  onEnterReader: () => void;
  onEnterTangutCorpus: () => void;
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
  onEnterReader,
  onEnterTangutCorpus,
  onEnterSyntaxWorkbench,
  onEnterTangutLexicon,
  onEnterTangutCatalog,
  onEnterTangutGloss,
  onEnterOtherGloss,
  onEnterTangutConverter,
  onEnterTangutIme,
  onEnterKnowledgeBase,
  onEnterReview,
  onEnterNotes,
  onOpenUsage,
}: HomePortalViewProps) {
  const { t, isEn } = useI18n();
  const [corpusStats, setCorpusStats] = useState<{
    entries: number;
    sentences: number;
    tangutRules: number;
    catalogEntries: number;
  }>({ entries: 0, sentences: 0, tangutRules: 0, catalogEntries: 0 });
  const [usage, setUsage] = useState<UsageDashboardSummary | null>(null);

  useEffect(() => {
    void Promise.all([
      fetchGlossCorpus({ lang: 'tangut', limit: 1 }).catch(() => null),
      fetchGrammarKb().catch(() => null),
      fetchUsageSummary(false).catch(() => null),
      fetchTangutCatalogMetaApi().catch(() => null),
    ]).then(([corpus, kb, usageData, catMeta]) => {
      setCorpusStats({
        entries: corpus?.totalEntries || 0,
        sentences: corpus?.totalSentences || 0,
        tangutRules: (kb?.rules || []).filter((r) => r.language === 'tangut').length,
        catalogEntries: catMeta?.totalEntries || 0,
      });
      if (usageData) setUsage(usageData);
    });
  }, []);

  const sub = usage?.subscription;

  const cards = [
    {
      id: 'reader',
      title: t('文本閱讀器', 'Bilingual Academic Reader'),
      subtitle: t('多語文獻 · 筆記 · 知識庫 · 綜述', 'Multilingual Papers · Notes · KB · Review'),
      description: t(
        '多語言論文、專著精讀（內建萊比錫標注法）；個人讀書筆記；知識庫；文獻綜述',
        'Close reading of multilingual papers & monographs (with built-in Leipzig glossing); personal study notes; cross-document Knowledge Base; Forschungsgeschichte reviews',
      ),
      icon: BookOpenText,
      metric: t(
        `${documentCount} 篇文獻 · ${notesCount} 筆筆記`,
        `${documentCount} papers · ${notesCount} notes`,
      ),
      badge:
        hmstRuleCount > 0
          ? t(`HMST ${hmstRuleCount} 條規範`, `HMST ${hmstRuleCount} rules`)
          : t('Vyutpatti 主工作台', 'Vyutpatti Main Workspace'),
      accentDot: '#e7c98a',
      onClick: onEnterReader,
    },
    {
      id: 'tangut-corpus',
      title: t('西夏語語料庫', 'Tangut Corpus & Grammar KB'),
      subtitle: 'Tangut Corpus, Concordance & Grammar KB',
      description: t(
        '檢索已經過核查的西夏語語料，格式採取萊比錫標注法；內建有西夏語句法學、音系學、形態學等知識庫',
        'Search verified Leipzig-glossed Tangut corpora, multilingual parallel witnesses, and the embedded phonology, morphology & syntax KB',
      ),
      icon: Library,
      metric:
        corpusStats.sentences > 0
          ? t(
              `${corpusStats.sentences.toLocaleString()} 句對齊語料 · ${corpusStats.tangutRules} 條語法規則`,
              `${corpusStats.sentences.toLocaleString()} aligned sentences · ${corpusStats.tangutRules} grammar rules`,
            )
          : t('檢索西夏文對齊語料與語法庫', 'Search aligned Tangut corpus & grammar KB'),
      badge: 'SQLite FTS5 · GX2024.11',
      accentDot: '#34d399',
      onClick: onEnterTangutCorpus,
    },
    {
      id: 'tangut-lexicon',
      title: t('西夏語辭書查詢', 'Tangut Lexicon & Dictionary'),
      subtitle: 'Tangut Lexicon, Radicals & Similar Glyphs',
      description: t(
        '整合韓小忙／李範文詞典釋義與原書掃描頁，支援模糊查詢、部首部件、形近字比對、漢字查近義西夏字、語法助詞功能與全語料庫例句',
        'Integrated Han Xiaomang & Li Fanwen dictionaries with original scanned pages, fuzzy phonetic/radical/similar-glyph lookup, Chinese semantic search & corpus examples',
      ),
      icon: BookOpen,
      metric: t(
        '25,209 詞條 · 742 部件 · 韓 4,872 頁 ＋ 李 730 頁',
        '25,209 entries · 742 radicals · 5,602 scan pages',
      ),
      badge: t('韓小忙 ＋ 李範文 · 部首／形近／漢字反查', 'Han + Li · Radicals · Visual Similarity'),
      accentDot: '#60a5fa',
      onClick: onEnterTangutLexicon,
    },
    {
      id: 'tangut-gloss',
      title: t('西夏語自動萊比錫標注法', 'Automated Tangut Leipzig Glosser'),
      subtitle: 'Automated Tangut Interlinear Glossing',
      description: t(
        '自動輸出可複製至LaTex/Obsidian/ Typst等主流排版系統或筆記軟件',
        'Generate strict 1:1 Leipzig interlinear glosses ready for copy-paste into LaTeX, Obsidian, and Typst',
      ),
      icon: ScrollText,
      metric: t(
        `${corpusStats.tangutRules || 236} 條語法規則 · 本地 MLX 模型就緒`,
        `${corpusStats.tangutRules || 236} grammar rules · Local MLX engine ready`,
      ),
      badge: 'Leipzig · LaTeX / Obsidian / Typst',
      accentDot: '#f59e0b',
      onClick: onEnterTangutGloss,
    },
    {
      id: 'syntax-workbench',
      title: t('句法檢索、統計與依存樹視覺化', 'UD Syntax Search & Dependency Trees'),
      subtitle: 'UD Syntax · Grew-match · Dependency Trees',
      description: t(
        'Grew-match 句法檢索、兩部佛經統計對比、SVG／LaTeX 依存樹繪製，以及古漢語、梵巴與自訂藏語 UD 跨語言比對',
        'Grew-match structural queries, dual-sūtra statistical comparison, vector SVG/LaTeX dependency trees, and Sino-Tibetan / Indic UD typology',
      ),
      icon: GitBranch,
      metric: t(
        'UD_Tangut-MiCA (503句) · 5 語系樹庫 · .conllu 互通',
        'UD_Tangut-MiCA (503 sent.) · 5 UD treebanks · .conllu',
      ),
      badge: 'Grew-match · SVG / tikz-dependency',
      accentDot: '#a78bfa',
      onClick: onEnterSyntaxWorkbench,
    },
    {
      id: 'tangut-catalog',
      title: t('存世西夏及黑水城文獻總目録 2024', 'Extant Tangut & Khara-Khoto Catalog 2024'),
      subtitle: 'Extant Tangut & Khara-Khoto Catalog (Zhang Enfu)',
      description: t(
        '檢索俄藏、中藏、英藏、法藏、日藏等 21 種黑水城與存世西夏文獻藏品編號、經名與原冊頁碼（支援西里爾↔拉丁互換）',
        'Search 21 international Khara-Khoto & Tangut holdings (Russian, Chinese, British, French, Japanese) by shelfmark, title & volume with Cyrillic↔Latin normalization',
      ),
      icon: Archive,
      metric:
        corpusStats.catalogEntries > 0
          ? t(
              `${corpusStats.catalogEntries.toLocaleString()} 條文獻目錄 · 815 頁全錄`,
              `${corpusStats.catalogEntries.toLocaleString()} catalog entries · 815 pages`,
            )
          : t('19,974 條文獻目錄 · 815 頁全錄', '19,974 catalog entries · 815 pages'),
      badge: t('編者：張恩輔 · 2024 年版', 'Ed. Zhang Enfu · 2024 Edition'),
      accentDot: '#f472b6',
      onClick: onEnterTangutCatalog,
    },
    {
      id: 'tangut-converter',
      title: t('西夏語字體轉換器', 'Tangut Font Converter'),
      subtitle: 'Tangut Font Converter (V1.5 Engine)',
      description: t(
        '支援貼上文字及拖拽 Word (.docx)／PDF 轉換景永時、台灣 tangut、新明細黑、李範文編號與 Unicode 西夏文',
        'Paste text or drag-and-drop Word (.docx) / PDF files to convert JYS, TW Tangut, XMXH, Li Fanwen IDs & Unicode Tangut offline',
      ),
      icon: Type,
      metric: t('保留 Word 表格與腳註 · 0 Token 離線轉換', 'Preserves Word tables & footnotes · 0-token offline'),
      badge: 'JYS · TW Tangut · XMXH · L08 ↔ Unicode',
      accentDot: '#38bdf8',
      onClick: onEnterTangutConverter,
    },
    {
      id: 'tangut-ime',
      title: t('西夏文在線輸入法', 'Online Tangut Input Method'),
      subtitle: 'Online Unicode Tangut Input Method',
      description: t(
        '免安裝本機輸入法，網頁直接以四角號碼、李範文《夏漢字典》序號、龔煌城擬音或漢字詞義輸入標準 Unicode 西夏文並一鍵查詞標註',
        'Type standard Unicode Tangut in the browser via Four-Corner codes, Li Fanwen Xia-Han IDs, GHC reconstructions, or Chinese glosses with 1-click lookup',
      ),
      icon: Keyboard,
      metric: t('6,090 字全碼表 · a–e 快捷上屏 · 0 Token 離線可用', '6,090 glyphs · a–e quick commit · 0-token offline'),
      badge: t('四角號碼 · 夏漢序號 · 擬音 · 漢字義', 'Four-Corner · XHZD ID · GHC · Meaning'),
      accentDot: '#2dd4bf',
      onClick: onEnterTangutIme,
    },
    {
      id: 'other-gloss',
      title: t('其它佛教語文學常用語言文字自動萊比錫標注法', 'Sanskrit & Classical Tibetan Glosser'),
      subtitle: 'Sanskrit · Classical Tibetan · Buddhist Philology',
      description: t('梵語、古典藏語等', 'Sanskrit (Devanagari / IAST), Classical Tibetan (Unicode / EWTS Wylie) & mixed philological texts'),
      icon: Languages,
      metric: t('梵語（Tiro Devanagari Sanskrit）· 古典藏語 · 混排原典', 'Sanskrit (Tiro Devanagari) · Classical Tibetan · Mixed OCR'),
      badge: t('DharmaMitra 純 OCR · 0 額外詞典費', 'DharmaMitra Pure OCR · Leipzig Export'),
      accentDot: '#818cf8',
      onClick: onEnterOtherGloss,
    },
  ];

  return (
    <div className="min-h-full flex flex-col justify-between max-w-6xl mx-auto px-2 sm:px-4 py-8 sm:py-12">
      {/* Hero (Qomolangma Ume + Cormorant Garamond Epigraph) + Top-Right Language Switcher */}
      <div className="relative text-center max-w-4xl mx-auto w-full">
        <div className="flex justify-end mb-2 sm:mb-0 sm:absolute sm:top-0 sm:right-0">
          <LanguageSwitcher />
        </div>
        <div
          className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full text-[12px] tracking-wide mb-5"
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
          <span>Vyutpatti · Philological Suite (HMST)</span>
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
      </div>

      {/* 3-Column Apple Books × Craft × Linear Primary Module Grid (9 cards = 3×3) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 my-10 sm:my-12">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className={`group text-left rounded-2xl p-5 sm:p-6 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-5 ${'fullWidth' in card && card.fullWidth ? 'md:col-span-2' : ''}`}
              style={{
                backgroundColor: 'var(--bg-card)',
                border: '1px solid var(--border-hairline)',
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
                e.currentTarget.style.borderColor = 'var(--border-hairline)';
              }}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="portal-card-icon w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: card.accentDot,
                      }}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <h2
                        className="text-[15px] sm:text-[15.5px] font-semibold leading-snug m-0"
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

      {/* Quiet Secondary Navigation & Live Google AI Ultra Quota Footer Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t text-[12px]"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onEnterNotes}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer"
          >
            <StickyNote className="w-3.5 h-3.5 opacity-70" />
            <span>{t('筆記與書籤', 'Notes & Bookmarks')}</span>
          </button>
          <button
            type="button"
            onClick={onEnterKnowledgeBase}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 opacity-70" />
            <span>{t('跨文獻知識庫', 'Knowledge Base')}</span>
          </button>
          <button
            type="button"
            onClick={onEnterReview}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer"
          >
            <Network className="w-3.5 h-3.5 opacity-70" />
            <span>{t('文獻綜述', 'Literature Review')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenUsage}
          className="ghost-btn inline-flex items-center gap-2 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
          title={t('查看 Google 訂閱方案與 API 用量監控', 'Inspect Google AI Subscription & API Usage')}
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>
            {sub?.planLabel || 'Google AI Ultra'}
          </span>
          {typeof sub?.geminiWeeklyRemainingPct === 'number' && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--emerald)' }}>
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
