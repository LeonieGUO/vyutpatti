import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { ShapeHit, TangutCharMeta } from '../../utils/mkpoliData';

export type GuideStyle = 'nine' | 'cross' | 'none';
export type StrokeFilterMode = 'all' | 'tight' | 'loose';

export interface HandwritingState {
  strokeCount: number;
  canRedo: boolean;
  canRestoreClear: boolean;
  useStrokeWeight: boolean;
  includeComponents: boolean;
  partialMode: boolean;
  guideStyle: GuideStyle;
  strokeFilter: StrokeFilterMode;
  traceUrl: string | null;
  traceOpacity: number;
  showGhostOverlay: boolean;
  compoundMode: boolean;
  compoundBuffer: string;
  copiedBuffer: boolean;
  loadedFaces: number;
  status: 'loading' | 'ready' | 'failed';
  ranking: boolean;
  strokeMap: Map<string, number>;
  charMeta: Map<string, TangutCharMeta>;
  rawHits: ShapeHit[];
  drawnMask: Uint8Array | null;
  hoveredChar: string | null;
  copiedChar: string | null;
  history: string[];
}

export function buildInitialHandwritingState(initialHistory: string[]): HandwritingState {
  return {
    strokeCount: 0,
    canRedo: false,
    canRestoreClear: false,
    useStrokeWeight: true,
    includeComponents: false,
    partialMode: false,
    guideStyle: 'nine',
    strokeFilter: 'all',
    traceUrl: null,
    traceOpacity: 0.38,
    showGhostOverlay: true,
    compoundMode: false,
    compoundBuffer: '',
    copiedBuffer: false,
    loadedFaces: 0,
    status: 'loading',
    ranking: false,
    strokeMap: new Map(),
    charMeta: new Map(),
    rawHits: [],
    drawnMask: null,
    hoveredChar: null,
    copiedChar: null,
    history: initialHistory,
  };
}

export const HANDWRITING_STATE_KEYS = Object.keys(
  buildInitialHandwritingState([]),
) as ReadonlyArray<keyof HandwritingState & string>;

export function handwritingReducer(
  state: HandwritingState,
  action: FieldReducerAction<HandwritingState>,
): HandwritingState {
  return applyFieldReducerAction(state, action);
}
