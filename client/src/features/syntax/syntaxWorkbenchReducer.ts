import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  ConlluSentence,
  GrewSearchMatch,
  GrewSearchResponse,
  UdCompareResponse,
  UdCrossLinguisticResponse,
  UdTreebankMeta,
} from '../../types';

export type SyntaxTab = 'search' | 'compare' | 'tree' | 'cross';

export interface SyntaxWorkbenchState {
  tab: SyntaxTab;
  treebanks: UdTreebankMeta[];
  loadingMeta: boolean;
  selectedTb: string;
  grewQuery: string;
  headUpos: string;
  depUpos: string;
  deprel: string;
  orderFilter: 'any' | 'dep_before_head' | 'head_before_dep';
  keyword: string;
  searching: boolean;
  searchResult: GrewSearchResponse | null;
  searchError: string;
  compareA: string;
  compareB: string;
  comparing: boolean;
  compareData: UdCompareResponse | null;
  activeSentence: ConlluSentence | null;
  activeHighlights: Record<number, string>;
  treePool: GrewSearchMatch[];
  treeIdx: number;
  showRawConllu: boolean;
  uploadOpen: boolean;
  uploadName: string;
  uploadLang: string;
  uploadFamily: string;
  uploadText: string;
  uploading: boolean;
  uploadFeedback: string;
  crossLoading: boolean;
  crossData: UdCrossLinguisticResponse | null;
}

export function buildInitialSyntaxState(defaultGrewQuery: string): SyntaxWorkbenchState {
  return {
    tab: 'search',
    treebanks: [],
    loadingMeta: true,
    selectedTb: 'txg_mica',
    grewQuery: defaultGrewQuery,
    headUpos: '',
    depUpos: '',
    deprel: '',
    orderFilter: 'any',
    keyword: '',
    searching: false,
    searchResult: null,
    searchError: '',
    compareA: 'txg_lotus',
    compareB: 'txg_avatamsaka',
    comparing: false,
    compareData: null,
    activeSentence: null,
    activeHighlights: {},
    treePool: [],
    treeIdx: 0,
    showRawConllu: false,
    uploadOpen: false,
    uploadName: '',
    uploadLang: 'Classical Tibetan',
    uploadFamily: 'Sino-Tibetan / Tibetic',
    uploadText: '',
    uploading: false,
    uploadFeedback: '',
    crossLoading: false,
    crossData: null,
  };
}

export const SYNTAX_STATE_KEYS = Object.keys(
  buildInitialSyntaxState(''),
) as ReadonlyArray<keyof SyntaxWorkbenchState & string>;

export function syntaxWorkbenchReducer(
  state: SyntaxWorkbenchState,
  action: FieldReducerAction<SyntaxWorkbenchState>,
): SyntaxWorkbenchState {
  return applyFieldReducerAction(state, action);
}
