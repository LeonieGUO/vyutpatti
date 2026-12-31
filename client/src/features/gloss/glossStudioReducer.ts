import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type {
  DualCollateResult,
  GlossCapabilities,
  GlossLang,
  LeipzigGlossResult,
  TangutOcrEngineMode,
} from '../../types';

export interface GlossStudioState {
  caps: GlossCapabilities | null;
  lang: GlossLang;
  model: string;
  includeSyntaxNote: boolean;
  startNum: number;
  inputText: string;
  translitPreview: string;
  tangutOcrMode: TangutOcrEngineMode;
  collationData: DualCollateResult | null;
  collationSourceName: string;
  collationOpen: boolean;
  ocrRunning: boolean;
  ocrStatus: string;
  translitRunning: boolean;
  glossing: boolean;
  glossStatus: string;
  streamPreview: string;
  result: LeipzigGlossResult | null;
  error: string;
  copiedAll: 'obsidian' | 'latex' | 'typst' | 'txt' | null;
  savingToLib: boolean;
  savingToCorpus: boolean;
  savedToCorpus: boolean;
}

export function buildInitialGlossStudioState(
  initialLang: GlossLang,
  defaultModel: string,
  initialText: string,
): GlossStudioState {
  return {
    caps: null,
    lang: initialLang,
    model: defaultModel,
    includeSyntaxNote: false,
    startNum: 1,
    inputText: initialText,
    translitPreview: '',
    tangutOcrMode: 'dual',
    collationData: null,
    collationSourceName: '',
    collationOpen: false,
    ocrRunning: false,
    ocrStatus: '',
    translitRunning: false,
    glossing: false,
    glossStatus: '',
    streamPreview: '',
    result: null,
    error: '',
    copiedAll: null,
    savingToLib: false,
    savingToCorpus: false,
    savedToCorpus: false,
  };
}

export const GLOSS_STUDIO_STATE_KEYS = Object.keys(
  buildInitialGlossStudioState('auto', '', ''),
) as ReadonlyArray<keyof GlossStudioState & string>;

export function glossStudioReducer(
  state: GlossStudioState,
  action: FieldReducerAction<GlossStudioState>,
): GlossStudioState {
  return applyFieldReducerAction(state, action);
}
