import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookSummary,
  CorpusVerificationStatus,
  GlossCorpusResponse,
  GrammarKbRecord,
  InterpretationStance,
} from '../../types';
import type { TangutCorpusTier } from '../../utils/tangutCorpusTier';

export type CorpusSourceCategoryId = 'ancient' | 'secular' | 'buddhist' | 'grammar' | 'dict';

export interface TangutCorpusState {
  subTab: 'corpus' | 'ancient' | 'review' | 'parallel' | 'concordance' | 'dictionary' | 'grammar';
  ancientBooks: AncientBookSummary[];
  inlineAncientBook: AncientBookEdition | null;
  inlineFolioIndex: number;
  inlineSelectedCol: AncientBookColumn | null;
  selectedLang: 'tangut' | 'tibetan' | 'all';
  query: string;
  debouncedQuery: string;
  selectedSource: string;
  selectedStatus: 'all' | CorpusVerificationStatus;
  onlyApparatus: boolean;
  onlyParallels: boolean;
  selectedCategory: string;
  limit: number;
  showAllFlat: boolean;
  dirSearch: string;
  dirCategory: 'all' | CorpusSourceCategoryId;
  dirTierFilter: 'all' | TangutCorpusTier;
  corpus: GlossCorpusResponse | null;
  grammarKb: GrammarKbRecord | null;
  loading: boolean;
  busyKey: string | null;
  confirmDeleteKey: string | null;
  editingEntry: {
    key: string;
    sourceDoc: string;
    reviewerNote: string;
    markdown: string;
  } | null;
  addingApparatus: {
    key: string;
    scholar: string;
    citation: string;
    targetForm: string;
    reading: string;
    stance: InterpretationStance;
    commentary: string;
  } | null;
  apparatusError: string;
  editError: string;
  cacheNotice: string;
}

export const INITIAL_CORPUS_STATE: TangutCorpusState = {
  subTab: 'corpus',
  ancientBooks: [],
  inlineAncientBook: null,
  inlineFolioIndex: 0,
  inlineSelectedCol: null,
  selectedLang: 'tangut',
  query: '',
  debouncedQuery: '',
  selectedSource: 'all',
  selectedStatus: 'all',
  onlyApparatus: false,
  onlyParallels: false,
  selectedCategory: 'all',
  limit: 30,
  showAllFlat: false,
  dirSearch: '',
  dirCategory: 'all',
  dirTierFilter: 'all',
  corpus: null,
  grammarKb: null,
  loading: true,
  busyKey: null,
  confirmDeleteKey: null,
  editingEntry: null,
  addingApparatus: null,
  apparatusError: '',
  editError: '',
  cacheNotice: '',
};

export const CORPUS_STATE_KEYS = Object.keys(
  INITIAL_CORPUS_STATE,
) as ReadonlyArray<keyof TangutCorpusState & string>;

export function tangutCorpusReducer(
  state: TangutCorpusState,
  action: FieldReducerAction<TangutCorpusState>,
): TangutCorpusState {
  return applyFieldReducerAction(state, action);
}
