export type BridgeTaskAction =
  | 'full_translate'
  | 'leipzig_gloss'
  | 'update_hmst'
  | 'custom_process'
  | 'literature_review'
  | 'style_extract';

export type GeminiAccountEngine = 'gemini-cli' | 'agy-cli' | 'gemini-api';

export interface GeminiAccountStatus {
  accountEmail: string;
  detectedGcloudEmail?: string;
  detectedGeminiCliEmail?: string;
  preferGeminiAccountCli: boolean;
  geminiCliInstalled: boolean;
  geminiCliPath?: string;
  geminiCliLoggedIn: boolean;
  agyCliInstalled: boolean;
  agyCliPath?: string;
  agyCliLoggedIn: boolean;
  hasApiKey: boolean;
  activeEngine: GeminiAccountEngine | 'none';
  activeEngineLabel: string;
  platform: string;
}

export type BridgeTaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

export interface GeminiWebBatchPrompt {
  batchIndex: number;
  label: string;
  charCount: number;
  prompt: string;
  applied?: boolean;
}

export interface BridgeTaskRecord {
  id: string;
  title: string;
  docId?: string;
  docTitle?: string;
  action: BridgeTaskAction;
  instruction: string;
  status: BridgeTaskStatus;
  totalPages?: number;
  pageRange?: string;
  sourcePath?: string;
  pagesJsonPath?: string;
  antigravityPrompt: string;
  antigravityConversationId?: string;
  geminiWebBatches: GeminiWebBatchPrompt[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  resultSummary?: string;
}

export interface BridgeCapabilities {
  platform: string;
  localPdfExtractSupported: boolean;
  localPdfExtractor?: string;
  antigravityApiReachable: boolean;
  antigravityAddress?: string;
  dataDir: string;
  skillInstalled: boolean;
}

// =============================================================================
// Universal Dependencies Syntax Workbench Types
// =============================================================================
