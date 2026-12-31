import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { NotesHubResponse } from '../../types';

export type NotesHubFilter = 'all' | 'user' | 'standalone' | 'bookmarks' | 'gemini';

export interface NotesHubState {
  data: NotesHubResponse | null;
  loading: boolean;
  filter: NotesHubFilter;
  selectedTag: string | null;
  query: string;
  creating: boolean;
  editingStandaloneId: string | null;
  draftTitle: string;
  draftContent: string;
  draftTags: string;
  saving: boolean;
  editingParaKey: string | null;
  paraNoteDraft: string;
  paraTagsDraft: string;
  copiedKey: string | null;
}

export const INITIAL_NOTES_HUB_STATE: NotesHubState = {
  data: null,
  loading: true,
  filter: 'all',
  selectedTag: null,
  query: '',
  creating: false,
  editingStandaloneId: null,
  draftTitle: '',
  draftContent: '',
  draftTags: '',
  saving: false,
  editingParaKey: null,
  paraNoteDraft: '',
  paraTagsDraft: '',
  copiedKey: null,
};

export const NOTES_HUB_STATE_KEYS = Object.keys(
  INITIAL_NOTES_HUB_STATE,
) as ReadonlyArray<keyof NotesHubState & string>;

export function notesHubReducer(
  state: NotesHubState,
  action: FieldReducerAction<NotesHubState>,
): NotesHubState {
  return applyFieldReducerAction(state, action);
}
