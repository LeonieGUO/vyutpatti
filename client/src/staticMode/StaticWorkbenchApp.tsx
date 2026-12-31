import { lazy, Suspense, useEffect, useReducer } from 'react';
import { Archive, ArrowLeft, ArrowRight, ArrowUp, BookMarked, BookOpen, BookOpenText, Command, GitBranch, Home, Keyboard, Loader2, ScrollText, Type } from 'lucide-react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PROJECT_STATS } from '../generated/projectStats';
import { I18nProvider, LanguageSwitcher, useI18n } from '../i18n';
import type { StudyBucketKey } from '../types';
import { StaticCommandPalette } from './StaticCommandPalette';
import type { LexiconModeId } from './StaticLexiconWorkspace';
import { StaticOverviewPanel, type StaticTabId } from './StaticOverviewPanel';
import { recordOnlineStudyTick } from './StaticStudyTimeSection';

const StaticLexiconWorkspace = lazy(() => import('./StaticLexiconWorkspace').then((m) => ({ default: m.StaticLexiconWorkspace })));
const StaticClassicsPanel = lazy(() => import('./StaticClassicsPanel').then((m) => ({ default: m.StaticClassicsPanel })));
const StaticSyntaxPanel = lazy(() => import('./StaticSyntaxPanel').then((m) => ({ default: m.StaticSyntaxPanel })));
const StaticReaderDemoPanel = lazy(() => import('./StaticReaderDemoPanel').then((m) => ({ default: m.StaticReaderDemoPanel })));
const StaticConverterPanel = lazy(() => import('./StaticConverterPanel').then((m) => ({ default: m.StaticConverterPanel })));
const StaticImePanel = lazy(() => import('./StaticImePanel').then((m) => ({ default: m.StaticImePanel })));
const StaticCatalogPanel = lazy(() => import('./StaticCatalogPanel').then((m) => ({ default: m.StaticCatalogPanel })));
const StaticCollationPage = lazy(() => import('./StaticCollationPage').then((m) => ({ default: m.StaticCollationPage })));

type ThemeId = 'obsidian' | 'ivory' | 'sepia';

const LEX_MODE_ALIASES: Record<string, LexiconModeId> = {
  general: 'general', buddhist: 'buddhist', verbs: 'verbs', verbinator: 'verbs',
  wenhai: 'wenhai', chains: 'chains', rhymes: 'rhymes', chart: 'rhymes',
  draw: 'draw', radical: 'radical', similar: 'similar', chinese: 'chinese',
};

const TAB_ALIASES: Record<string, StaticTabId> = {
  overview: 'overview', home: 'overview', dict: 'dict', lexicon: 'dict',
  classics: 'classics', corpus: 'classics', syntax: 'syntax', ud: 'syntax',
  catalog: 'catalog', ime: 'ime', converter: 'converter', reader: 'reader', collation: 'collation',
};

function readInitialRoute(): { tab: StaticTabId; lexMode: LexiconModeId; query: string } {
  if (typeof window === 'undefined') return { tab: 'overview', lexMode: 'general', query: '' };
  const sp = new URLSearchParams(window.location.search);
  const hashParts = window.location.hash.replace(/^#/, '').split('?');
  const hashMain = (hashParts[0] || '').toLowerCase();
  const hashParams = new URLSearchParams(hashParts[1] || '');
  const rawTab = (sp.get('tab') || hashMain || '').toLowerCase();
  const subTab = (hashParams.get('tab') || sp.get('mode') || '').toLowerCase();
  const query = sp.get('q') || hashParams.get('q') || '';
  if (rawTab && LEX_MODE_ALIASES[rawTab]) return { tab: 'dict', lexMode: LEX_MODE_ALIASES[rawTab], query };
  return { tab: (rawTab && TAB_ALIASES[rawTab]) || 'overview', lexMode: (subTab && LEX_MODE_ALIASES[subTab]) || 'general', query };
}

function readInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return 'obsidian';
  const saved = window.localStorage.getItem('vyutpatti_theme');
  return saved === 'ivory' || saved === 'sepia' || saved === 'obsidian' ? saved : 'obsidian';
}

function tabToStudyBucket(tab: StaticTabId): StudyBucketKey {
  if (tab === 'reader') return 'reader';
  if (tab === 'dict') return 'lexicon';
  if (tab === 'classics' || tab === 'collation') return 'corpus';
  if (tab === 'syntax') return 'gloss_syntax';
  return 'tools';
}

interface State {
  tab: StaticTabId;
  lexMode: LexiconModeId;
  query: string;
  imeCode: string;
  converterText: string;
  theme: ThemeId;
  cmdOpen: boolean;
  showTop: boolean;
  history: StaticTabId[];
  historyIdx: number;
}

