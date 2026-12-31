import { useState, type FormEvent } from 'react';
import {
  Archive,
  BookMarked,
  BookOpen,
  BookOpenText,
  GitBranch,
  Grid3X3,
  Keyboard,
  PenTool,
  ScrollText,
  Search,
  Sparkles,
  Type,
} from 'lucide-react';
import { PROJECT_STATS } from '../generated/projectStats';
import { useI18n } from '../i18n';

export type StaticTabId =
  | 'overview'
  | 'dict'
  | 'buddhist'
  | 'verbs'
  | 'wenhai'
  | 'classics'
  | 'reader'
  | 'ime'
  | 'converter'
  | 'catalog'
  | 'draw'
  | 'chains'
  | 'rhymes';

interface ModuleCard {
  id: Exclude<StaticTabId, 'overview'>;
  zh: string;
  en: string;
  descZh: string;
  descEn: string;
  metric: string;
  icon: typeof BookOpen;
}

export function StaticOverviewPanel({
  onOpenTab,
  onQuickSearch,
}: {
  onOpenTab: (tab: StaticTabId) => void;
  onQuickSearch: (query: string) => void;
}) {
  const { t } = useI18n();
  const [quickQuery, setQuickQuery] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch(quickQuery.trim() || '𗫂');
  };

  const modules: ModuleCard[] = [
    {
      id: 'dict',
      zh: '西夏文綜合詞典',
      en: 'General Tangut Lexicon',
      descZh: '韓小忙《西夏文詞典》× 李范文《夏漢字典》分片檢索與萊比錫例句預標註',
      descEn: 'Sharded Han Xiaomang & Li Fanwen dictionary with inline Leipzig pre-glosses',
      metric: `${PROJECT_STATS.counts.hanEntries.toLocaleString()} entries`,
      icon: BookOpen,
    },
    {
      id: 'buddhist',
      zh: '西夏語佛教詞彙庫',
      en: 'Tangut Buddhist Lexicon',
      descZh: '夏・漢・梵・藏四語對照佛典術語與文獻用例庫',
      descEn: 'Quadrilingual Tangut–Chinese–Sanskrit–Tibetan Buddhist terminology',
      metric: `${PROJECT_STATS.counts.buddhistEntries.toLocaleString()} terms`,
      icon: BookOpen,
    },
    {
      id: 'verbs',
      zh: '西夏語動詞檢索',
      en: 'Tangut Verbinator',
      descZh: 'Stem A/B 詞幹交替、人稱一致與配價框架檢索',
      descEn: 'Stem A/B alternations, agreement morphology, and valency frames',
      metric: `${PROJECT_STATS.counts.verbEntries.toLocaleString()} verbs`,
      icon: Sparkles,
    },
    {
      id: 'wenhai',
      zh: '《文海》刻本與小字釋義',
      en: 'Wenhai Woodblock Facsimile',
      descZh: '俄藏《文海》韻書原典分析、反切構形與原刊小字釋義',
      descEn: 'Woodblock rhyme dictionary analysis, fanqie, and glyph structure',
      metric: `${PROJECT_STATS.counts.wenhaiEntries.toLocaleString()} entries`,
      icon: ScrollText,
    },
    {
      id: 'classics',
      zh: '西夏古籍與《居庸關》',
      en: 'Classics & Juyongguan',
      descZh: '《碎金》《類林》《俄藏15》與居庸關雲台多語石刻對勘',
      descEn: 'Suijin, Leilin, Ezang 15 & Juyongguan multi-script parallel inscription',
      metric: '4 editions',
      icon: BookMarked,
    },
    {
      id: 'reader',
      zh: '雙語學術論文精讀示範',
      en: 'Bilingual Academic Reader',
      descZh: '開放獲取西夏學雙語論文（Ma 2025 JAOS）對照與註腳連動',
      descEn: 'Open-access bilingual philology reading demo (Ma 2025 JAOS)',
      metric: 'Ma 2025',
      icon: BookOpenText,
    },
    {
      id: 'catalog',
      zh: '存世西夏文獻總目録',
      en: 'Extant Manuscript Catalog',
      descZh: '支援西里爾↔拉丁同形館藏號互通檢索與學術引文複製',
      descEn: 'Shelfmark search with Cyrillic↔Latin normalization & BibTeX citations',
      metric: `${PROJECT_STATS.counts.catalogBaseEntries.toLocaleString()}+ items`,
      icon: Archive,
    },
    {
      id: 'ime',
      zh: '在線西夏文輸入法',
      en: 'Online Tangut IME',
      descZh: '四角號碼、部首、筆畫與擬音零後端輸入全部 Unicode 西夏字',
      descEn: 'Zero-backend four-corner, radical, and reading input for 6,175 glyphs',
      metric: `${PROJECT_STATS.counts.charEntries.toLocaleString()} glyphs`,
      icon: Keyboard,
    },
    {
      id: 'converter',
      zh: '西夏古舊字體轉碼器',
      en: 'Legacy Font Converter',
      descZh: '景永時（JYS）/ TW / XMXH / L08 與標準 Unicode 雙向無損轉換',
      descEn: 'Lossless bidirectional conversion between JYS / TW / XMXH / L08 and Unicode',
      metric: '4 schemes',
      icon: Type,
    },
    {
      id: 'draw',
      zh: '手寫查字 v2',
      en: 'Tangut Handwriting v2',
      descZh: '瀏覽器端 WebWorker 筆跡特徵比對與形近字推薦',
      descEn: 'In-browser WebWorker stroke-shape matching for handwritten Tangut',
      metric: 'Offline AI',
      icon: PenTool,
    },
    {
      id: 'chains',
      zh: '反切系聯圖譜',
      en: 'Fanqie Chains',
      descZh: '探索《文海》聲母反切上字與韻母反切下字的系聯網絡',
      descEn: 'Explore Wenhai initial and final fanqie linkage graphs',
      metric: 'Graph',
      icon: GitBranch,
    },
    {
      id: 'rhymes',
      zh: '《文海》韻圖',
      en: 'Wenhai Rhyme Chart',
      descZh: '平上聲一百零五韻與聲類對照表，點擊即時發聲與跳轉',
      descEn: 'Interactive 105-rhyme table with CHIMERA WASM pronunciation',
      metric: '105 rhymes',
      icon: Grid3X3,
    },
  ];

  return (
    <div className="space-y-6">
      <section
        className="rounded-2xl p-6 border space-y-4"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="space-y-1.5">
          <div className="text-xs font-mono uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            Vyutpatti · Open-Source Tangut Philology Platform · v{PROJECT_STATS.appVersion}
          </div>
          <h1 className="text-2xl font-bold m-0 tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {t('西夏語數位語文學統一工作台', 'Unified Tangut Digital Philology Workbench')}
          </h1>
          <p className="text-sm m-0 max-w-3xl" style={{ color: 'var(--text-secondary)' }}>
            {t(
              '一套 React + TypeScript 單一核心同時驅動桌面版、雲端版與 GitHub Pages 零後端線上版。按需延遲載入詞典分片與 CHIMERA WASM 擬音引擎，極速首屏載入。',
              'One unified React + TypeScript core powering Desktop, Cloud Run, and zero-backend GitHub Pages with strictly lazy-loaded webdata shards and CHIMERA WASM synthesis.',
            )}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 max-w-xl">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              placeholder={t('快速查西夏字、GX 擬音或漢義（如 𗫂、tja、佛）…', 'Quick lookup: Tangut glyph, GX reading, or gloss…')}
              className="w-full rounded-xl pl-9 pr-3 py-2 text-sm border focus:outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-hairline)' }}
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          >
            {t('檢索綜合詞典', 'Search Lexicon')}
          </button>
        </form>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => onOpenTab(mod.id)}
              className="text-left rounded-2xl p-4 border transition cursor-pointer hover:shadow-sm space-y-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
                  <Icon className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  {t(mod.zh, mod.en)}
                </span>
                <span className="font-mono text-[10.5px] px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                  {mod.metric}
                </span>
              </div>
              <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {t(mod.descZh, mod.descEn)}
              </p>
            </button>
          );
        })}
      </section>
    </div>
  );
}
