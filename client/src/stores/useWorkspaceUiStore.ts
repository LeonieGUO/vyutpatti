import { create } from 'zustand';
import type { MainViewId } from '../config/featureTiers';
import type { BridgeTaskRecord } from '../types';
import { OUTLINE_SIDEBAR_OPEN_KEY } from '../utils/readerHelpers';

const SHOW_EXPERIMENTAL_KEY = 'vyutpatti_show_experimental_modules';

function readBoolStorage(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
  } catch {
    // ignore storage errors in SSR/private mode
  }
  return fallback;
}

export interface WorkspaceUiState {
  // Primary navigation
  mainView: MainViewId;
  lexiconPrefillQuery: string;
  showExperimentalModules: boolean;

  // Layout & sidebars
  sidebarOpen: boolean;
  outlineSidebarOpen: boolean;
  focusMode: boolean;
  tangutMenuOpen: boolean;
  docToolsMenuOpen: boolean;
  exportMenuOpen: boolean;
  leftPaneWidth: number;
  rightPaneWidth: number;
  resizingPane: 'left' | 'right' | null;
  panelOpen: boolean;
  footnotePanelOpen: boolean;
  activeNoteId: string | null;

  // Modals
  updateModalOpen: boolean;
  tagManagerOpen: boolean;
  styleGuideOpen: boolean;
  bridgeOpen: boolean;
  bridgeInitialTask: BridgeTaskRecord | null;
  docTagPickerOpen: boolean;
  phoneticModalOpen: boolean;
  importOpen: boolean;
  importDefaultFolderId: string | undefined;
  settingsOpen: boolean;
  usageOpen: boolean;
  readerSearchOpen: boolean;
  readerSearchInitialQuery: string;
  readerSearchInitialScope: 'all' | 'metadata' | 'fulltext';

  // Actions
  setMainView: (view: MainViewId) => void;
  setLexiconPrefillQuery: (q: string) => void;
  setShowExperimentalModules: (show: boolean) => void;
  toggleExperimentalModules: () => void;

  setSidebarOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setOutlineSidebarOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setFocusMode: (val: boolean | ((prev: boolean) => boolean)) => void;
  setTangutMenuOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setDocToolsMenuOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setExportMenuOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setLeftPaneWidth: (w: number) => void;
  setRightPaneWidth: (w: number) => void;
  setResizingPane: (side: 'left' | 'right' | null) => void;
  setPanelOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setFootnotePanelOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setActiveNoteId: (id: string | null) => void;

  setUpdateModalOpen: (open: boolean) => void;
  setTagManagerOpen: (open: boolean) => void;
  setStyleGuideOpen: (open: boolean) => void;
  setBridgeOpen: (open: boolean) => void;
  setBridgeInitialTask: (task: BridgeTaskRecord | null) => void;
  setDocTagPickerOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setPhoneticModalOpen: (open: boolean) => void;
  setImportOpen: (open: boolean) => void;
  setImportDefaultFolderId: (id: string | undefined) => void;
  setSettingsOpen: (open: boolean) => void;
  setUsageOpen: (open: boolean) => void;
  setReaderSearchOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setReaderSearchInitialQuery: (q: string) => void;
  setReaderSearchInitialScope: (scope: 'all' | 'metadata' | 'fulltext') => void;
}

const resolveBool = (val: boolean | ((prev: boolean) => boolean), prev: boolean): boolean =>
  typeof val === 'function' ? val(prev) : val;

