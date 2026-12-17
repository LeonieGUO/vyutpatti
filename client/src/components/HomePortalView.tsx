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
      title: '文本閱讀器',
      subtitle: 'Philological Bilingual Reader',
      description: '多語言論文、專著精讀；個人讀書筆記；知識庫；文獻綜述',
      icon: BookOpenText,
      metric: `${documentCount} 篇文獻 · ${notesCount} 筆筆記`,
      badge: hmstRuleCount > 0 ? `HMST ${hmstRuleCount} 條規範` : 'Vyutpatti 主工作台',
      accentDot: '#e7c98a',
      onClick: onEnterReader,
    },
    {
      id: 'tangut-corpus',
      title: '西夏語語料庫',
      subtitle: 'Tangut Corpus, Concordance & Grammar KB',
      description:
        '檢索已經過核查的西夏語語料，格式採取萊比錫標注法；內建有西夏語句法學、音系學、形態學等知識庫',
      icon: Library,
      metric:
        corpusStats.sentences > 0
          ? `${corpusStats.sentences.toLocaleString()} 句對齊語料 · ${corpusStats.tangutRules} 條語法規則`
          : '檢索西夏文對齊語料與語法庫',
      badge: 'SQLite FTS5 · GX2024.11',
      accentDot: '#34d399',
      onClick: onEnterTangutCorpus,
    },
    {
      id: 'tangut-lexicon',
      title: '西夏語辭書查詢',
      subtitle: 'Tangut Lexicon, Radicals & Similar Glyphs',
      description:
        '整合韓小忙／李範文詞典釋義與原書掃描頁，支援模糊查詢、部首部件、形近字比對、漢字查近義西夏字、語法助詞功能與全語料庫例句',
      icon: BookOpen,
      metric: '25,209 詞條 · 742 部件 · 韓 4,872 頁 ＋ 李 730 頁',
      badge: '韓小忙 ＋ 李範文 · 部首／形近／漢字反查',
      accentDot: '#60a5fa',
      onClick: onEnterTangutLexicon,
    },
    {
      id: 'tangut-gloss',
      title: '西夏語自動萊比錫標注法',
      subtitle: 'Automated Tangut Interlinear Glossing',
      description: '自動輸出可複製至LaTex/Obsidian/ Typst等主流排版系統或筆記軟件',
      icon: ScrollText,
      metric: `${corpusStats.tangutRules || 236} 條語法規則 · 本地 MLX 模型就緒`,
      badge: 'Leipzig · LaTeX / Obsidian / Typst',
      accentDot: '#f59e0b',
      onClick: onEnterTangutGloss,
    },
    {
      id: 'syntax-workbench',
      title: '句法檢索、統計與依存樹視覺化',
      subtitle: 'UD Syntax · Grew-match · Dependency Trees',
      description:
        'Grew-match 句法檢索、兩部佛經統計對比、SVG／LaTeX 依存樹繪製，以及古漢語、梵巴與自訂藏語 UD 跨語言比對',
      icon: GitBranch,
      metric: 'UD_Tangut-MiCA (503句) · 5 語系樹庫 · .conllu 互通',
      badge: 'Grew-match · SVG / tikz-dependency',
      accentDot: '#a78bfa',
      onClick: onEnterSyntaxWorkbench,
    },
    {
      id: 'tangut-catalog',
      title: '存世西夏及黑水城文獻總目録 2024',
      subtitle: 'Extant Tangut & Khara-Khoto Catalog (Zhang Enfu)',
      description:
        '檢索俄藏、中藏、英藏、法藏、日藏等 21 種黑水城與存世西夏文獻藏品編號、經名與原冊頁碼（支援西里爾↔拉丁互換）',
      icon: Archive,
      metric:
        corpusStats.catalogEntries > 0
          ? `${corpusStats.catalogEntries.toLocaleString()} 條文獻目錄 · 815 頁全錄`
          : '19,974 條文獻目錄 · 815 頁全錄',
      badge: '編者：張恩輔 · 2024 年版',
      accentDot: '#f472b6',
      onClick: onEnterTangutCatalog,
    },
    {
      id: 'tangut-converter',
      title: '西夏語字體轉換器',
      subtitle: 'Tangut Font Converter (V1.5 Engine)',
      description:
        '支援貼上文字及拖拽 Word (.docx)／PDF 轉換景永時、台灣 tangut、新明細黑、李範文編號與 Unicode 西夏文',
      icon: Type,
      metric: '保留 Word 表格與腳註 · 0 Token 離線轉換',
      badge: 'JYS · TW Tangut · XMXH · L08 ↔ Unicode',
      accentDot: '#38bdf8',
      onClick: onEnterTangutConverter,
    },
    {
      id: 'tangut-ime',
      title: '西夏文在線輸入法',
      subtitle: 'Online Unicode Tangut Input Method',
      description:
        '免安裝本機輸入法，網頁直接以四角號碼、李範文《夏漢字典》序號、龔煌城擬音或漢字詞義輸入標準 Unicode 西夏文並一鍵查詞標註',
      icon: Keyboard,
      metric: '6,090 字全碼表 · a–e 快捷上屏 · 0 Token 離線可用',
      badge: '四角號碼 · 夏漢序號 · 擬音 · 漢字義',
      accentDot: '#2dd4bf',
      onClick: onEnterTangutIme,
    },
    {
      id: 'other-gloss',
      title: '其它佛教語文學常用語言文字自動萊比錫標注法',
      subtitle: 'Sanskrit · Classical Tibetan · Buddhist Philology',
      description: '梵語、古典藏語等',
      icon: Languages,
      metric: '梵語（Tiro Devanagari Sanskrit）· 古典藏語 · 混排原典',
      badge: 'DharmaMitra 純 OCR · 0 額外詞典費',
      accentDot: '#818cf8',
      onClick: onEnterOtherGloss,
    },
  ];

  return (
    <div className="min-h-full flex flex-col justify-between max-w-6xl mx-auto px-2 sm:px-4 py-8 sm:py-12">
      {/* VākBod Replicated Hero (Qomolangma Ume + Cormorant Garamond Epigraph) */}
      <div className="text-center max-w-4xl mx-auto">
        <div
          className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full text-[12px] tracking-wide mb-5"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.035)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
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
          語文學標準依據 Dorji Wangchuk, <em>Hamburg Manual of Style for Tibetology (HMST)</em>,
          version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).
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
                backgroundColor: 'rgba(255, 255, 255, 0.028)',
                border: '1px solid var(--border-hairline)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.055)';
                e.currentTarget.style.borderColor = 'rgba(231, 201, 138, 0.22)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.028)';
                e.currentTarget.style.borderColor = 'var(--border-hairline)';
              }}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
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
                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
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
            <span>筆記與書籤</span>
          </button>
          <button
            type="button"
            onClick={onEnterKnowledgeBase}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 opacity-70" />
            <span>跨文獻知識庫</span>
          </button>
          <button
            type="button"
            onClick={onEnterReview}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 cursor-pointer"
          >
            <Network className="w-3.5 h-3.5 opacity-70" />
            <span>文獻綜述</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenUsage}
          className="ghost-btn inline-flex items-center gap-2 px-2.5 py-1.5 text-[11.5px] cursor-pointer"
          title="查看 Google 訂閱方案與 API 用量監控"
        >
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>
            {sub?.planLabel || 'Google AI Ultra'}
          </span>
          {typeof sub?.geminiWeeklyRemainingPct === 'number' && (
            <span className="font-mono text-[11px]" style={{ color: 'var(--emerald)' }}>
              Gemini 週餘 {sub.geminiWeeklyRemainingPct}%
            </span>
          )}
          <Activity className="w-3.5 h-3.5 opacity-55" />
        </button>
      </div>
    </div>
  );
}
