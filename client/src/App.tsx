import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  AlignLeft,
  BookCheck,
  BookOpen,
  BookOpenText,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileUp,
  GitBranch,
  Globe,
  Home,
  Keyboard,
  Languages,
  Library,
  Loader2,
  Minimize2,
  MoreHorizontal,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  ScrollText,
  Search,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Type,
  X,
  Zap,
} from 'lucide-react';
import {
  addFolderLink,
  createFolder,
  createTagApi,
  deleteDocument,
  deleteFolder,
  deleteFolderLink,
  deleteParagraphApi,
  deleteTagApi,
  fetchAppUpdateStatus,
  fetchDocument,
  fetchDocuments,
  fetchFolders,
  fetchNotesHub,
  fetchSettings,
  fetchStorageInfo,
  fetchStyleGuide,
  fetchTags,
  formatDocumentHmst,
  generateDocumentOutline,
  generateParagraphLeipzigGlossApi,
  getExportUrl,
  moveDocumentToFolder,
  optimizeDocumentLayoutApi,
  renameDocument,
  renameFolder,
  reorderDocumentsApi,
  reorderFoldersApi,
  saveDocumentReadingProgress,
  saveManualDocumentOutline,
  streamSsePost,
  switchStorageDirectory,
  triggerSyncNow,
  updateDocumentTagsApi,
  updateParagraph,
  updateParagraphDetailed,
  updateSettings,
  updateTagApi,
} from './api';
import { BottomUtilityBar } from './components/BottomUtilityBar';
import { FloatingKbAssistant } from './components/FloatingKbAssistant';
import { FootnoteSidePanel } from './components/FootnoteSidePanel';
import { GeminiPanel } from './components/GeminiPanel';
import { HomePortalView } from './components/HomePortalView';
import { LoginGate } from './components/LoginGate';
import { ParagraphCard } from './components/ParagraphCard';
import { ReaderOutlineSidebar } from './components/ReaderOutlineSidebar';
import { ReaderSearchModal } from './components/ReaderSearchModal';
import { Sidebar, type ParagraphFilter } from './components/Sidebar';
import { normalizeForSearch, tokenizeSearchQuery } from './utils/searchNormalize';
import { I18nProvider, LanguageSwitcher, useI18n } from './i18n';
import { useStudyTimeTracker } from './utils/useStudyTimeTracker';
import {
  FALLBACK_SETTINGS,
  findReferencedNoteIdsInText,
  inferFootnoteMeta,
  LAST_OPENED_DOC_KEY,
  OUTLINE_SIDEBAR_OPEN_KEY,
  pickFreshestProgress,
  readLocalProgress,
  writeLocalProgress,
} from './utils/readerHelpers';

