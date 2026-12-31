import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { ParagraphFilter } from './sidebarReducer';
import type { MainViewId } from '../../config/featureTiers';
import type {
  AppSettings,
  AppUpdateStatus,
  DocumentRecord,
  DocumentSummary,
  FolderRecord,
  NotesMap,
  StyleGuideRecord,
  TagRecord,
  TutorMode,
} from '../../types';
import { FALLBACK_SETTINGS } from '../../utils/readerHelpers';

export interface AppWorkspaceState {
  authChecking: boolean;
  authRequired: boolean;
  authenticated: boolean;
  settings: AppSettings;
  appUpdateStatus: AppUpdateStatus | null;
  documents: DocumentSummary[];
  folders: FolderRecord[];
  tags: TagRecord[];
  activeDoc: DocumentRecord | null;
  notes: NotesMap;
  styleGuide: StyleGuideRecord | null;
  quickTagDraft: string;
  generatingOutline: boolean;
  outlineError: string;
  retryCountdownSec: number | null;
  currentVisibleParaId: string | null;
  restoredToast: {
    paragraphIndex: number;
    paragraphId: string;
  } | null;
  navHistory: Array<{ view: MainViewId; docId: string | null }>;
  navIndex: number;
  glossPresetMode: 'tangut' | 'other' | undefined;
  glossPrefillText: string;
  glossingParaIds: Record<string, boolean>;
  notesHubCounts: { total: number; standalone: number };
  activeParagraphId: string | null;
  formattingHmst: boolean;
  optimizingLayout: boolean;
  layoutOptimizeToast: string;
  copiedCitation: boolean;
  showPhoneticOverlay: boolean;
  editingHeaderTitle: boolean;
  headerTitleDraft: string;
  detectedGDrivePath: string | null;
  dismissedGDriveBanner: boolean;
  autoBindingGDrive: boolean;
  searchQuery: string;
  filter: ParagraphFilter;
  droppedFile: File | null;
  droppedConverterFile: File | null;
  selectionPopover: {
    paragraphId: string;
    text: string;
    x: number;
    y: number;
  } | null;
  pendingTutorReq: {
    mode: TutorMode;
    selectedText?: string;
    autoPrompt?: string;
    nonce: number;
  } | null;
  translating: boolean;
  translateStatus: string;
  translatePreview: string;
  translateError: string;
}

export const INITIAL_APP_WORKSPACE_STATE: AppWorkspaceState = {
  authChecking: true,
  authRequired: false,
  authenticated: true,
  settings: FALLBACK_SETTINGS,
  appUpdateStatus: null,
  documents: [],
  folders: [],
  tags: [],
  activeDoc: null,
  notes: {},
  styleGuide: null,
  quickTagDraft: '',
  generatingOutline: false,
  outlineError: '',
  retryCountdownSec: null,
  currentVisibleParaId: null,
  restoredToast: null,
  navHistory: [{ view: 'home', docId: null }],
  navIndex: 0,
  glossPresetMode: undefined,
  glossPrefillText: '',
  glossingParaIds: {},
  notesHubCounts: { total: 0, standalone: 0 },
  activeParagraphId: null,
  formattingHmst: false,
  optimizingLayout: false,
  layoutOptimizeToast: '',
  copiedCitation: false,
  showPhoneticOverlay: true,
  editingHeaderTitle: false,
  headerTitleDraft: '',
  detectedGDrivePath: null,
  dismissedGDriveBanner: false,
  autoBindingGDrive: false,
  searchQuery: '',
  filter: 'all',
  droppedFile: null,
  droppedConverterFile: null,
  selectionPopover: null,
  pendingTutorReq: null,
  translating: false,
  translateStatus: '',
  translatePreview: '',
  translateError: '',
};

export const APP_WORKSPACE_STATE_KEYS = Object.keys(
  INITIAL_APP_WORKSPACE_STATE,
) as ReadonlyArray<keyof AppWorkspaceState & string>;

export type AppWorkspaceAction =
  | FieldReducerAction<AppWorkspaceState>
  | { type: 'PUSH_NAV'; snap: { view: MainViewId; docId: string | null } };

export function appWorkspaceReducer(
  state: AppWorkspaceState,
  action: AppWorkspaceAction,
): AppWorkspaceState {
  if (action.type === 'PUSH_NAV') {
    const cur = state.navHistory[state.navIndex];
    if (cur && cur.view === action.snap.view && cur.docId === action.snap.docId) {
      return state;
    }
    const next = [...state.navHistory.slice(0, state.navIndex + 1), action.snap].slice(-60);
    return { ...state, navHistory: next, navIndex: next.length - 1 };
  }
  return applyFieldReducerAction(state, action);
}
