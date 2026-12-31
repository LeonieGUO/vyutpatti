import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  BuddhistCategory,
  BuddhistStyle,
  BuddhistVerificationStatus,
} from '../../utils/tangutBuddhistLexicon';

export interface BuddhistLexiconPanelState {
  query: string;
  styleFilter: 'all' | BuddhistStyle;
  statusFilter: 'all' | BuddhistVerificationStatus | 'has_example';
  catFilter: 'all' | BuddhistCategory;
  lenFilter: 'all' | '2' | '3' | '4+';
  showAdvancedFilters: boolean;
  visibleCount: number;
  recentQueries: string[];
  rebuilding: boolean;
  rebuildError: string | null;
}

export function buildInitialBuddhistLexiconState(
  initialQuery: string,
  recentQueries: string[],
): BuddhistLexiconPanelState {
  return {
    query: initialQuery,
    styleFilter: 'all',
    statusFilter: 'all',
    catFilter: 'all',
    lenFilter: 'all',
    showAdvancedFilters: false,
    visibleCount: 36,
    recentQueries,
    rebuilding: false,
    rebuildError: null,
  };
}

export const BUDDHIST_LEXICON_STATE_KEYS = Object.keys(
  buildInitialBuddhistLexiconState('', []),
) as ReadonlyArray<keyof BuddhistLexiconPanelState & string>;

export function buddhistLexiconReducer(
  state: BuddhistLexiconPanelState,
  action: FieldReducerAction<BuddhistLexiconPanelState>,
): BuddhistLexiconPanelState {
  return applyFieldReducerAction(state, action);
}
