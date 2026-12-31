import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { CitationItem, KbSession, LibrarySearchHit } from '../../types';
import {
  loadPrefs,
  type AssistantTab,
  type DictationEntry,
  type DocumentPiPWindowLike,
  type LocalOllamaStatus,
  type SavedPrefs,
  type ScopePreset,
} from '../../components/kb/kbAssistantHelpers';

export interface FloatingKbState {
  open: boolean;
  expanded: boolean;
  tab: AssistantTab;
  pipWindow: DocumentPiPWindowLike | null;
  pipContainer: HTMLElement | null;
  prefs: SavedPrefs;
  ollamaStatus: LocalOllamaStatus | null;
  checkingOllama: boolean;
  backendNeedsRestart: boolean;
  scopePreset: ScopePreset;
  customDocIds: string[];
  scopePickerOpen: boolean;
  sessionMenuOpen: boolean;
  sessions: KbSession[];
  activeSessionId: string | null;
  sessionsLoaded: boolean;
  model: string;
  useGoogleSearch: boolean;
  useCloudStore: boolean;
  chatInput: string;
  streaming: boolean;
  streamQuestion: string;
  streamText: string;
  streamThought: string;
  streamCitations: CitationItem[];
  chatError: string;
  openThoughts: Record<string, boolean>;
  copiedId: string | null;
  dictationDraft: string;
  dictationHistory: DictationEntry[];
  polishing: boolean;
  searchQuery: string;
  searchHits: LibrarySearchHit[];
  searching: boolean;
  recording: boolean;
  recordingTarget: AssistantTab;
  recordingSeconds: number;
  audioLevel: number;
  transcribing: boolean;
  voiceError: string;
  voiceStatusToast: string;
}

export function buildInitialFloatingKbState(
  prefs: SavedPrefs,
  defaultModel: string,
  useCloudStore: boolean,
  initialOpen = false,
): FloatingKbState {
  return {
    open: initialOpen,
    expanded: false,
    tab: 'chat',
    pipWindow: null,
    pipContainer: null,
    prefs,
    ollamaStatus: null,
    checkingOllama: false,
    backendNeedsRestart: false,
    scopePreset: 'all',
    customDocIds: [],
    scopePickerOpen: false,
    sessionMenuOpen: false,
    sessions: [],
    activeSessionId: null,
    sessionsLoaded: false,
    model: defaultModel,
    useGoogleSearch: false,
    useCloudStore,
    chatInput: '',
    streaming: false,
    streamQuestion: '',
    streamText: '',
    streamThought: '',
    streamCitations: [],
    chatError: '',
    openThoughts: {},
    copiedId: null,
    dictationDraft: '',
    dictationHistory: [],
    polishing: false,
    searchQuery: '',
    searchHits: [],
    searching: false,
    recording: false,
    recordingTarget: 'chat',
    recordingSeconds: 0,
    audioLevel: 0,
    transcribing: false,
    voiceError: '',
    voiceStatusToast: '',
  };
}

export const FLOATING_KB_STATE_KEYS = Object.keys(
  buildInitialFloatingKbState(loadPrefs(false), '', false),
) as ReadonlyArray<keyof FloatingKbState & string>;

export function floatingKbReducer(
  state: FloatingKbState,
  action: FieldReducerAction<FloatingKbState>,
): FloatingKbState {
  return applyFieldReducerAction(state, action);
}
