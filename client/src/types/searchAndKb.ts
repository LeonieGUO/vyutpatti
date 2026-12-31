export type {
  KbMessage,
  KbSession,
  KbSourceRef,
  LiteratureReviewRecord,
  ReaderDocMetaHit,
  ReaderDocPassageGroup,
  ReaderPassageMatch,
  ReaderSearchResult,
  ReviewDiscipline,
  ReviewOrganizationMode,
} from '../../../shared/contracts/readerAndNotesContracts';

export interface ModelOption {
  id: string;
  label: string;
  desc: string;
}

export interface LibrarySearchHit {
  docId: string;
  docTitle: string;
  folderId?: string;
  paragraphId: string;
  paragraphIndex: number;
  matchIn: 'source' | 'translation' | 'note' | 'user_note' | 'standalone_note' | 'title';
  snippet: string;
  score: number;
}

export interface DetectedCloudDrive {
  provider: 'google-drive' | 'icloud' | 'nutstore' | 'baidu-netdisk' | 'aliyun-drive' | 'onedrive';
  label: string;
  mountPath: string;
  suggestedPath: string;
}

export interface StorageInfo {
  dataDir: string;
  inboxDir?: string;
  bindHost?: string;
  lanEnabled?: boolean;
  lanUrls?: string[];
  isDefaultLocal?: boolean;
  totalBytes: number;
  pdfBytes: number;
  textAndNotesBytes: number;
  pdfCount: number;
  completedPdfCount: number;
  documentCount: number;
  cloudFileSearchStoreName: string | null;
  detectedCloudDrives?: DetectedCloudDrive[];
}

export type UsageFeature =
  | 'pdf_translate'
  | 'text_translate'
  | 'paragraph_tutor'
  | 'kb_chat'
  | 'hmst_citation'
  | 'outline_extract'
  | 'leipzig_gloss'
  | 'literature_review'
  | 'voice_dictation';

export interface UsageEntry {
  id: string;
  timestamp: string;
  feature: UsageFeature;
  model: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  cachedTokens: number;
  totalTokens: number;
  googleSearchUsed: boolean;
  estimatedCostUsd: number;
  label?: string;
}

export interface UsageTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  googleSearchCalls: number;
  estimatedCostUsd: number;
}

export interface SubscriptionQuotaSummary {
  planId: 'google_ai_ultra' | 'google_ai_pro' | 'google_ai_free' | 'gcp_paid' | 'auto';
  planLabel: string;
  accountEmail: string;
  verifiedSource: string;
  lastCheckedAt: string;
  nextCheckAt: string;
  agyConnected: boolean;
  geminiWeeklyRemainingPct: number | null;
  geminiWeeklyResetAt: string | null;
  geminiFiveHourRemainingPct: number | null;
  geminiFiveHourResetAt: string | null;
  claudeWeeklyRemainingPct: number | null;
  claudeWeeklyResetAt: string | null;
  claudeFiveHourRemainingPct: number | null;
  claudeFiveHourResetAt: string | null;
  googleOneUrl: string;
  aiStudioPlanUrl: string;
}
