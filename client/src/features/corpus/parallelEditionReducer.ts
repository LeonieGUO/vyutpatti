import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  ParallelEditionDetailResponse,
  ParallelEditionSummary,
  ParallelLang,
} from '../../types';

export interface ParallelEditionPanelState {
  editions: ParallelEditionSummary[];
  selectedId: string;
  detail: ParallelEditionDetailResponse | null;
  loading: boolean;
  query: string;
  debouncedQuery: string;
  filter: 'all' | 'collated' | 'trilingual' | 'notes';
  section: string;
  layoutMode: 'columns' | 'stacked';
  showGloss: boolean;
  visibleLangs: Record<ParallelLang, boolean>;
  activeAppendixId: string | null;
  limit: number;
  showRubbingPanel: boolean;
  localRubbingUrl: string | null;
  rubbingZoom: number;
}

export const INITIAL_PARALLEL_EDITION_STATE: ParallelEditionPanelState = {
  editions: [],
  selectedId: '',
  detail: null,
  loading: true,
  query: '',
  debouncedQuery: '',
  filter: 'collated',
  section: 'all',
  layoutMode: 'columns',
  showGloss: true,
  visibleLangs: {
    tangut: true,
    tibetan: true,
    chinese: true,
    sanskrit: true,
    uyghur: true,
    english: true,
    other: true,
  },
  activeAppendixId: null,
  limit: 60,
  showRubbingPanel: false,
  localRubbingUrl: null,
  rubbingZoom: 100,
};

export const PARALLEL_EDITION_STATE_KEYS = Object.keys(
  INITIAL_PARALLEL_EDITION_STATE,
) as ReadonlyArray<keyof ParallelEditionPanelState & string>;

export function parallelEditionReducer(
  state: ParallelEditionPanelState,
  action: FieldReducerAction<ParallelEditionPanelState>,
): ParallelEditionPanelState {
  return applyFieldReducerAction(state, action);
}
