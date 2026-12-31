export type StyleGuidePromptContext =
  | 'citationAndTitle'
  | 'literatureReview'
  | 'translationAndFormatting'
  | 'generalQA';

export interface StyleGuideRule {
  ref: string;
  rule: string;
  examples?: string;
}

export interface StyleGuideHistoryEntry {
  versionLabel: string;
  updatedAt: string;
  source: 'antigravity' | 'gemini_api' | 'manual' | 'seed';
  note: string;
}

export interface StyleGuideRecord {
  enabled: boolean;
  priorityMode: 'hmst_first';
  title: string;
  author: string;
  versionLabel: string;
  summary: string;
  linkedDocId?: string;
  linkedDocTitle?: string;
  updatedAt: string;
  sections: {
    generalAndProse: StyleGuideRule[];
    structureAndFootnotes: StyleGuideRule[];
    punctuationAndQuotations: StyleGuideRule[];
    tibetanTransliterationAndNames: StyleGuideRule[];
    sanskritAndOtherScripts: StyleGuideRule[];
    titlesAndTranslations: StyleGuideRule[];
    primarySourcesAndTextualCriticism: StyleGuideRule[];
    secondaryCitations: StyleGuideRule[];
    bibliographyAndReferences: StyleGuideRule[];
    abbreviationsAndSigla: StyleGuideRule[];
  };
  promptPacks: {
    citationAndTitle: string;
    literatureReview: string;
    translationAndFormatting: string;
    generalQA: string;
  };
  customAddendum?: string;
  history: StyleGuideHistoryEntry[];
}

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

export type AppLanguage = 'zh' | 'en';

export type AiProviderId =
  | 'gemini'
  | 'deepseek'
  | 'qwen'
  | 'zhipu'
  | 'moonshot'
  | 'volcengine'
  | 'custom_openai';

export interface AppSettingsCore {
  appLanguage?: AppLanguage;
  aiProvider?: AiProviderId;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiTranslationModel?: string;
  webdavEnabled?: boolean;
  webdavUrl?: string;
  webdavUsername?: string;
  webdavLastSyncAt?: string;
  githubMirrorUrl?: string;
  geminiAccountEmail?: string;
  preferGeminiAccountCli?: boolean;
  subscriptionPlan?: 'google_ai_ultra' | 'google_ai_pro' | 'google_ai_free' | 'gcp_paid' | 'auto';
  subscriptionCheckedAt?: string;
  defaultModel: string;
  translationModel: string;
  defaultThinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  adaptiveThinking?: boolean;
  ecoTokenMode?: boolean;
  theme: 'obsidian' | 'ivory' | 'sepia';
  layout: 'vertical' | 'split' | 'source' | 'translation';
  fontSize: number;
  lineHeight: number;
  autoHmstTitle?: boolean;
  localTangutGlosserEnabled?: boolean;
  localTangutGlosserUrl?: string;
  voxfiguraEnabled?: boolean;
  voxfiguraUrl?: string;
  voxfiguraSynthMode?: 'neural' | 'physical';
  cloudFileSearchStoreName?: string;
  gcpProjectId?: string;
  gcpBillingAccountId?: string;
  freeCreditUsd?: number;
  monthlyBudgetUsd?: number;
  monthlyBudgetCny?: number;
  customFonts: {
    latin: string;
    cjk: string;
    tibetan: string;
    devanagari: string;
    tangut: string;
  };
}
