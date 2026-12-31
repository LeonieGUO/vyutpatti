import type {
  ClientTextQueueInfo,
  DocumentRecordBase,
  DocumentSummaryBase,
} from '../../../shared/contracts/readerAndNotesContracts';

export type {
  CitationItem,
  NoteMessage,
  NotesMap,
  OutlineItem,
  ParagraphNotes,
  PhoneticGlossaryCategory,
  PhoneticGlossaryEntry,
  ReadingProgress,
} from '../../../shared/contracts/readerAndNotesContracts';

export type DocumentRecord = DocumentRecordBase<ClientTextQueueInfo>;
export type DocumentSummary = DocumentSummaryBase;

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
