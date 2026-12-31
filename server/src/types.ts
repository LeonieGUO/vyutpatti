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

import type { AppSettingsCore } from '../../shared/dist/contracts/bridgeAndStyleContracts.js';

export type {
  AiProviderId,
  AppLanguage,
  AppSettingsCore,
  BridgeTaskAction,
  BridgeTaskRecord,
  BridgeTaskStatus,
  GeminiAccountEngine,
  GeminiAccountStatus,
  GeminiWebBatchPrompt,
  StyleGuideHistoryEntry,
  StyleGuidePromptContext,
  StyleGuideRecord,
  StyleGuideRule,
} from '../../shared/dist/contracts/bridgeAndStyleContracts.js';

export interface AppSettings extends AppSettingsCore {
  apiKey?: string;
  openaiApiKey?: string;
  webdavPassword?: string;
  voxfiguraToken?: string;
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
