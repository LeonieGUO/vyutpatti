import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';
import type { BridgeTaskAction, BridgeTaskRecord, GeminiAccountStatus } from '../../types';

export type BridgeEngine = 'gemini-api' | 'agy-cli' | 'gemini-cli';
export type BridgeThinkingMode = 'auto' | 'low' | 'medium' | 'high';

export interface ZeroTokenBridgeState {
  account: GeminiAccountStatus | null;
  tasks: BridgeTaskRecord[];
  loading: boolean;
  emailInput: string;
  selectedEngine: BridgeEngine;
  selectedModel: string;
  thinkingMode: BridgeThinkingMode;
  allowApiFallback: boolean;
  loginLaunching: boolean;
  loginCmd: string | null;
  sourceMode: 'doc' | 'file' | 'text';
  targetDocId: string;
  uploadFile: File | null;
  rawText: string;
  action: BridgeTaskAction;
  instruction: string;
  startPage: string;
  endPage: string;
  replaceExisting: boolean;
  runningTaskId: string | null;
  runStatus: string;
  runProgress: { current: number; total: number } | null;
  streamPreview: string;
  error: string | null;
  toast: string | null;
  copiedKey: string | null;
  fallbackTaskId: string | null;
  pasteText: string;
  applyingPaste: boolean;
}

export function buildInitialBridgeState(defaultInstruction: string): ZeroTokenBridgeState {
  const storage = typeof window !== 'undefined' ? window.localStorage : null;
  const savedEng = storage?.getItem('vyutpatti_at_engine_v2');
  const selectedEngine: BridgeEngine =
    savedEng === 'agy-cli' || savedEng === 'gemini-cli' || savedEng === 'gemini-api'
      ? savedEng
      : 'agy-cli';
  const selectedModel = storage?.getItem('vyutpatti_at_model') || 'gemini-4-neon';
  const savedThink = storage?.getItem('vyutpatti_at_thinking');
  const thinkingMode: BridgeThinkingMode =
    savedThink === 'low' || savedThink === 'medium' || savedThink === 'high' || savedThink === 'auto'
      ? savedThink
      : 'auto';

  return {
    account: null,
    tasks: [],
    loading: false,
    emailInput: '',
    selectedEngine,
    selectedModel,
    thinkingMode,
    allowApiFallback: false,
    loginLaunching: false,
    loginCmd: null,
    sourceMode: 'doc',
    targetDocId: '',
    uploadFile: null,
    rawText: '',
    action: 'full_translate',
    instruction: defaultInstruction,
    startPage: '',
    endPage: '',
    replaceExisting: false,
    runningTaskId: null,
    runStatus: '',
    runProgress: null,
    streamPreview: '',
    error: null,
    toast: null,
    copiedKey: null,
    fallbackTaskId: null,
    pasteText: '',
    applyingPaste: false,
  };
}

export const BRIDGE_STATE_KEYS = Object.keys(
  buildInitialBridgeState(''),
) as ReadonlyArray<keyof ZeroTokenBridgeState & string>;

export function zeroTokenBridgeReducer(
  state: ZeroTokenBridgeState,
  action: FieldReducerAction<ZeroTokenBridgeState>,
): ZeroTokenBridgeState {
  return applyFieldReducerAction(state, action);
}
