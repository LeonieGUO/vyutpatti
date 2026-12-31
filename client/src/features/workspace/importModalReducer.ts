import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { DomainFocus, ParagraphItem } from '../../types';

export type ImportTab = 'markdown' | 'pdf' | 'word' | 'text' | 'url';

export interface ImportModalState {
  tab: ImportTab;
  title: string;
  authors: string;
  domain: DomainFocus;
  folderId: string;
  autoHmst: boolean;
  generatingHmst: boolean;
  markdownText: string;
  mdFileName: string;
  mdPreview: {
    totalParagraphs: number;
    preview: ParagraphItem[];
  } | null;
  pdfFile: File | null;
  pagesPerBatch: number;
  wordFile: File | null;
  wordMode: 'auto' | 'translate' | 'bilingual';
  rawText: string;
  maxCharsPerSection: number;
  articleUrl: string;
  loading: boolean;
  error: string;
  draggingOverModal: boolean;
}

export function buildInitialImportModalState(defaultFolderId = ''): ImportModalState {
  return {
    tab: 'markdown',
    title: '',
    authors: '',
    domain: 'buddhist_philology',
    folderId: defaultFolderId,
    autoHmst: true,
    generatingHmst: false,
    markdownText: '',
    mdFileName: '',
    mdPreview: null,
    pdfFile: null,
    pagesPerBatch: 5,
    wordFile: null,
    wordMode: 'auto',
    rawText: '',
    maxCharsPerSection: 4200,
    articleUrl: '',
    loading: false,
    error: '',
    draggingOverModal: false,
  };
}

export const IMPORT_MODAL_STATE_KEYS = Object.keys(
  buildInitialImportModalState(),
) as ReadonlyArray<keyof ImportModalState & string>;

export function importModalReducer(
  state: ImportModalState,
  action: FieldReducerAction<ImportModalState>,
): ImportModalState {
  return applyFieldReducerAction(state, action);
}
