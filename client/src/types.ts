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

export interface FootnoteEntry {
  paragraphId: string;
  paragraphIndex: number;
  noteId: string;
  noteType: 'footnote' | 'endnote';
  source: string;
  translation: string;
  pageRange?: string;
  referencedByParaIds: string[];
  referencedByParaIndices: number[];
}

export type GlossLang = 'auto' | 'tibetan' | 'sanskrit' | 'tangut';

export type TangutOcrEngineMode = 'dual' | 'vyutpatti' | 'mixocr';

export interface DualCollateBilmCandidate {
  char: string;
  prob: number;
}

export interface DualCollateToken {
  index: number;
  charA: string;
  charB: string;
  status: 'agree' | 'diff' | 'only_a' | 'only_b';
  selected: string;
  bilmCandidates: DualCollateBilmCandidate[];
  glyphCropDataUrl?: string;
}

export interface DualCollateLine {
  page: number;
  lineIndex: number;
  vertical: boolean;
  bbox: [number, number, number, number];
  pageWidth?: number;
  pageHeight?: number;
  textA: string;
  textB: string;
  cropDataUrl: string;
  tokens: DualCollateToken[];
}

export interface DualCollateResult {
  mode: TangutOcrEngineMode;
  dualActive: boolean;
  engine: string;
  engineAName: string;
  engineBName: string;
  mixocrAvailable: boolean;
  text: string;
  textA: string;
  textB: string;
  summary: {
    lineCount: number;
    totalChars: number;
    agreeChars: number;
    diffChars: number;
    agreementRate: number;
    seconds: number;
  };
  lines: DualCollateLine[];
}

export interface GlossCapabilities {
  vakbodAvailable: boolean;
  hasDharmamitraOcr: boolean;
  hasTangutOcr: boolean;
  hasTangutLocalDb: boolean;
}

export interface LeipzigGlossResult {
  markdown: string;
  sentences: Array<{
    num?: string;
    ex: string;
    tokens: Array<{ gla: string; glb: string; glc: string }>;
    ft: string;
  }>;
  syntaxNote?: string;
  detectedScript: string;
  engineUsed?: 'cache' | 'direct-paste' | 'local-tangut-glosser' | 'gemini-cli' | 'agy-cli' | 'gemini-api' | 'openai-compat';
  tokenUsage: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    totalTokens: number;
  };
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

export interface ParagraphNoteSummary {
  docId: string;
  docTitle: string;
  paragraphId: string;
  paragraphIndex: number;
  source: string;
  translation: string;
  bookmarked: boolean;
  userNote: string;
  tags: string[];
  geminiReplyCount: number;
  geminiPreview?: string;
  updatedAt: string;
}

export interface NotesHubResponse {
  paragraphNotes: ParagraphNoteSummary[];
  standaloneNotes: StandaloneNote[];
  counts: {
    total: number;
    userNotes: number;
    bookmarks: number;
    geminiNotes: number;
    standalone: number;
  };
}

export interface PdfInfo {
  filename: string;
  totalPages: number;
  translatedUntilPage: number;
  pagesPerBatch: number;
}

