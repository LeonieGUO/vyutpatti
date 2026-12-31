import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { CitationItem, KbSession, LibrarySearchHit } from '../../types';

export interface KnowledgeBaseState {
  subTab: 'chat' | 'search';
  selectedDocIds: string[];
  sessions: KbSession[];
  activeSessionId: string | null;
  model: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  useCloudStore: boolean;
  useGoogleSearch: boolean;
  input: string;
  streaming: boolean;
  streamQuestion: string;
  streamText: string;
  streamThought: string;
  streamCitations: CitationItem[];
  chatError: string;
  copiedId: string | null;
  openThoughts: Record<string, boolean>;
  searchQuery: string;
  searchHits: LibrarySearchHit[];
  searching: boolean;
  syncingCloud: boolean;
  cloudMessage: string;
}

export function buildInitialKnowledgeBaseState(params: {
  selectedDocIds: string[];
  defaultModel: string;
  defaultThinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  useCloudStore: boolean;
}): KnowledgeBaseState {
  return {
    subTab: 'chat',
    selectedDocIds: params.selectedDocIds,
    sessions: [],
    activeSessionId: null,
    model: params.defaultModel,
    thinkingLevel: params.defaultThinkingLevel,
    useCloudStore: params.useCloudStore,
    useGoogleSearch: false,
    input: '',
    streaming: false,
    streamQuestion: '',
    streamText: '',
    streamThought: '',
    streamCitations: [],
    chatError: '',
    copiedId: null,
    openThoughts: {},
    searchQuery: '',
    searchHits: [],
    searching: false,
    syncingCloud: false,
    cloudMessage: '',
  };
}

export const KNOWLEDGE_BASE_STATE_KEYS = Object.keys(
  buildInitialKnowledgeBaseState({
    selectedDocIds: [],
    defaultModel: '',
    defaultThinkingLevel: 'medium',
    useCloudStore: false,
  }),
) as ReadonlyArray<keyof KnowledgeBaseState & string>;

export function knowledgeBaseReducer(
  state: KnowledgeBaseState,
  action: FieldReducerAction<KnowledgeBaseState>,
): KnowledgeBaseState {
  return applyFieldReducerAction(state, action);
}
