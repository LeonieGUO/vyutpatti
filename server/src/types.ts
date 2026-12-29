export type TutorMode =
  | 'quick'
  | 'etymology'
  | 'deep_seminar'
  | 'gloss'
  | 'sourcing';

export type DomainFocus = 'buddhist_philology' | 'linguistics' | 'general';

export type ParagraphKind =
  | 'heading'
  | 'paragraph'
  | 'blockquote'
  | 'gloss'
  | 'footnote'
  | 'list';

export interface ParagraphItem {
  id: string;
  index: number;
  kind: ParagraphKind;
  headingLevel?: number;
  source: string;
  translation: string;
  bookmarked?: boolean;
  userNote?: string;
  userNoteUpdatedAt?: string;
  tags?: string[];
  glossMarkdown?: string;
  glossVerified?: boolean;
  glossVerifiedAt?: string;
  pageRange?: string;
  noteId?: string;
  noteType?: 'footnote' | 'endnote';
}

export interface StandaloneNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  linkedDocId?: string;
  linkedDocTitle?: string;
  linkedParagraphId?: string;
  linkedParagraphIndex?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PdfInfo {
  filename: string;
  totalPages: number;
  translatedUntilPage: number;
  pagesPerBatch: number;
}

export interface TextQueueInfo {
  remainingSections: string[];
  totalSections: number;
  translatedSections: number;
}

export interface BookmarkLink {
  id: string;
  title: string;
  url: string;
  note?: string;
  createdAt: string;
}

export interface FolderRecord {
  id: string;
  name: string;
  parentId?: string;
  links: BookmarkLink[];
  createdAt: string;
}

export interface TagRecord {
  id: string;
  name: string;
  starred?: boolean;
  color?: string;
  createdAt: string;
}

export interface OutlineItem {
  id: string;
  paragraphId: string;
  paragraphIndex: number;
  title: string;
  sourceTitle?: string;
  level: 1 | 2 | 3 | 4;
  summary?: string;
  source: 'ai' | 'heuristic' | 'manual';
}

export interface ReadingProgress {
  paragraphId: string;
  paragraphIndex: number;
  scrollRatio?: number;
  updatedAt: string;
}

export type PhoneticGlossaryCategory = 'proper_noun' | 'title' | 'term';

export interface PhoneticGlossaryEntry {
  id: string;
  phonetic: string;
  wylie: string;
  category: PhoneticGlossaryCategory;
  note?: string;
  sourcePage?: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  authors?: string;
  citation?: string;
  sourceLang: string;
  domain: DomainFocus;
  tags?: string[];
  folderId?: string;
  sortOrder?: number;
  sourceUrl?: string;
  cloudSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
  originType: 'markdown' | 'pdf' | 'text';
  pdfInfo?: PdfInfo;
  textQueue?: TextQueueInfo;
  outline?: OutlineItem[];
  outlineGeneratedAt?: string;
  outlineManuallyEdited?: boolean;
  readingProgress?: ReadingProgress;
  phoneticGlossary?: PhoneticGlossaryEntry[];
  paragraphs: ParagraphItem[];
}

export interface DocumentSummary {
  id: string;
  title: string;
  authors?: string;
  citation?: string;
  sourceLang: string;
  domain: DomainFocus;
  tags?: string[];
  folderId?: string;
  sortOrder?: number;
  sourceUrl?: string;
  cloudSyncedAt?: string;
  originType: 'markdown' | 'pdf' | 'text';
  paragraphCount: number;
  noteCount: number;
  userNoteCount: number;
  bookmarkCount: number;
  pdfInfo?: PdfInfo;
  textQueue?: Omit<TextQueueInfo, 'remainingSections'> & { remainingCount: number };
  readingProgress?: ReadingProgress;
  createdAt: string;
  updatedAt: string;
}

export interface CitationItem {
  title?: string;
  url?: string;
}

export interface NoteMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: TutorMode;
  model?: string;
  selectedText?: string;
  thoughtSummary?: string;
  citations?: CitationItem[];
  interactionId?: string;
  createdAt: string;
}

export interface ParagraphNotes {
  paragraphId: string;
  lastInteractionId?: string;
  messages: NoteMessage[];
}

export type NotesMap = Record<string, ParagraphNotes>;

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

export interface AppSettings {
  apiKey?: string;
  /** Active AI API provider: Google Gemini or China-mainland / OpenAI-compatible endpoints */
  aiProvider?: AiProviderId;
  /** API Key for the selected OpenAI-compatible / China provider (DeepSeek, Qwen, GLM, Kimi, Doubao, custom) */
  openaiApiKey?: string;
  /** Base URL for the OpenAI-compatible provider (e.g. https://api.deepseek.com/v1) */
  openaiBaseUrl?: string;
  /** Primary chat / tutor / gloss model ID for the OpenAI-compatible provider */
  openaiModel?: string;
  /** Translation model ID for the OpenAI-compatible provider (falls back to openaiModel) */
  openaiTranslationModel?: string;
  /** China-friendly WebDAV cloud sync (Nutstore 堅果雲, Alist, Nextcloud, Synology NAS) */
  webdavEnabled?: boolean;
  webdavUrl?: string;
  webdavUsername?: string;
  webdavPassword?: string;
  webdavLastSyncAt?: string;
  /** Optional GitHub Release mirror prefix for downloading Tangut dictionary packs in Mainland China */
  githubMirrorUrl?: string;
  appLanguage?: AppLanguage;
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
  /** Optional local VoxFigura neural vocal-tract sidecar engine (user-installed, default http://127.0.0.1:8766; avoids 8765 MLX glosser) */
  voxfiguraEnabled?: boolean;
  voxfiguraUrl?: string;
  voxfiguraToken?: string;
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

export const DEFAULT_SETTINGS: AppSettings = {
  apiKey: '',
  aiProvider: 'gemini',
  openaiApiKey: '',
  openaiBaseUrl: '',
  openaiModel: 'deepseek-flash',
  openaiTranslationModel: 'deepseek-flash',
  webdavEnabled: false,
  webdavUrl: '',
  webdavUsername: '',
  webdavPassword: '',
  githubMirrorUrl: '',
  appLanguage: 'zh',
  geminiAccountEmail: '',
  preferGeminiAccountCli: true,
  defaultModel: 'gemini-4-neon',
  translationModel: 'gemini-4-neon',
  defaultThinkingLevel: 'low',
  adaptiveThinking: true,
  ecoTokenMode: true,
  theme: 'obsidian',
  layout: 'vertical',
  fontSize: 17,
  lineHeight: 1.85,
  autoHmstTitle: true,
  localTangutGlosserEnabled: true,
  localTangutGlosserUrl: 'http://127.0.0.1:8765',
  voxfiguraEnabled: false,
  voxfiguraUrl: 'http://127.0.0.1:8766',
  customFonts: {
    latin: "'Gentium Plus', 'Cormorant Garamond', Georgia, serif",
    cjk: "'Noto Serif TC', 'Songti TC', 'PingFang TC', serif",
    tibetan: "'VyutpattiTibetan', 'Kailasa', 'QomolangmaUme', serif",
    devanagari: "'Tiro Devanagari Sanskrit', 'Noto Serif Devanagari', serif",
    tangut: "'TangutN4694', 'BabelStone Tangut', serif",
  },
};
