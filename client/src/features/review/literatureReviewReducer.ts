import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  CitationItem,
  LiteratureReviewRecord,
  ReviewDiscipline,
  ReviewOrganizationMode,
} from '../../types';

export interface LiteratureReviewState {
  selectedDocIds: string[];
  folderFilter: string;
  topic: string;
  organizationMode: ReviewOrganizationMode;
  discipline: ReviewDiscipline;
  includeUserNotes: boolean;
  useGoogleSearch: boolean;
  model: string;
  reviews: LiteratureReviewRecord[];
  activeReviewId: string | null;
  generating: boolean;
  statusMsg: string;
  streamContent: string;
  streamThought: string;
  streamCitations: CitationItem[];
  showThought: boolean;
  error: string;
  editing: boolean;
  editTitle: string;
  editContent: string;
  savingEdit: boolean;
  copied: boolean;
  savedToNotes: boolean;
  showSourceList: boolean;
}

export function buildInitialLiteratureReviewState(
  initialDocIds: string[],
  defaultModel: string,
): LiteratureReviewState {
  return {
    selectedDocIds: initialDocIds,
    folderFilter: 'all',
    topic: '',
    organizationMode: 'both',
    discipline: 'auto',
    includeUserNotes: true,
    useGoogleSearch: false,
    model: defaultModel,
    reviews: [],
    activeReviewId: null,
    generating: false,
    statusMsg: '',
    streamContent: '',
    streamThought: '',
    streamCitations: [],
    showThought: false,
    error: '',
    editing: false,
    editTitle: '',
    editContent: '',
    savingEdit: false,
    copied: false,
    savedToNotes: false,
    showSourceList: false,
  };
}

export const LITERATURE_REVIEW_STATE_KEYS = Object.keys(
  buildInitialLiteratureReviewState([], ''),
) as ReadonlyArray<keyof LiteratureReviewState & string>;

export function literatureReviewReducer(
  state: LiteratureReviewState,
  action: FieldReducerAction<LiteratureReviewState>,
): LiteratureReviewState {
  return applyFieldReducerAction(state, action);
}