export interface TextQueueInfo {
  remainingSections?: string[];
  remainingCount?: number;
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

export const TAG_COLORS: Record<
  string,
  { label: string; bg: string; border: string; text: string }
> = {
  gold: {
    label: '古金',
    bg: 'rgba(231, 201, 138, 0.14)',
    border: 'rgba(231, 201, 138, 0.38)',
    text: '#e7c98a',
  },
  emerald: {
    label: '翡翠',
    bg: 'rgba(52, 211, 153, 0.13)',
    border: 'rgba(52, 211, 153, 0.35)',
    text: '#34d399',
  },
  indigo: {
    label: '靛藍',
    bg: 'rgba(129, 140, 248, 0.15)',
    border: 'rgba(129, 140, 248, 0.38)',
    text: '#a5b4fc',
  },
  teal: {
    label: '青黛',
    bg: 'rgba(45, 212, 191, 0.13)',
    border: 'rgba(45, 212, 191, 0.35)',
    text: '#5eead4',
  },
  crimson: {
    label: '硃砂',
    bg: 'rgba(248, 113, 113, 0.14)',
    border: 'rgba(248, 113, 113, 0.36)',
    text: '#fca5a5',
  },
  plum: {
    label: '紫檀',
    bg: 'rgba(192, 132, 252, 0.14)',
    border: 'rgba(192, 132, 252, 0.36)',
    text: '#d8b4fe',
  },
};

export function getTagStyle(color?: string) {
  return TAG_COLORS[color || 'gold'] || TAG_COLORS.gold;
}

export type DwBlogSourceId = 'sudharmablog' | 'philologia-tibetica';

export interface DwBlogPostSummary {
  id: string;
  sourceId: DwBlogSourceId;
  sourceName: string;
  title: string;
  url: string;
  publishedAt: string;
  excerpt: string;
  hasFullContent: boolean;
  existingDocId?: string;
  translatedParagraphCount: number;
  remainingSections: number;
}

export interface DwBlogsResponse {
  updatedAt: string | null;
  errors: { sourceId: DwBlogSourceId; message: string }[];
  posts: DwBlogPostSummary[];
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
  userNoteCount?: number;
  bookmarkCount: number;
  pdfInfo?: PdfInfo;
  textQueue?: {
    totalSections: number;
    translatedSections: number;
    remainingCount: number;
  };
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

export type CorpusVerificationStatus = 'verified' | 'imported' | 'draft';

export type InterpretationStance = 'consensus' | 'alternative' | 'critique' | 'personal';

export interface CorpusInterpretation {
  id: string;
  scholar: string;
  citation?: string;
  targetForm?: string;
  reading?: string;
  stance: InterpretationStance;
  commentary: string;
  createdAt: string;
}

export type ParallelLang = 'tangut' | 'tibetan' | 'chinese' | 'sanskrit' | 'uyghur' | 'english' | 'other';

export interface ParallelWitness {
  lang: ParallelLang;
  label: string;
  text: string;
  glossMarkdown?: string;
  translation?: string;
}

export interface ParallelEditionUnit {
  id: string;
  index: number;
  section?: string;
  witnesses: ParallelWitness[];
  notes?: string[];
  languages: ParallelLang[];
}

export interface ParallelEditionSummary {
  id: string;
  title: string;
  subtitle?: string;
  languages: ParallelLang[];
  citation?: string;
  description?: string;
  curator?: string;
  updatedAt: string;
  unitCount: number;
  collatedUnitCount: number;
  trilingualUnitCount: number;
  appendixCount: number;
}

export interface ParallelEditionDetailResponse {
  edition: ParallelEditionSummary;
  sections: Array<{ name: string; count: number }>;
  totalMatched: number;
  units: ParallelEditionUnit[];
  referenceAppendices: Array<{
    id: string;
    title: string;
    language: ParallelLang;
    citation?: string;
    content: string;
  }>;
}

export interface GlossCorpusEntry {
  key: string;
  lang: string;
  sourceDoc?: string;
  status: CorpusVerificationStatus;
  engine?: string;
  verifiedAt?: string;
  reviewerNote?: string;
  interpretations?: CorpusInterpretation[];
  parallels?: ParallelWitness[];
  textSnippet: string;
  markdown: string;
  sentences: Array<{
    num?: string;
    ex: string;
    tokens: Array<{ gla: string; glb: string; glc: string }>;
    ft: string;
  }>;
  syntaxNote?: string;
  detectedScript: string;
  createdAt?: string;
  updatedAt: string;
}

export interface GlossCorpusResponse {
  totalEntries: number;
  totalSentences: number;
  filteredEntries: number;
  apparatusCount?: number;
  parallelCount?: number;
  statusCounts: {
    all: number;
    verified: number;
    imported: number;
    draft: number;
  };
  sources: Array<{
    name: string;
    count: number;
    verifiedCount?: number;
    importedCount?: number;
    draftCount?: number;
  }>;
  entries: GlossCorpusEntry[];
  storageEngine?: 'sqlite-fts5' | 'memory-index';
}

export interface ActiveReviewQueueItem {
  entry: GlossCorpusEntry;
  priorityScore: number;
  reasons: string[];
  ambiguousParticles: string[];
  legacyTags: string[];
  hasGluedAffix: boolean;
  hasUncertainToken: boolean;
  yuejiNormalizedMarkdown: string;
  changedByYuejiNorm: boolean;
}

export interface ActiveReviewQueueResponse {
  standard: string;
  verifiedCount: number;
  importedCount: number;
  draftCount: number;
  nextMilestone: number;
  totalCandidates: number;
  items: ActiveReviewQueueItem[];
  storageEngine?: 'sqlite-fts5' | 'memory-index';
}

export interface MorphemeConcordanceItem {
  headword: string;
  totalOccurrences: number;
  verifiedOccurrences: number;
  sourceCount: number;
  readings: Array<{ glb: string; count: number }>;
  glossDistribution: Array<{ glc: string; count: number }>;
  sources: Array<{
    name: string;
    count: number;
    verifiedCount?: number;
    importedCount?: number;
    draftCount?: number;
  }>;
  apparatusNotes: Array<{
    entryKey: string;
    sourceDoc: string;
    scholar: string;
    citation?: string;
    stance: InterpretationStance;
    reading?: string;
    commentary: string;
  }>;
  examples: Array<{
    entryKey: string;
    sourceDoc: string;
    status: CorpusVerificationStatus;
    ex: string;
    ft: string;
    glb: string;
    glc: string;
  }>;
}

export interface MorphemeConcordanceResponse {
  totalHeadwords: number;
  filteredHeadwords: number;
  totalTokensIndexed: number;
  items: MorphemeConcordanceItem[];
  storageEngine?: 'sqlite-fts5' | 'memory-index';
}

export interface TangutDictMeta {
  available: boolean;
  hanHeads: number;
  hanWords: number;
  hanExamples: number;
  hanPagesAvailable?: boolean;
  hanPagesTotal?: number;
  liIndexKeys: number;
  liPagesAvailable: boolean;
  liPagesTotal: number;
  liOcrEntries?: number;
  liOcrExamples?: number;
  liOcrModel?: string;
  books: Array<{ name: string; count: number }>;
}

export interface TangutDictExample {
  id: number;
  dictSource?: 'han' | 'li';
  pageId?: string;
  exTangut: string;
  exChinese: string;
  citation: string;
  citationBook: string;
  headwords: string[];
  glossContext: string;
  glossedKey?: string;
  glossedStatus?: CorpusVerificationStatus;
  glossedMarkdown?: string;
  glossedEngine?: string;
}

export interface LiFanwenOcrEntry {
  id: number;
  headword: string;
  liNumber: string;
  fourCorner: string;
  pageId: string;
  phonLine: string;
  englishGloss: string;
  chineseGloss: string;
  examples: TangutDictEntryExample[];
  rawOcrText: string;
  ocrModel: string;
}

export interface CursiveOcrModelStatus {
  installed: boolean;
  version: string;
  baseModel: string;
  trainedAt?: string;
  uniqueCharacters: number;
  totalGlyphExamples: number;
  referencePlates?: Record<string, number>;
  loocvTop1?: number;
  loocvTop5?: number;
  loocvTop24?: number;
  baselineTop1?: number;
  baselineTop5?: number;
  printedHoldoutTop1?: number;
  sources?: string[];
  attribution?: string;
}

export interface VoxFiguraStatus {
  reachable: boolean;
  enabled: boolean;
  url: string;
  synthMode: 'neural' | 'physical';
  service?: string;
  neuralReady: boolean;
  physicalReady: boolean;
  ipa2TractLoaded?: boolean;
  tract2VoxLoaded?: boolean;
  latencyMs: number;
  error?: string;
  hint?: string;
}

export interface FlagrainModelStatus {
  installed: boolean;
  repoDir: string;
  pythonAvailable: boolean;
  activeModel: string;
  availableModels: string[];
  localCommit: string;
  localCommitDate: string;
  localCommitMessage: string;
  remoteCommit?: string;
  remoteCommitDate?: string;
  updateAvailable: boolean;
  lastCheckedAt?: string;
  lastUpdatedAt?: string;
  autoUpdateEnabled: boolean;
  fallbackWebUrl: string;
  lastError?: string;
  cursiveModel?: CursiveOcrModelStatus;
}

export type TangutImeMode = 'cangjie' | 'four_corner' | 'xhzd_no' | 'phonetic' | 'chinese' | 'auto';

export interface TangutImeCandidate {
  tangut: string;
  xhzdNo: string;
  fourCorner: string;
  matchedPrefix?: string;
  remainingCode?: string;
  cangjieCode?: string;
  nearMatch?: boolean;
  gongReading: string;
  gxReading: string;
  rhyme: string;
  glossSummary: string;
  englishGloss?: string;
  strokes: string;
  radical: string;
}

export interface TangutImeQueryResult {
  mode: TangutImeMode;
  resolvedMode: Exclude<TangutImeMode, 'auto'>;
  query: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  nearMatch?: boolean;
  nextKeys?: Record<string, number>;
  candidates: TangutImeCandidate[];
}

export interface TangutCangjieRootsResponse {
  version: string;
  source: string;
  count: number;
  chars: number;
  roots: Record<string, string[]>;
}

export interface TangutRadicalInfo {
  glyph: string;
  count: number;
  positions: Record<string, number>;
}

export interface TangutRadicalCharMatch {
  headword: string;
  gongReading: string;
  glossSummary: string;
  strokes: string;
  fourCorner: string;
  xhzdNo: string;
  radical: string;
  exampleCount: number;
}

export interface SimilarGlyphMatch {
  headword: string;
  score: number;
  reasons: string[];
  gongReading: string;
  glossSummary: string;
  strokes: string;
  fourCorner: string;
  xhzdNo: string;
  radical: string;
}

export interface ChineseMeaningMatch {
  headword: string;
  score: number;
  matchedGloss: string;
  gongReading: string;
  gxReading: string;
  fourCorner: string;
  xhzdNo: string;
  strokes: string;
  radical: string;
  liEnglishGloss: string;
  exampleCount: number;
}

export interface HanScanPageRef {
  pageId: string;
  label: string;
}

export interface TangutDictEntryExample {
  et: string;
  ez: string;
  citation: string;
  book: string;
  glossedKey?: string;
  glossedStatus?: CorpusVerificationStatus;
  glossedMarkdown?: string;
  glossedEngine?: string;
}

export interface TangutDictSense {
  num: string;
  text: string;
  examples: TangutDictEntryExample[];
}

export interface TangutDictCompoundBlock {
  headword: string;
  reading: string;
  gongReading: string;
  senses: TangutDictSense[];
}

export interface TangutDictRichDetail {
  verifyBadges?: string[];
  initialClass?: string;
  radical?: string;
  senses?: TangutDictSense[];
  compounds?: TangutDictCompoundBlock[];
  continuationNotes?: string[];
  editorNotes?: string[];
  scanSegmentSummary?: string;
  sourceFooters?: string[];
}

export interface TangutDictEntry {
  id: number;
  headword: string;
  entryType: 'head' | 'word';
  reading: string;
  gongReading: string;
  rhyme: string;
  klsCode: string;
  fourCorner: string;
  strokes: string;
  chineseTrans: string;
  glossSummary: string;
  shapeNote: string;
  phonNote: string;
  sourcePage: string;
  exampleCount: number;
  examples: TangutDictEntryExample[];
  richDetail?: TangutDictRichDetail;
  liPages: string[];
  hanPages?: HanScanPageRef[];
}

export interface TangutLexiconLookupResult {
  query: string;
  fuzzy: boolean;
  dictAvailable: boolean;
  liPagesAvailable: boolean;
  hanPagesAvailable?: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  directHanPages?: Array<{ key: string; pageId: string; label: string }>;
  entries: TangutDictEntry[];
  liEntries?: LiFanwenOcrEntry[];
  relatedCompounds: TangutDictEntry[];
  grammarRules: GrammarRuleEntry[];
  corpusTrustedTotal: number;
  corpusTrustedExamples: GlossCorpusEntry[];
  corpusDraftTotal: number;
  corpusDraftExamples: GlossCorpusEntry[];
  corpusGlossDistribution: Array<{ glc: string; count: number }>;
}

export interface TangutCatalogMeta {
  available: boolean;
  title: string;
  editor: string;
  academiaUrl: string;
  totalPages: number;
  totalEntries: number;
  zhangEntries?: number;
  sources?: Array<{ id: string; count: number }>;
  collections: Array<{ name: string; count: number; startPage: number; source?: string }>;
}

export interface TangutCatalogEntry {
  id: number;
  catalogSource?: string;
  collection: string;
  section: string;
  callNumber: string;
  title: string;
  tangutTitle?: string;
  volumePage: string;
  catalogPage: number;
  pdfPage: number;
  crossRefs?: string;
  description?: string;
  externalUrl?: string;
  idpUrl?: string;
  eapUrl?: string;
}

export interface GrammarRuleEntry {
  id: string;
  language: 'tangut' | 'tibetan' | 'sanskrit';
  category: string;
  title: string;
  patterns?: string[];
  core?: boolean;
  rule: string;
  glossTag?: string;
  source?: string;
}

export interface GrammarKbRecord {
  version: string;
  updatedAt: string;
  sources: Array<{
    id: string;
    language: 'tangut' | 'tibetan' | 'sanskrit';
    title: string;
    author?: string;
    importedAt: string;
    ruleCount: number;
  }>;
  rules: GrammarRuleEntry[];
}

export type AiProviderId =
  | 'gemini'
  | 'deepseek'
  | 'qwen'
  | 'zhipu'
  | 'moonshot'
  | 'volcengine'
  | 'custom_openai';

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  labelEn: string;
  region: 'global' | 'china' | 'custom';
  defaultBaseUrl: string;
  defaultModel: string;
  models: Array<{ id: string; label: string; desc: string }>;
  consoleUrl: string;
  consoleLabel: string;
  currency: 'USD' | 'CNY';
}

export interface UsageDashboardSummary {
  today: UsageTotals & { estimatedCostCny?: number };
  month: UsageTotals & { estimatedCostCny?: number };
  allTime: UsageTotals & { estimatedCostCny?: number };
  byModel: (UsageTotals & { model: string; estimatedCostCny?: number })[];
  byFeature: (UsageTotals & { feature: UsageFeature; estimatedCostCny?: number })[];
  byProvider?: (UsageTotals & {
    provider: AiProviderId;
    label: string;
    currency: 'USD' | 'CNY';
    consoleUrl: string;
    estimatedCostCny?: number;
  })[];
  activeProvider?: {
    id: AiProviderId;
    label: string;
    region: 'global' | 'china' | 'custom';
    currency: 'USD' | 'CNY';
    consoleUrl: string;
    consoleLabel: string;
    configured: boolean;
    model: string;
    presets: Array<{
      id: AiProviderId;
      label: string;
      region: 'global' | 'china' | 'custom';
      currency: 'USD' | 'CNY';
      consoleUrl: string;
      consoleLabel: string;
    }>;
  };
  webdav?: {
    enabled: boolean;
    url: string;
    lastSyncAt: string | null;
  };
  subscription?: SubscriptionQuotaSummary;
  recent: UsageEntry[];
  quota: {
    billingTier: 'paid' | 'free' | 'unknown';
    freeCreditUsd: number;
    creditUsedUsd: number;
    creditRemainingUsd: number;
    creditExhausted: boolean;
    paidAfterCreditUsd: number;
    monthlyBudgetUsd: number;
    monthlyBudgetCny?: number;
    budgetRemainingUsd: number;
    overBudgetUsd: number;
    usdToEurRate: number;
    usdToCnyRate?: number;
  };
  cloud: {
    isCloudRun: boolean;
    serviceName: string | null;
    revision: string | null;
    region: string | null;
    accountEmail?: string;
    billingAccountName?: string;
    billingCurrency?: string;
    billingEnabled?: boolean | null;
    gcpProjectId: string;
    gcpBillingAccountId: string;
    cloudFileSearchStoreName: string | null;
    storageBytes: number;
    pdfBytes: number;
    textAndNotesBytes: number;
    documentCount: number;
    gcsFreeTierBytes: number;
    dataDir: string;
  };
}

export type AppLanguage = 'zh' | 'en';

export interface AppSettings {
  appLanguage?: AppLanguage;
  aiProvider?: AiProviderId;
  activeProvider?: AiProviderId;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiTranslationModel?: string;
  hasStoredOpenAiKey?: boolean;
  maskedOpenAiKey?: string;
  webdavEnabled?: boolean;
  webdavUrl?: string;
  webdavUsername?: string;
  hasWebDavPassword?: boolean;
  webdavLastSyncAt?: string;
  githubMirrorUrl?: string;
  aiProviders?: AiProviderPreset[];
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
  hasVoxFiguraToken?: boolean;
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
  hasStoredApiKey?: boolean;
  hasEnvApiKey?: boolean;
  hasApiKey?: boolean;
  maskedApiKey?: string;
  models?: ModelOption[];
}

export interface ModeMeta {
  id: TutorMode;
  label: string;
  shortLabel: string;
  description: string;
  defaultPrompt: string;
  quickPrompts: string[];
  autoSearch?: boolean;
}

export const TUTOR_MODES: ModeMeta[] = [
  {
    id: 'quick',
    label: '快速段落解惑',
    shortLabel: '解惑',
    description: '直白拆解長難句、論證結構、上下文承接與核心術語',
    defaultPrompt: '請幫我深入淺出地解析這一段的核心論點、難句結構與關鍵術語。',
    quickPrompts: [
      '拆解這段最難的句法結構與邏輯轉折',
      '這段在整篇論文論證中扮演什麼角色？',
      '檢查這段繁體中文譯文是否精準，有無更貼切的學術譯法？',
    ],
  },
  {
    id: 'etymology',
    label: '語文學與詞源剖析',
    shortLabel: '詞源',
    description: '針對梵/巴/藏/西夏/古漢語專詞做歷史比較語言學構詞與詞源分析',
    defaultPrompt: '請從歷史比較語言學與語文學的角度，詳細剖析本段關鍵專有名詞的構詞法、詞根詞源演變與跨語際對勘含義。',
    quickPrompts: [
      '剖析段中梵語／巴利語複合詞與詞根演變',
      '對勘段中藏語術語與對應梵語原詞（Mahāvyutpatti 傳統）',
      '解析段中西夏語詞彙構字、擬音與漢藏對應關係',
    ],
  },
  {
    id: 'deep_seminar',
    label: '深度學術輔導模式',
    shortLabel: '深研',
    description: '依您 skill 風格：永不精簡、展開思想譜系、3–4 案例對比與批判評價',
    defaultPrompt: '請啟動深度學術輔導模式，對本段每一個核心概念、語文學機制與學術爭議進行徹底、無省略的多維度展開，輔以詳實案例與跨研究批判對比。',
    quickPrompts: [
      '地毯式深度展開本段核心概念與學派思想譜系',
      '從批判性視角評估作者此處的方法論與潛在盲點',
      '結合前後段脈絡做一次完整的章節復盤與橫向學術對比',
    ],
  },
  {
    id: 'gloss',
    label: '原典逐詞 Gloss',
    shortLabel: 'Gloss',
    description: '對引用的梵/藏/西夏原典例句生成嚴格 5 行 ```gloss 塊與句法分析',
    defaultPrompt: '請提取本段中的梵語、藏語或西夏語原典例句／專詞，輸出嚴格 1 對 1 對齊的 5 行 ```gloss 塊（\\ex \\gla \\glb \\glc \\ft），並附完整句法與形態結構分析。',
    quickPrompts: [
      '將本段原典引句做成標準 5 行 ```gloss 逐詞對照與句法分析',
      '分析本段梵文連音（sandhi）還原與格位形態',
      '解析本段古典藏文格助詞、名物化與動詞時態詞幹',
    ],
  },
  {
    id: 'sourcing',
    label: '聯網學術溯源',
    shortLabel: '溯源',
    description: '自動啟用 Google Search 核查學者、頂刊文獻、DOI 與近五年研究前沿',
    defaultPrompt: '請聯網檢索並核查本段提及的學者、核心文獻與觀點，補充可查證的完整書目／DOI，並梳理該主題近五年的前沿進展與開創性經典。',
    quickPrompts: [
      '核查本段提及的學者觀點並補充完整書目與 DOI',
      '檢索此主題近五年頂尖期刊（JAOS / JIABS / IIJ 等）的最新前沿研究',
      '列出深入研究本段議題最權威的 5 篇必讀文獻與研究空白',
    ],
    autoSearch: true,
  },
];

export const DOMAIN_OPTIONS: { id: DomainFocus; label: string }[] = [
  { id: 'buddhist_philology', label: '佛教研究與語文學（梵/巴/藏/西夏）' },
  { id: 'linguistics', label: '歷史比較語言學與文獻學' },
  { id: 'general', label: '一般人文學術論文' },
];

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
export interface ConlluToken {
  id: number;
  form: string;
  lemma: string;
  upos: string;
  xpos: string;
  feats: Record<string, string>;
  featsRaw: string;
  head: number;
  deprel: string;
  baseDeprel: string;
  deps: string;
  misc: Record<string, string>;
  miscRaw: string;
  gloss?: string;
  translit?: string;
}

export interface ConlluSentence {
  sentId: string;
  treebankId: string;
  subcorpus?: string;
  text: string;
  textLzh?: string;
  textEn?: string;
  textZh?: string;
  tokens: ConlluToken[];
  rawConllu: string;
}

export interface UdTreebankMeta {
  id: string;
  name: string;
  shortName: string;
  language: string;
  languageCode: string;
  family: string;
  description: string;
  source: 'builtin' | 'subcorpus' | 'custom';
  parentId?: string;
  sentenceCount: number;
  tokenCount: number;
}

export interface WordOrderMetric {
  key: string;
  label: string;
  shortLabel: string;
  leftLabel: string;
  rightLabel: string;
  leftCount: number;
  rightCount: number;
  total: number;
  leftPct: number;
  featurePct: number;
  featureName: string;
}

export interface TreebankStats {
  treebankId: string;
  name: string;
  shortName: string;
  language: string;
  family: string;
  sentenceCount: number;
  tokenCount: number;
  lexicalTokenCount: number;
  avgSentenceLength: number;
  meanDependencyDistance: number;
  headFinalRatio: number;
  nonProjectiveSentenceCount: number;
  nonProjectiveRatio: number;
  uposDistribution: Array<{ tag: string; count: number; pct: number }>;
  deprelDistribution: Array<{ tag: string; count: number; pct: number }>;
  wordOrder: WordOrderMetric[];
  topCaseMarkers: Array<{
    form: string;
    translit?: string;
    gloss?: string;
    count: number;
    pct: number;
  }>;
  topVerbFrames: Array<{
    frame: string;
    count: number;
    pct: number;
  }>;
}

export interface GrewSearchMatch extends ConlluSentence {
  matchedBindings: Array<Record<string, number>>;
  highlightedTokenIds: Record<number, string>;
}

export interface GrewSearchResponse {
  treebankId: string;
  queryMode: 'grew' | 'filter';
  query: string;
  totalSentencesScanned: number;
  matchedSentenceCount: number;
  totalMatchInstances: number;
  orderSummary?: {
    depBeforeHead: number;
    headBeforeDep: number;
    depBeforeHeadPct: number;
  };
  matches: GrewSearchMatch[];
  parseError?: string;
}

export interface UdCompareResponse {
  a: TreebankStats;
  b: TreebankStats;
  uposDiff: Array<{
    tag: string;
    countA: number;
    pctA: number;
    countB: number;
    pctB: number;
    deltaPct: number;
  }>;
  deprelDiff: Array<{
    tag: string;
    countA: number;
    pctA: number;
    countB: number;
    pctB: number;
    deltaPct: number;
  }>;
}

export interface UdCrossLinguisticResponse {
  treebanks: TreebankStats[];
  metrics: Array<{ key: string; label: string; featureName: string }>;
}

export interface AncientBookColumn {
  id: string;
  kind: 'preface_title' | 'preface_line' | 'main_title' | 'couplet' | 'colophon';
  text: string;
  subText?: string;
  label?: string;
  folioRef?: string;
  entryKeys: string[];
}

export interface AncientBookFolio {
  folioNumber: number;
  folioLabel: string;
  section: string;
  rightHalf: AncientBookColumn[];
  leftHalf: AncientBookColumn[];
}

export interface AncientBookLayoutConfig {
  paperTheme: 'xuan_black' | 'xuan_red' | 'bamboo_green' | 'dark_gold';
  borderStyle: 'double_outer' | 'single' | 'left_right_double';
  fishtailStyle: 'double' | 'single' | 'white' | 'none';
  showGridLines: boolean;
  hasCenterSpine: boolean;
  banxinWidthPx: number;
  fontSizeRem: number;
  letterSpacingEm: number;
  colMinWidthPx: number;
  marginTopPx: number;
  marginBottomPx: number;
  lineMode: 'preserve_lines' | 'flow_wrap';
  punctuationMode: 'keep' | 'period_only' | 'strip' | 'floating';
  enableVrainMarkup: boolean;
  pageNumberStyle: 'chinese' | 'arabic';
  headerNote?: string;
}

export interface AncientBookEdition {
  id: string;
  title: string;
  tangutTitle?: string;
  runningTitle?: string;
  hasCenterSpine?: boolean;
  subtitle?: string;
  sourceDoc: string;
  citation?: string;
  description?: string;
  isCustom?: boolean;
  rawSourceText?: string;
  layoutConfig?: AncientBookLayoutConfig;
  coverImages?: {
    main: string;
    sub?: string;
    caption?: string;
  };
  columnsPerHalfPage: number;
  charsPerColumn: number;
  folios: AncientBookFolio[];
  updatedAt: string;
}

export type AncientBookSummary = Omit<AncientBookEdition, 'folios'> & {
  folioCount: number;
  columnCount: number;
  entryCount: number;
};

export interface ManuscriptPlateEntry {
  filename: string;
  plateCode?: string;
  label?: string;
  width?: number;
  height?: number;
  url: string;
}

export interface ManuscriptPlateManifest {
  version: 1;
  bookId: string;
  manuscriptTitle?: string;
  sourcePdfName?: string;
  totalPlates: number;
  folios: Record<string, ManuscriptPlateEntry[]>;
  updatedAt: string;
}

export interface CollationManuscriptSummary extends AncientBookSummary {
  hasPlates: boolean;
  plateCount: number;
  boundFolioCount: number;
  sourcePdfName?: string;
  coverPlateUrl?: string;
}

// =============================================================================
// Study & Reading Time Statistics (Bencho Stacked Bars)
// =============================================================================

export type StudyBucketKey =
  | 'reader'
  | 'lexicon'
  | 'corpus'
  | 'gloss_syntax'
  | 'kb_notes'
  | 'tools';

export interface StackedSeriesBar {
  id: string;
  label: string;
  shortLabel: string;
  totalSeconds: number;
  segments: Record<string, number>;
  belowSeconds: number;
  belowLabel?: string;
}

export interface StudyModuleSummaryRow {
  key: StudyBucketKey;
  totalSeconds: number;
  periodDaySeconds: number;
  periodWeekSeconds: number;
  sharePct: number;
  belowBaseline?: boolean;
}

export interface StudyDocSummaryRow {
  docId: string;
  title: string;
  author?: string;
  totalSeconds: number;
  periodDaySeconds: number;
  periodWeekSeconds: number;
  lastReadAt: string;
  sharePct: number;
}

export interface StudyTimeSummary {
  updatedAt: string;
  todayDate: string;
  todaySeconds: number;
  thisWeekSeconds: number;
  allTimeSeconds: number;
  streakDays: number;
  activeDaysTotal: number;
  moduleSeries: {
    day: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
    week: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
  };
  docSeries: {
    topDocIds: string[];
    topDocLabels: Record<string, string>;
    day: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
    week: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
  };
  modules: StudyModuleSummaryRow[];
  documents: StudyDocSummaryRow[];
}

// =============================================================================
// Library Data Composition Meter (Bencho Context Meter)
// =============================================================================

export interface LibraryMeterSegment {
  id: string;
  labelZh: string;
  labelEn: string;
  value: number;
  sharePct: number;
  detailZh: string;
  detailEn: string;
  navTarget?: 'reader' | 'lexicon' | 'corpus' | 'catalog' | 'gloss' | 'ime';
}

export interface LibraryCompositionSummary {
  updatedAt: string;
  dataDir: string;
  records: {
    total: number;
    segments: LibraryMeterSegment[];
  };
  storage: {
    totalBytes: number;
    segments: LibraryMeterSegment[];
  };
}

// =============================================================================
// Local Desktop Auto-Update (GitHub)
// =============================================================================

export interface AppUpdateCommit {
  sha: string;
  message: string;
  date?: string;
}

export type AppUpdateStage =
  | 'idle'
  | 'pulling'
  | 'installing'
  | 'building'
  | 'restarting'
  | 'done'
  | 'error';

export interface AppUpdateStatus {
  supported: boolean;
  isGitRepo: boolean;
  canOneClickUpdate: boolean;
  currentVersion: string;
  localSha: string;
  remoteSha: string;
  branch: string;
  behindCount: number;
  hasUpdate: boolean;
  dirtyTrackedFiles: number;
  commits: AppUpdateCommit[];
  repoUrl: string;
  checkedAt: string;
  error?: string;
  updating: boolean;
  updateState: AppUpdateStage;
  updateMessage?: string;
}

export interface ApplyAppUpdateResult {
  ok: boolean;
  status: AppUpdateStatus;
  log: string;
  willRestart: boolean;
  error?: string;
}
