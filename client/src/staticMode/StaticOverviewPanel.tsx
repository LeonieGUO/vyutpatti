import { useState, type FormEvent } from 'react';
import { Archive, ArrowUpRight, BookMarked, BookOpen, BookOpenText, ExternalLink, GitBranch, Grid3X3, Keyboard, PenTool, ScrollText, Search, Sparkles, Type } from 'lucide-react';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';
import type { LexiconModeId } from './StaticLexiconWorkspace';

export type StaticTabId = 'overview' | 'dict' | 'classics' | 'catalog' | 'ime' | 'converter' | 'reader' | 'collation';

const FRIENDLY_LINKS = [
  { label: 'BabelStone (Andrew West)', url: 'https://www.babelstone.co.uk/Tangut/' },
  { label: 'CCAMC 西夏文電子檢索', url: 'https://ccamc.co/tangut.php' },
  { label: '嚴實 Polyhedron 西夏音系', url: 'https://github.com/tupa/tangut' },
  { label: 'FlagRain Tangut-dictionary', url: 'https://github.com/FlagRain/Tangut-dictionary' },
  { label: 'tinbreaker Tangut Corpus', url: 'https://github.com/tinbreaker/tangut' },
  { label: 'mkpoli 數位文海', url: 'https://tangut.mkpoli.com/' },
];

