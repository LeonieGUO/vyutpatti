import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Archive,
  BookMarked,
  BookOpen,
  BookOpenText,
  GitBranch,
  Grid3X3,
  Home,
  Keyboard,
  Loader2,
  PenTool,
  ScrollText,
  Sparkles,
  Type,
} from 'lucide-react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PROJECT_STATS } from '../generated/projectStats';
import { I18nProvider, LanguageSwitcher, useI18n } from '../i18n';
import {
  loadTangutBuddhistLexicon,
  type TangutBuddhistStore,
} from '../utils/tangutBuddhistLexicon';
import { loadTangutVerbDict, type TangutVerbStore } from '../utils/tangutVerbDict';
import { StaticOverviewPanel, type StaticTabId } from './StaticOverviewPanel';

const StaticShardedDictPanel = lazy(() =>
  import('./StaticShardedDictPanel').then((m) => ({ default: m.StaticShardedDictPanel })),
);
const TangutBuddhistLexiconPanel = lazy(() =>
  import('../components/TangutBuddhistLexiconPanel').then((m) => ({
    default: m.TangutBuddhistLexiconPanel,
  })),
);
const TangutVerbDictPanel = lazy(() =>
  import('../components/TangutVerbDictPanel').then((m) => ({
    default: m.TangutVerbDictPanel,
  })),
);
const TangutWenhaiPanel = lazy(() =>
  import('../components/TangutWenhaiPanel').then((m) => ({
    default: m.TangutWenhaiPanel,
  })),
);
const StaticClassicsPanel = lazy(() =>
  import('./StaticClassicsPanel').then((m) => ({ default: m.StaticClassicsPanel })),
);
const StaticReaderDemoPanel = lazy(() =>
  import('./StaticReaderDemoPanel').then((m) => ({ default: m.StaticReaderDemoPanel })),
);
const TangutHandwritingPanel = lazy(() =>
  import('../components/TangutHandwritingPanel').then((m) => ({
    default: m.TangutHandwritingPanel,
  })),
);
const TangutFanqieChainsPanel = lazy(() =>
  import('../components/TangutFanqieChainsPanel').then((m) => ({
    default: m.TangutFanqieChainsPanel,
  })),
);
const TangutRhymeChartPanel = lazy(() =>
  import('../components/TangutRhymeChartPanel').then((m) => ({
    default: m.TangutRhymeChartPanel,
  })),
);
const StaticConverterPanel = lazy(() =>
  import('./StaticConverterPanel').then((m) => ({ default: m.StaticConverterPanel })),
);
const StaticImePanel = lazy(() =>
  import('./StaticImePanel').then((m) => ({ default: m.StaticImePanel })),
);
const StaticCatalogPanel = lazy(() =>
  import('./StaticCatalogPanel').then((m) => ({ default: m.StaticCatalogPanel })),
);

const VALID_TABS = new Set<StaticTabId>([
  'overview',
  'dict',
  'buddhist',
  'verbs',
  'wenhai',
  'classics',
  'reader',
  'ime',
  'converter',
  'catalog',
  'draw',
  'chains',
  'rhymes',
]);

const HASH_TAB_ALIASES: Record<string, StaticTabId> = {
  lexicon: 'dict',
  dict: 'dict',
  buddhist: 'buddhist',
  verbinator: 'verbs',
  verbs: 'verbs',
  wenhai: 'wenhai',
  corpus: 'classics',
  classics: 'classics',
  reader: 'reader',
  ime: 'ime',
  converter: 'converter',
  catalog: 'catalog',
  draw: 'draw',
  chains: 'chains',
  rhymes: 'rhymes',
};

