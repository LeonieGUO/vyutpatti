import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { ParagraphItem } from '../../types';

export interface ParagraphCardState {
  editing: boolean;
  editBilingual: boolean;
  draftSource: string;
  draftTranslation: string;
  draftPageRange: string;
  syncCorpusOnEdit: boolean;
  saving: boolean;
  confirmingDelete: boolean;
  deleting: boolean;
  moreMenuOpen: boolean;
  editingGloss: boolean;
  draftGloss: string;
  syncCorpusOnGlossEdit: boolean;
  savingGlossEdit: boolean;
  corpusSyncToast: string;
  copiedHmstKey: string | null;
  editingNote: boolean;
  draftNote: string;
  draftTags: string;
  alsoBookmark: boolean;
  savingNote: boolean;
  verifyingGloss: boolean;
  savingToCorpus: boolean;
  savedToCorpus: boolean;
}

export function buildInitialParagraphCardState(paragraph: Pick<
  ParagraphItem,
  'source' | 'translation' | 'pageRange' | 'userNote' | 'tags' | 'bookmarked'
>): ParagraphCardState {
  return {
    editing: false,
    editBilingual: false,
    draftSource: paragraph.source,
    draftTranslation: paragraph.translation,
    draftPageRange: paragraph.pageRange || '',
    syncCorpusOnEdit: true,
    saving: false,
    confirmingDelete: false,
    deleting: false,
    moreMenuOpen: false,
    editingGloss: false,
    draftGloss: '',
    syncCorpusOnGlossEdit: true,
    savingGlossEdit: false,
    corpusSyncToast: '',
    copiedHmstKey: null,
    editingNote: false,
    draftNote: paragraph.userNote || '',
    draftTags: (paragraph.tags || []).join(', '),
    alsoBookmark: Boolean(paragraph.bookmarked),
    savingNote: false,
    verifyingGloss: false,
    savingToCorpus: false,
    savedToCorpus: false,
  };
}

export const PARAGRAPH_CARD_STATE_KEYS = Object.keys(
  buildInitialParagraphCardState({ source: '', translation: '' }),
) as ReadonlyArray<keyof ParagraphCardState & string>;

export function paragraphCardReducer(
  state: ParagraphCardState,
  action: FieldReducerAction<ParagraphCardState>,
): ParagraphCardState {
  return applyFieldReducerAction(state, action);
}
