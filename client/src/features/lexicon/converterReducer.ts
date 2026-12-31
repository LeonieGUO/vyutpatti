import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  TangutConverterMeta,
  TangutFileConvertResult,
  TangutFontOverrideScheme,
  TangutFontScheme,
  TangutTextConvertResult,
} from '../../api';

export interface TangutConverterState {
  mode: 'text' | 'file';
  meta: TangutConverterMeta | null;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
  inputText: string;
  textResult: TangutTextConvertResult | null;
  textLoading: boolean;
  isDragging: boolean;
  selectedFile: File | null;
  fileResult: TangutFileConvertResult | null;
  fontOverrides: Record<string, TangutFontOverrideScheme>;
  outputWordFont: string;
  showFontInventory: boolean;
  renderJysGlyphs: boolean;
  fileLoading: boolean;
  copied: boolean;
  error: string | null;
}

export function buildInitialConverterState(outputWordFont: string): TangutConverterState {
  return {
    mode: 'text',
    meta: null,
    sourceFont: 'auto',
    targetFont: 'unicode',
    inputText: '',
    textResult: null,
    textLoading: false,
    isDragging: false,
    selectedFile: null,
    fileResult: null,
    fontOverrides: {},
    outputWordFont,
    showFontInventory: false,
    renderJysGlyphs: true,
    fileLoading: false,
    copied: false,
    error: null,
  };
}

export const TANGUT_CONVERTER_STATE_KEYS = Object.keys(
  buildInitialConverterState('Tangut N4694'),
) as ReadonlyArray<keyof TangutConverterState & string>;

export function tangutConverterReducer(
  state: TangutConverterState,
  action: FieldReducerAction<TangutConverterState>,
): TangutConverterState {
  return applyFieldReducerAction(state, action);
}
