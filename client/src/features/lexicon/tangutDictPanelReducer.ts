import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { TangutDictEntry, TangutDictExample, TangutDictMeta } from '../../types';

export interface TangutDictPanelState {
  mode: 'examples' | 'entries';
  dictSource: 'all' | 'han' | 'li';
  meta: TangutDictMeta | null;
  selectedBook: string;
  entryType: 'all' | 'head' | 'word';
  limit: number;
  examples: TangutDictExample[];
  filteredExamples: number;
  entries: TangutDictEntry[];
  filteredEntries: number;
  directLiPages: Array<{ key: string; pageId: string }>;
  loading: boolean;
  copiedId: string | null;
  activeLiPage: string | null;
  batchRunning: boolean;
  batchStatus: string;
  batchError: string;
  verifyingKey: string | null;
}

export const INITIAL_TANGUT_DICT_PANEL_STATE: TangutDictPanelState = {
  mode: 'examples',
  dictSource: 'all',
  meta: null,
  selectedBook: 'all',
  entryType: 'all',
  limit: 30,
  examples: [],
  filteredExamples: 0,
  entries: [],
  filteredEntries: 0,
  directLiPages: [],
  loading: true,
  copiedId: null,
  activeLiPage: null,
  batchRunning: false,
  batchStatus: '',
  batchError: '',
  verifyingKey: null,
};

export const TANGUT_DICT_PANEL_STATE_KEYS = Object.keys(
  INITIAL_TANGUT_DICT_PANEL_STATE,
) as ReadonlyArray<keyof TangutDictPanelState & string>;

export function tangutDictPanelReducer(
  state: TangutDictPanelState,
  action: FieldReducerAction<TangutDictPanelState>,
): TangutDictPanelState {
  return applyFieldReducerAction(state, action);
}
