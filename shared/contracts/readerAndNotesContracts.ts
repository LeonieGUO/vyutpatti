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

export interface TextQueueSummary {
  totalSections: number;
  translatedSections: number;
  remainingCount: number;
}

export interface ServerTextQueueInfo {
  remainingSections: string[];
  totalSections: number;
  translatedSections: number;
}

export interface ClientTextQueueInfo {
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

export interface DocumentRecordBase<TQueue = ClientTextQueueInfo> {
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
  textQueue?: TQueue;
  outline?: OutlineItem[];
  outlineGeneratedAt?: string;
  outlineManuallyEdited?: boolean;
  readingProgress?: ReadingProgress;
  phoneticGlossary?: PhoneticGlossaryEntry[];
  paragraphs: ParagraphItem[];
}

export interface DocumentSummaryBase {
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
  textQueue?: TextQueueSummary;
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
