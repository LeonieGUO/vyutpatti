import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  VerbCaseFrame,
  VerbDirFlex,
  VerbMorphClass,
  VerbTransitivity,
  VerbVerificationStatus,
  VerbVolitionality,
} from '../../utils/tangutVerbDict';

export type VerbDirFlexFilter =
  | 'all'
  | VerbDirFlex
  | 'tpl_suffix'
  | 'aux_true'
  | 'clause_matrix';

export interface VerbDictPanelState {
  query: string;
  volFilter: 'all' | VerbVolitionality;
  trFilter: 'all' | VerbTransitivity;
  statusFilter: 'all' | VerbVerificationStatus | 'has_local_prov';
  clsFilter: 'all' | 'curated' | 'alternating' | VerbMorphClass;
  frameFilter: 'all' | VerbCaseFrame;
  dirFlexFilter: VerbDirFlexFilter;
  showTemplate: boolean;
  showAdvancedFilters: boolean;
  visibleCount: number;
  recentQueries: string[];
  rebuildingOverlay: boolean;
  overlayBanner: string | null;
}

export function buildInitialVerbDictState(
  initialQuery: string,
  recentQueries: string[],
): VerbDictPanelState {
  return {
    query: initialQuery,
    volFilter: 'all',
    trFilter: 'all',
    statusFilter: 'all',
    clsFilter: 'all',
    frameFilter: 'all',
    dirFlexFilter: 'all',
    showTemplate: false,
    showAdvancedFilters: false,
    visibleCount: 32,
    recentQueries,
    rebuildingOverlay: false,
    overlayBanner: null,
  };
}

export const VERB_DICT_STATE_KEYS = Object.keys(
  buildInitialVerbDictState('', []),
) as ReadonlyArray<keyof VerbDictPanelState & string>;

export function verbDictReducer(
  state: VerbDictPanelState,
  action: FieldReducerAction<VerbDictPanelState>,
): VerbDictPanelState {
  return applyFieldReducerAction(state, action);
}
