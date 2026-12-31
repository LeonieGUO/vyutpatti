import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';

export interface ReaderOutlineState {
  tab: 'toc' | 'bookmarks';
  bookmarkFilter: 'bookmarks' | 'all_marked';
  bookmarkQuery: string;
  collapsedIds: Record<string, boolean>;
  editMode: boolean;
  savingManual: boolean;
  editingItemId: string | null;
  draftTitle: string;
  draftSourceTitle: string;
  draftLevel: 1 | 2 | 3 | 4;
  draftParaNum: number;
  addingItem: boolean;
  newTitle: string;
  newSourceTitle: string;
  newLevel: 1 | 2 | 3 | 4;
  newParaNum: number;
}

export const INITIAL_READER_OUTLINE_STATE: ReaderOutlineState = {
  tab: 'toc',
  bookmarkFilter: 'bookmarks',
  bookmarkQuery: '',
  collapsedIds: {},
  editMode: false,
  savingManual: false,
  editingItemId: null,
  draftTitle: '',
  draftSourceTitle: '',
  draftLevel: 1,
  draftParaNum: 1,
  addingItem: false,
  newTitle: '',
  newSourceTitle: '',
  newLevel: 2,
  newParaNum: 1,
};

export const READER_OUTLINE_STATE_KEYS = Object.keys(
  INITIAL_READER_OUTLINE_STATE,
) as ReadonlyArray<keyof ReaderOutlineState & string>;

export function readerOutlineReducer(
  state: ReaderOutlineState,
  action: FieldReducerAction<ReaderOutlineState>,
): ReaderOutlineState {
  return applyFieldReducerAction(state, action);
}