// Code-split secondary workspace views & modals to keep initial bundle lean
const DwBlogsView = lazy(() =>
  import('./components/DwBlogsView').then((m) => ({ default: m.DwBlogsView })),
);
const GlossStudioView = lazy(() =>
  import('./components/GlossStudioView').then((m) => ({ default: m.GlossStudioView })),
);
const KnowledgeBaseView = lazy(() =>
  import('./components/KnowledgeBaseView').then((m) => ({ default: m.KnowledgeBaseView })),
);
const LiteratureReviewView = lazy(() =>
  import('./components/LiteratureReviewView').then((m) => ({ default: m.LiteratureReviewView })),
);
const NotesHubView = lazy(() =>
  import('./components/NotesHubView').then((m) => ({ default: m.NotesHubView })),
);
const PhoneticGlossaryModal = lazy(() =>
  import('./components/PhoneticGlossaryModal').then((m) => ({ default: m.PhoneticGlossaryModal })),
);
const TangutConverterView = lazy(() =>
  import('./components/TangutConverterView').then((m) => ({ default: m.TangutConverterView })),
);
const TangutImeView = lazy(() =>
  import('./components/TangutImeView').then((m) => ({ default: m.TangutImeView })),
);
const TangutCorpusView = lazy(() =>
  import('./components/TangutCorpusView').then((m) => ({ default: m.TangutCorpusView })),
);
const ManuscriptCollationView = lazy(() =>
  import('./components/ManuscriptCollationView').then((m) => ({
    default: m.ManuscriptCollationView,
  })),
);
const TangutLexiconLookupView = lazy(() =>
  import('./components/TangutLexiconLookupView').then((m) => ({ default: m.TangutLexiconLookupView })),
);
const TangutCatalogView = lazy(() =>
  import('./components/TangutCatalogView').then((m) => ({ default: m.TangutCatalogView })),
);
const SyntaxWorkbenchView = lazy(() =>
  import('./components/SyntaxWorkbenchView').then((m) => ({ default: m.SyntaxWorkbenchView })),
);
const ImportModal = lazy(() =>
  import('./components/ImportModal').then((m) => ({ default: m.ImportModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const StyleGuideModal = lazy(() =>
  import('./components/StyleGuideModal').then((m) => ({ default: m.StyleGuideModal })),
);
const TagManagerModal = lazy(() =>
  import('./components/TagManagerModal').then((m) => ({ default: m.TagManagerModal })),
);
const UsageModal = lazy(() =>
  import('./components/UsageModal').then((m) => ({ default: m.UsageModal })),
);
const AppUpdateModal = lazy(() =>
  import('./components/AppUpdateModal').then((m) => ({ default: m.AppUpdateModal })),
);
const ZeroTokenBridgeModal = lazy(() =>
  import('./components/ZeroTokenBridgeModal').then((m) => ({ default: m.ZeroTokenBridgeModal })),
);

function LazyViewFallback() {
  return (
    <div
      className="h-full min-h-[240px] flex items-center justify-center gap-2 text-xs"
      style={{ color: 'var(--text-muted)' }}
    >
      <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
      <span>載入模組中…</span>
    </div>
  );
}
import {
  getTagStyle,
  type AppLanguage,
  type AppSettings,
  type AppUpdateStatus,
  type BridgeTaskRecord,
  type DocumentRecord,
  type DocumentSummary,
  type FolderRecord,
  type FootnoteEntry,
  type NotesMap,
  type OutlineItem,
  type ParagraphNotes,
  type ReadingProgress,
  type StyleGuideRecord,
  type TagRecord,
  type TutorMode,
} from './types';

function AppWorkspace({
  onServerLangLoaded,
  registerPersistLang,
}: {
  onServerLangLoaded: (lang: AppLanguage) => void;
  registerPersistLang: (fn: (next: AppLanguage) => void) => void;
}) {
  const { t } = useI18n();
  const [authChecking, setAuthChecking] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(true);

  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [appUpdateStatus, setAppUpdateStatus] = useState<AppUpdateStatus | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const serverLangSyncedRef = useRef(false);

  // Background check for GitHub updates on local desktop installs (4s after mount + every 30 min)
  useEffect(() => {
    if (!authenticated || authChecking) return;
    let cancelled = false;
    const runCheck = () => {
      void fetchAppUpdateStatus(false)
        .then((st) => {
          if (!cancelled) setAppUpdateStatus(st);
        })
        .catch(() => {});
    };
    const initialTimer = window.setTimeout(runCheck, 4000);
    const interval = window.setInterval(runCheck, 30 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [authenticated, authChecking]);

  useEffect(() => {
    if (!serverLangSyncedRef.current && (settings.appLanguage === 'en' || settings.appLanguage === 'zh')) {
      serverLangSyncedRef.current = true;
      onServerLangLoaded(settings.appLanguage);
    }
  }, [settings.appLanguage, onServerLangLoaded]);

  useEffect(() => {
    registerPersistLang((next: AppLanguage) => {
      setSettings((prev) => ({ ...prev, appLanguage: next }));
      if (authenticated || !authRequired) {
        void updateSettings({ appLanguage: next }).catch(() => {});
      }
    });
  }, [authenticated, authRequired, registerPersistLang]);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [tags, setTags] = useState<TagRecord[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentRecord | null>(null);
  const [notes, setNotes] = useState<NotesMap>({});
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [styleGuideOpen, setStyleGuideOpen] = useState(false);
  const [styleGuide, setStyleGuide] = useState<StyleGuideRecord | null>(null);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [bridgeInitialTask, setBridgeInitialTask] = useState<BridgeTaskRecord | null>(null);
  const [docTagPickerOpen, setDocTagPickerOpen] = useState(false);
  const [quickTagDraft, setQuickTagDraft] = useState('');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [outlineSidebarOpen, setOutlineSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem(OUTLINE_SIDEBAR_OPEN_KEY);
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch {
      // ignore
    }
    return false;
  });
  const [focusMode, setFocusMode] = useState(false);
  const [tangutMenuOpen, setTangutMenuOpen] = useState(false);
  const [docToolsMenuOpen, setDocToolsMenuOpen] = useState(false);
  const [leftPaneWidth, setLeftPaneWidth] = useState(276);
  const [rightPaneWidth, setRightPaneWidth] = useState(340);
  const [resizingPane, setResizingPane] = useState<'left' | 'right' | null>(null);
  const [generatingOutline, setGeneratingOutline] = useState(false);
  const [outlineError, setOutlineError] = useState('');
  const [retryCountdownSec, setRetryCountdownSec] = useState<number | null>(null);
  const [currentVisibleParaId, setCurrentVisibleParaId] = useState<string | null>(null);
  const [restoredToast, setRestoredToast] = useState<{
    paragraphIndex: number;
    paragraphId: string;
  } | null>(null);

  const readerMainRef = useRef<HTMLElement | null>(null);
  const isRestoringScrollRef = useRef(false);
  const explicitJumpTargetRef = useRef<{ docId: string; paragraphId: string } | null>(null);
  const autoOutlineAttemptedRef = useRef<Set<string>>(new Set());
  const outlineRetryCountRef = useRef<Record<string, number>>({});
  const outlineRetryPausedRef = useRef<Set<string>>(new Set());
  const outlineFailedDocsRef = useRef<Set<string>>(new Set());
  const outlineRetryIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollSpyRafRef = useRef<number | null>(null);
  const restoredToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestProgressRef = useRef<{
    docId: string;
    paragraphId: string;
    paragraphIndex: number;
    scrollRatio: number;
  } | null>(null);

  type MainViewId =
    | 'home'
    | 'reader'
    | 'corpus'
    | 'collation'
    | 'syntax'
    | 'lexicon'
    | 'catalog'
    | 'converter'
    | 'ime'
    | 'dw-blogs'
    | 'kb'
    | 'notes'
    | 'gloss'
    | 'review';

  const [mainView, setMainView] = useState<MainViewId>('home');
  const [lexiconPrefillQuery, setLexiconPrefillQuery] = useState('');

  // Track active reading & workspace study time (idle-aware, persisted in Vyutpatti-Library/study_time.json)
  useStudyTimeTracker({
    view: mainView,
    docId: activeDoc?.id,
    docTitle: activeDoc?.title,
    docAuthor: activeDoc?.authors,
  });
  const [navHistory, setNavHistory] = useState<Array<{ view: MainViewId; docId: string | null }>>([
    { view: 'home', docId: null },
  ]);
  const [navIndex, setNavIndex] = useState(0);
  const isReplayingNavRef = useRef(false);
  const [glossPresetMode, setGlossPresetMode] = useState<'tangut' | 'other' | undefined>(undefined);
  const [glossPrefillText, setGlossPrefillText] = useState<string>('');
  const [glossingParaIds, setGlossingParaIds] = useState<Record<string, boolean>>({});
  const [notesHubCounts, setNotesHubCounts] = useState({ total: 0, standalone: 0 });
  const [activeParagraphId, setActiveParagraphId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [footnotePanelOpen, setFootnotePanelOpen] = useState(false);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const userClosedFootnotesRef = useRef(false);
  const [formattingHmst, setFormattingHmst] = useState(false);
  const [optimizingLayout, setOptimizingLayout] = useState(false);
  const [layoutOptimizeToast, setLayoutOptimizeToast] = useState('');
  const [copiedCitation, setCopiedCitation] = useState(false);
  const [phoneticModalOpen, setPhoneticModalOpen] = useState(false);
  const [showPhoneticOverlay, setShowPhoneticOverlay] = useState(true);
  const [editingHeaderTitle, setEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState('');
  const [detectedGDrivePath, setDetectedGDrivePath] = useState<string | null>(null);
  const [dismissedGDriveBanner, setDismissedGDriveBanner] = useState(false);
  const [autoBindingGDrive, setAutoBindingGDrive] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [readerSearchOpen, setReaderSearchOpen] = useState(false);
  const [readerSearchInitialQuery, setReaderSearchInitialQuery] = useState('');
  const [readerSearchInitialScope, setReaderSearchInitialScope] = useState<'all' | 'metadata' | 'fulltext'>('all');

  const openReaderSearch = useCallback(
    (initialQuery = '', scope: 'all' | 'metadata' | 'fulltext' = 'all') => {
      setReaderSearchInitialQuery(initialQuery);
      setReaderSearchInitialScope(scope);
      setReaderSearchOpen(true);
    },
    [],
  );

  useEffect(() => {
    const onGlobalSearchShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setReaderSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '.') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
      } else if (e.key === 'Escape' && focusMode && !readerSearchOpen) {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onGlobalSearchShortcut);
    return () => window.removeEventListener('keydown', onGlobalSearchShortcut);
  }, [focusMode, readerSearchOpen]);

  const startPaneResize = useCallback(
    (side: 'left' | 'right', e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = side === 'left' ? leftPaneWidth : rightPaneWidth;
      setResizingPane(side);
      const onMove = (ev: MouseEvent) => {
        const delta = ev.clientX - startX;
        if (side === 'left') {
          setLeftPaneWidth(Math.min(420, Math.max(220, startWidth + delta)));
        } else {
          setRightPaneWidth(Math.min(520, Math.max(280, startWidth - delta)));
        }
      };
      const onUp = () => {
        setResizingPane(null);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [leftPaneWidth, rightPaneWidth],
  );
  const [filter, setFilter] = useState<ParagraphFilter>('all');

  const [importOpen, setImportOpen] = useState(false);
  const [importDefaultFolderId, setImportDefaultFolderId] = useState<string | undefined>(undefined);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [droppedConverterFile, setDroppedConverterFile] = useState<File | null>(null);
  const [windowDragActive, setWindowDragActive] = useState(false);
  const importOpenRef = useRef(false);
  const mainViewRef = useRef(mainView);
  const dragHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Real-time multi-device sync state (SSE /api/events)
  const [syncRevision, setSyncRevision] = useState(0);
  const [syncState, setSyncState] = useState<'connected' | 'syncing' | 'reconnecting'>('connected');
  const activeDocIdRef = useRef<string | null>(null);
  const translatingRef = useRef(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Floating selection quick-ask popover
  const [selectionPopover, setSelectionPopover] = useState<{
    paragraphId: string;
    text: string;
    x: number;
    y: number;
  } | null>(null);

  const [pendingTutorReq, setPendingTutorReq] = useState<{
    mode: TutorMode;
    selectedText?: string;
    autoPrompt?: string;
    nonce: number;
  } | null>(null);

  // Batch translation state (PDF or Raw Text section continuation)
  const [translating, setTranslating] = useState(false);
  const [translateStatus, setTranslateStatus] = useState('');
  const [translatePreview, setTranslatePreview] = useState('');
  const [translateError, setTranslateError] = useState('');
  const translateAbortRef = useRef<AbortController | null>(null);

  // Record view & document transitions into Back/Forward navigation history
  useEffect(() => {
    if (isReplayingNavRef.current) {
      isReplayingNavRef.current = false;
      return;
    }
    const snap = { view: mainView, docId: mainView === 'reader' ? activeDoc?.id ?? null : null };
    setNavHistory((prev) => {
      const cur = prev[navIndex];
      if (cur && cur.view === snap.view && cur.docId === snap.docId) {
        return prev;
      }
      const next = [...prev.slice(0, navIndex + 1), snap].slice(-60);
      setNavIndex(next.length - 1);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mainView, activeDoc?.id]);

  const applyNavSnapshot = useCallback(
    async (snap: { view: MainViewId; docId: string | null }) => {
      isReplayingNavRef.current = true;
      setMainView(snap.view);
      if (snap.view === 'reader' && snap.docId && snap.docId !== activeDocIdRef.current) {
        try {
          const { document: doc, notes: docNotes } = await fetchDocument(snap.docId);
          setActiveDoc(doc);
          setNotes(docNotes);
          activeDocIdRef.current = doc.id;
        } catch {
          // ignore if deleted
        }
      }
    },
    [],
  );

  const canGoBack = navIndex > 0;
  const canGoForward = navIndex < navHistory.length - 1;

  const handleNavBack = useCallback(() => {
    if (navIndex <= 0) return;
    const nextIdx = navIndex - 1;
    setNavIndex(nextIdx);
    void applyNavSnapshot(navHistory[nextIdx]);
  }, [applyNavSnapshot, navHistory, navIndex]);

  const handleNavForward = useCallback(() => {
    if (navIndex >= navHistory.length - 1) return;
    const nextIdx = navIndex + 1;
    setNavIndex(nextIdx);
    void applyNavSnapshot(navHistory[nextIdx]);
  }, [applyNavSnapshot, navHistory, navIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleNavBack();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNavForward();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleNavBack, handleNavForward]);

  // Apply theme & typography CSS variables whenever settings change
  useEffect(() => {
    const activeTheme =
      settings.theme === 'ivory' || settings.theme === 'sepia' ? settings.theme : 'obsidian';
    document.documentElement.setAttribute('data-theme', activeTheme);
    const root = document.documentElement.style;
    root.setProperty('--reader-font-size', `${settings.fontSize || 17}px`);
    root.setProperty('--reader-line-height', String(settings.lineHeight || 1.85));
    const f = settings.customFonts;
    if (f) {
      // Always place unicode-range-scoped Tibetan, Devanagari & Tangut fonts first so complex script shaping is never hijacked
      const tib = f.tibetan.replace(/['"]?Noto Serif Tibetan['"]?\s*,?\s*/gi, '').trim() || "'Kailasa', 'QomolangmaUme'";
      root.setProperty(
        '--font-source-stack',
        `'VyutpattiTibetan', 'VyutpattiDevanagari', 'TangutN4694', ${f.latin}, ${f.devanagari}, ${tib}, ${f.tangut}, ${f.cjk}, serif`,
      );
      root.setProperty(
        '--font-zh-stack',
        `'VyutpattiTibetan', 'VyutpattiDevanagari', 'TangutN4694', ${f.cjk}, ${f.latin}, ${f.devanagari}, ${tib}, ${f.tangut}, serif`,
      );
    }
  }, [settings]);

  const refreshNotesCounts = useCallback(async () => {
    try {
      const hub = await fetchNotesHub();
      setNotesHubCounts({
        total: hub.counts.total,
        standalone: hub.counts.standalone,
      });
    } catch {
      // ignore
    }
  }, []);

  const loadLibrary = useCallback(
    async (selectDocId?: string, options?: { deferActiveDoc?: boolean }) => {
      const [list, folderList, tagList] = await Promise.all([
        fetchDocuments(),
        fetchFolders().catch(() => null),
        fetchTags().catch(() => null),
      ]);
      setDocuments(list);
      if (folderList) setFolders(folderList);
      if (tagList) setTags(tagList);
      void fetchStyleGuide().then(setStyleGuide).catch(() => {});
      void refreshNotesCounts();

      if (options?.deferActiveDoc && !selectDocId) {
        return;
      }

      let rememberedDocId: string | undefined;
      if (!selectDocId) {
        try {
          const stored = localStorage.getItem(LAST_OPENED_DOC_KEY);
          if (stored && list.some((d) => d.id === stored)) {
            rememberedDocId = stored;
          }
        } catch {
          // ignore
        }
      }

      const targetId = selectDocId || rememberedDocId || list[0]?.id;
      if (targetId) {
        const { document, notes: loadedNotes } = await fetchDocument(targetId);
        setActiveDoc(document);
        setNotes(loadedNotes);
        const saved = pickFreshestProgress(document.readingProgress, readLocalProgress(document.id));
        const initialParaId =
          saved && document.paragraphs.some((p) => p.id === saved.paragraphId)
            ? saved.paragraphId
            : document.paragraphs[0]?.id || null;
        setActiveParagraphId((prev) =>
          prev && document.paragraphs.some((p) => p.id === prev) ? prev : initialParaId,
        );
        setCurrentVisibleParaId(initialParaId);
      } else {
        setActiveDoc(null);
        setNotes({});
        setActiveParagraphId(null);
        setCurrentVisibleParaId(null);
      }
    },
    [refreshNotesCounts],
  );

  // Lazy-load the last opened document only when entering the Reader view
  useEffect(() => {
    if (mainView !== 'reader' || activeDoc || documents.length === 0) return;
    let cancelled = false;
    let rememberedDocId: string | undefined;
    try {
      const stored = localStorage.getItem(LAST_OPENED_DOC_KEY);
      if (stored && documents.some((d) => d.id === stored)) {
        rememberedDocId = stored;
      }
    } catch {
      // ignore
    }
    const targetId = rememberedDocId || documents[0]?.id;
    if (!targetId) return;
    void fetchDocument(targetId)
      .then(({ document, notes: loadedNotes }) => {
        if (cancelled) return;
        setActiveDoc(document);
        setNotes(loadedNotes);
        const saved = pickFreshestProgress(document.readingProgress, readLocalProgress(document.id));
        const initialParaId =
          saved && document.paragraphs.some((p) => p.id === saved.paragraphId)
            ? saved.paragraphId
            : document.paragraphs[0]?.id || null;
        setActiveParagraphId((prev) =>
          prev && document.paragraphs.some((p) => p.id === prev) ? prev : initialParaId,
        );
        setCurrentVisibleParaId(initialParaId);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mainView, activeDoc, documents]);

  useEffect(() => {
    void (async () => {
      // Run auth status in parallel with initial library/settings load to eliminate startup waterfall on localhost
      const authPromise = fetch('/api/auth/status')
        .then(async (res) =>
          res.ok ? ((await res.json()) as { authRequired?: boolean; authenticated?: boolean }) : null,
        )
        .catch(() => null);
      const settingsPromise = fetchSettings().catch(() => null);
      const libPromise = loadLibrary(undefined, { deferActiveDoc: true }).catch(() => {});

      const st = await authPromise;
      if (st) {
        setAuthRequired(Boolean(st.authRequired));
        setAuthenticated(Boolean(st.authenticated));
      }
      setAuthChecking(false);

      if (st?.authRequired && !st?.authenticated) {
        return;
      }

      const [loadedSettings] = await Promise.all([settingsPromise, libPromise]);
      if (loadedSettings) setSettings(loadedSettings);
    })();
  }, [loadLibrary]);

  const handleLoginSuccess = async () => {
    setAuthenticated(true);
    await Promise.all([
      fetchSettings()
        .then(setSettings)
        .catch(() => {
          // ignore
        }),
      loadLibrary(undefined, { deferActiveDoc: true }),
    ]);
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthenticated(false);
  };

  useEffect(() => {
    activeDocIdRef.current = activeDoc?.id || null;
    if (activeDoc?.id) {
      try {
        localStorage.setItem(LAST_OPENED_DOC_KEY, activeDoc.id);
      } catch {
        // ignore
      }
    }
  }, [activeDoc?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(OUTLINE_SIDEBAR_OPEN_KEY, outlineSidebarOpen ? '1' : '0');
    } catch {
      // ignore
    }
  }, [outlineSidebarOpen]);

  const flushReadingProgress = useCallback((keepalive = false) => {
    if (progressSaveTimerRef.current) {
      clearTimeout(progressSaveTimerRef.current);
      progressSaveTimerRef.current = null;
    }
    const pending = latestProgressRef.current;
    if (!pending) return;
    latestProgressRef.current = null;
    void saveDocumentReadingProgress(
      pending.docId,
      {
        paragraphId: pending.paragraphId,
        paragraphIndex: pending.paragraphIndex,
        scrollRatio: pending.scrollRatio,
      },
      keepalive,
    ).catch(() => {});
  }, []);

  // Flush reading progress on tab hide / window close so position is never lost
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        flushReadingProgress(true);
      }
    };
    const onUnload = () => flushReadingProgress(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [flushReadingProgress]);

  const recordReadingPosition = useCallback(
    (docId: string, paragraphId: string, paragraphIndex: number, scrollRatio: number) => {
      const progress: ReadingProgress = {
        paragraphId,
        paragraphIndex,
        scrollRatio,
        updatedAt: new Date().toISOString(),
      };
      writeLocalProgress(docId, progress);
      latestProgressRef.current = { docId, paragraphId, paragraphIndex, scrollRatio };

      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, readingProgress: progress } : d)),
      );

      if (progressSaveTimerRef.current) clearTimeout(progressSaveTimerRef.current);
      progressSaveTimerRef.current = setTimeout(() => {
        flushReadingProgress(false);
      }, 1200);
    },
    [flushReadingProgress],
  );

  const handleReaderScroll = useCallback(() => {
    if (mainView !== 'reader' || !activeDoc || isRestoringScrollRef.current) return;
    if (scrollSpyRafRef.current !== null) return;

    scrollSpyRafRef.current = requestAnimationFrame(() => {
      scrollSpyRafRef.current = null;
      const container = readerMainRef.current;
      if (!container || !activeDoc) return;

      const containerTop = container.getBoundingClientRect().top;
      const articles = container.querySelectorAll<HTMLElement>('article[data-para-id]');
      if (articles.length === 0) return;

      let visibleEl: HTMLElement = articles[0];
      for (const el of articles) {
        const relTop = el.getBoundingClientRect().top - containerTop;
        if (relTop <= 130) {
          visibleEl = el;
        } else {
          break;
        }
      }

      const pid = visibleEl.dataset.paraId;
      const pidx = Number(visibleEl.dataset.paraIndex || '0');
      if (!pid) return;

      setCurrentVisibleParaId((prev) => (prev === pid ? prev : pid));

      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const scrollRatio = maxScroll > 0 ? Math.min(1, Math.max(0, container.scrollTop / maxScroll)) : 0;
      recordReadingPosition(activeDoc.id, pid, Number.isFinite(pidx) ? pidx : 0, scrollRatio);
    });
  }, [activeDoc, mainView, recordReadingPosition]);

  // Restore last reading position whenever opening a document or returning to Reader view
  useEffect(() => {
    if (mainView !== 'reader' || !activeDoc || activeDoc.paragraphs.length === 0) return;

    const docId = activeDoc.id;
    const explicit = explicitJumpTargetRef.current;
    if (explicit && explicit.docId === docId) {
      explicitJumpTargetRef.current = null;
      isRestoringScrollRef.current = true;
      const targetPid = explicit.paragraphId;
      const timer = setTimeout(() => {
        const el = document.getElementById(`para-${targetPid}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setActiveParagraphId(targetPid);
        setCurrentVisibleParaId(targetPid);
        setTimeout(() => {
          isRestoringScrollRef.current = false;
        }, 400);
      }, 90);
      return () => clearTimeout(timer);
    }

    const saved = pickFreshestProgress(activeDoc.readingProgress, readLocalProgress(docId));
    const hasSavedTarget =
      saved &&
      activeDoc.paragraphs.some((p) => p.id === saved.paragraphId) &&
      (saved.paragraphIndex > 0 || (saved.scrollRatio ?? 0) > 0.03);

    isRestoringScrollRef.current = true;
    const timer = setTimeout(() => {
      const container = readerMainRef.current;
      if (hasSavedTarget && saved && container) {
        const el = document.getElementById(`para-${saved.paragraphId}`);
        if (el) {
          const offsetTop =
            el.getBoundingClientRect().top -
            container.getBoundingClientRect().top +
            container.scrollTop -
            20;
          container.scrollTo({ top: Math.max(0, offsetTop), behavior: 'auto' });
          setActiveParagraphId(saved.paragraphId);
          setCurrentVisibleParaId(saved.paragraphId);
          setRestoredToast({
            paragraphIndex: saved.paragraphIndex,
            paragraphId: saved.paragraphId,
          });
          if (restoredToastTimerRef.current) clearTimeout(restoredToastTimerRef.current);
          restoredToastTimerRef.current = setTimeout(() => {
            setRestoredToast(null);
          }, 4200);
        }
      } else if (container) {
        container.scrollTo({ top: 0, behavior: 'auto' });
        const firstId = activeDoc.paragraphs[0]?.id || null;
        setCurrentVisibleParaId(firstId);
      }
      setTimeout(() => {
        isRestoringScrollRef.current = false;
      }, 250);
    }, 60);

    return () => clearTimeout(timer);
    // Only run when switching active document or returning to reader view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, mainView]);

  const clearOutlineRetryTimer = useCallback(() => {
    if (outlineRetryIntervalRef.current) {
      clearInterval(outlineRetryIntervalRef.current);
      outlineRetryIntervalRef.current = null;
    }
    setRetryCountdownSec(null);
  }, []);

  const handleCancelAutoRetry = useCallback(() => {
    clearOutlineRetryTimer();
    if (activeDocIdRef.current) {
      outlineRetryPausedRef.current.add(activeDocIdRef.current);
    }
  }, [clearOutlineRetryTimer]);

  const handleGenerateAiOutline = useCallback(
    async (docId?: string, forceManualClick = false) => {
      const targetId = docId || activeDoc?.id;
      if (!targetId || generatingOutline) return;

      clearOutlineRetryTimer();
      if (forceManualClick) {
        outlineRetryPausedRef.current.delete(targetId);
        outlineRetryCountRef.current[targetId] = 0;
      }

      setGeneratingOutline(true);
      setOutlineError('');
      try {
        const res = await generateDocumentOutline(targetId, {
          model: settings.translationModel || 'gemini-4-hydrogen',
        });
        outlineFailedDocsRef.current.delete(targetId);
        outlineRetryCountRef.current[targetId] = 0;
        if (activeDocIdRef.current === targetId) {
          setActiveDoc(res.document);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'AI 章節結構識別失敗。';
        setOutlineError(msg);
        outlineFailedDocsRef.current.add(targetId);

        const isMissingKey = /API Key/i.test(msg);
        const attemptsSoFar = outlineRetryCountRef.current[targetId] || 0;
        const retryDelaysSec = [15, 45, 90];

        if (
          !isMissingKey &&
          settings.hasApiKey &&
          !outlineRetryPausedRef.current.has(targetId) &&
          attemptsSoFar < retryDelaysSec.length &&
          activeDocIdRef.current === targetId
        ) {
          const delaySec = retryDelaysSec[attemptsSoFar];
          outlineRetryCountRef.current[targetId] = attemptsSoFar + 1;
          let remaining = delaySec;
          setRetryCountdownSec(remaining);
          outlineRetryIntervalRef.current = setInterval(() => {
            remaining -= 1;
            if (activeDocIdRef.current !== targetId || outlineRetryPausedRef.current.has(targetId)) {
              clearOutlineRetryTimer();
              return;
            }
            if (remaining <= 0) {
              clearOutlineRetryTimer();
              if (document.visibilityState === 'visible' && navigator.onLine !== false) {
                void handleGenerateAiOutline(targetId, false);
              }
            } else {
              setRetryCountdownSec(remaining);
            }
          }, 1000);
        }
      } finally {
        setGeneratingOutline(false);
      }
    },
    [
      activeDoc?.id,
      clearOutlineRetryTimer,
      generatingOutline,
      settings.hasApiKey,
      settings.translationModel,
    ],
  );

  const handleSaveManualOutline = useCallback(
    async (nextOutline: OutlineItem[]) => {
      if (!activeDoc) return;
      const targetId = activeDoc.id;
      clearOutlineRetryTimer();
      setOutlineError('');
      outlineFailedDocsRef.current.delete(targetId);
      outlineRetryPausedRef.current.add(targetId);

      // Optimistic UI update
      setActiveDoc((prev) =>
        prev && prev.id === targetId
          ? { ...prev, outline: nextOutline, outlineManuallyEdited: true }
          : prev,
      );

      const res = await saveManualDocumentOutline(targetId, nextOutline);
      if (activeDocIdRef.current === targetId) {
        setActiveDoc(res.document);
      }
    },
    [activeDoc, clearOutlineRetryTimer],
  );

  // Opportunistic auto-retry when network reconnects or user returns to tab after a failed outline
  useEffect(() => {
    const maybeRetryCurrent = () => {
      const targetId = activeDocIdRef.current;
      if (
        mainView !== 'reader' ||
        !targetId ||
        !settings.hasApiKey ||
        generatingOutline ||
        translating ||
        !outlineFailedDocsRef.current.has(targetId) ||
        outlineRetryPausedRef.current.has(targetId) ||
        activeDoc?.outlineManuallyEdited
      ) {
        return;
      }
      if (outlineRetryIntervalRef.current) return; // already counting down
      void handleGenerateAiOutline(targetId, false);
    };

    const onOnline = () => maybeRetryCurrent();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        maybeRetryCurrent();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    activeDoc?.outlineManuallyEdited,
    generatingOutline,
    handleGenerateAiOutline,
    mainView,
    settings.hasApiKey,
    translating,
  ]);

  // Clear countdown timer when switching documents or unmounting
  useEffect(() => {
    clearOutlineRetryTimer();
    return () => clearOutlineRetryTimer();
  }, [activeDoc?.id, clearOutlineRetryTimer]);

  // Auto-recognize chapter/subsection hierarchy once on first open when API Key is configured
  useEffect(() => {
    if (
      mainView !== 'reader' ||
      !activeDoc ||
      !settings.hasApiKey ||
      generatingOutline ||
      translating ||
      activeDoc.outlineManuallyEdited ||
      activeDoc.paragraphs.length < 3 ||
      (activeDoc.outline && activeDoc.outline.length > 0) ||
      autoOutlineAttemptedRef.current.has(activeDoc.id)
    ) {
      return;
    }
    autoOutlineAttemptedRef.current.add(activeDoc.id);
    void handleGenerateAiOutline(activeDoc.id, false);
  }, [
    activeDoc,
    mainView,
    settings.hasApiKey,
    generatingOutline,
    translating,
    handleGenerateAiOutline,
  ]);

  useEffect(() => {
    translatingRef.current = translating;
  }, [translating]);

  useEffect(() => {
    importOpenRef.current = importOpen;
  }, [importOpen]);

  useEffect(() => {
    mainViewRef.current = mainView;
  }, [mainView]);

  // Freeze-proof global file drag-and-drop (uses 350ms dragover heartbeat so overlay can NEVER get stuck)
  useEffect(() => {
    const isExternalFileDrag = (e: DragEvent): boolean => {
      const dt = e.dataTransfer;
      if (!dt) return false;
      const types = Array.from(dt.types || []);
      if (!types.includes('Files')) return false;
      const items = Array.from(dt.items || []);
      if (items.length > 0 && !items.some((i) => i.kind === 'file')) return false;
      return true;
    };

    const dismissOverlay = () => {
      if (dragHideTimerRef.current) {
        clearTimeout(dragHideTimerRef.current);
        dragHideTimerRef.current = null;
      }
      setWindowDragActive(false);
    };

    const onDragOver = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      setSelectionPopover(null);
      if (!importOpenRef.current) {
        setWindowDragActive(true);
      }
      if (dragHideTimerRef.current) clearTimeout(dragHideTimerRef.current);
      dragHideTimerRef.current = setTimeout(() => {
        setWindowDragActive(false);
        dragHideTimerRef.current = null;
      }, 350);
    };

    const onDrop = (e: DragEvent) => {
      dismissOverlay();
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        if (mainViewRef.current === 'converter' && !importOpenRef.current) {
          setDroppedConverterFile(file);
        } else {
          setDroppedFile(file);
          setImportOpen(true);
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissOverlay();
    };

    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', dismissOverlay);
    window.addEventListener('blur', dismissOverlay);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      dismissOverlay();
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', dismissOverlay);
      window.removeEventListener('blur', dismissOverlay);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Real-Time Multi-Device Sync (SSE /api/events + wake-up visibility resync)
  useEffect(() => {
    if (!authenticated || authChecking) return;

    const pullLatest = async (kind: string, changedDocId?: string) => {
      try {
        setSyncState('syncing');
        const [list, folderList, tagList] = await Promise.all([
          fetchDocuments(),
          fetchFolders().catch(() => null),
          fetchTags().catch(() => null),
        ]);
        setDocuments(list);
        if (folderList) setFolders(folderList);
        if (tagList) setTags(tagList);
        void refreshNotesCounts();

        const currentId = activeDocIdRef.current;
        if (
          currentId &&
          !translatingRef.current &&
          (kind === 'all' ||
            kind === 'notes' ||
            (kind === 'document' && (!changedDocId || changedDocId === currentId)))
        ) {
          if (list.some((d) => d.id === currentId)) {
            const { document, notes: loadedNotes } = await fetchDocument(currentId);
            setActiveDoc(document);
            setNotes(loadedNotes);
          }
        }
        setSyncRevision((r) => r + 1);
      } catch {
        // ignore transient errors
      } finally {
        setSyncState('connected');
      }
    };

    const es = new EventSource('/api/events');

    es.onopen = () => {
      setSyncState('connected');
    };

    es.addEventListener('sync', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          kind?: string;
          docId?: string;
        };
        void pullLatest(data.kind || 'all', data.docId);
      } catch {
        void pullLatest('all');
      }
    });

    es.addEventListener('status', (ev) => {
      try {
        const st = JSON.parse((ev as MessageEvent).data) as {
          cloudBucketSync?: { state?: string };
        };
        if (st.cloudBucketSync?.state === 'syncing') {
          setSyncState('syncing');
        } else {
          setSyncState('connected');
        }
      } catch {
        // ignore
      }
    });

    es.onerror = () => {
      setSyncState('reconnecting');
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pullLatest('all');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      es.close();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authenticated, authChecking, refreshNotesCounts]);

  // Auto-scan for newly mounted Google Drive & refresh library on window focus (picks up inbox/ auto-imports)
  useEffect(() => {
    if (!authenticated || authChecking) return;
    const checkCloud = async () => {
      try {
        const info = await fetchStorageInfo();
        if (info.isDefaultLocal) {
          const gdrive = (info.detectedCloudDrives || []).find(
            (d) => d.provider === 'google-drive',
          );
          setDetectedGDrivePath(gdrive ? gdrive.suggestedPath : null);
        } else {
          setDetectedGDrivePath(null);
        }
      } catch {
        // ignore
      }
    };
    void checkCloud();
    const timer = setInterval(() => void checkCloud(), 30_000);
    const onFocus = () => {
      void checkCloud();
      void fetchDocuments().then(setDocuments).catch(() => {});
    };
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [authenticated, authChecking]);

  // Dismiss selection popover on click outside or scroll
  useEffect(() => {
    const clear = () => setSelectionPopover(null);
    window.addEventListener('scroll', clear, true);
    return () => window.removeEventListener('scroll', clear, true);
  }, []);

  const handleSelectDocument = async (id: string) => {
    flushReadingProgress(false);
    setSelectionPopover(null);
    setTranslateError('');
    setOutlineError('');
    setRestoredToast(null);
    setEditingHeaderTitle(false);
    setDocToolsMenuOpen(false);
    setMainView('reader');
    if (typeof window !== 'undefined' && window.innerWidth < 1680 && outlineSidebarOpen) {
      setSidebarOpen(false);
    }
    const { document, notes: loadedNotes } = await fetchDocument(id);
    setActiveDoc(document);
    setNotes(loadedNotes);
    const saved = pickFreshestProgress(document.readingProgress, readLocalProgress(document.id));
    const initialParaId =
      saved && document.paragraphs.some((p) => p.id === saved.paragraphId)
        ? saved.paragraphId
        : document.paragraphs[0]?.id || null;
    setActiveParagraphId(initialParaId);
    setCurrentVisibleParaId(initialParaId);
    setFilter('all');
    setSearchQuery('');
  };

  const handleRenameDocument = async (docId: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const updated = await renameDocument(docId, trimmed);
    if (activeDoc?.id === docId) {
      setActiveDoc(updated);
    }
    const list = await fetchDocuments();
    setDocuments(list);
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    await loadLibrary(activeDoc?.id === id ? undefined : activeDoc?.id);
  };

  const handleMoveDocumentToFolder = async (docId: string, folderId: string | null) => {
    await moveDocumentToFolder(docId, folderId);
    const list = await fetchDocuments();
    setDocuments(list);
    if (activeDoc?.id === docId) {
      setActiveDoc((prev) => (prev ? { ...prev, folderId: folderId || undefined } : prev));
    }
  };

  const handleReorderFolders = async (orderedIds: string[]) => {
    const byId = new Map(folders.map((f) => [f.id, f]));
    const optimistic = orderedIds
      .map((id) => byId.get(id))
      .filter((f): f is FolderRecord => Boolean(f));
    for (const f of folders) {
      if (!orderedIds.includes(f.id)) optimistic.push(f);
    }
    setFolders(optimistic);
    try {
      const updated = await reorderFoldersApi(orderedIds);
      setFolders(updated);
    } catch {
      const fresh = await fetchFolders();
      setFolders(fresh);
    }
  };

  const handleReorderDocuments = async (orderedIds: string[]) => {
    const byId = new Map(documents.map((d) => [d.id, d]));
    const optimistic: DocumentSummary[] = [];
    for (const id of orderedIds) {
      const doc = byId.get(id);
      if (doc) optimistic.push({ ...doc, sortOrder: optimistic.length });
    }
    for (const d of documents) {
      if (!orderedIds.includes(d.id)) {
        optimistic.push({ ...d, sortOrder: optimistic.length });
      }
    }
    setDocuments(optimistic);
    try {
      const updated = await reorderDocumentsApi(orderedIds);
      setDocuments(updated);
    } catch {
      const fresh = await fetchDocuments();
      setDocuments(fresh);
    }
  };

  const handleCreateFolder = async (name: string) => {
    const updated = await createFolder(name);
    setFolders(updated);
  };

  const handleRenameFolder = async (id: string, name: string) => {
    const updated = await renameFolder(id, name);
    setFolders(updated);
  };

  const handleDeleteFolder = async (id: string) => {
    const updated = await deleteFolder(id);
    setFolders(updated);
    const list = await fetchDocuments();
    setDocuments(list);
  };

  const handleAddFolderLink = async (folderId: string, title: string, url: string) => {
    const updated = await addFolderLink(folderId, { title, url });
    setFolders(updated);
  };

  const handleDeleteFolderLink = async (folderId: string, linkId: string) => {
    const updated = await deleteFolderLink(folderId, linkId);
    setFolders(updated);
  };

  const handleToggleDocTag = async (tagName: string) => {
    if (!activeDoc) return;
    const current = activeDoc.tags || [];
    const nextTags = current.includes(tagName)
      ? current.filter((t) => t !== tagName)
      : [...current, tagName];
    setActiveDoc((prev) => (prev ? { ...prev, tags: nextTags } : prev));
    const res = await updateDocumentTagsApi(activeDoc.id, nextTags);
    setActiveDoc(res.document);
    setTags(res.tags);
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleQuickCreateDocTag = async () => {
    const clean = quickTagDraft.replace(/^#+/, '').trim();
    if (!clean || !activeDoc) return;
    setQuickTagDraft('');
    const current = activeDoc.tags || [];
    const nextTags = current.includes(clean) ? current : [...current, clean];
    const res = await updateDocumentTagsApi(activeDoc.id, nextTags);
    setActiveDoc(res.document);
    setTags(res.tags);
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleCreateTag = async (payload: { name: string; starred?: boolean; color?: string }) => {
    const res = await createTagApi(payload);
    setTags(res.tags);
  };

  const handleUpdateTag = async (
    id: string,
    patch: { name?: string; starred?: boolean; color?: string },
  ) => {
    const res = await updateTagApi(id, patch);
    setTags(res.tags);
    const list = await fetchDocuments();
    setDocuments(list);
    if (activeDoc) {
      const { document } = await fetchDocument(activeDoc.id);
      setActiveDoc(document);
    }
  };

  const handleDeleteTag = async (id: string) => {
    const updated = await deleteTagApi(id);
    setTags(updated);
    const list = await fetchDocuments();
    setDocuments(list);
    if (activeDoc) {
      const { document } = await fetchDocument(activeDoc.id);
      setActiveDoc(document);
    }
  };

  const handleLayoutChange = async (layout: AppSettings['layout']) => {
    setSettings((prev) => ({ ...prev, layout }));
    try {
      await updateSettings({ layout });
    } catch {
      // ignore
    }
  };

  const handleCycleTheme = async () => {
    const order: AppSettings['theme'][] = ['obsidian', 'ivory', 'sepia'];
    const currentIdx = order.indexOf(settings.theme);
    const next = order[(currentIdx === -1 ? 0 : currentIdx + 1) % order.length];
    setSettings((prev) => ({ ...prev, theme: next }));
    try {
      await updateSettings({ theme: next });
    } catch {
      // ignore
    }
  };

  const handleSelectParagraph = (pid: string, openPanel = false) => {
    setActiveParagraphId(pid);
    setCurrentVisibleParaId(pid);
    if (activeDoc) {
      const found = activeDoc.paragraphs.find((p) => p.id === pid);
      if (found) {
        const ratio =
          activeDoc.paragraphs.length > 1
            ? found.index / (activeDoc.paragraphs.length - 1)
            : 0;
        recordReadingPosition(activeDoc.id, pid, found.index, ratio);
      }
    }
    if (openPanel) {
      setPanelOpen(true);
    }
  };

  const handleToggleBookmark = async (pid: string, nextValue: boolean) => {
    if (!activeDoc) return;
    await updateParagraph(activeDoc.id, pid, { bookmarked: nextValue });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) =>
              p.id === pid ? { ...p, bookmarked: nextValue } : p,
            ),
          }
        : prev,
    );
    void refreshNotesCounts();
  };

  const handleSaveUserNote = async (
    pid: string,
    userNote: string,
    tags: string[],
    bookmarked?: boolean,
  ) => {
    if (!activeDoc) return;
    const updatedPara = await updateParagraph(activeDoc.id, pid, {
      userNote,
      tags,
      ...(bookmarked !== undefined ? { bookmarked } : {}),
    });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? updatedPara : p)),
          }
        : prev,
    );
    void refreshNotesCounts();
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleSaveParagraphEdit = async (
    pid: string,
    source: string,
    translation: string,
    syncCorpus = true,
    pageRange?: string,
  ) => {
    if (!activeDoc) return;
    const res = await updateParagraphDetailed(activeDoc.id, pid, {
      source,
      translation,
      syncCorpus,
      pageRange: pageRange !== undefined ? pageRange || null : undefined,
    });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? res.paragraph : p)),
          }
        : prev,
    );
    return res.corpusSync;
  };

  const handleDeleteParagraph = async (pid: string) => {
    if (!activeDoc) return;
    const docId = activeDoc.id;
    const res = await deleteParagraphApi(docId, pid);
    setActiveDoc((prev) =>
      prev && prev.id === docId
        ? {
            ...prev,
            paragraphs: res.paragraphs,
            outline: res.outline,
            readingProgress: res.readingProgress,
          }
        : prev,
    );
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, paragraphCount: res.remainingCount } : d)),
    );
    setNotes((prev) => {
      if (!prev[pid]) return prev;
      const next = { ...prev };
      delete next[pid];
      return next;
    });
    if (activeParagraphId === pid) {
      setActiveParagraphId(res.readingProgress?.paragraphId || res.paragraphs[0]?.id || null);
    }
    void refreshNotesCounts();
  };

  const handleSaveParagraphGlossEdit = async (
    pid: string,
    glossMarkdown: string,
    syncCorpus: boolean,
    verifyGloss = false,
  ) => {
    if (!activeDoc) return;
    const res = await updateParagraphDetailed(activeDoc.id, pid, {
      glossMarkdown,
      syncCorpus,
      verifyGloss,
    });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? res.paragraph : p)),
          }
        : prev,
    );
    return res.corpusSync;
  };

  const handleGenerateParagraphGloss = async (
    pid: string,
    selectedText?: string,
    replace = true,
  ) => {
    if (!activeDoc) return;
    const docId = activeDoc.id;
    setGlossingParaIds((prev) => ({ ...prev, [pid]: true }));
    setTranslateError('');
    try {
      const res = await generateParagraphLeipzigGlossApi(docId, pid, {
        selectedText,
        model: settings.translationModel || 'gemini-4-hydrogen',
        includeSyntaxNote: false,
        replace,
      });
      setActiveDoc((prev) =>
        prev && prev.id === docId
          ? {
              ...prev,
              paragraphs: prev.paragraphs.map((p) => (p.id === pid ? res.paragraph : p)),
            }
          : prev,
      );
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : '萊比錫逐詞標註失敗。');
    } finally {
      setGlossingParaIds((prev) => {
        const next = { ...prev };
        delete next[pid];
        return next;
      });
    }
  };

  const handleClearParagraphGloss = async (pid: string) => {
    if (!activeDoc) return;
    const updatedPara = await updateParagraph(activeDoc.id, pid, { glossMarkdown: null });
    setActiveDoc((prev) =>
      prev
        ? {
            ...prev,
            paragraphs: prev.paragraphs.map((p) => (p.id === pid ? updatedPara : p)),
          }
        : prev,
    );
  };

  const handleThreadUpdated = (paragraphId: string, thread: ParagraphNotes | undefined) => {
    setNotes((prev) => {
      const next = { ...prev };
      if (!thread) delete next[paragraphId];
      else next[paragraphId] = thread;
      return next;
    });
    // Refresh summary counts silently
    void fetchDocuments().then(setDocuments).catch(() => {});
  };

  const handleTextSelected = (paragraphId: string, text: string, rect: DOMRect) => {
    const x = Math.min(Math.max(rect.left + rect.width / 2, 160), window.innerWidth - 180);
    const y = Math.max(rect.top - 10, 68);
    setSelectionPopover({ paragraphId, text, x, y });
  };

  const triggerQuickAskFromSelection = (mode: TutorMode, customPrompt: string) => {
    if (!selectionPopover) return;
    setActiveParagraphId(selectionPopover.paragraphId);
    setPanelOpen(true);
    setPendingTutorReq({
      mode,
      selectedText: selectionPopover.text,
      autoPrompt: customPrompt,
      nonce: Date.now(),
    });
    setSelectionPopover(null);
    window.getSelection()?.removeAllRanges();
  };

  const runNextBatchTranslation = useCallback(
    async (targetDoc: DocumentRecord, translateAll = true) => {
      if (translating) return;
      setTranslating(true);
      setTranslateError('');
      setTranslatePreview('');
      setTranslateStatus('正在連線 Gemini 啟動全文自動分批轉譯…');

      const controller = new AbortController();
      translateAbortRef.current = controller;

      let currentDoc = targetDoc;

      try {
        while (true) {
          const endpoint =
            currentDoc.originType === 'pdf'
              ? `/api/documents/${encodeURIComponent(currentDoc.id)}/translate-pdf-batch`
              : `/api/documents/${encodeURIComponent(currentDoc.id)}/translate-text-batch`;

          let updatedDoc: DocumentRecord | null = null;
          let streamErr = '';

          await streamSsePost(
            endpoint,
            { model: settings.translationModel || 'gemini-4-neon' },
            {
              signal: controller.signal,
              onEvent: (eventName, data) => {
                const payload = data as Record<string, unknown>;
                if (eventName === 'status' && typeof payload.message === 'string') {
                  setTranslateStatus(payload.message);
                } else if (eventName === 'delta' && typeof payload.text === 'string') {
                  setTranslatePreview((prev) => prev + payload.text);
                } else if (eventName === 'done' && payload.document) {
                  updatedDoc = payload.document as DocumentRecord;
                  if (activeDocIdRef.current === updatedDoc.id) {
                    setActiveDoc(updatedDoc);
                    setActiveParagraphId((prev) => prev || updatedDoc?.paragraphs[0]?.id || null);
                  }
                  void fetchDocuments().then(setDocuments);
                } else if (eventName === 'error' && typeof payload.error === 'string') {
                  streamErr = payload.error;
                  setTranslateError(payload.error);
                }
              },
            },
          );

          if (streamErr || !updatedDoc || !translateAll || controller.signal.aborted) {
            break;
          }

          currentDoc = updatedDoc as DocumentRecord;

          // Automatically continue internally for BOTH PDFs (every 5 pages) and Word/Text/URL sections!
          if (currentDoc.originType === 'pdf') {
            const pdf = currentDoc.pdfInfo;
            if (!pdf || pdf.translatedUntilPage >= pdf.totalPages) {
              break;
            }
            const nextStart = pdf.translatedUntilPage + 1;
            const nextEnd = Math.min(pdf.translatedUntilPage + (pdf.pagesPerBatch || 5), pdf.totalPages);
            setTranslatePreview('');
            setTranslateStatus(
              `已完成至第 ${pdf.translatedUntilPage} / ${pdf.totalPages} 頁，自動接續翻譯第 ${nextStart}–${nextEnd} 頁…`,
            );
            await new Promise((r) => setTimeout(r, 350));
            if (controller.signal.aborted) break;
            continue;
          }

          const remainingText =
            currentDoc.textQueue?.remainingSections?.length ??
            currentDoc.textQueue?.remainingCount ??
            0;
          if (currentDoc.originType !== 'text' || remainingText <= 0) {
            break;
          }
          setTranslatePreview('');
          setTranslateStatus(
            `已完成 ${currentDoc.textQueue?.translatedSections || 0} / ${currentDoc.textQueue?.totalSections || 0} 節，自動接續下一節…`,
          );
          await new Promise((r) => setTimeout(r, 350));
          if (controller.signal.aborted) break;
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setTranslateError(err instanceof Error ? err.message : '自動分批翻譯過程發生錯誤，已保存先前譯完的頁面。');
        }
      } finally {
        translateAbortRef.current = null;
        setTranslating(false);
        setTranslateStatus('');
        setTranslatePreview('');
      }
    },
    [translating, settings.translationModel],
  );

  const handleDocumentImported = async (
    doc: DocumentRecord,
    autoTranslateFirstBatch = false,
    translateAll = true,
  ) => {
    setMainView('reader');
    await loadLibrary(doc.id);
    if (autoTranslateFirstBatch) {
      void runNextBatchTranslation(doc, translateAll);
    }
  };

  const handleJumpToDocAndParagraph = async (docId: string, paragraphId?: string) => {
    if (paragraphId) {
      explicitJumpTargetRef.current = { docId, paragraphId };
    }
    setMainView('reader');
    if (activeDoc?.id !== docId) {
      await handleSelectDocument(docId);
    } else if (paragraphId) {
      explicitJumpTargetRef.current = null;
      setTimeout(() => {
        setActiveParagraphId(paragraphId);
        setCurrentVisibleParaId(paragraphId);
        const el = document.getElementById(`para-${paragraphId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  };

  const handleFormatActiveDocHmst = async () => {
    if (!activeDoc || formattingHmst) return;
    setFormattingHmst(true);
    try {
      const res = await formatDocumentHmst(activeDoc.id);
      setActiveDoc(res.document);
      const list = await fetchDocuments();
      setDocuments(list);
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'HMST 引著格式化失敗。');
    } finally {
      setFormattingHmst(false);
    }
  };

  const handleOptimizeActiveDocLayout = async () => {
    if (!activeDoc || optimizingLayout) return;
    setOptimizingLayout(true);
    try {
      const res = await optimizeDocumentLayoutApi(activeDoc.id);
      setActiveDoc(res.document);
      const msg =
        res.changedCount > 0
          ? t(
              `已優化 ${res.changedCount} 段排版${res.tablesAligned > 0 ? `（含 ${res.tablesAligned} 處表格對齊）` : ''}`,
              `Optimized ${res.changedCount} paragraphs${res.tablesAligned > 0 ? ` (${res.tablesAligned} tables aligned)` : ''}`,
            )
          : t('排版與表格已相當整齊', 'Layout & tables are already clean');
      setLayoutOptimizeToast(msg);
      setTimeout(() => setLayoutOptimizeToast(''), 3500);
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : '排版自動整理失敗。');
    } finally {
      setOptimizingLayout(false);
    }
  };

  const handleCopyCitation = async () => {
    if (!activeDoc) return;
    await navigator.clipboard.writeText(activeDoc.citation || activeDoc.title);
    setCopiedCitation(true);
    setTimeout(() => setCopiedCitation(false), 1600);
  };

  const handleJumpToParagraph = (pid: string) => {
    setActiveParagraphId(pid);
    setCurrentVisibleParaId(pid);
    const el = document.getElementById(`para-${pid}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (activeDoc) {
      const found = activeDoc.paragraphs.find((p) => p.id === pid);
      if (found) {
        const ratio =
          activeDoc.paragraphs.length > 1
            ? found.index / (activeDoc.paragraphs.length - 1)
            : 0;
        recordReadingPosition(activeDoc.id, pid, found.index, ratio);
      }
    }
  };

  // Extract structured footnotes & endnotes for the synchronized right-side Footnote box
  const { footnoteEntries, footnoteParaIdSet, knownNoteIds, paraToNoteIds } = useMemo(() => {
    const entries: FootnoteEntry[] = [];
    const fnParaIds = new Set<string>();
    const knownIds = new Set<string>();
    const pToNotes = new Map<string, string[]>();

    if (!activeDoc) {
      return {
        footnoteEntries: entries,
        footnoteParaIdSet: fnParaIds,
        knownNoteIds: knownIds,
        paraToNoteIds: pToNotes,
      };
    }

    let inEndnotesSection = false;
    let seq = 1;

    for (const p of activeDoc.paragraphs) {
      if (
        p.kind === 'heading' &&
        /^(?:endnotes?|notes?|尾注|尾註|注釋|註釋)$/i.test(
          (p.source || p.translation || '').replace(/^#+\s*/, '').trim(),
        )
      ) {
        inEndnotesSection = true;
      }

      const meta = inferFootnoteMeta(p, seq, inEndnotesSection);
      if (meta.isNote) {
        seq += 1;
        fnParaIds.add(p.id);
        knownIds.add(meta.noteId);
        entries.push({
          paragraphId: p.id,
          paragraphIndex: p.index,
          noteId: meta.noteId,
          noteType: meta.noteType,
          source: p.source,
          translation: p.translation,
          pageRange: p.pageRange,
          referencedByParaIds: [],
          referencedByParaIndices: [],
        });
      }
    }

    const entryByNoteId = new Map<string, FootnoteEntry[]>();
    for (const e of entries) {
      const list = entryByNoteId.get(e.noteId) || [];
      list.push(e);
      entryByNoteId.set(e.noteId, list);
    }

    // Link body paragraphs <-> footnote IDs bidirectionally
    for (const p of activeDoc.paragraphs) {
      if (fnParaIds.has(p.id)) continue;
      const refs = findReferencedNoteIdsInText(`${p.source}\n${p.translation}`, knownIds);
      if (refs.length > 0) {
        pToNotes.set(p.id, refs);
        for (const nid of refs) {
          const targets = entryByNoteId.get(nid);
          if (targets) {
            for (const t of targets) {
              if (!t.referencedByParaIds.includes(p.id)) {
                t.referencedByParaIds.push(p.id);
                t.referencedByParaIndices.push(p.index);
              }
            }
          }
        }
      }
    }

    return {
      footnoteEntries: entries,
      footnoteParaIdSet: fnParaIds,
      knownNoteIds: knownIds,
      paraToNoteIds: pToNotes,
    };
  }, [activeDoc]);

  // Auto-open right-side Footnote box when opening a document that has footnotes/endnotes
  useEffect(() => {
    setActiveNoteId(null);
    if (footnoteEntries.length > 0 && !userClosedFootnotesRef.current && !panelOpen) {
      setFootnotePanelOpen(true);
    } else if (footnoteEntries.length === 0) {
      setFootnotePanelOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id, footnoteEntries.length > 0]);

  const handleFootnoteClick = useCallback((noteId: string) => {
    setActiveNoteId(noteId);
    setPanelOpen(false);
    userClosedFootnotesRef.current = false;
    setFootnotePanelOpen(true);
  }, []);

  const filteredParagraphs = useMemo(() => {
    if (!activeDoc) return [];
    const q = searchQuery.trim();
    const qNorm = normalizeForSearch(q);
    const qTerms = q ? tokenizeSearchQuery(q) : [];
    const liftFootnotesToRight = footnoteEntries.length > 0 && filter === 'all' && !q;
    return activeDoc.paragraphs.filter((p) => {
      if (liftFootnotesToRight && footnoteParaIdSet.has(p.id)) return false;
      if (filter === 'notes' && !(notes[p.id]?.messages.length > 0)) return false;
      if (filter === 'bookmarks' && !p.bookmarked) return false;
      if (qNorm) {
        const hay = normalizeForSearch(
          `${p.source} ${p.translation} ${p.glossMarkdown || ''} ${p.userNote || ''}`,
        );
        if (hay.includes(qNorm)) return true;
        return qTerms.length > 0 && qTerms.every((term) => hay.includes(term));
      }
      return true;
    });
  }, [activeDoc, filter, notes, searchQuery, footnoteEntries.length, footnoteParaIdSet]);

  // Compute footnotes referenced by currently visible body paragraphs (for real-time right-box sync)
  const { syncedNoteIds, currentVisiblePageRange } = useMemo(() => {
    if (!activeDoc || filteredParagraphs.length === 0) {
      return { syncedNoteIds: [] as string[], currentVisiblePageRange: undefined as string | undefined };
    }
    const anchorId = currentVisibleParaId || activeParagraphId || filteredParagraphs[0]?.id;
    const anchorIdx = filteredParagraphs.findIndex((p) => p.id === anchorId);
    const start = anchorIdx >= 0 ? anchorIdx : 0;
    const windowParas = filteredParagraphs.slice(start, start + 2);
    const ids: string[] = [];
    for (const wp of windowParas) {
      const refs = paraToNoteIds.get(wp.id) || [];
      for (const r of refs) {
        if (!ids.includes(r)) ids.push(r);
      }
    }
    return {
      syncedNoteIds: ids,
      currentVisiblePageRange: windowParas[0]?.pageRange,
    };
  }, [activeDoc, filteredParagraphs, currentVisibleParaId, activeParagraphId, paraToNoteIds]);

  const activeParagraph = useMemo(
    () => activeDoc?.paragraphs.find((p) => p.id === activeParagraphId) || null,
    [activeDoc, activeParagraphId],
  );

  const hasRemainingPdf = Boolean(
    activeDoc?.pdfInfo && activeDoc.pdfInfo.translatedUntilPage < activeDoc.pdfInfo.totalPages,
  );
  const remainingTextSections =
    activeDoc?.textQueue?.remainingSections?.length ??
    activeDoc?.textQueue?.remainingCount ??
    0;
  const hasRemainingText = remainingTextSections > 0;

  if (authChecking) {
    return (
      <div className="h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--bg-app)' }}>
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent)' }} />
      </div>
    );
  }

  if (authRequired && !authenticated) {
    return <LoginGate onAuthenticated={() => void handleLoginSuccess()} />;
  }

  const handleManualSyncNow = async () => {
    setSyncState('syncing');
    try {
      await triggerSyncNow();
      await loadLibrary(activeDoc?.id);
      setSyncRevision((r) => r + 1);
    } finally {
      setSyncState('connected');
    }
  };

  const isTangutView =
    mainView === 'corpus' ||
    mainView === 'collation' ||
    mainView === 'lexicon' ||
    mainView === 'syntax' ||
    mainView === 'catalog' ||
    mainView === 'converter' ||
    mainView === 'ime';

  const isLibraryContextView =
    mainView === 'reader' ||
    mainView === 'dw-blogs' ||
    mainView === 'notes' ||
    mainView === 'kb' ||
    mainView === 'review';

  const activeTangutLabel =
    mainView === 'corpus'
      ? t('西夏語語料庫', 'Tangut Corpus')
      : mainView === 'collation'
        ? t('圖版對校', 'Plate Collation')
        : mainView === 'lexicon'
          ? t('西夏語字詞檢索', 'Tangut Lexicon')
          : mainView === 'syntax'
            ? t('UD 句法與依存樹', 'UD Syntax')
            : mainView === 'catalog'
              ? t('存世文獻檢索', 'Manuscript Catalogs')
              : mainView === 'ime'
                ? t('在線西夏輸入法', 'Tangut IME')
                : mainView === 'converter'
                  ? t('字體轉換器', 'Font Converter')
                  : null;

  const tangutNavItems: Array<{
    id: MainViewId;
    label: string;
    desc: string;
    icon: typeof Library;
  }> = [
    {
      id: 'corpus',
      label: t('西夏語語料庫', 'Tangut Corpus'),
      desc: t('萊比錫語料、古籍豎排與語法知識庫', 'Glossed corpus, vertical classics & grammar KB'),
      icon: Library,
    },
    {
      id: 'collation',
      label: t('圖版對校', 'Plate Collation'),
      desc: t('寫本／刻本原件圖版對照、Vyutpatti 豎排逐列校勘與萊比錫標註', 'Original plates (manuscript & woodblock), RTL vertical collation & Leipzig glosses'),
      icon: ScrollText,
    },
    {
      id: 'lexicon',
      label: t('西夏語字詞檢索', 'Tangut Lexicon & Verbinator'),
      desc: t('辭書原書掃描、佛教詞彙庫、Verbinator 動詞檢索、手寫、文海與韻圖', 'Han & Li scans, Buddhist terms, Verbinator, handwriting, Wenhai & rhyme chart'),
      icon: BookOpen,
    },
    {
      id: 'syntax',
      label: t('句法檢索與依存樹', 'UD Syntax & Trees'),
      desc: t('Grew-match 句法檢索與 SVG 依存樹', 'Grew-match queries & SVG dependency trees'),
      icon: GitBranch,
    },
    {
      id: 'catalog',
      label: t('存世西夏文獻檢索', 'Manuscript Catalogs'),
      desc: t('9 大黑水城與西夏文獻目錄對照', '9 unified Khara-Khoto & Tangut catalogs'),
      icon: Archive,
    },
    {
      id: 'ime',
      label: t('西夏文在線輸入法', 'Online Tangut IME'),
      desc: t('四角號碼・夏漢序號・擬音・漢字反查', 'Four-Corner, XHZD ID, GHC & meaning input'),
      icon: Keyboard,
    },
    {
      id: 'converter',
      label: t('西夏語字體轉換器', 'Tangut Font Converter'),
      desc: t('JYS / TW Tangut / XMXH ↔ Unicode', 'Convert legacy fonts & .docx/PDF offline'),
      icon: Type,
    },
  ];

  const handleToggleLibrarySidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      if (next && mainView === 'reader' && typeof window !== 'undefined' && window.innerWidth < 1680) {
        setOutlineSidebarOpen(false);
      }
      return next;
    });
  };

  const handleToggleOutlineSidebar = () => {
    setOutlineSidebarOpen((prev) => {
      const next = !prev;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1680) {
        setSidebarOpen(false);
      }
      return next;
    });
  };

  const showLeftLibrary = !focusMode && sidebarOpen && isLibraryContextView;
  const showLeftOutline = !focusMode && mainView === 'reader' && Boolean(activeDoc) && outlineSidebarOpen;
  const showRightFootnotes = !focusMode && mainView === 'reader' && Boolean(activeDoc) && !panelOpen && footnotePanelOpen;
  const showRightGemini = !focusMode && panelOpen && Boolean(activeDoc);

  return (
    <div
      className="h-screen flex flex-col overflow-hidden relative"
      onClick={() => {
        if (exportMenuOpen) setExportMenuOpen(false);
        if (docTagPickerOpen) setDocTagPickerOpen(false);
        if (tangutMenuOpen) setTangutMenuOpen(false);
        if (docToolsMenuOpen) setDocToolsMenuOpen(false);
      }}
    >
      {/* Global Drag-and-Drop File Import Overlay */}
      {windowDragActive && !importOpen && (
        <div
          onClick={() => setWindowDragActive(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 backdrop-blur-md"
          style={{ backgroundColor: 'rgba(9, 9, 11, 0.82)' }}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 border-dashed p-10 text-center space-y-3 pointer-events-none"
            style={{
              borderColor: 'var(--accent)',
              backgroundColor: 'rgba(18, 18, 24, 0.88)',
              boxShadow: 'var(--shadow-float)',
            }}
          >
            <FileUp className="w-12 h-12 mx-auto" style={{ color: 'var(--accent)' }} />
            <div className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              {mainView === 'converter'
                ? t('放開滑鼠，立即轉換檔案中的西夏字體為 Unicode', 'Drop file to convert Tangut fonts to Unicode')
                : t('放開滑鼠，立即匯入文檔至 Vyutpatti', 'Drop files to import into Vyutpatti')}
            </div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {mainView === 'converter'
                ? t(
                    '支援 Word（.docx / .doc，完整保留排版並輸出新 Word）、PDF 與純文字檔（0 Token 本機離線轉換）',
                    'Supports Word (.docx / .doc with layout preserved), PDF, and plain text (0-Token offline conversion)',
                  )
                : t(
                    '支援拖拽 PDF、Word（.docx / .doc）、雙語 Markdown（.md）或外語純文字（.txt）',
                    'Supports PDF, Word (.docx / .doc), bilingual Markdown (.md), and plain text (.txt)',
                  )}
            </div>
          </div>
        </div>
      )}
      {/* VākBod Layered Atmospheric Backdrop */}
      <div className="bg-stage" aria-hidden="true">
        <div className="bg-manuscript" />
        <div className="bg-aurora" />
      </div>

      {/* Minimalist Top Navigation Bar — Apple macOS HIG × Linear (44px) */}
      {!focusMode && (
      <header
        className="chrome-surface h-11 px-3 sm:px-4 border-b flex items-center justify-between gap-3 shrink-0 z-20"
        style={{
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Left: Ghost Library Toggle + Vyutpatti Brand + Quiet Active Title */}
        <div className="flex items-center gap-2 min-w-0">
          {isLibraryContextView && (
            <button
              type="button"
              onClick={handleToggleLibrarySidebar}
              className="ghost-btn p-1.5 cursor-pointer shrink-0"
              title={sidebarOpen ? t('收合左側書庫欄', 'Collapse Library Sidebar') : t('展開左側書庫欄', 'Expand Library Sidebar')}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMainView('home')}
            className="ghost-btn flex items-center gap-2 px-1.5 py-1 shrink-0 cursor-pointer"
            title={t('回到 Vyutpatti 首頁', 'Return to Vyutpatti Home')}
          >
            <img
              src="/vyutpatti-cover.jpg"
              alt="Vyutpatti"
              className="w-6 h-6 rounded-md object-cover"
            />
            <div className="hidden sm:flex items-baseline gap-1.5">
              <span
                className="font-semibold text-[13.5px] tracking-tight"
                style={{ fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}
              >
                Vyutpatti
              </span>
              <span
                className="text-[11px] script-safe hidden 2xl:inline opacity-75"
                style={{ color: 'var(--accent)' }}
              >
                व्युत्पत्ति
              </span>
            </div>
          </button>

          {/* Back / Forward Navigation History Buttons (e.g. Blog Post <-> Blog List) */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={handleNavBack}
              className="ghost-btn p-1.5 cursor-pointer disabled:opacity-25 disabled:cursor-default"
              title={t('退回上一頁（快捷鍵 Alt + ←）', 'Back (Alt + ←)')}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canGoForward}
              onClick={handleNavForward}
              className="ghost-btn p-1.5 cursor-pointer disabled:opacity-25 disabled:cursor-default"
              title={t('前進下一頁（快捷鍵 Alt + →）', 'Forward (Alt + →)')}
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {((activeDoc && mainView === 'reader') || activeTangutLabel) && (
            <>
              <span className="hidden xl:inline text-xs opacity-30" style={{ color: 'var(--text-muted)' }}>
                /
              </span>
              <span
                className="text-[12px] font-normal truncate max-w-[180px] 2xl:max-w-[300px] hidden xl:inline"
                style={{ color: 'var(--text-muted)' }}
                title={mainView === 'reader' && activeDoc ? activeDoc.title : activeTangutLabel || ''}
              >
                {mainView === 'reader' && activeDoc ? activeDoc.title : activeTangutLabel}
              </span>
            </>
          )}
        </div>

        {/* Center: Apple Native Segmented Control + Tangut Suite Dropdown */}
        <nav className="apple-segmented flex items-center text-[12px] shrink-0">
          {(
            [
              { id: 'home', label: t('首頁', 'Home'), icon: Home, title: t('Vyutpatti 語文學首頁', 'Vyutpatti Home Portal') },
              { id: 'reader', label: t('閱讀', 'Reader'), icon: BookOpenText, title: t('雙語精讀閱讀器', 'Bilingual Academic Reader') },
              { id: 'gloss', label: 'Gloss', icon: Languages, title: t('內建純 OCR 與萊比錫標註工作台', 'OCR & Leipzig Gloss Studio') },
              { id: 'notes', label: t('筆記', 'Notes'), icon: StickyNote, title: t('我的筆記與書籤資料夾', 'Notes & Bookmarks Hub') },
              { id: 'kb', label: t('知識庫', 'KB'), icon: Database, title: t('可溯源跨文獻知識庫', 'Citation-Grounded Knowledge Base') },
              { id: 'review', label: t('綜述', 'Review'), icon: Network, title: t('考釋史與學術譜系綜述工作室', 'Forschungsgeschichte Literature Review') },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'reader'
                ? mainView === 'reader' || mainView === 'dw-blogs'
                : mainView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'gloss') setGlossPresetMode(undefined);
                  setTangutMenuOpen(false);
                  setMainView(item.id);
                }}
                data-active={active}
                className="apple-segmented-item inline-flex items-center gap-1.5 px-2.5 py-1 font-medium cursor-pointer"
                title={item.title}
              >
                <Icon
                  className="w-3.5 h-3.5"
                  style={{ color: active ? 'var(--accent)' : 'currentColor', opacity: active ? 1 : 0.72 }}
                />
                <span className="hidden md:inline">{item.label}</span>
              </button>
            );
          })}

          {/* Tangut Philology Suite Menu inside Segmented Control */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setTangutMenuOpen((v) => !v)}
              data-active={isTangutView}
              className="apple-segmented-item inline-flex items-center gap-1 px-2.5 py-1 font-medium cursor-pointer"
              title={t('切換西夏語文學工具群（語料庫／辭書／句法／文獻／輸入法／轉碼）', 'Switch Tangut Philology Suite')}
            >
              <Library
                className="w-3.5 h-3.5"
                style={{ color: isTangutView ? 'var(--accent)' : 'currentColor', opacity: isTangutView ? 1 : 0.72 }}
              />
              <span className="hidden md:inline">
                {activeTangutLabel || t('西夏學', 'Tangut')}
              </span>
              <ChevronDown className="w-3 h-3 opacity-65" />
            </button>

            {tangutMenuOpen && (
              <div
                className="chrome-surface absolute right-0 sm:left-1/2 sm:-translate-x-1/2 mt-2 w-72 rounded-xl border p-1.5 z-50 space-y-0.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-float)',
                }}
              >
                <div
                  className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t('西夏語文學研究工具群', 'Tangut Philology Suite')}
                </div>
                {tangutNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = mainView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMainView(item.id);
                        setTangutMenuOpen(false);
                      }}
                      data-active={active}
                      className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 text-left cursor-pointer"
                    >
                      <Icon
                        className="w-4 h-4 mt-0.5 shrink-0"
                        style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className="text-[12px] font-medium leading-tight flex items-center justify-between gap-2"
                          style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                        >
                          <span className="truncate">{item.label}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </div>
                        <div
                          className="text-[10.5px] mt-0.5 truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {item.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Language Switcher + Global Search + Borderless Ghost Actions + Restrained Accent Gemini Tutor */}
        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageSwitcher compact />
          <button
            type="button"
            onClick={() => openReaderSearch('', 'all')}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium cursor-pointer border rounded-lg"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-subtle)',
            }}
            title={t('全庫檢索論文、作者、標題與全文關鍵詞（快捷鍵 ⌘K / Ctrl+K）', 'Search papers, authors, headings & full-text keywords (⌘K / Ctrl+K)')}
          >
            <Search className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span className="hidden md:inline">{t('檢索', 'Search')}</span>
            <kbd
              className="hidden xl:inline text-[10px] font-mono px-1 py-0.2 rounded opacity-65"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium cursor-pointer"
            title={t('匯入論文 PDF、Word、Markdown 或網址', 'Import Paper PDF, Word, Markdown, or URL')}
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t('匯入', 'Import')}</span>
          </button>

          {activeDoc && (
            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="ghost-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium cursor-pointer"
                title={t('匯出雙語 Markdown 或 Obsidian 研讀筆記', 'Export Bilingual Markdown or Obsidian Study Notes')}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">{t('匯出', 'Export')}</span>
              </button>

              {exportMenuOpen && (
                <div
                  className="chrome-surface absolute right-0 mt-2 w-64 rounded-xl border p-1.5 z-40"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    boxShadow: 'var(--shadow-float)',
                  }}
                >
                  <a
                    href={getExportUrl(activeDoc.id, 'bilingual')}
                    onClick={() => setExportMenuOpen(false)}
                    className="nav-row block px-3 py-2 text-xs no-underline"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <div className="font-medium">{t('純雙語對照 (.md)', 'Clean Bilingual (.md)')}</div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {t('一段原文、一段譯文交替，乾淨無註解', 'Interleaved source & translation, clean without notes')}
                    </div>
                  </a>
                  <a
                    href={getExportUrl(activeDoc.id, 'obsidian')}
                    onClick={() => setExportMenuOpen(false)}
                    className="nav-row block px-3 py-2 text-xs no-underline"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <div className="font-medium" style={{ color: 'var(--accent)' }}>
                      {t('Obsidian 研讀筆記 (.md)', 'Obsidian Study Notes (.md)')}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {t('雙語全文 + 萊比錫標註 + 所有筆記與問答', 'Bilingual text + Leipzig glosses + all notes & Q&A')}
                    </div>
                  </a>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition cursor-pointer"
            style={{
              backgroundColor: panelOpen ? 'var(--cta-bg-hover)' : 'var(--cta-bg)',
              color: 'var(--cta-fg)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('Gemini 助教', 'Gemini Tutor')}</span>
          </button>
        </div>
      </header>
      )}

      {/* Floating Exit Pill when Focus Reading Mode is active */}
      {focusMode && (
        <div className="fixed bottom-4 right-5 z-40">
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="chrome-surface inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer transition hover:opacity-95"
            style={{
              borderColor: 'var(--border-accent)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-float)',
            }}
            title={t('退出專注模式（⌘. 或 Esc）', 'Exit Focus Mode (⌘. or Esc)')}
          >
            <Minimize2 className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t('退出專注模式', 'Exit Focus')}</span>
            <kbd
              className="text-[10px] font-mono px-1.5 py-0.5 rounded opacity-70"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              ⌘.
            </kbd>
          </button>
        </div>
      )}

      {/* Auto-detected Google Drive One-Click Migration Banner */}
      {detectedGDrivePath && !dismissedGDriveBanner && (
        <div
          className="glass-panel relative z-20 px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'rgba(231, 201, 138, 0.35)',
            color: 'var(--accent)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Cloud className="w-4 h-4 shrink-0" />
            <span className="truncate">
              已自動偵測到您的 <strong>Google Drive</strong> 已掛載，可一鍵將整座 Vyutpatti 書庫遷移至雲端硬碟！
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={autoBindingGDrive}
              onClick={async () => {
                setAutoBindingGDrive(true);
                try {
                  await switchStorageDirectory({
                    targetDir: detectedGDrivePath,
                    migrateExisting: true,
                    cleanOldLocalPdfs: false,
                  });
                  setDetectedGDrivePath(null);
                  await loadLibrary();
                } finally {
                  setAutoBindingGDrive(false);
                }
              }}
              className="px-3 py-1 rounded-full font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
            >
              {autoBindingGDrive ? '遷移中…' : '一鍵遷移至 Google Drive'}
            </button>
            <button
              type="button"
              onClick={() => setDismissedGDriveBanner(true)}
              className="p-1 rounded hover:opacity-75 cursor-pointer"
              title="暫時關閉提示"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main 3-Pane Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative z-10">
        {showLeftLibrary && (
          <>
            <Sidebar
              widthPx={leftPaneWidth}
              documents={documents}
              folders={folders}
              tags={tags}
              activeDoc={activeDoc}
              notes={notes}
              searchQuery={searchQuery}
              filter={filter}
              onSearchChange={setSearchQuery}
              onFilterChange={setFilter}
              onSelectDocument={(id) => void handleSelectDocument(id)}
              onRenameDocument={handleRenameDocument}
              onDeleteDocument={(id) => void handleDeleteDocument(id)}
              onMoveDocumentToFolder={handleMoveDocumentToFolder}
              onReorderFolders={handleReorderFolders}
              onReorderDocuments={handleReorderDocuments}
              onCreateFolder={handleCreateFolder}
              onRenameFolder={handleRenameFolder}
              onDeleteFolder={handleDeleteFolder}
              onAddFolderLink={handleAddFolderLink}
              onDeleteFolderLink={handleDeleteFolderLink}
              onJumpToParagraph={handleJumpToParagraph}
              onOpenImport={(defaultFolderId) => {
                setImportDefaultFolderId(defaultFolderId);
                setImportOpen(true);
              }}
              onOpenDwBlogs={() => setMainView('dw-blogs')}
              isDwBlogsView={mainView === 'dw-blogs'}
              onOpenNotesHub={() => setMainView('notes')}
              isNotesHubView={mainView === 'notes'}
              notesHubTotalCount={notesHubCounts.total}
              onOpenTagManager={() => setTagManagerOpen(true)}
              onOpenGlobalSearch={(q, scope) => openReaderSearch(q || '', scope || 'all')}
            />
            <div
              className="pane-resizer hidden lg:block"
              data-dragging={resizingPane === 'left'}
              onMouseDown={(e) => startPaneResize('left', e)}
              title={t('拖曳調整左側欄寬度', 'Drag to resize left panel')}
            />
          </>
        )}

        {/* Dedicated Reader Left Sidebar: AI Hierarchical Outline + Bookmark Contents */}
        {showLeftOutline && activeDoc && (
          <>
            <ReaderOutlineSidebar
              widthPx={leftPaneWidth}
              doc={activeDoc}
              currentVisibleParaId={currentVisibleParaId}
              activeParagraphId={activeParagraphId}
              hasApiKey={Boolean(settings.hasApiKey)}
              generatingOutline={generatingOutline}
              outlineError={outlineError}
              retryCountdownSec={retryCountdownSec}
              onCancelAutoRetry={handleCancelAutoRetry}
              onGenerateAiOutline={(force) => handleGenerateAiOutline(activeDoc.id, Boolean(force))}
              onSaveManualOutline={handleSaveManualOutline}
              onJumpToParagraph={handleJumpToParagraph}
              onRemoveBookmark={(pid) => handleToggleBookmark(pid, false)}
              onSwitchToLibrary={() => {
                setOutlineSidebarOpen(false);
                setSidebarOpen(true);
              }}
              onClose={() => setOutlineSidebarOpen(false)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
            <div
              className="pane-resizer hidden lg:block"
              data-dragging={resizingPane === 'left'}
              onMouseDown={(e) => startPaneResize('left', e)}
              title={t('拖曳調整目錄欄寬度', 'Drag to resize outline panel')}
            />
          </>
        )}

        {/* Center Reading Canvas, Notes Hub, DW's Blogs Hub, or Citation-Grounded Knowledge Base */}
        <main
          ref={readerMainRef}
          onScroll={handleReaderScroll}
          className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8 relative"
        >
          {mainView === 'home' ? (
            <HomePortalView
              documentCount={documents.length}
              notesCount={notesHubCounts.total}
              recentDocuments={documents.slice(0, 3)}
              onOpenDocument={(docId) => void handleSelectDocument(docId)}
              onOpenGlobalSearch={() => openReaderSearch('', 'all')}
              hmstRuleCount={
                styleGuide?.sections
                  ? Object.values(styleGuide.sections).reduce(
                      (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
                      0,
                    )
                  : 0
              }
              onEnterReader={() => {
                setSidebarOpen(true);
                setMainView('reader');
              }}
              onEnterTangutCorpus={() => setMainView('corpus')}
              onEnterManuscriptCollation={() => setMainView('collation')}
              onEnterSyntaxWorkbench={() => setMainView('syntax')}
              onEnterTangutLexicon={() => setMainView('lexicon')}
              onEnterTangutCatalog={() => setMainView('catalog')}
              onEnterTangutGloss={() => {
                setGlossPresetMode('tangut');
                setMainView('gloss');
              }}
              onEnterOtherGloss={() => {
                setGlossPresetMode('other');
                setMainView('gloss');
              }}
              onEnterTangutConverter={() => setMainView('converter')}
              onEnterTangutIme={() => setMainView('ime')}
              onEnterKnowledgeBase={() => setMainView('kb')}
              onEnterReview={() => setMainView('review')}
              onEnterNotes={() => setMainView('notes')}
              onOpenUsage={() => setUsageOpen(true)}
            />
          ) : mainView === 'corpus' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <TangutCorpusView
                onOpenTangutGloss={(prefill) => {
                  setGlossPresetMode('tangut');
                  setGlossPrefillText(prefill || '');
                  setMainView('gloss');
                }}
                onOpenSyntaxWorkbench={() => setMainView('syntax')}
              />
            </Suspense>
          ) : mainView === 'collation' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <ManuscriptCollationView
                onOpenTangutGloss={(prefill) => {
                  setGlossPresetMode('tangut');
                  setGlossPrefillText(prefill || '');
                  setMainView('gloss');
                }}
              />
            </Suspense>
          ) : mainView === 'syntax' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <SyntaxWorkbenchView />
            </Suspense>
          ) : mainView === 'lexicon' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <TangutLexiconLookupView
                initialQuery={lexiconPrefillQuery}
                onSendToGloss={(prefill) => {
                  setGlossPresetMode('tangut');
                  setGlossPrefillText(prefill || '');
                  setMainView('gloss');
                }}
                onJumpToParagraph={(docId, pid) => void handleJumpToDocAndParagraph(docId, pid)}
              />
            </Suspense>
          ) : mainView === 'ime' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <TangutImeView
                onSendToLexicon={(text) => {
                  setLexiconPrefillQuery(text);
                  setMainView('lexicon');
                }}
                onSendToGloss={(text) => {
                  setGlossPresetMode('tangut');
                  setGlossPrefillText(text);
                  setMainView('gloss');
                }}
                onSendToConverter={() => {
                  setMainView('converter');
                }}
              />
            </Suspense>
          ) : mainView === 'catalog' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <TangutCatalogView />
            </Suspense>
          ) : mainView === 'converter' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <TangutConverterView
                droppedFile={droppedConverterFile}
                onDroppedFileConsumed={() => setDroppedConverterFile(null)}
                onSendToGloss={(text) => {
                  setGlossPresetMode('tangut');
                  setGlossPrefillText(typeof text === 'string' ? text : '');
                  setMainView('gloss');
                }}
              />
            </Suspense>
          ) : mainView === 'review' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <LiteratureReviewView
                documents={documents}
                folders={folders}
                settings={settings}
                syncRevision={syncRevision}
                onOpenDocument={(docId) => void handleSelectDocument(docId)}
                onOpenSettings={() => setSettingsOpen(true)}
                onNotesChanged={() => void refreshNotesCounts()}
              />
            </Suspense>
          ) : mainView === 'gloss' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <GlossStudioView
                settings={settings}
                presetMode={glossPresetMode}
                initialText={glossPrefillText}
                onOpenSettings={() => setSettingsOpen(true)}
                onImportedDoc={async (doc) => {
                  setMainView('reader');
                  await loadLibrary(doc.id);
                }}
              />
            </Suspense>
          ) : mainView === 'notes' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <NotesHubView
                syncRevision={syncRevision}
                onJumpToParagraph={(docId, pid) => void handleJumpToDocAndParagraph(docId, pid)}
                onOpenKnowledgeBase={() => setMainView('kb')}
                onNotesChanged={() => {
                  void refreshNotesCounts();
                  if (activeDoc) {
                    void fetchDocument(activeDoc.id).then(({ document }) => setActiveDoc(document)).catch(() => {});
                  }
                }}
              />
            </Suspense>
          ) : mainView === 'kb' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <KnowledgeBaseView
                documents={documents}
                folders={folders}
                settings={settings}
                standaloneNotesCount={notesHubCounts.standalone}
                onJumpToHit={(docId, pid) => void handleJumpToDocAndParagraph(docId, pid)}
                onOpenNotesHub={() => setMainView('notes')}
                onLibraryChanged={() => {
                  void fetchDocuments().then(setDocuments);
                  void fetchSettings().then(setSettings);
                }}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </Suspense>
          ) : mainView === 'dw-blogs' ? (
            <Suspense fallback={<LazyViewFallback />}>
              <DwBlogsView
                settings={settings}
                onOpenTranslatedDoc={(docId) => void handleSelectDocument(docId)}
                onStartTranslatingDoc={(doc, translateAll) =>
                  void handleDocumentImported(doc, Boolean(settings.hasApiKey), Boolean(translateAll))
                }
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </Suspense>
          ) : !activeDoc ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-5">
              <div
                className="w-36 h-36 rounded-3xl overflow-hidden border shadow-2xl"
                style={{
                  borderColor: 'rgba(231, 201, 138, 0.35)',
                  boxShadow: '0 24px 64px -12px rgba(0, 0, 0, 0.8), 0 0 40px -10px rgba(231, 201, 138, 0.25)',
                }}
              >
                <img
                  src="/vyutpatti-cover.jpg"
                  alt="Vyutpatti Cover"
                  className="w-full h-full object-cover"
                />
              </div>
              <div
                className="text-2xl script-safe"
                style={{
                  fontFamily: '"QomolangmaUme", "VyutpattiTibetan", "Kailasa", serif',
                  color: 'var(--accent)',
                  textShadow: '0 0 24px rgba(231, 201, 138, 0.28)',
                }}
              >
                བརྡ་དག་རིག་པའི་གླེགས་བམ།
              </div>
              <h1 className="text-4xl font-semibold m-0 vyutpatti-hero-title">
                Vyutpatti
              </h1>
              <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
                匯入既有的「一段原文、一段繁中」Markdown 論文，或直接上傳英文／梵語／藏語／西夏語研究 PDF，由 Gemini 分章節精準轉譯並隨時深度解惑。
              </p>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold cursor-pointer transition hover:opacity-90"
                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
              >
                <Plus className="w-4 h-4" />
                <span>匯入第一篇論文</span>
              </button>
            </div>
          ) : (
            <div
              className={`mx-auto space-y-4 pb-20 ${
                settings.layout === 'split' ? 'max-w-6xl' : 'max-w-[820px]'
              }`}
            >
              {/* Document Header Banner */}
              <div
                className="pb-4 mb-2 border-b space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {/* Editable Document Title / HMST Citation */}
                {editingHeaderTitle ? (
                  <div className="flex items-start gap-2">
                    <textarea
                      autoFocus
                      rows={2}
                      value={headerTitleDraft}
                      onChange={(e) => setHeaderTitleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleRenameDocument(activeDoc.id, headerTitleDraft).then(() =>
                            setEditingHeaderTitle(false),
                          );
                        }
                        if (e.key === 'Escape') setEditingHeaderTitle(false);
                      }}
                      className="flex-1 rounded-xl border px-3 py-2 text-sm font-medium leading-snug focus:outline-none resize-none"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--accent)',
                        color: 'var(--text-primary)',
                      }}
                      placeholder="輸入自訂標題或 HMST 學術引著…"
                    />
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleRenameDocument(activeDoc.id, headerTitleDraft).then(() =>
                            setEditingHeaderTitle(false),
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                        儲存
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingHeaderTitle(false)}
                        className="inline-flex items-center justify-center gap-1 px-3 py-1 rounded-full border text-xs cursor-pointer"
                        style={{
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3 group/title">
                    <h2
                      onClick={() => {
                        setHeaderTitleDraft(activeDoc.title);
                        setEditingHeaderTitle(true);
                      }}
                      className="text-[15px] sm:text-[17px] font-semibold leading-snug m-0 cursor-pointer hover:opacity-85 transition script-safe inline-flex items-baseline gap-2"
                      style={{ color: 'var(--text-primary)' }}
                      title={t('點擊直接編輯文獻標題／引著', 'Click to edit document title / citation')}
                    >
                      <span>{activeDoc.title}</span>
                      <Pencil
                        className="w-3.5 h-3.5 shrink-0 opacity-0 group-hover/title:opacity-60 transition-opacity"
                        style={{ color: 'var(--accent)' }}
                      />
                    </h2>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    {/* User Custom Tags Row (replaces machine auto-domain badges!) */}
                    <div
                      className="flex flex-wrap items-center gap-1.5 text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {(activeDoc.tags || []).map((tagName) => {
                        const matched = tags.find((t) => t.name === tagName);
                        const st = getTagStyle(matched?.color);
                        return (
                          <span
                            key={tagName}
                            className="dot-tag inline-flex items-center gap-1.5 px-2 py-0.5 font-medium"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: st.text }}
                            />
                            <span>{tagName}</span>
                            <button
                              type="button"
                              onClick={() => void handleToggleDocTag(tagName)}
                              className="opacity-55 hover:opacity-100 cursor-pointer"
                              title={`移除「#${tagName}」標籤`}
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </span>
                        );
                      })}

                      {/* Inline Custom Tag Picker Trigger */}
                      <div className="relative" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setDocTagPickerOpen((v) => !v)}
                          className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer"
                          title="為本文獻新增或選擇您的自訂研究標籤"
                        >
                          <Tag className="w-2.5 h-2.5" />
                          <span>＋ 標籤</span>
                        </button>

                        {docTagPickerOpen && (
                          <div
                            className="glass-panel absolute left-0 mt-1.5 w-64 rounded-2xl border p-2.5 z-40 space-y-2"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                              boxShadow: 'var(--shadow-float)',
                            }}
                          >
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                value={quickTagDraft}
                                onChange={(e) => setQuickTagDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void handleQuickCreateDocTag();
                                  if (e.key === 'Escape') setDocTagPickerOpen(false);
                                }}
                                placeholder="輸入新標籤按 Enter…"
                                className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-[11px] bg-transparent focus:outline-none"
                                style={{
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-primary)',
                                }}
                              />
                              <button
                                type="button"
                                disabled={!quickTagDraft.trim()}
                                onClick={() => void handleQuickCreateDocTag()}
                                className="px-2 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer disabled:opacity-40"
                                style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                              >
                                新增
                              </button>
                            </div>

                            <div className="max-h-44 overflow-y-auto space-y-1">
                              {tags.map((t) => {
                                const st = getTagStyle(t.color);
                                const attached = (activeDoc.tags || []).includes(t.name);
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => void handleToggleDocTag(t.name)}
                                    className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px] transition cursor-pointer hover:opacity-90"
                                    style={{
                                      backgroundColor: attached ? st.bg : 'transparent',
                                      color: attached ? st.text : 'var(--text-secondary)',
                                    }}
                                  >
                                    <span className="inline-flex items-center gap-1.5 truncate">
                                      {t.starred && (
                                        <Star
                                          className="w-2.5 h-2.5 shrink-0"
                                          fill="currentColor"
                                          style={{ color: 'var(--gold)' }}
                                        />
                                      )}
                                      <span className="truncate">#{t.name}</span>
                                    </span>
                                    {attached && <Check className="w-3 h-3 shrink-0" />}
                                  </button>
                                );
                              })}
                            </div>

                            <div
                              className="pt-1.5 border-t flex justify-between items-center text-[10.5px]"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setDocTagPickerOpen(false);
                                  setTagManagerOpen(true);
                                }}
                                className="hover:underline cursor-pointer"
                                style={{ color: 'var(--accent)' }}
                              >
                                管理／收藏我的標籤庫…
                              </button>
                              <button
                                type="button"
                                onClick={() => setDocTagPickerOpen(false)}
                                className="cursor-pointer"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                關閉
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {styleGuide?.linkedDocId === activeDoc.id && (
                        <button
                          type="button"
                          onClick={() => setStyleGuideOpen(true)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-medium cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--border-accent)',
                            color: 'var(--accent)',
                          }}
                          title="此文件為全站現行 HMST 最高優先標準，點擊檢視規則或上傳新版 PDF 更新"
                        >
                          <BookCheck className="w-2.5 h-2.5" />
                          <span>現行 HMST 標準 · v. {styleGuide.versionLabel}</span>
                        </button>
                      )}

                      <span>{t(`· 共 ${activeDoc.paragraphs.length} 段`, `· ${activeDoc.paragraphs.length} paragraphs`)}</span>
                      {activeDoc.pdfInfo && (
                        <span>
                          {t(
                            `· PDF ${activeDoc.pdfInfo.translatedUntilPage}/${activeDoc.pdfInfo.totalPages} 頁`,
                            `· PDF ${activeDoc.pdfInfo.translatedUntilPage}/${activeDoc.pdfInfo.totalPages} pp.`,
                          )}
                        </span>
                      )}
                      {activeDoc.authors && <span>· {activeDoc.authors}</span>}
                      {activeDoc.sourceUrl && (
                        <a
                          href={activeDoc.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border no-underline hover:opacity-80"
                          style={{
                            borderColor: 'var(--border-strong)',
                            color: 'var(--accent)',
                          }}
                          title={activeDoc.sourceUrl}
                        >
                          <span>
                            {/\.pdf(\?|$)/i.test(activeDoc.sourceUrl)
                              ? t('開源原文 PDF 下載', 'Open Access PDF')
                              : t('原網頁連結', 'Source Link')}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {(activeDoc.phoneticGlossary?.length || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowPhoneticOverlay((v) => !v)}
                        className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
                        style={{
                          backgroundColor: showPhoneticOverlay
                            ? 'var(--status-verified-bg)'
                            : 'var(--bg-subtle)',
                          borderColor: showPhoneticOverlay
                            ? 'var(--status-verified-border)'
                            : 'var(--border-hairline)',
                          color: showPhoneticOverlay
                            ? 'var(--status-verified-fg)'
                            : 'var(--text-muted)',
                        }}
                        title={t('切換段落下方即時顯示「音寫還原 (HMST)」對照條', 'Toggle inline phonetic → HMST Wylie restoration strip')}
                      >
                        <Languages className="w-3 h-3" />
                        <span>
                          {showPhoneticOverlay
                            ? t(`音寫還原：開 (${activeDoc.phoneticGlossary?.length})`, `Phonetic: On (${activeDoc.phoneticGlossary?.length})`)
                            : t('音寫還原：關', 'Phonetic: Off')}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleCopyCitation()}
                      className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-hairline)',
                        color: copiedCitation ? 'var(--status-verified-fg)' : 'var(--text-secondary)',
                      }}
                      title={t('複製目前文獻的 HMST 引著格式標題', 'Copy HMST formatted citation title')}
                    >
                      {copiedCitation ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedCitation ? t('已複製引著', 'Copied') : t('複製引著', 'Cite')}</span>
                    </button>

                    {/* Consolidated Document Maintenance & AI Tools Menu */}
                    <div className="relative" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setDocToolsMenuOpen((v) => !v)}
                        data-active={docToolsMenuOpen}
                        className="ghost-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
                        style={{
                          backgroundColor: layoutOptimizeToast
                            ? 'var(--status-verified-bg)'
                            : 'var(--bg-subtle)',
                          borderColor: layoutOptimizeToast
                            ? 'var(--status-verified-border)'
                            : 'var(--border-hairline)',
                          color: layoutOptimizeToast
                            ? 'var(--status-verified-fg)'
                            : 'var(--text-secondary)',
                        }}
                        title={t('文獻整理工具（HMST 標題、排版對齊、零 Token 處理、音寫對照表）', 'Document tools (HMST format, layout optimizer, zero-token bridge, phonetic glossary)')}
                      >
                        {formattingHmst || optimizingLayout ? (
                          <Loader2 className="w-3 h-3 animate-spin" style={{ color: 'var(--accent)' }} />
                        ) : (
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {formattingHmst
                            ? t('HMST 整理中…', 'Formatting…')
                            : optimizingLayout
                              ? t('排版整理中…', 'Optimizing…')
                              : layoutOptimizeToast || t('文獻工具', 'Tools')}
                        </span>
                      </button>

                      {docToolsMenuOpen && (
                        <div
                          className="chrome-surface absolute right-0 mt-1.5 w-64 rounded-xl border p-1.5 z-40 space-y-0.5 text-left"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            boxShadow: 'var(--shadow-float)',
                          }}
                        >
                          <button
                            type="button"
                            disabled={formattingHmst}
                            onClick={() => {
                              setDocToolsMenuOpen(false);
                              void handleFormatActiveDocHmst();
                            }}
                            className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <div className="min-w-0">
                              <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                                {t('AI 按 HMST 整理標題', 'Format Title (HMST)')}
                              </div>
                              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {t('依漢堡藏學體例自動規範引著格式', 'Standardize citation via HMST')}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            disabled={optimizingLayout}
                            onClick={() => {
                              setDocToolsMenuOpen(false);
                              void handleOptimizeActiveDocLayout();
                            }}
                            className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer disabled:opacity-50"
                          >
                            <AlignLeft className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <div className="min-w-0">
                              <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                                {t('整理排版／表格對齊', 'Optimize Layout & Tables')}
                              </div>
                              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {t('零 Token 自動修復斷行與表格排版', 'Zero-token table & line-break cleanup')}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDocToolsMenuOpen(false);
                              setPhoneticModalOpen(true);
                            }}
                            className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer"
                          >
                            <Languages className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
                            <div className="min-w-0">
                              <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                                {t('音寫 ↔ Wylie 對照表', 'Phonetic ↔ Wylie Glossary')}
                                {(activeDoc.phoneticGlossary?.length || 0) > 0
                                  ? ` (${activeDoc.phoneticGlossary?.length})`
                                  : ''}
                              </div>
                              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {t('掃描附錄音寫表並於譯文即時還原', 'Scan appendix glossary for live restoration')}
                              </div>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setDocToolsMenuOpen(false);
                              setBridgeInitialTask(null);
                              setBridgeOpen(true);
                            }}
                            className="nav-row w-full flex items-start gap-2.5 px-2.5 py-2 cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: 'var(--status-verified-fg)' }} />
                            <div className="min-w-0">
                              <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                                {t('零 Token 處理 (@Gemini)', 'Zero-Token Process')}
                              </div>
                              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {t('透過 Antigravity 或網頁版 $0 計費翻譯', 'Translate with $0 API billing')}
                              </div>
                            </div>
                          </button>

                          <div
                            className="my-1 border-t"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          />

                          <button
                            type="button"
                            onClick={() => {
                              setDocToolsMenuOpen(false);
                              setHeaderTitleDraft(activeDoc.title);
                              setEditingHeaderTitle(true);
                            }}
                            className="nav-row w-full flex items-center gap-2.5 px-2.5 py-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                            <span className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                              {t('重命名文獻標題', 'Rename Document')}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Paragraphs List */}
              {filteredParagraphs.length === 0 && !translating ? (
                <div
                  className="rounded-2xl border p-8 text-center text-sm"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {activeDoc.paragraphs.length === 0
                    ? '此文獻尚未開始翻譯第一批內容，請點擊下方按鈕由 Gemini 轉譯。'
                    : '沒有符合目前篩選或搜尋條件的段落。'}
                </div>
              ) : (
                filteredParagraphs.map((para) => (
                  <ParagraphCard
                    key={para.id}
                    paragraph={para}
                    documentTitle={activeDoc.title}
                    phoneticGlossary={activeDoc.phoneticGlossary}
                    showPhoneticOverlay={showPhoneticOverlay}
                    layout={settings.layout}
                    isActive={activeParagraphId === para.id}
                    noteCount={Math.ceil((notes[para.id]?.messages.length || 0) / 2)}
                    glossing={Boolean(glossingParaIds[para.id])}
                    knownNoteIds={knownNoteIds}
                    activeNoteId={activeNoteId}
                    referencedNoteIds={paraToNoteIds.get(para.id) || []}
                    onFootnoteClick={handleFootnoteClick}
                    onSelectParagraph={handleSelectParagraph}
                    onToggleBookmark={(pid, val) => void handleToggleBookmark(pid, val)}
                    onSaveUserNote={handleSaveUserNote}
                    onSaveEdit={handleSaveParagraphEdit}
                    onDeleteParagraph={handleDeleteParagraph}
                    onSaveGlossEdit={handleSaveParagraphGlossEdit}
                    onGenerateParagraphGloss={handleGenerateParagraphGloss}
                    onClearParagraphGloss={handleClearParagraphGloss}
                    onTextSelected={handleTextSelected}
                  />
                ))
              )}

              {/* Live Streaming Auto-Continue Translation Preview */}
              {translating && (
                <div
                  className="rounded-2xl border p-5 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--accent)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>{translateStatus || '正在內部自動分批轉譯全文（每批完成會立即儲存）…'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => translateAbortRef.current?.abort()}
                      className="px-2.5 py-1 rounded-full border text-xs cursor-pointer hover:opacity-80 shrink-0"
                      style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                    >
                      暫停翻譯
                    </button>
                  </div>
                  {(activeDoc.pdfInfo || activeDoc.textQueue) && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span>內部自動切片續譯中，無需手動點擊下一批</span>
                        <span className="font-mono">
                          {activeDoc.pdfInfo
                            ? `${activeDoc.pdfInfo.translatedUntilPage} / ${activeDoc.pdfInfo.totalPages} 頁`
                            : `${activeDoc.textQueue?.translatedSections || 0} / ${activeDoc.textQueue?.totalSections || 0} 節`}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(
                              6,
                              activeDoc.pdfInfo
                                ? Math.round(
                                    (activeDoc.pdfInfo.translatedUntilPage /
                                      Math.max(1, activeDoc.pdfInfo.totalPages)) *
                                      100,
                                  )
                                : Math.round(
                                    ((activeDoc.textQueue?.translatedSections || 0) /
                                      Math.max(1, activeDoc.textQueue?.totalSections || 1)) *
                                      100,
                                  ),
                            )}%`,
                            background: 'linear-gradient(90deg, #e7c98a, #34d399)',
                          }}
                        />
                      </div>
                    </div>
                  )}
                  {translatePreview && (
                    <pre
                      className="text-xs leading-relaxed max-h-56 overflow-y-auto whitespace-pre-wrap p-3 rounded-xl m-0"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-secondary)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {translatePreview.slice(-2400)}
                    </pre>
                  )}
                </div>
              )}

              {translateError && (
                <div
                  className="rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                    color: 'var(--accent)',
                  }}
                >
                  <span>{translateError}</span>
                  {settings.hasApiKey === false && (
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="px-3 py-1 rounded-lg text-white font-medium shrink-0 cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      設定 API Key
                    </button>
                  )}
                </div>
              )}

              {/* Resume Auto-Continue Card (only shown if paused/interrupted or previously imported partial doc) */}
              {(hasRemainingPdf || hasRemainingText) && !translating && (
                <div
                  className="rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div>
                    <h3 className="text-sm font-bold m-0" style={{ color: 'var(--text-primary)' }}>
                      {hasRemainingPdf && activeDoc.pdfInfo
                        ? `尚餘 ${activeDoc.pdfInfo.totalPages - activeDoc.pdfInfo.translatedUntilPage} 頁待翻譯（已譯完第 ${activeDoc.pdfInfo.translatedUntilPage} / ${activeDoc.pdfInfo.totalPages} 頁）`
                        : `尚餘 ${remainingTextSections} 節待翻譯（已完成 ${activeDoc.textQueue?.translatedSections || 0} / ${activeDoc.textQueue?.totalSections || 0} 節）`}
                    </h3>
                    <p className="text-xs mt-1 m-0" style={{ color: 'var(--text-muted)' }}>
                      點擊下方按鈕後，系統會在內部自動分批接續譯完剩餘全文並即時儲存，無需再次手動點擊。
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void runNextBatchTranslation(activeDoc, true)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {hasRemainingPdf && activeDoc.pdfInfo
                          ? `自動續譯剩餘全部 ${activeDoc.pdfInfo.totalPages - activeDoc.pdfInfo.translatedUntilPage} 頁`
                          : `自動續譯剩餘全部 ${remainingTextSections} 節`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Right Pane: Synchronized Footnotes & Endnotes Box OR Gemini Scholar Panel */}
        {showRightFootnotes && activeDoc && (
          <>
            <div
              className="pane-resizer hidden lg:block"
              data-dragging={resizingPane === 'right'}
              onMouseDown={(e) => startPaneResize('right', e)}
              title={t('拖曳調整腳註欄寬度', 'Drag to resize footnotes panel')}
            />
            <FootnoteSidePanel
              widthPx={rightPaneWidth}
              footnotes={footnoteEntries}
              activeNoteId={activeNoteId}
              syncedNoteIds={syncedNoteIds}
              currentVisiblePageRange={currentVisiblePageRange}
              onSelectNote={(nid) => setActiveNoteId(nid)}
              onJumpToBodyParagraph={(pid, nid) => {
                setActiveNoteId(nid);
                handleJumpToParagraph(pid);
              }}
              onSaveFootnoteEdit={async (pid, src, trans) => {
                await handleSaveParagraphEdit(pid, src, trans);
              }}
              onAskGeminiOnFootnote={(pid) => {
                setActiveParagraphId(pid);
                setPanelOpen(true);
              }}
              onSwitchToGemini={() => setPanelOpen(true)}
              onClose={() => {
                userClosedFootnotesRef.current = true;
                setFootnotePanelOpen(false);
              }}
            />
          </>
        )}

        {/* Right Slide-Over Gemini Scholar Panel */}
        {showRightGemini && activeDoc && (
          <GeminiPanel
            docId={activeDoc.id}
            paragraph={activeParagraph}
            thread={activeParagraph ? notes[activeParagraph.id] : undefined}
            settings={settings}
            pendingRequest={pendingTutorReq}
            onClose={() => setPanelOpen(false)}
            onThreadUpdated={handleThreadUpdated}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
      </div>

      {/* Minimalist Bottom Utility Bar — Apple macOS HIG × Linear (44px) */}
      {!focusMode && (
      <BottomUtilityBar
        isReaderWithDoc={Boolean(mainView === 'reader' && activeDoc)}
        isReaderView={mainView === 'reader'}
        outlineSidebarOpen={outlineSidebarOpen}
        footnotePanelOpen={footnotePanelOpen}
        panelOpen={panelOpen}
        focusMode={focusMode}
        footnoteCount={footnoteEntries.length}
        settings={settings}
        syncState={syncState}
        styleGuide={styleGuide}
        authRequired={authRequired}
        appUpdateStatus={appUpdateStatus}
        onToggleOutline={handleToggleOutlineSidebar}
        onToggleFootnotes={() => {
          if (footnotePanelOpen && !panelOpen) {
            userClosedFootnotesRef.current = true;
            setFootnotePanelOpen(false);
          } else {
            userClosedFootnotesRef.current = false;
            setPanelOpen(false);
            setFootnotePanelOpen(true);
          }
        }}
        onToggleFocusMode={() => setFocusMode((v) => !v)}
        onLayoutChange={(layout) => void handleLayoutChange(layout)}
        onCycleTheme={() => void handleCycleTheme()}
        onManualSyncNow={() => void handleManualSyncNow()}
        onOpenStyleGuide={() => setStyleGuideOpen(true)}
        onOpenBridge={() => {
          setBridgeInitialTask(null);
          setBridgeOpen(true);
        }}
        onOpenUsage={() => setUsageOpen(true)}
        onOpenUpdate={() => setUpdateModalOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onLogout={() => void handleLogout()}
      />
      )}

      {/* Floating Text-Selection Quick-Ask Popover */}
      {selectionPopover && (
        <div
          className="fixed z-50 -translate-x-1/2 -translate-y-full flex items-center gap-1 px-2 py-1.5 rounded-xl border"
          style={{
            left: `${selectionPopover.x}px`,
            top: `${selectionPopover.y}px`,
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onClick={() =>
              triggerQuickAskFromSelection(
                'etymology',
                `請從歷史比較語言學與語文學的角度，詳細剖析「${selectionPopover.text}」的構詞法、詞根詞源演變與在此語境下的精確含義。`,
              )
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles className="w-3 h-3" />
            詞源剖析
          </button>
          <button
            type="button"
            onClick={() => {
              const pid = selectionPopover.paragraphId;
              const txt = selectionPopover.text;
              setSelectionPopover(null);
              window.getSelection()?.removeAllRanges();
              void handleGenerateParagraphGloss(pid, txt, false);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            title="直接在段落下方產生省 Token 萊比錫逐詞標註並保存"
          >
            <Languages className="w-3 h-3" />
            萊比錫 Gloss
          </button>
          <button
            type="button"
            onClick={() =>
              triggerQuickAskFromSelection(
                'quick',
                `請結合本段上下文，深入淺出地解釋「${selectionPopover.text}」的意思與論證作用。`,
              )
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            快速解惑
          </button>
          <button
            type="button"
            onClick={() =>
              triggerQuickAskFromSelection(
                'sourcing',
                `請聯網溯源檢索關於「${selectionPopover.text}」的權威學術研究、頂刊文獻與主要學者觀點。`,
              )
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium hover:opacity-85 cursor-pointer"
            style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
          >
            <Globe className="w-3 h-3" />
            溯源
          </button>
        </div>
      )}

      {/* Reading Position Restored Toast */}
      {restoredToast && mainView === 'reader' && activeDoc && (
        <div
          className="glass-panel fixed bottom-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-4 py-2 rounded-full border text-xs shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'rgba(231, 201, 138, 0.45)',
            boxShadow: 'var(--shadow-float)',
            color: 'var(--text-primary)',
          }}
        >
          <BookOpenText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span>
            已自動回到上次閱讀位置：
            <strong className="font-mono" style={{ color: 'var(--accent)' }}>
              §{restoredToast.paragraphIndex + 1}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => {
              const first = activeDoc.paragraphs[0];
              setRestoredToast(null);
              readerMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              if (first) {
                setActiveParagraphId(first.id);
                setCurrentVisibleParaId(first.id);
                recordReadingPosition(activeDoc.id, first.id, 0, 0);
              }
            }}
            className="px-2 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer hover:opacity-85"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            回到開頭
          </button>
          <button
            type="button"
            onClick={() => setRestoredToast(null)}
            className="p-0.5 rounded hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Lazy-loaded Modals (only fetched when opened) */}
      <Suspense fallback={null}>
        {importOpen && (
          <ImportModal
            open={importOpen}
            settings={settings}
            folders={folders}
            defaultFolderId={importDefaultFolderId}
            droppedFile={droppedFile}
            onDroppedFileConsumed={() => setDroppedFile(null)}
            onSendFileToConverter={(file) => {
              setImportOpen(false);
              setDroppedFile(null);
              setDroppedConverterFile(file);
              setMainView('converter');
            }}
            onClose={() => setImportOpen(false)}
            onDocumentImported={(doc, auto) => void handleDocumentImported(doc, auto)}
          />
        )}

        {usageOpen && (
          <UsageModal
            open={usageOpen}
            onClose={() => setUsageOpen(false)}
            onOpenDocument={(docId) => {
              setUsageOpen(false);
              void handleSelectDocument(docId);
            }}
          />
        )}

        {styleGuideOpen && (
          <StyleGuideModal
            open={styleGuideOpen}
            onClose={() => setStyleGuideOpen(false)}
            documents={documents}
            onOpenDocument={(docId) => void handleSelectDocument(docId)}
            onOpenBridgeWithTask={(task) => {
              setBridgeInitialTask(task);
              setBridgeOpen(true);
            }}
            onStyleGuideChanged={setStyleGuide}
          />
        )}

        {bridgeOpen && (
          <ZeroTokenBridgeModal
            open={bridgeOpen}
            onClose={() => setBridgeOpen(false)}
            documents={documents}
            activeDocId={activeDoc?.id}
            initialTask={bridgeInitialTask}
            onDocumentUpdated={(docId) => {
              void loadLibrary(docId);
            }}
          />
        )}

        {tagManagerOpen && (
          <TagManagerModal
            open={tagManagerOpen}
            tags={tags}
            documents={documents}
            onClose={() => setTagManagerOpen(false)}
            onCreateTag={handleCreateTag}
            onUpdateTag={handleUpdateTag}
            onDeleteTag={handleDeleteTag}
          />
        )}

        {phoneticModalOpen && activeDoc && (
          <PhoneticGlossaryModal
            open={phoneticModalOpen}
            document={activeDoc}
            defaultModel={settings.translationModel || 'gemini-4-hydrogen'}
            onClose={() => setPhoneticModalOpen(false)}
            onDocumentUpdated={(updatedDoc) => setActiveDoc(updatedDoc)}
          />
        )}

        {updateModalOpen && (
          <AppUpdateModal
            open={updateModalOpen}
            status={appUpdateStatus}
            onStatusChange={setAppUpdateStatus}
            onClose={() => setUpdateModalOpen(false)}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            settings={settings}
            onClose={() => setSettingsOpen(false)}
            onSaved={(next) => {
              setSettings(next);
              if (next.appLanguage === 'en' || next.appLanguage === 'zh') {
                onServerLangLoaded(next.appLanguage);
              }
              if (next.hasApiKey && activeDocIdRef.current) {
                autoOutlineAttemptedRef.current.delete(activeDocIdRef.current);
                outlineRetryPausedRef.current.delete(activeDocIdRef.current);
                outlineRetryCountRef.current[activeDocIdRef.current] = 0;
              }
            }}
            onStorageSwitched={() => {
              void loadLibrary();
              void fetchSettings().then(setSettings).catch(() => {});
            }}
          />
        )}
      <ReaderSearchModal
        open={readerSearchOpen}
        initialQuery={readerSearchInitialQuery}
        initialScope={readerSearchInitialScope}
        folders={folders}
        onClose={() => setReaderSearchOpen(false)}
        onJumpToDoc={(docId, paragraphId) => void handleJumpToDocAndParagraph(docId, paragraphId)}
        onNavigateView={(viewId) => {
          if (viewId === 'gloss') setGlossPresetMode(undefined);
          setMainView(viewId as MainViewId);
        }}
        onCycleTheme={() => void handleCycleTheme()}
        onToggleFocusMode={() => setFocusMode((v) => !v)}
      />

      <FloatingKbAssistant
        documents={documents}
        activeDoc={activeDoc}
        settings={settings}
        standaloneNotesCount={notesHubCounts.standalone}
        onJumpToDoc={(docId, paragraphId) => void handleJumpToDocAndParagraph(docId, paragraphId)}
        onOpenNotesHub={() => setMainView('notes')}
        onOpenKnowledgeBase={() => setMainView('kb')}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      </Suspense>
    </div>
  );
}

export function App() {
  const [persistedLang, setPersistedLang] = useState<AppLanguage | undefined>(undefined);
  const persistRef = useRef<((next: AppLanguage) => void) | null>(null);
  const handleRegisterPersist = useCallback((fn: (next: AppLanguage) => void) => {
    persistRef.current = fn;
  }, []);
  const handlePersist = useCallback((next: AppLanguage) => {
    persistRef.current?.(next);
  }, []);

  return (
    <I18nProvider externalLang={persistedLang} onPersistLang={handlePersist}>
      <AppWorkspace
        onServerLangLoaded={setPersistedLang}
        registerPersistLang={handleRegisterPersist}
      />
    </I18nProvider>
  );
}

export default App;
