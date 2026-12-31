export type {
  BridgeTaskAction,
  GeminiAccountEngine,
  GeminiAccountStatus,
  BridgeTaskStatus,
  GeminiWebBatchPrompt,
  BridgeTaskRecord,
} from '../../../shared/contracts/bridgeAndStyleContracts';

export interface BridgeCapabilities {
  dataDir: string;
  hasLocalPdfExtractor: boolean;
  antigravitySkillPath: string;
  zeroTokenReady: boolean;
  geminiAccount?: import('../../../shared/contracts/bridgeAndStyleContracts').GeminiAccountStatus;
}
