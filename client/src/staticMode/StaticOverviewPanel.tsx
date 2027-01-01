import { Archive, ArrowUpRight, BookMarked, BookOpen, BookOpenText, GitBranch, Grid3X3, Keyboard, PenTool, ScrollText, Sparkles, Type } from 'lucide-react';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import type { LibraryMeterSegment, StudyBucketKey } from '../types';
import { StaticHomeHero, StaticHomeShowcase } from './StaticHomeShowcase';
import type { LexiconModeId } from './StaticLexiconWorkspace';
import { StaticStudyTimeSection } from './StaticStudyTimeSection';

export type StaticTabId = 'overview' | 'dict' | 'classics' | 'syntax' | 'catalog' | 'ime' | 'converter' | 'reader' | 'collation';

export function StaticOverviewPanel({
  onOpenTab,
  onOpenLexMode,
  onQuickSearch,
  onOpenCmdPalette,
}: {
  onOpenTab: (tab: StaticTabId) => void;
  onOpenLexMode: (mode: LexiconModeId) => void;
  onQuickSearch: (query: string) => void;
  onOpenCmdPalette: () => void;
}) {
  const { t } = useI18n();

  const totalLexiconEntries =
    PROJECT_STATS.counts.hanEntries + 4505 + PROJECT_STATS.counts.buddhistEntries + PROJECT_STATS.counts.verbEntries;

  // Tier 1: Exact 2x2 Obsidian Workspace Cards matching Desktop HomePortalView
  const primaryWorkspaces = [
    {
      id: 'reader' as const,
      title: t('文本閱讀器', 'Bilingual Reader'),
      subtitle: t('論文精讀 · 腳註同步 · 萊比錫標註', 'Ma 2025 JAOS · Synced Footnotes · Leipzig Glosses'),
      description: t(
        '開放取用西夏學雙語示範論文（Ma 2025 JAOS），內建萊比錫逐詞標註、同步腳註、閱讀進度、目錄大綱與 HMST 引著規範。',
        'Open-access Tangut bilingual paper demo (Ma 2025 JAOS) with rendered Leipzig glosses, outline, reading progress & synced footnotes.',
      ),
      metric: t('171 段雙語 · 94 條腳註 · 38 條標註', '171 paragraphs · 94 footnotes · 38 glosses'),
      badge: t('HMST 體例', 'HMST Style'),
      accentDot: '#e7c98a',
      icon: BookOpenText,
    },
    {
      id: 'collation' as const,
      title: t('圖版對校', 'Plate Collation'),
      subtitle: t('原件圖版 · 豎排對校 · 萊比錫標註', 'Manuscript Plates · Vertical Collation · Leipzig'),
      description: t(
        '本機古籍圖版對校三欄工作台（通用寫本與刻本）：高解析原件圖版、逐列豎排原典編校與同步萊比錫標註（本機版限定）。',
        'Local three-pane manuscript/woodblock collation workbench with high-res plates, vertical editing & Leipzig glosses (Desktop edition).',
      ),
      metric: t('本機圖版直連 · 寫本刻本通用', 'Local desktop workbench · Plates + Vertical'),
      badge: t('圖版 ＋ 豎排 ＋ 萊比錫', 'Plates + Vertical'),
      accentDot: '#f59e0b',
      icon: ScrollText,
    },
    {
      id: 'classics' as const,
      title: t('西夏語語料庫', 'Tangut Corpus & Classics'),
      subtitle: 'Vertical Classics · Juyongguan · tinbreaker',
      description: t(
        '右起豎排筒子頁古籍刻本（《類林》217 葉、《碎金》、《俄藏15》）、〈居庸關〉264 組四語勘同與中央美院高清拓片、tinbreaker 原典與三層可靠度分級。',
        'RTL vertical woodblock spreads (Leilin 217 folios, Suijin, Ezang 15), Juyongguan 264 parallels + CAFA rubbing & tinbreaker 3-tier corpus.',
      ),
      metric: t(
        `${PROJECT_STATS.counts.leilinEntries.toLocaleString()} 行刻本 · ${PROJECT_STATS.counts.tinbreakerEntries.toLocaleString()} 條原典`,
        `${PROJECT_STATS.counts.leilinEntries.toLocaleString()} lines · ${PROJECT_STATS.counts.tinbreakerEntries.toLocaleString()} primary texts`,
      ),
      badge: t('豎排 ＋ 四語勘同', 'Woodblock + Parallel'),
      accentDot: '#34d399',
      icon: BookMarked,
    },
    {
      id: 'dict' as const,
      title: t('西夏語字詞檢索', 'Tangut Lexicon Lookup'),
      subtitle: 'Han · Li · Buddhist · Verbinator · Wenhai',
      description: t(
        '十模態整合韓小忙、李範文、佛教詞彙庫、Verbinator 動詞檢索、七家擬音試聽對比、742 方位構件、形近字、漢義反查、手寫查字與《文海》韻圖。',
        '10-mode workspace: Han, Li, Buddhist Lexicon, Verbinator, 7-scholar phonology audio compare, 742 radicals, similar glyphs, CN reverse, drawing & Wenhai.',
      ),
      metric: t(
        `${totalLexiconEntries.toLocaleString()} 詞條 · ${PROJECT_STATS.counts.wordEntries.toLocaleString()} 複詞`,
        `${totalLexiconEntries.toLocaleString()} entries · ${PROJECT_STATS.counts.wordEntries.toLocaleString()} compounds`,
      ),
      badge: t('辭書 ＋ 佛教 ＋ 動詞 ＋ 文海', '10-Mode Lexicon'),
      accentDot: '#60a5fa',
      icon: BookOpen,
    },
  ];

  // Tier 2: 3x2 Compact Obsidian Philological Tool Cards (incl. UD Syntax!)
  const specializedTools = [
    { id: 'catalog', title: t('存世西夏文獻檢索', 'Extant Tangut Catalogs'), description: t('統合俄日英中十一套西夏文獻目錄，含張恩輔 21 子館藏與西里爾互通', '11 international Tangut catalogs + 21 Zhang 2024 holdings'), meta: t(`${PROJECT_STATS.counts.catalogTotalEntries.toLocaleString()} 條目錄`, `${PROJECT_STATS.counts.catalogTotalEntries.toLocaleString()} entries`), accentDot: '#f472b6', icon: Archive, onClick: () => onOpenTab('catalog') },
    { id: 'ime', title: t('西夏文在線輸入法', 'Online Tangut IME'), description: t('西夏倉頡（26 鍵 ＋ 1 鍵容錯）、四角（a–e 上屏）、夏漢序號與擬音', 'Cangjie (26-key + 1-edit fuzzy), Four-Corner (a–e), LFW & readings'), meta: t(`11,792 倉頡碼 · ${PROJECT_STATS.counts.charEntries.toLocaleString()} 字`, `11,792 Cangjie · ${PROJECT_STATS.counts.charEntries.toLocaleString()} chars`), accentDot: '#2dd4bf', icon: Keyboard, onClick: () => onOpenTab('ime') },
    { id: 'converter', title: t('西夏語字體轉換器', 'Tangut Font Converter'), description: t('景永時（JYS）、台灣 tangut、新明細黑與 Unicode 無損互轉與查詞', 'Lossless JYS, TW tangut, XMXH PUA, L08 & Unicode converter'), meta: t('V1.5.1 ＋ 勘誤 · 離線', 'V1.5.1 + Errata · Offline'), accentDot: '#38bdf8', icon: Type, onClick: () => onOpenTab('converter') },
    { id: 'syntax', title: t('UD 句法與依存樹', 'UD Syntax & Dependency Trees'), description: t('Grew-match 句法檢索、5 語樹庫跨語言類型對照與互動 SVG 依存樹', 'Grew-match search, 5 open UD treebanks & SVG dependency trees'), meta: 'UD_Tangut-MiCA · 503', accentDot: '#818cf8', icon: GitBranch, onClick: () => onOpenTab('syntax') },
    { id: 'buddhist', title: t('佛教詞彙庫 · Verbinator', 'Buddhist Lexicon · Verbinator'), description: t('1,937 夏漢梵藏佛典術語 ＋ 837 西夏動詞 Stem A/B 與格框剖析', '1,937 quadrilingual Buddhist terms + 837 Verbinator verb profiles'), meta: t(`${PROJECT_STATS.counts.buddhistEntries.toLocaleString()} 佛詞 · ${PROJECT_STATS.counts.verbEntries} 動詞`, `${PROJECT_STATS.counts.buddhistEntries.toLocaleString()} terms · ${PROJECT_STATS.counts.verbEntries} verbs`), accentDot: '#c084fc', icon: Sparkles, onClick: () => onOpenLexMode('buddhist') },
    { id: 'draw', title: t('手寫查字 v2 · 文海韻圖', 'Handwriting v2 · Wenhai'), description: t('64×64 Inverse-NLN 手寫查字、3,070 條《文海》刻本與反切系聯', 'WebWorker stroke search, 3,070 Wenhai woodblocks & fanqie chains'), meta: t(`${PROJECT_STATS.counts.wenhaiEntries.toLocaleString()} 條目 · 105 韻`, `${PROJECT_STATS.counts.wenhaiEntries.toLocaleString()} entries · 105 rhymes`), accentDot: '#a78bfa', icon: PenTool, onClick: () => onOpenLexMode('draw') },
  ];

  const handleBucketNav = (bucket: StudyBucketKey) => {
    if (bucket === 'reader') onOpenTab('reader');
    else if (bucket === 'lexicon') onOpenTab('dict');
    else if (bucket === 'corpus') onOpenTab('classics');
    else if (bucket === 'gloss_syntax') onOpenTab('syntax');
    else onOpenTab('ime');
  };

  const handleMeterNav = (target: NonNullable<LibraryMeterSegment['navTarget']>) => {
    if (target === 'reader') onOpenTab('reader');
    else if (target === 'lexicon') onOpenTab('dict');
    else if (target === 'corpus') onOpenTab('classics');
    else if (target === 'catalog') onOpenTab('catalog');
    else if (target === 'gloss') onOpenTab('syntax');
    else onOpenTab('ime');
  };

  return (
    <div className="space-y-8 py-1">
      <StaticHomeHero
        totalLexiconEntries={totalLexiconEntries}
        onOpenLexicon={() => onOpenTab('dict')}
        onOpenReader={() => onOpenTab('reader')}
        onOpenSyntax={() => onOpenTab('syntax')}
        onOpenCmdPalette={onOpenCmdPalette}
      />

      {/* Tier 1: Workspaces 2x2 */}
      <section className="space-y-3">
        <div className="px-1 text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {t('工作台', 'Workspaces')}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {primaryWorkspaces.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onOpenTab(card.id)}
                className="group text-left rounded-2xl p-5 sm:p-6 transition-all duration-200 cursor-pointer flex flex-col justify-between gap-5"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                  backdropFilter: 'blur(var(--glass-blur))',
                  WebkitBackdropFilter: 'blur(var(--glass-blur))',
                }}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="portal-card-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--bg-subtle)', color: card.accentDot }}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-[15.5px] font-semibold leading-snug m-0" style={{ color: 'var(--text-primary)' }}>{card.title}</h2>
                        <div className="text-[11px] tracking-wide mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{card.subtitle}</div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 shrink-0 opacity-35 group-hover:opacity-90 transition-all" style={{ color: 'var(--accent)' }} />
                  </div>
                  <p className="text-[12.5px] leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>{card.description}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[11px]" style={{ borderColor: 'var(--border-hairline)' }}>
                  <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: card.accentDot }} />
                    <span>{card.metric}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md font-mono text-[10.5px]" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>{card.badge}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tier 2: Philological Tools 3x2 */}
      <section className="space-y-3">
        <div className="px-1 flex items-center justify-between gap-2">
          <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {t('語文學工具', 'Philological Tools')}
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <button type="button" onClick={() => onOpenLexMode('chains')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer bg-transparent border-0" style={{ color: 'var(--text-muted)' }}>
              <GitBranch className="w-3 h-3" /><span>{t('反切系聯', 'Fanqie Chains')}</span>
            </button>
            <button type="button" onClick={() => onOpenLexMode('rhymes')} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer bg-transparent border-0" style={{ color: 'var(--text-muted)' }}>
              <Grid3X3 className="w-3 h-3" /><span>{t('105 韻圖', 'Rhyme Chart')}</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {specializedTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={tool.onClick}
                className="group text-left rounded-xl px-4 py-3.5 transition-all duration-150 cursor-pointer flex items-start gap-3"
                style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-hairline)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)' }}
              >
                <div className="portal-card-icon w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5" style={{ backgroundColor: 'var(--bg-subtle)', color: tool.accentDot }}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold leading-snug m-0 truncate" style={{ color: 'var(--text-primary)' }}>{tool.title}</h3>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-25 group-hover:opacity-85 transition-opacity" style={{ color: 'var(--accent)' }} />
                  </div>
                  <p className="text-[11.5px] leading-snug m-0 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>{tool.description}</p>
                  <div className="text-[10.5px] font-mono pt-0.5" style={{ color: 'var(--text-muted)' }}>{tool.meta}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <StaticHomeShowcase onLookupToken={onQuickSearch} />

      <StaticStudyTimeSection onNavigateBucket={handleBucketNav} onNavigateTarget={handleMeterNav} />
    </div>
  );
}
