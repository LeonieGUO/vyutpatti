import type { CitationItem } from "./readerDocuments";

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

export interface ReaderDocMetaHit {
  docId: string;
  title: string;
  authors?: string;
  citation?: string;
  folderId?: string;
  tags: string[];
  sourceLang: string;
  paragraphCount: number;
  matchedFields: ('title' | 'authors' | 'citation' | 'tags' | 'outline')[];
  matchedHeadings: {
    title: string;
    paragraphId: string;
    paragraphIndex: number;
    level: number;
  }[];
  score: number;
}

export interface ReaderPassageMatch {
  paragraphId: string;
  paragraphIndex: number;
  pageRange?: string;
  matchIn: 'source' | 'translation' | 'gloss' | 'user_note' | 'note';
  snippet: string;
  score: number;
}

export interface ReaderDocPassageGroup {
  docId: string;
  title: string;
  authors?: string;
  folderId?: string;
  tags: string[];
  totalHits: number;
  topScore: number;
  matches: ReaderPassageMatch[];
}

export interface ReaderSearchResult {
  query: string;
  normalizedTerms: string[];
  scope: 'all' | 'metadata' | 'fulltext';
  documents: ReaderDocMetaHit[];
  groupedPassages: ReaderDocPassageGroup[];
  totalDocumentMatches: number;
  totalPassageDocs: number;
  totalPassageHits: number;
  elapsedMs: number;
}

export interface KbSourceRef {
  sourceIndex: number;
  docId: string;
  docTitle: string;
  paragraphId?: string;
  paragraphIndex?: number;
  snippet?: string;
  fileName?: string;
}

export interface KbMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  thoughtSummary?: string;
  sources?: KbSourceRef[];
  citations?: CitationItem[];
  usedCloudStore?: boolean;
  createdAt: string;
}

export interface KbSession {
  id: string;
  title: string;
  selectedDocIds: string[];
  lastInteractionId?: string;
  messages: KbMessage[];
  updatedAt: string;
}

export type ReviewOrganizationMode = 'both' | 'chronological' | 'thematic';

export type ReviewDiscipline =
  | 'auto'
  | 'buddhist_studies'
  | 'linguistics'
  | 'general';

export interface LiteratureReviewRecord {
  id: string;
  title: string;
  topic?: string;
  selectedDocIds: string[];
  selectedDocTitles: string[];
  organizationMode: ReviewOrganizationMode;
  discipline: ReviewDiscipline;
  includeUserNotes: boolean;
  usedGoogleSearch: boolean;
  model: string;
  content: string;
  thoughtSummary?: string;
  citations?: CitationItem[];
  createdAt: string;
  updatedAt: string;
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