function readInitialTab(): StaticTabId {
  if (typeof window === 'undefined') return 'overview';
  const raw = new URLSearchParams(window.location.search).get('tab') as StaticTabId | null;
  if (raw && VALID_TABS.has(raw)) return raw;
  const hashRaw = window.location.hash.replace(/^#/, '').split('?')[0].toLowerCase();
  if (hashRaw && HASH_TAB_ALIASES[hashRaw]) return HASH_TAB_ALIASES[hashRaw];
  return 'overview';
}

function readInitialQuery(): string {
  if (typeof window === 'undefined') return '';
  const fromSearch = new URLSearchParams(window.location.search).get('q');
  if (fromSearch) return fromSearch;
  const hashQuery = window.location.hash.split('?')[1];
  return hashQuery ? new URLSearchParams(hashQuery).get('q') || '' : '';
}

function StaticWorkbenchShell() {
  const { t } = useI18n();
  const [tab, setTab] = useState<StaticTabId>(readInitialTab);
  const [query, setQuery] = useState(readInitialQuery);
  const [buddhistStore, setBuddhistStore] = useState<TangutBuddhistStore | null>(null);
  const [verbStore, setVerbStore] = useState<TangutVerbStore | null>(null);

  useEffect(() => {
    let active = true;
    if (tab === 'buddhist' && !buddhistStore) {
      void loadTangutBuddhistLexicon().then((s) => {
        if (active && s) setBuddhistStore(s);
      });
    } else if (tab === 'verbs' && !verbStore) {
      void loadTangutVerbDict().then((s) => {
        if (active && s) setVerbStore(s);
      });
    }
    return () => {
      active = false;
    };
  }, [tab, buddhistStore, verbStore]);

  const tabs: Array<{ id: StaticTabId; zh: string; en: string; icon: typeof BookOpen }> = [
    { id: 'overview', zh: '總覽', en: 'Overview', icon: Home },
    { id: 'dict', zh: '綜合詞典', en: 'Lexicon', icon: BookOpen },
    { id: 'buddhist', zh: `佛教詞彙庫 (${PROJECT_STATS.counts.buddhistEntries})`, en: `Buddhist (${PROJECT_STATS.counts.buddhistEntries})`, icon: BookOpen },
    { id: 'verbs', zh: `動詞 (${PROJECT_STATS.counts.verbEntries})`, en: `Verbs (${PROJECT_STATS.counts.verbEntries})`, icon: Sparkles },
    { id: 'wenhai', zh: '文海', en: 'Wenhai', icon: ScrollText },
    { id: 'classics', zh: '古籍與居庸關', en: 'Classics', icon: BookMarked },
    { id: 'reader', zh: '雙語示範', en: 'Reader', icon: BookOpenText },
    { id: 'ime', zh: '輸入法', en: 'IME', icon: Keyboard },
    { id: 'converter', zh: '轉碼', en: 'Converter', icon: Type },
    { id: 'catalog', zh: '目錄', en: 'Catalog', icon: Archive },
    { id: 'draw', zh: '手寫', en: 'Draw', icon: PenTool },
    { id: 'chains', zh: '反切鏈', en: 'Chains', icon: GitBranch },
    { id: 'rhymes', zh: '韻圖', en: 'Rhymes', icon: Grid3X3 },
  ];

  const handleJump = (q: string) => {
    setQuery(q);
    setTab('dict');
  };

  return (
    <div
      className="min-h-screen flex flex-col relative"
      style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}
    >
      <div className="bg-stage" aria-hidden="true">
        <div className="bg-manuscript" />
        <div className="bg-aurora" />
      </div>
      <header
        className="sticky top-0 z-30 border-b px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className="font-semibold tracking-tight text-sm cursor-pointer bg-transparent border-0 p-0"
            style={{ color: 'var(--accent)' }}
          >
            Vyutpatti · Tangut Philology Workbench
          </button>
          <span
            className="px-2 py-0.5 rounded-full text-[10.5px] font-mono"
            style={{
              backgroundColor: 'var(--status-verified-bg)',
              color: 'var(--status-verified-fg)',
            }}
          >
            v{PROJECT_STATS.appVersion}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-static-tab={item.id}
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs cursor-pointer transition"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  border: `1px solid ${active ? 'var(--border-accent)' : 'transparent'}`,
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t(item.zh, item.en)}</span>
              </button>
            );
          })}
          <LanguageSwitcher />
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Suspense
          fallback={
            <div
              className="py-16 flex items-center justify-center gap-2 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
              <span>{t('載入靜態模組中…', 'Loading static module…')}</span>
            </div>
          }
        >
          {tab === 'overview' && (
            <StaticOverviewPanel onOpenTab={setTab} onQuickSearch={handleJump} />
          )}
          {tab === 'dict' && <StaticShardedDictPanel initialQuery={query} />}
          {tab === 'buddhist' && (
            <TangutBuddhistLexiconPanel
              store={buddhistStore}
              initialQuery={query}
              onJumpToLexicon={handleJump}
              onSendToGloss={handleJump}
            />
          )}
          {tab === 'verbs' && (
            <TangutVerbDictPanel
              store={verbStore}
              initialQuery={query}
              onJumpToLexicon={handleJump}
              onSendToGloss={handleJump}
            />
          )}
          {tab === 'wenhai' && (
            <TangutWenhaiPanel externalQuery={query} onJumpToLexicon={handleJump} />
          )}
          {tab === 'classics' && <StaticClassicsPanel />}
          {tab === 'reader' && <StaticReaderDemoPanel />}
          {tab === 'ime' && <StaticImePanel onSelectChar={handleJump} />}
          {tab === 'converter' && <StaticConverterPanel />}
          {tab === 'catalog' && <StaticCatalogPanel />}
          {tab === 'draw' && (
            <TangutHandwritingPanel onSelectChar={handleJump} onSendToGloss={handleJump} />
          )}
          {tab === 'chains' && <TangutFanqieChainsPanel onSelectChar={handleJump} />}
          {tab === 'rhymes' && <TangutRhymeChartPanel onSelectChar={handleJump} />}
        </Suspense>
      </main>
    </div>
  );
}

function StaticWorkbenchApp() {
  return (
    <ErrorBoundary scopeLabel="Vyutpatti Static">
      <I18nProvider>
        <StaticWorkbenchShell />
      </I18nProvider>
    </ErrorBoundary>
  );
}

export default StaticWorkbenchApp;