type Action =
  | { type: 'SET_TAB'; tab: StaticTabId }
  | { type: 'NAV_BACK' }
  | { type: 'NAV_FORWARD' }
  | { type: 'SET_LEX'; mode: LexiconModeId; query?: string }
  | { type: 'SET_QUERY'; query: string }
  | { type: 'OPEN_IME'; code: string }
  | { type: 'SEND_TO_CONVERTER'; text: string }
  | { type: 'SET_THEME'; theme: ThemeId }
  | { type: 'SET_CMD'; open: boolean }
  | { type: 'SET_SHOW_TOP'; show: boolean };

function pushTab(state: State, nextTab: StaticTabId): Pick<State, 'tab' | 'history' | 'historyIdx'> {
  if (state.history[state.historyIdx] === nextTab) return { tab: nextTab, history: state.history, historyIdx: state.historyIdx };
  const next = [...state.history.slice(0, state.historyIdx + 1), nextTab].slice(-60);
  return { tab: nextTab, history: next, historyIdx: next.length - 1 };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SET_TAB': return { ...state, ...pushTab(state, action.tab) };
    case 'NAV_BACK': return state.historyIdx > 0 ? { ...state, historyIdx: state.historyIdx - 1, tab: state.history[state.historyIdx - 1] } : state;
    case 'NAV_FORWARD': return state.historyIdx < state.history.length - 1 ? { ...state, historyIdx: state.historyIdx + 1, tab: state.history[state.historyIdx + 1] } : state;
    case 'SET_LEX': return { ...state, ...pushTab(state, 'dict'), lexMode: action.mode, query: action.query !== undefined ? action.query : state.query };
    case 'SET_QUERY': return { ...state, query: action.query };
    case 'OPEN_IME': return { ...state, ...pushTab(state, 'ime'), imeCode: action.code };
    case 'SEND_TO_CONVERTER': return { ...state, ...pushTab(state, 'converter'), converterText: action.text };
    case 'SET_THEME': return { ...state, theme: action.theme };
    case 'SET_CMD': return { ...state, cmdOpen: action.open };
    case 'SET_SHOW_TOP': return { ...state, showTop: action.show };
  }
}