export const useWorkspaceUiStore = create<WorkspaceUiState>((set) => ({
  mainView: 'home',
  lexiconPrefillQuery: '',
  showExperimentalModules: readBoolStorage(SHOW_EXPERIMENTAL_KEY, true),

  sidebarOpen: true,
  outlineSidebarOpen: readBoolStorage(OUTLINE_SIDEBAR_OPEN_KEY, false),
  focusMode: false,
  tangutMenuOpen: false,
  docToolsMenuOpen: false,
  exportMenuOpen: false,
  leftPaneWidth: 276,
  rightPaneWidth: 340,
  resizingPane: null,
  panelOpen: false,
  footnotePanelOpen: false,
  activeNoteId: null,

  updateModalOpen: false,
  tagManagerOpen: false,
  styleGuideOpen: false,
  bridgeOpen: false,
  bridgeInitialTask: null,
  docTagPickerOpen: false,
  phoneticModalOpen: false,
  importOpen: false,
  importDefaultFolderId: undefined,
  settingsOpen: false,
  usageOpen: false,
  readerSearchOpen: false,
  readerSearchInitialQuery: '',
  readerSearchInitialScope: 'all',

  setMainView: (mainView) => set({ mainView }),
  setLexiconPrefillQuery: (lexiconPrefillQuery) => set({ lexiconPrefillQuery }),
  setShowExperimentalModules: (showExperimentalModules) => {
    try {
      localStorage.setItem(SHOW_EXPERIMENTAL_KEY, showExperimentalModules ? '1' : '0');
    } catch {
      // ignore
    }
    set({ showExperimentalModules });
  },
  toggleExperimentalModules: () =>
    set((s) => {
      const next = !s.showExperimentalModules;
      try {
        localStorage.setItem(SHOW_EXPERIMENTAL_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return { showExperimentalModules: next };
    }),

  setSidebarOpen: (val) => set((s) => ({ sidebarOpen: resolveBool(val, s.sidebarOpen) })),
  setOutlineSidebarOpen: (val) =>
    set((s) => ({ outlineSidebarOpen: resolveBool(val, s.outlineSidebarOpen) })),
  setFocusMode: (val) => set((s) => ({ focusMode: resolveBool(val, s.focusMode) })),
  setTangutMenuOpen: (val) => set((s) => ({ tangutMenuOpen: resolveBool(val, s.tangutMenuOpen) })),
  setDocToolsMenuOpen: (val) =>
    set((s) => ({ docToolsMenuOpen: resolveBool(val, s.docToolsMenuOpen) })),
  setExportMenuOpen: (val) => set((s) => ({ exportMenuOpen: resolveBool(val, s.exportMenuOpen) })),
  setLeftPaneWidth: (leftPaneWidth) => set({ leftPaneWidth }),
  setRightPaneWidth: (rightPaneWidth) => set({ rightPaneWidth }),
  setResizingPane: (resizingPane) => set({ resizingPane }),
  setPanelOpen: (val) => set((s) => ({ panelOpen: resolveBool(val, s.panelOpen) })),
  setFootnotePanelOpen: (val) =>
    set((s) => ({ footnotePanelOpen: resolveBool(val, s.footnotePanelOpen) })),
  setActiveNoteId: (activeNoteId) => set({ activeNoteId }),

  setUpdateModalOpen: (updateModalOpen) => set({ updateModalOpen }),
  setTagManagerOpen: (tagManagerOpen) => set({ tagManagerOpen }),
  setStyleGuideOpen: (styleGuideOpen) => set({ styleGuideOpen }),
  setBridgeOpen: (bridgeOpen) => set({ bridgeOpen }),
  setBridgeInitialTask: (bridgeInitialTask) => set({ bridgeInitialTask }),
  setDocTagPickerOpen: (val) =>
    set((s) => ({ docTagPickerOpen: resolveBool(val, s.docTagPickerOpen) })),
  setPhoneticModalOpen: (phoneticModalOpen) => set({ phoneticModalOpen }),
  setImportOpen: (importOpen) => set({ importOpen }),
  setImportDefaultFolderId: (importDefaultFolderId) => set({ importDefaultFolderId }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  setUsageOpen: (usageOpen) => set({ usageOpen }),
  setReaderSearchOpen: (val) =>
    set((s) => ({ readerSearchOpen: resolveBool(val, s.readerSearchOpen) })),
  setReaderSearchInitialQuery: (readerSearchInitialQuery) => set({ readerSearchInitialQuery }),
  setReaderSearchInitialScope: (readerSearchInitialScope) => set({ readerSearchInitialScope }),
}));