export function StaticOverviewPanel({
  onOpenTab,
  onOpenLexMode,
  onQuickSearch,
}: {
  onOpenTab: (tab: StaticTabId) => void;
  onOpenLexMode: (mode: LexiconModeId) => void;
  onQuickSearch: (query: string) => void;
}) {
  const { t } = useI18n();
  const [quickQuery, setQuickQuery] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch(quickQuery.trim() || '𗫂');
  };

  const totalLexiconEntries =
    PROJECT_STATS.counts.hanEntries +
    4505 +
    PROJECT_STATS.counts.buddhistEntries +
    PROJECT_STATS.counts.verbEntries;

  // Tier 1: Exact 2x2 Obsidian Workspace Cards matching Desktop HomePortalView screenshot
  const primaryWorkspaces = [
    {
      id: 'reader' as const,
      title: t('文本閱讀器', 'Bilingual Reader'),
      subtitle: t('論文精讀 · 腳註同步 · 萊比錫標註', 'Ma 2025 JAOS · Synced Footnotes · Leipzig Glosses'),
      description: t(
        '開放取用西夏學雙語示範論文（Ma 2025 JAOS），內建萊比錫逐詞標註、同步腳註與目錄大綱。',
        'Open-access Tangut bilingual paper demo (Ma 2025 JAOS) with rendered Leipzig glosses, outline & synced footnotes.',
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
        '本機古籍圖版對校三欄工作台（通用寫本與刻本）：高解析原件圖版、逐列豎排原典編校與同步萊比錫標註。',
        'Local three-pane manuscript/woodblock collation workbench with high-res plates, vertical editing & Leipzig glosses.',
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
        '右起豎排筒子頁古籍刻本（《類林》217 葉、《碎金》、《俄藏15》）、〈居庸關〉264 組四語勘同與高清拓片、tinbreaker 原典語料。',
        'RTL vertical woodblock spreads (Leilin 217 folios, Suijin, Ezang 15), Juyongguan 264 parallels + CAFA rubbing & tinbreaker corpus.',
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
        '十模態整合韓小忙、李範文、佛教詞彙庫、Verbinator 動詞檢索、七家擬音、742 方位構件、形近字、漢義反查、手寫查字與《文海》韻圖。',
        '10-mode workspace: Han, Li, Buddhist Lexicon, Verbinator, 7-scholar phonology, 742 radicals, similar glyphs, CN reverse, drawing & Wenhai.',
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

  // Tier 2: 3x2 Compact Obsidian Philological Tool Cards
  const specializedTools = [
    { id: 'catalog', title: t('存世西夏文獻檢索', 'Extant Tangut Catalogs'), description: t('統合俄日英中十一套西夏文獻目錄，西里爾↔拉丁館藏號互通', '11 international Tangut catalogs with Cyrillic↔Latin shelfmarks'), meta: t(`${PROJECT_STATS.counts.catalogTotalEntries.toLocaleString()} 條目錄`, `${PROJECT_STATS.counts.catalogTotalEntries.toLocaleString()} entries`), accentDot: '#f472b6', icon: Archive, onClick: () => onOpenTab('catalog') },
    { id: 'ime', title: t('西夏文在線輸入法', 'Online Tangut IME'), description: t('河崎啓剛西夏倉頡（26 鍵字根盤 ＋ 容錯）、四角、序號與擬音', 'Tangut Cangjie (26-key + 1-edit fuzzy), Four-Corner, LFW & readings'), meta: t(`11,792 倉頡碼 · ${PROJECT_STATS.counts.charEntries.toLocaleString()} 字`, `11,792 Cangjie · ${PROJECT_STATS.counts.charEntries.toLocaleString()} chars`), accentDot: '#2dd4bf', icon: Keyboard, onClick: () => onOpenTab('ime') },
    { id: 'converter', title: t('西夏語字體轉換器', 'Tangut Font Converter'), description: t('景永時（JYS）、台灣 tangut、新明細黑與 Unicode 無損互轉', 'Lossless JYS, TW tangut, XMXH PUA, L08 & Unicode converter'), meta: t('V1.5.1 ＋ 勘誤 · 離線', 'V1.5.1 + Errata · Offline'), accentDot: '#38bdf8', icon: Type, onClick: () => onOpenTab('converter') },
    { id: 'buddhist', title: t('西夏語佛教詞彙庫', 'Tangut Buddhist Lexicon'), description: t('夏・漢・梵・藏四語對照佛典術語與漢藏譯風對勘', 'Quadrilingual Tangut–Chinese–Sanskrit–Tibetan Buddhist terms'), meta: t(`${PROJECT_STATS.counts.buddhistEntries.toLocaleString()} 條 · 1,448 藏文 · 809 梵文`, `${PROJECT_STATS.counts.buddhistEntries.toLocaleString()} terms · 1,448 Tib`), accentDot: '#f59e0b', icon: ScrollText, onClick: () => onOpenLexMode('buddhist') },
    { id: 'verbs', title: t('西夏語動詞檢索 Verbinator', 'Tangut Verbinator'), description: t('Stem A/B 詞幹交替、意願性、及物性、趨向前綴與格框', 'Stem A/B alternations, volitionality, valency & case frames'), meta: t(`${PROJECT_STATS.counts.verbEntries.toLocaleString()} 動詞 · 14 槽位模板`, `${PROJECT_STATS.counts.verbEntries.toLocaleString()} verbs · 14-slot`), accentDot: '#c084fc', icon: Sparkles, onClick: () => onOpenLexMode('verbs') },
    { id: 'draw', title: t('手寫查字 v2 · 文海韻圖', 'Handwriting v2 · Wenhai'), description: t('64×64 Inverse-NLN 手寫查字、3,070 條《文海》刻本與反切鏈', 'WebWorker stroke search, 3,070 Wenhai woodblocks & fanqie chains'), meta: t(`${PROJECT_STATS.counts.wenhaiEntries.toLocaleString()} 條目 · 105 韻`, `${PROJECT_STATS.counts.wenhaiEntries.toLocaleString()} entries · 105 rhymes`), accentDot: '#a78bfa', icon: PenTool, onClick: () => onOpenLexMode('draw') },
  ];

  return (
    <div className="space-y-8 py-2">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="space-y-0.5">
          <div className="text-[11px] font-mono tracking-wider uppercase" style={{ color: 'var(--accent)' }}>
            Vyutpatti · v{PROJECT_STATS.appVersion}
          </div>
          <p className="text-xs m-0" style={{ color: 'var(--text-secondary)' }}>
            {t('西夏語數位語文學統一工作台（純瀏覽器零後端線上版 · 按 ⌘K 快速跳轉）', 'Open-Source Tangut Digital Philology Workbench (Zero-Backend Online Edition · Press ⌘K)')}
          </p>
        </div>
        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder={t('查西夏字、GX 擬音或漢義（如 𗫂）…', 'Lookup Tangut, GX, or gloss…')}
              className="w-full rounded-xl pl-8 pr-3 py-1.5 text-xs border focus:outline-none"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)', border: '1px solid var(--border-accent)' }}
          >
            {t('檢索', 'Search')}
          </button>
        </form>
      </div>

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
                      <div
                        className="portal-card-icon w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: card.accentDot }}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-[15.5px] font-semibold leading-snug m-0" style={{ color: 'var(--text-primary)' }}>
                          {card.title}
                        </h2>
                        <div className="text-[11px] tracking-wide mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                          {card.subtitle}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 shrink-0 opacity-35 group-hover:opacity-90 transition-all" style={{ color: 'var(--accent)' }} />
                  </div>
                  <p className="text-[12.5px] leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
                    {card.description}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-[11px]" style={{ borderColor: 'var(--border-hairline)' }}>
                  <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: card.accentDot }} />
                    <span>{card.metric}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md font-mono text-[10.5px]" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}>
                    {card.badge}
                  </span>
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
            <button
              type="button"
              onClick={() => onOpenLexMode('chains')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer bg-transparent border-0"
              style={{ color: 'var(--text-muted)' }}
            >
              <GitBranch className="w-3 h-3" />
              <span>{t('反切系聯', 'Fanqie Chains')}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenLexMode('rhymes')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md cursor-pointer bg-transparent border-0"
              style={{ color: 'var(--text-muted)' }}
            >
              <Grid3X3 className="w-3 h-3" />
              <span>{t('105 韻圖', 'Rhyme Chart')}</span>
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
                style={{
                  backgroundColor: 'var(--bg-card)',
                  border: '1px solid var(--border-hairline)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                }}
              >
                <div
                  className="portal-card-icon w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: tool.accentDot }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[13.5px] font-semibold leading-snug m-0 truncate" style={{ color: 'var(--text-primary)' }}>
                      {tool.title}
                    </h3>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-25 group-hover:opacity-85 transition-opacity" style={{ color: 'var(--accent)' }} />
                  </div>
                  <p className="text-[11.5px] leading-snug m-0 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                    {tool.description}
                  </p>
                  <div className="text-[10.5px] font-mono pt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {tool.meta}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Friendly Links Footer */}
      <footer className="pt-4 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium">{t('西夏學數位友站與開源致謝：', 'Tangut Digital Resources:')}</span>
          {FRIENDLY_LINKS.map((lk) => (
            <a
              key={lk.url}
              href={lk.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 no-underline hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>{lk.label}</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          ))}
        </div>
      </footer>
    </div>
  );
}
