import type { DomainFocus, ParagraphItem, PdfInfo, TextQueueInfo, TutorMode } from "./glossAndNotes";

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
