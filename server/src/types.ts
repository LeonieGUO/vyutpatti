import type {
  DocumentRecordBase,
  DocumentSummaryBase,
  ServerTextQueueInfo,
} from '../../shared/dist/contracts/readerAndNotesContracts.js';

export type {
  BookmarkLink,
  CitationItem,
  DomainFocus,
  FolderRecord,
  KbMessage,
  KbSession,
  KbSourceRef,
  LiteratureReviewRecord,
  NoteMessage,
  NotesMap,
  OutlineItem,
  ParagraphItem,
  ParagraphKind,
  ParagraphNotes,
  PdfInfo,
  PhoneticGlossaryCategory,
  PhoneticGlossaryEntry,
  ReadingProgress,
  ReviewDiscipline,
  ReviewOrganizationMode,
  StandaloneNote,
  TagRecord,
  TutorMode,
} from '../../shared/dist/contracts/readerAndNotesContracts.js';

export type TextQueueInfo = ServerTextQueueInfo;
export type DocumentRecord = DocumentRecordBase<ServerTextQueueInfo>;
export type DocumentSummary = DocumentSummaryBase & { userNoteCount: number };

export type {
  StyleGuidePromptContext,
  StyleGuideRule,
  StyleGuideHistoryEntry,
  StyleGuideRecord,
  BridgeTaskAction,
  GeminiAccountEngine,
  GeminiAccountStatus,
  BridgeTaskStatus,
  GeminiWebBatchPrompt,
  BridgeTaskRecord,
} from '../../shared/dist/contracts/bridgeAndStyleContracts.js';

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
