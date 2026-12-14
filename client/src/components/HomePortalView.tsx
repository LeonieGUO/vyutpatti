import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpenText,
  Database,
  Languages,
  Library,
  Network,
  ScrollText,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { fetchGlossCorpus, fetchGrammarKb, fetchUsageSummary } from '../api';
import type { UsageDashboardSummary } from '../types';

interface HomePortalViewProps {
  documentCount: number;
  notesCount: number;
  hmstRuleCount: number;
  onEnterReader: () => void;
  onEnterTangutCorpus: () => void;
  onEnterTangutGloss: () => void;
  onEnterOtherGloss: () => void;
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
  onEnterTangutGloss,
  onEnterOtherGloss,
  onEnterKnowledgeBase,
  onEnterReview,
  onEnterNotes,
  onOpenUsage,
}: HomePortalViewProps) {
  const [corpusStats, setCorpusStats] = useState<{
    entries: number;
    sentences: number;
    tangutRules: number;
  }>({ entries: 0, sentences: 0, tangutRules: 0 });
  const [usage, setUsage] = useState<UsageDashboardSummary | null>(null);

  useEffect(() => {
    void Promise.all([
      fetchGlossCorpus({ lang: 'tangut', limit: 1 }).catch(() => null),
      fetchGrammarKb().catch(() => null),
      fetchUsageSummary(false).catch(() => null),
    ]).then(([corpus, kb, usageData]) => {
      setCorpusStats({
        entries: corpus?.totalEntries || 0,
        sentences: corpus?.totalSentences || 0,
        tangutRules: (kb?.rules || []).filter((r) => r.language === 'tangut').length,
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
      description:
        '雙語一段一譯精讀、左右同步腳註與原始頁碼追蹤、個人書籤筆記、NotebookLM 跨文獻知識庫與考釋史綜述。',
      icon: BookOpenText,
      metric: `${documentCount} 篇文獻 · ${notesCount} 筆筆記`,
      badge: hmstRuleCount > 0 ? `HMST ${hmstRuleCount} 條規範` : 'Vyutpatti 主工作台',
      accentDot: '#e7c98a',
      onClick: onEnterReader,
    },
    {
      id: 'tangut-corpus',
      title: '西夏語語料庫',
      subtitle: 'Tangut Corpus & Grammar Knowledge Base',
      description:
        '檢索已對齊之西夏文萊比錫例句（跨馬洲洋、姬越、索羅寧等文獻）與內建西夏語語法知識庫（詞幹交替、趨向前綴與虛詞句法）。',
      icon: Library,
      metric:
        corpusStats.sentences > 0
          ? `${corpusStats.sentences} 句對齊語料 · ${corpusStats.tangutRules} 條語法規則`
          : '檢索西夏文對齊語料與語法庫',
      badge: 'GX2024.11 · 0 Token 檢索',
      accentDot: '#34d399',
      onClick: onEnterTangutCorpus,
    },
    {
      id: 'tangut-gloss',
      title: '西夏語自動萊比錫標注法',
      subtitle: 'Automated Tangut Interlinear Glossing',
      description:
        '結合離線 GX2024.11 擬音詞庫、內建西夏語語法知識庫按需注入與純 OCR，自動輸出可複製至 LaTeX / Obsidian / Typst 之標準標注。',
      icon: ScrollText,
      metric: `${corpusStats.tangutRules || 236} 條語法規則就緒`,
      badge: 'Leipzig · LaTeX / Obsidian / Typst',
      accentDot: '#f59e0b',
      onClick: onEnterTangutGloss,
    },
    {
      id: 'other-gloss',
      title: '其它佛教語文學常用語言文字自動萊比錫標注法',
      subtitle: 'Sanskrit · Classical Tibetan · Buddhist Philology',
      description:
        '專為梵語（天城體↔IAST、連聲切分）、古典藏語（無空格 Unicode↔EWTS Wylie）等佛教語文學原典打造之自動逐詞標注與純 OCR 工作台。',
      icon: Languages,
      metric: '梵語 · 古典藏語 · 混排原典',
      badge: 'DharmaMitra 純 OCR · 0 額外詞典費',
      accentDot: '#818cf8',
      onClick: onEnterOtherGloss,
    },
  ];

  return (
    <div className="min-h-full flex flex-col justify-between max-w-5xl mx-auto px-2 sm:px-4 py-8 sm:py-12">
      {/* VākBod-inspired Calm Philological Hero */}
      <div className="text-center max-w-3xl mx-auto space-y-5">
        <div
          className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full text-[11.5px] tracking-wide"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.035)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
          }}
        >
          <span className="script-safe tracking-normal" style={{ color: 'var(--accent)' }}>
            व्युत्पत्ति · བོད་ཡིག · 𗼇𗟲
          </span>
          <span className="opacity-30">|</span>
          <span>Vyutpatti Philological Suite</span>
        </div>

        <p
          lang="bo"
          title="tshig don rig pa"
          className="script-safe text-xl sm:text-2xl font-normal tracking-wide m-0"
          style={{
            color: 'var(--accent)',
            fontFamily: 'var(--font-tibetan)',
            lineHeight: 1.75,
          }}
        >
          ཚིག་དོན་རིག་པ།
        </p>

        <h1
          className="text-2xl sm:text-[34px] font-medium tracking-tight leading-[1.32] m-0"
          style={{
            fontFamily: 'var(--font-display)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="block">Man treibt Philosophie, weil man es will.</span>
          <span className="block mt-1" style={{ color: 'var(--accent)' }}>
            Man treibt Philologie, weil man es muss.
          </span>
        </h1>

        <p
          className="text-[12.5px] sm:text-[13px] leading-relaxed max-w-2xl mx-auto m-0"
          style={{ color: 'var(--text-muted)' }}
        >
          語文學標準依據 Dorji Wangchuk,{' '}
          <em className="italic" style={{ color: 'var(--text-secondary)' }}>
            Hamburg Manual of Style for Tibetology (HMST)
          </em>
          , version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).
        </p>
      </div>

      {/* 4 Calm Apple Books × Craft × Linear Primary Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-10 sm:my-12">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="group text-left rounded-2xl p-5 sm:p-6 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-5"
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
