import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  CollationManuscriptSummary,
  DualCollateResult,
  GlossCorpusEntry,
  ManuscriptPlateManifest,
} from '../../types';
import type { TexPreviewState, VerticalPaperTheme } from '../../components/collation/types';

export interface CollationViewState {
  manuscripts: CollationManuscriptSummary[];
  selectedBookId: string;
  book: AncientBookEdition | null;
  manifest: ManuscriptPlateManifest | null;
  entries: GlossCorpusEntry[];
  loadingList: boolean;
  loadingDetail: boolean;
  tocOpen: boolean;
  tocFilter: string;
  activeFolioIndex: number;
  activeSubPlateIdx: number;
  splitRatio: number;
  draggingSplit: boolean;
  zoomMode: 'fit' | 'manual';
  zoomScale: number;
  pan: { x: number; y: number };
  isPanning: boolean;
  highContrast: boolean;
  invertPlate: boolean;
  fullscreenPlate: boolean;
  paperTheme: VerticalPaperTheme;
  halfFilter: 'both' | 'right' | 'left';
  selectedColumn: { col: AncientBookColumn; folio: AncientBookFolio } | null;
  editingCol: boolean;
  draftText: string;
  draftSubText: string;
  draftLabel: string;
  savingCol: boolean;
  saveFeedback: string | null;
  copiedColId: string | null;
  dirSearch: string;
  dirPlateFilter: 'all' | 'bound' | 'unbound';
  uploadingPlates: boolean;
  uploadError: string | null;
  glossScope: 'folio' | 'all';
  glossQuery: string;
  runningDualOcr: boolean;
  dualOcrResult: DualCollateResult | null;
  dualOcrPlateName: string;
  dualOcrModalOpen: boolean;
  dualOcrBanner: string | null;
  texMenuOpen: boolean;
  texMenuPos: { top: number; left: number; maxHeight: number } | null;
  exportingTex: boolean;
  texPreview: TexPreviewState | null;
  copiedTex: boolean;
  downloadedTex: boolean;
  compilingPdf: boolean;
  pdfCompileStatus: { ok: boolean; message: string } | null;
}

export type CollationViewAction =
  | { type: 'PATCH'; patch: Partial<CollationViewState> }
  | {
      type: 'SET';
      key: keyof CollationViewState;
      value: unknown;
    }
  | { type: 'START_BOOK_LOAD' }
  | { type: 'BOOK_LOADED'; book: AncientBookEdition; manifest: ManuscriptPlateManifest | null };

export const INITIAL_COLLATION_STATE: CollationViewState = {
  manuscripts: [],
  selectedBookId: '',
  book: null,
  manifest: null,
  entries: [],
  loadingList: true,
  loadingDetail: false,
  tocOpen: true,
  tocFilter: '',
  activeFolioIndex: 0,
  activeSubPlateIdx: 0,
  splitRatio: 49,
  draggingSplit: false,
  zoomMode: 'fit',
  zoomScale: 1,
  pan: { x: 0, y: 0 },
  isPanning: false,
  highContrast: false,
  invertPlate: false,
  fullscreenPlate: false,
  paperTheme: 'paper',
  halfFilter: 'both',
  selectedColumn: null,
  editingCol: false,
  draftText: '',
  draftSubText: '',
  draftLabel: '',
  savingCol: false,
  saveFeedback: null,
  copiedColId: null,
  dirSearch: '',
  dirPlateFilter: 'all',
  uploadingPlates: false,
  uploadError: null,
  glossScope: 'folio',
  glossQuery: '',
  runningDualOcr: false,
  dualOcrResult: null,
  dualOcrPlateName: '',
  dualOcrModalOpen: false,
  dualOcrBanner: null,
  texMenuOpen: false,
  texMenuPos: null,
  exportingTex: false,
  texPreview: null,
  copiedTex: false,
  downloadedTex: false,
  compilingPdf: false,
  pdfCompileStatus: null,
};

export const COLLATION_STATE_KEYS = Object.keys(
  INITIAL_COLLATION_STATE,
) as ReadonlyArray<keyof CollationViewState & string>;

export function collationViewReducer(
  state: CollationViewState,
  action: CollationViewAction,
): CollationViewState {
  switch (action.type) {
    case 'PATCH':
      return { ...state, ...action.patch };
    case 'SET': {
      const prev = state[action.key];
      const next = typeof action.value === 'function' ? action.value(prev) : action.value;
      return Object.is(prev, next) ? state : { ...state, [action.key]: next };
    }
    case 'START_BOOK_LOAD':
      return {
        ...state,
        loadingDetail: true,
        selectedColumn: null,
        editingCol: false,
        saveFeedback: null,
        uploadError: null,
      };
    case 'BOOK_LOADED':
      return {
        ...state,
        book: action.book,
        manifest: action.manifest,
        activeFolioIndex: 0,
        activeSubPlateIdx: 0,
        halfFilter: 'both',
        zoomMode: 'fit',
        zoomScale: 1,
        pan: { x: 0, y: 0 },
      };
  }
}