function StaticWorkbenchShell() {
  const { t } = useI18n();
  const initial = readInitialRoute();
  const [state, dispatch] = useReducer(reducer, {
    tab: initial.tab,
    lexMode: initial.lexMode,
    query: initial.query,
    imeCode: '',
    converterText: '',
    theme: readInitialTheme(),
    cmdOpen: false,
    showTop: false,
    history: [initial.tab],
    historyIdx: 0,
  });

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    try {
      window.localStorage.setItem('vyutpatti_theme', state.theme);
    } catch {
      // ignore
    }
  }, [state.theme]);

  useEffect(() => {
    if (state.tab === 'overview') return;
    const bucket = tabToStudyBucket(state.tab);
    const id = window.setInterval(() => {
      if (!document.hidden) recordOnlineStudyTick(bucket, 15);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [state.tab]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        dispatch({ type: 'SET_CMD', open: !state.cmdOpen });
      } else if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); dispatch({ type: 'NAV_BACK' }); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); dispatch({ type: 'NAV_FORWARD' }); }
      }
    };
    const onScroll = () => dispatch({ type: 'SET_SHOW_TOP', show: window.scrollY > 360 });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [state.cmdOpen]);

  const navTabs: Array<{ id: StaticTabId; zh: string; en: string; icon: typeof Home }> = [
    { id: 'overview', zh: '首頁', en: 'Home', icon: Home },
    { id: 'dict', zh: '字詞檢索', en: 'Lexicon', icon: BookOpen },
    { id: 'classics', zh: '語料庫', en: 'Corpus', icon: BookMarked },
    { id: 'syntax', zh: 'UD 句法', en: 'UD Syntax', icon: GitBranch },
    { id: 'catalog', zh: '文獻目錄', en: 'Catalog', icon: Archive },
    { id: 'ime', zh: '輸入法', en: 'IME', icon: Keyboard },
    { id: 'converter', zh: '轉碼器', en: 'Converter', icon: Type },
    { id: 'reader', zh: '閱讀器', en: 'Reader', icon: BookOpenText },
    { id: 'collation', zh: '圖版對校', en: 'Collation', icon: ScrollText },
  ];

  const themes: Array<{ id: ThemeId; zh: string; en: string }> = [
    { id: 'obsidian', zh: '曜石', en: 'Obsidian' },
    { id: 'ivory', zh: '宣紙', en: 'Ivory' },
    { id: 'sepia', zh: '羊皮', en: 'Sepia' },
  ];

  return (
    <div className="min-h-screen flex flex-col relative" style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-primary)' }}>
      <div className="bg-stage" aria-hidden="true">
        <div className="bg-manuscript" />
        <div className="bg-aurora" />
      </div>

      <header
        className="sticky top-0 z-30 border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => dispatch({ type: 'SET_TAB', tab: 'overview' })} className="font-semibold tracking-tight text-sm cursor-pointer bg-transparent border-0 p-0" style={{ color: 'var(--accent)' }}>
            Vyutpatti
          </button>
          <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono" style={{ backgroundColor: 'var(--status-verified-bg)', color: 'var(--status-verified-fg)' }}>
            v{PROJECT_STATS.appVersion}
          </span>
          <div className="flex items-center gap-0.5">
            <button type="button" disabled={state.historyIdx <= 0} onClick={() => dispatch({ type: 'NAV_BACK' })} className="p-1 rounded-md border-0 bg-transparent cursor-pointer disabled:opacity-25 disabled:cursor-default" style={{ color: 'var(--text-secondary)' }} title={t('退回上一頁（快捷鍵 Alt + ←）', 'Back (Alt + ←)')} aria-label={t('退回上一頁', 'Back')}>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button type="button" disabled={state.historyIdx >= state.history.length - 1} onClick={() => dispatch({ type: 'NAV_FORWARD' })} className="p-1 rounded-md border-0 bg-transparent cursor-pointer disabled:opacity-25 disabled:cursor-default" style={{ color: 'var(--text-secondary)' }} title={t('前進下一頁（快捷鍵 Alt + →）', 'Forward (Alt + →)')} aria-label={t('前進下一頁', 'Forward')}>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1" aria-label="Primary navigation">
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = state.tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-static-tab={item.id}
                onClick={() => dispatch({ type: 'SET_TAB', tab: item.id })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs cursor-pointer transition"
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
        </nav>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-cmd-palette-trigger="1"
            onClick={() => dispatch({ type: 'SET_CMD', open: true })}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
            title={t('全局指令面板 (⌘K)', 'Command Palette (⌘K)')}
          >
            <Command className="w-3 h-3" /><span>K</span>
          </button>

          <div className="inline-flex rounded-lg border overflow-hidden text-[11px]" style={{ borderColor: 'var(--border-hairline)' }} role="group" aria-label={t('主題切換', 'Theme Switcher')}>
            {themes.map((th) => (
              <button
                key={th.id}
                type="button"
                data-theme-btn={th.id}
                onClick={() => dispatch({ type: 'SET_THEME', theme: th.id })}
                className="px-2 py-1 cursor-pointer border-0"
                style={{
                  backgroundColor: state.theme === th.id ? 'var(--accent-soft)' : 'var(--bg-card)',
                  color: state.theme === th.id ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {t(th.zh, th.en)}
              </button>
            ))}
          </div>

          <LanguageSwitcher />
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Suspense fallback={<div className="py-16 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}><Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} /><span>{t('載入靜態模組中…', 'Loading static module…')}</span></div>}>
          {state.tab === 'overview' && (
            <StaticOverviewPanel
              onOpenTab={(tab) => dispatch({ type: 'SET_TAB', tab })}
              onOpenLexMode={(mode) => dispatch({ type: 'SET_LEX', mode })}
              onQuickSearch={(query) => dispatch({ type: 'SET_LEX', mode: 'general', query })}
              onOpenCmdPalette={() => dispatch({ type: 'SET_CMD', open: true })}
            />
          )}
          {state.tab === 'dict' && (
            <StaticLexiconWorkspace
              mode={state.lexMode}
              query={state.query}
              onChangeMode={(mode) => dispatch({ type: 'SET_LEX', mode })}
              onChangeQuery={(query) => dispatch({ type: 'SET_QUERY', query })}
            />
          )}
          {state.tab === 'classics' && <StaticClassicsPanel />}
          {state.tab === 'syntax' && <StaticSyntaxPanel />}
          {state.tab === 'catalog' && <StaticCatalogPanel />}
          {state.tab === 'ime' && (
            <StaticImePanel
              initialQuery={state.imeCode}
              onSelectChar={(q) => dispatch({ type: 'SET_LEX', mode: 'general', query: q })}
              onSendToConverter={(text) => dispatch({ type: 'SEND_TO_CONVERTER', text })}
            />
          )}
          {state.tab === 'converter' && (
            <StaticConverterPanel
              initialInput={state.converterText}
              onLookupText={(q) => dispatch({ type: 'SET_LEX', mode: 'general', query: q })}
            />
          )}
          {state.tab === 'reader' && <StaticReaderDemoPanel />}
          {state.tab === 'collation' && <StaticCollationPage onOpenClassics={() => dispatch({ type: 'SET_TAB', tab: 'classics' })} />}
        </Suspense>
      </main>

      {state.showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-5 right-5 z-40 p-2.5 rounded-full border cursor-pointer shadow-lg"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-accent)', color: 'var(--accent)' }}
          aria-label={t('回到頂部', 'Back to top')}
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      <StaticCommandPalette
        open={state.cmdOpen}
        onClose={() => dispatch({ type: 'SET_CMD', open: false })}
        onOpenTab={(tab) => dispatch({ type: 'SET_TAB', tab })}
        onOpenLexMode={(mode) => dispatch({ type: 'SET_LEX', mode })}
        onQuickLookup={(query) => dispatch({ type: 'SET_LEX', mode: 'general', query })}
      />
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
