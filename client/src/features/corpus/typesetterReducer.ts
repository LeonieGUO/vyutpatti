import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { AncientBookEdition, AncientBookLayoutConfig } from '../../types';
import {
  ANCIENT_BOOK_SAMPLES,
  DEFAULT_ANCIENT_LAYOUT,
} from '../../utils/ancientBookTypesetter';

export interface TypesetterStudioState {
  editingId: string | undefined;
  title: string;
  tangutTitle: string;
  runningTitle: string;
  citation: string;
  rawText: string;
  columnsPerHalfPage: number;
  charsPerColumn: number;
  layout: AncientBookLayoutConfig;
  activeFolioIndex: number;
  importingFile: boolean;
  importNotice: string;
  error: string;
  saving: boolean;
  savedToast: boolean;
  draggingOver: boolean;
}

export function buildInitialTypesetterState(
  initialBook?: AncientBookEdition | null,
): TypesetterStudioState {
  const defaultSample = ANCIENT_BOOK_SAMPLES[0];
  let rawText = defaultSample.text;
  if (initialBook?.rawSourceText) {
    rawText = initialBook.rawSourceText;
  } else if (initialBook?.folios?.length) {
    rawText = initialBook.folios
      .map((f) => [...f.rightHalf, ...f.leftHalf].map((c) => c.text).filter(Boolean).join('\n'))
      .join('\n%\n');
  }
  return {
    editingId: initialBook?.isCustom ? initialBook.id : undefined,
    title: initialBook?.title || defaultSample.title,
    tangutTitle: initialBook?.tangutTitle || defaultSample.tangutTitle,
    runningTitle: initialBook?.runningTitle ?? defaultSample.runningTitle,
    citation: initialBook?.citation || defaultSample.citation,
    rawText,
    columnsPerHalfPage: initialBook?.columnsPerHalfPage || 6,
    charsPerColumn: initialBook?.charsPerColumn || 16,
    layout: {
      ...DEFAULT_ANCIENT_LAYOUT,
      ...initialBook?.layoutConfig,
    },
    activeFolioIndex: 0,
    importingFile: false,
    importNotice: '',
    error: '',
    saving: false,
    savedToast: false,
    draggingOver: false,
  };
}

export const TYPESETTER_STATE_KEYS = Object.keys(
  buildInitialTypesetterState(null),
) as ReadonlyArray<keyof TypesetterStudioState & string>;

export function typesetterReducer(
  state: TypesetterStudioState,
  action: FieldReducerAction<TypesetterStudioState>,
): TypesetterStudioState {
  return applyFieldReducerAction(state, action);
}
