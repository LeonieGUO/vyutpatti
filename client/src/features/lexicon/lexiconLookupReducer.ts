import type { TangutDictBootstrapStatus } from '../../api';
import type {
  ChineseMeaningMatch,
  SimilarGlyphMatch,
  TangutLexiconLookupResult,
  TangutRadicalCharMatch,
  TangutRadicalInfo,
} from '../../types';
import type { ActiveScanState } from '../../components/lexicon/lexiconShared';
import type { TangutBuddhistStore } from '../../utils/tangutBuddhistLexicon';
import type { TangutPhilologyExtStore } from '../../utils/tangutPhilologyExt';
import type { TangutVerbStore } from '../../utils/tangutVerbDict';
import type { WenhaiStore } from '../../utils/wenhaiIndex';

export type LexiconLookupTool =
  | 'general'
  | 'buddhist'
  | 'verbs'
  | 'draw'
  | 'radical'
  | 'similar'
  | 'chinese'
  | 'wenhai'
  | 'chains'
  | 'chart';

export interface LexiconLookupState {
  lookupTool: LexiconLookupTool;
  showInlineIme: boolean;
  wenhaiStore: WenhaiStore | null;
  philExtStore: TangutPhilologyExtStore | null;
  buddhistStore: TangutBuddhistStore | null;
  buddhistJumpQuery: string;
  verbStore: TangutVerbStore | null;
  verbJumpQuery: string;
  wenhaiJumpQuery: string;
  wenhaiJumpNonce: number;
  chainsJumpQuery: string;
  chainsJumpNonce: number;
  query: string;
  debouncedQuery: string;
  fuzzy: boolean;
  result: TangutLexiconLookupResult | null;
  loading: boolean;
  activeScan: ActiveScanState | null;
  steppingPage: boolean;
  showDraftExamples: boolean;
  verifyingKey: string | null;
  activeSection: 'dict' | 'grammar' | 'corpus' | 'all';
  radicalPos: 'all' | '左' | '右' | '上';
  radicals: TangutRadicalInfo[];
  radicalsLimit: number;
  selectedComponents: string[];
  radicalStrokes: string;
  radicalMatches: TangutRadicalCharMatch[];
  radicalTotal: number;
  radicalLoading: boolean;
  similarChar: string;
  similarTargetInfo: TangutRadicalCharMatch | null;
  similarMatches: SimilarGlyphMatch[];
  similarLoading: boolean;
  chineseQuery: string;
  chineseMatches: ChineseMeaningMatch[];
  chineseTotal: number;
  chineseLoading: boolean;
  quickChineseMatches: ChineseMeaningMatch[];
  bootstrapStatus: TangutDictBootstrapStatus | null;
  tocOpen: boolean;
  mobileTocOpen: boolean;
  activeAnchorId: string;
  forceExpandHanMap: Record<number, boolean>;
  forceExpandCompsMap: Record<number, boolean>;
  recentGeneral: string[];
}

export type LexiconLookupAction =
  | { type: 'PATCH'; patch: Partial<LexiconLookupState> }
  | { type: 'SET'; key: keyof LexiconLookupState; value: unknown }
  | { type: 'RESET_TOC_ON_QUERY' };

export function buildInitialLexiconState(
  initialQuery: string | undefined,
  recentGeneral: string[],
): LexiconLookupState {
  const q = initialQuery || '';
  return {
    lookupTool: 'general',
    showInlineIme: false,
    wenhaiStore: null,
    philExtStore: null,
    buddhistStore: null,
    buddhistJumpQuery: '',
    verbStore: null,
    verbJumpQuery: '',
    wenhaiJumpQuery: '',
    wenhaiJumpNonce: 0,
    chainsJumpQuery: '',
    chainsJumpNonce: 0,
    query: q,
    debouncedQuery: q.trim(),
    fuzzy: true,
    result: null,
    loading: false,
    activeScan: null,
    steppingPage: false,
    showDraftExamples: true,
    verifyingKey: null,
    activeSection: 'dict',
    radicalPos: 'all',
    radicals: [],
    radicalsLimit: 90,
    selectedComponents: [],
    radicalStrokes: '',
    radicalMatches: [],
    radicalTotal: 0,
    radicalLoading: false,
    similarChar: '',
    similarTargetInfo: null,
    similarMatches: [],
    similarLoading: false,
    chineseQuery: '',
    chineseMatches: [],
    chineseTotal: 0,
    chineseLoading: false,
    quickChineseMatches: [],
    bootstrapStatus: null,
    tocOpen: true,
    mobileTocOpen: false,
    activeAnchorId: '',
    forceExpandHanMap: {},
    forceExpandCompsMap: {},
    recentGeneral,
  };
}

export const LEXICON_STATE_KEYS = Object.keys(
  buildInitialLexiconState('', []),
) as ReadonlyArray<keyof LexiconLookupState & string>;

export function lexiconLookupReducer(
  state: LexiconLookupState,
  action: LexiconLookupAction,
): LexiconLookupState {
  switch (action.type) {
    case 'PATCH':
      return { ...state, ...action.patch };
    case 'SET': {
      const prev = state[action.key];
      const next = typeof action.value === 'function' ? action.value(prev) : action.value;
      return Object.is(prev, next) ? state : { ...state, [action.key]: next };
    }
    case 'RESET_TOC_ON_QUERY':
      return {
        ...state,
        forceExpandHanMap: {},
        forceExpandCompsMap: {},
        activeAnchorId: '',
        mobileTocOpen: false,
      };
  }
}
