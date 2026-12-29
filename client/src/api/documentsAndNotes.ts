import type {
  DocumentRecord,
  DocumentSummary,
  DomainFocus,
  FolderRecord,
  LiteratureReviewRecord,
  NotesHubResponse,
  NotesMap,
  OutlineItem,
  ParagraphItem,
  PhoneticGlossaryEntry,
  ReadingProgress,
  ReviewDiscipline,
  ReviewOrganizationMode,
  StandaloneNote,
  TagRecord,
  TutorMode,
} from '../types';
import { handleJson, streamSsePost } from './http';

export async function fetchFolders(): Promise<FolderRecord[]> {
  const res = await fetch('/api/folders');
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function createFolder(name: string): Promise<FolderRecord[]> {
  const res = await fetch('/api/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function renameFolder(id: string, name: string): Promise<FolderRecord[]> {
  const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function deleteFolder(id: string): Promise<FolderRecord[]> {
  const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function reorderFoldersApi(orderedIds: string[]): Promise<FolderRecord[]> {
  const res = await fetch('/api/folders/reorder', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderedIds }),
  });
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function addFolderLink(
  folderId: string,
  payload: { title?: string; url: string; note?: string },
): Promise<FolderRecord[]> {
  const res = await fetch(`/api/folders/${encodeURIComponent(folderId)}/links`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function deleteFolderLink(
  folderId: string,
  linkId: string,
): Promise<FolderRecord[]> {
  const res = await fetch(
    `/api/folders/${encodeURIComponent(folderId)}/links/${encodeURIComponent(linkId)}`,
    { method: 'DELETE' },
  );
  const data = await handleJson<{ folders: FolderRecord[] }>(res);
  return data.folders;
}

export async function renameDocument(docId: string, title: string): Promise<DocumentRecord> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  const data = await handleJson<{ document: DocumentRecord }>(res);
  return data.document;
}

export async function moveDocumentToFolder(
  docId: string,
  folderId: string | null,
): Promise<DocumentRecord> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderId: folderId || '' }),
  });
  const data = await handleJson<{ document: DocumentRecord }>(res);
  return data.document;
}

export async function updateDocumentTagsApi(
  docId: string,
  tags: string[],
): Promise<{ document: DocumentRecord; tags: TagRecord[] }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags }),
  });
  return handleJson<{ document: DocumentRecord; tags: TagRecord[] }>(res);
}

export async function fetchTags(): Promise<TagRecord[]> {
  const res = await fetch('/api/tags');
  const data = await handleJson<{ tags: TagRecord[] }>(res);
  return data.tags;
}

export async function createTagApi(payload: {
  name: string;
  starred?: boolean;
  color?: string;
}): Promise<{ tag: TagRecord; tags: TagRecord[] }> {
  const res = await fetch('/api/tags', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<{ tag: TagRecord; tags: TagRecord[] }>(res);
}

export async function updateTagApi(
  id: string,
  patch: { name?: string; starred?: boolean; color?: string },
): Promise<{ tag: TagRecord; tags: TagRecord[] }> {
  const res = await fetch(`/api/tags/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJson<{ tag: TagRecord; tags: TagRecord[] }>(res);
}

export async function deleteTagApi(id: string): Promise<TagRecord[]> {
  const res = await fetch(`/api/tags/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  const data = await handleJson<{ ok: boolean; tags: TagRecord[] }>(res);
  return data.tags;
}

export async function fetchDocuments(): Promise<DocumentSummary[]> {
  const res = await fetch('/api/documents');
  const data = await handleJson<{ documents: DocumentSummary[] }>(res);
  return data.documents;
}

export async function reorderDocumentsApi(orderedIds: string[]): Promise<DocumentSummary[]> {
  const res = await fetch('/api/documents/reorder', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderedIds }),
  });
  const data = await handleJson<{ documents: DocumentSummary[] }>(res);
  return data.documents;
}

export async function fetchDocument(
  id: string,
): Promise<{ document: DocumentRecord; notes: NotesMap }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}`);
  return handleJson<{ document: DocumentRecord; notes: NotesMap }>(res);
}

export async function generateDocumentOutline(
  docId: string,
  options?: { model?: string; heuristicOnly?: boolean },
): Promise<{ document: DocumentRecord; outline: OutlineItem[] }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/outline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {}),
  });
  return handleJson<{ document: DocumentRecord; outline: OutlineItem[] }>(res);
}

export async function saveManualDocumentOutline(
  docId: string,
  outline: OutlineItem[],
): Promise<{ document: DocumentRecord; outline: OutlineItem[] }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/outline`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ outline }),
  });
  return handleJson<{ document: DocumentRecord; outline: OutlineItem[] }>(res);
}

export async function saveDocumentReadingProgress(
  docId: string,
  payload: { paragraphId: string; paragraphIndex: number; scrollRatio?: number },
  keepalive = false,
): Promise<{ ok: boolean; readingProgress: ReadingProgress }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/progress`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive,
  });
  return handleJson<{ ok: boolean; readingProgress: ReadingProgress }>(res);
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await handleJson<{ ok: boolean }>(res);
}

export async function fetchNotesHub(): Promise<NotesHubResponse> {
  const res = await fetch('/api/notes-hub');
  return handleJson<NotesHubResponse>(res);
}

export function getNotesHubExportUrl(): string {
  return '/api/notes-hub/export';
}

export async function createStandaloneNote(payload: {
  title: string;
  content: string;
  tags?: string[];
  linkedDocId?: string;
  linkedDocTitle?: string;
  linkedParagraphId?: string;
  linkedParagraphIndex?: number;
}): Promise<{ note: StandaloneNote; standaloneNotes: StandaloneNote[] }> {
  const res = await fetch('/api/standalone-notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateStandaloneNote(
  id: string,
  patch: { title?: string; content?: string; tags?: string[] },
): Promise<{ note: StandaloneNote; standaloneNotes: StandaloneNote[] }> {
  const res = await fetch(`/api/standalone-notes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function deleteStandaloneNote(
  id: string,
): Promise<{ ok: boolean; standaloneNotes: StandaloneNote[] }> {
  const res = await fetch(`/api/standalone-notes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export interface ParagraphCorpusSyncInfo {
  syncedCount: number;
  updatedKeys: string[];
  removedStaleKeys: string[];
  totalEntries: number;
  syncedTermsCount?: number;
  syncedTerms?: string[];
}

export async function updateParagraphDetailed(
  docId: string,
  paragraphId: string,
  patch: Partial<
    Pick<ParagraphItem, 'source' | 'translation' | 'kind' | 'bookmarked' | 'userNote' | 'tags'>
  > & {
    pageRange?: string | null;
    glossMarkdown?: string | null;
    syncCorpus?: boolean;
    verifyGloss?: boolean;
  },
): Promise<{ paragraph: ParagraphItem; corpusSync?: ParagraphCorpusSyncInfo }> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return handleJson<{ paragraph: ParagraphItem; corpusSync?: ParagraphCorpusSyncInfo }>(res);
}

export async function updateParagraph(
  docId: string,
  paragraphId: string,
  patch: Partial<
    Pick<ParagraphItem, 'source' | 'translation' | 'kind' | 'bookmarked' | 'userNote' | 'tags'>
  > & { pageRange?: string | null; glossMarkdown?: string | null; syncCorpus?: boolean },
): Promise<ParagraphItem> {
  const data = await updateParagraphDetailed(docId, paragraphId, patch);
  return data.paragraph;
}

export async function deleteParagraphApi(
  docId: string,
  paragraphId: string,
): Promise<{
  ok: boolean;
  deletedId: string;
  remainingCount: number;
  paragraphs: ParagraphItem[];
  outline?: DocumentRecord['outline'];
  readingProgress?: DocumentRecord['readingProgress'];
}> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}`,
    { method: 'DELETE' },
  );
  return handleJson<{
    ok: boolean;
    deletedId: string;
    remainingCount: number;
    paragraphs: ParagraphItem[];
    outline?: DocumentRecord['outline'];
    readingProgress?: DocumentRecord['readingProgress'];
  }>(res);
}

export async function extractPhoneticGlossaryApi(
  docId: string,
  options?: { useAi?: boolean; model?: string; merge?: boolean },
): Promise<{
  document: DocumentRecord;
  extractedCount: number;
  totalCount: number;
  mode: 'ai' | 'heuristic';
}> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/phonetic-glossary/extract`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options || {}),
    },
  );
  return handleJson(res);
}

export async function savePhoneticGlossaryApi(
  docId: string,
  entries: PhoneticGlossaryEntry[],
): Promise<{ document: DocumentRecord; totalCount: number }> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/phonetic-glossary`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ entries }),
    },
  );
  return handleJson(res);
}

export async function applyPhoneticGlossaryApi(
  docId: string,
): Promise<{
  document: DocumentRecord;
  annotatedParagraphs: number;
  annotatedMatches: number;
}> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/phonetic-glossary/apply`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
  );
  return handleJson(res);
}

export async function fetchLiteratureReviews(): Promise<LiteratureReviewRecord[]> {
  const res = await fetch('/api/reviews');
  const data = await handleJson<{ reviews: LiteratureReviewRecord[] }>(res);
  return data.reviews;
}

export async function generateLiteratureReviewStream(
  payload: {
    docIds: string[];
    topic?: string;
    title?: string;
    organizationMode: ReviewOrganizationMode;
    discipline: ReviewDiscipline;
    includeUserNotes: boolean;
    useGoogleSearch: boolean;
    model: string;
    thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  },
  onEvent: (eventName: string, data: unknown) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamSsePost('/api/reviews/generate', payload, { onEvent, signal });
}

export async function updateLiteratureReviewApi(
  id: string,
  patch: { title?: string; content?: string },
): Promise<{ review: LiteratureReviewRecord; reviews: LiteratureReviewRecord[] }> {
  const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function deleteLiteratureReviewApi(id: string): Promise<LiteratureReviewRecord[]> {
  const res = await fetch(`/api/reviews/${encodeURIComponent(id)}`, { method: 'DELETE' });
  const data = await handleJson<{ ok: boolean; reviews: LiteratureReviewRecord[] }>(res);
  return data.reviews;
}

export function getLiteratureReviewExportUrl(id: string): string {
  return `/api/reviews/${encodeURIComponent(id)}/export`;
}


export async function previewMarkdownImport(markdown: string): Promise<{
  title?: string;
  authors?: string;
  totalParagraphs: number;
  preview: ParagraphItem[];
}> {
  const res = await fetch('/api/import/markdown/preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ markdown }),
  });
  return handleJson(res);
}

export async function importMarkdownDocument(payload: {
  markdown: string;
  title?: string;
  authors?: string;
  sourceLang?: string;
  domain?: DomainFocus;
  folderId?: string;
  autoHmst?: boolean;
}): Promise<DocumentRecord> {
  const res = await fetch('/api/import/markdown', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ document: DocumentRecord }>(res);
  return data.document;
}

export async function uploadPdfDocument(payload: {
  file: File;
  title?: string;
  authors?: string;
  sourceLang?: string;
  domain?: DomainFocus;
  folderId?: string;
  pagesPerBatch?: number;
  autoHmst?: boolean;
}): Promise<DocumentRecord> {
  const form = new FormData();
  form.append('file', payload.file);
  if (payload.title) form.append('title', payload.title);
  if (payload.authors) form.append('authors', payload.authors);
  if (payload.sourceLang) form.append('sourceLang', payload.sourceLang);
  if (payload.domain) form.append('domain', payload.domain);
  if (payload.folderId) form.append('folderId', payload.folderId);
  if (payload.pagesPerBatch) form.append('pagesPerBatch', String(payload.pagesPerBatch));
  if (payload.autoHmst !== undefined) form.append('autoHmst', String(payload.autoHmst));

  const res = await fetch('/api/import/pdf/upload', {
    method: 'POST',
    body: form,
  });
  const data = await handleJson<{ document: DocumentRecord }>(res);
  return data.document;
}

export async function uploadWordDocument(payload: {
  file: File;
  title?: string;
  authors?: string;
  domain?: DomainFocus;
  folderId?: string;
  mode?: 'auto' | 'bilingual' | 'translate';
  autoHmst?: boolean;
}): Promise<{ document: DocumentRecord; needsTranslation: boolean; detectedBilingual: boolean }> {
  const form = new FormData();
  form.append('file', payload.file);
  if (payload.title) form.append('title', payload.title);
  if (payload.authors) form.append('authors', payload.authors);
  if (payload.domain) form.append('domain', payload.domain);
  if (payload.folderId) form.append('folderId', payload.folderId);
  if (payload.mode) form.append('mode', payload.mode);
  if (payload.autoHmst !== undefined) form.append('autoHmst', String(payload.autoHmst));

  const res = await fetch('/api/import/word', {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

export async function createTextTranslationDocument(payload: {
  text: string;
  title?: string;
  authors?: string;
  sourceLang?: string;
  domain?: DomainFocus;
  folderId?: string;
  maxCharsPerSection?: number;
  autoHmst?: boolean;
}): Promise<DocumentRecord> {
  const res = await fetch('/api/import/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ document: DocumentRecord }>(res);
  return data.document;
}

export async function importUrlDocument(payload: {
  url: string;
  title?: string;
  domain?: DomainFocus;
  folderId?: string;
  autoHmst?: boolean;
}): Promise<DocumentRecord> {
  const res = await fetch('/api/import/url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ document: DocumentRecord }>(res);
  return data.document;
}

export async function clearParagraphNotes(docId: string, paragraphId: string): Promise<void> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}/notes`,
    { method: 'DELETE' },
  );
  await handleJson<{ ok: boolean }>(res);
}

export async function deleteNoteMessage(
  docId: string,
  paragraphId: string,
  msgId: string,
): Promise<void> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}/notes/${encodeURIComponent(msgId)}`,
    { method: 'DELETE' },
  );
  await handleJson(res);
}

export function getExportUrl(docId: string, type: 'bilingual' | 'obsidian'): string {
  return `/api/documents/${encodeURIComponent(docId)}/export?type=${type}`;
}

/**
 * Generic SSE POST stream parser
 */

export async function askGeminiOnParagraph(
  docId: string,
  paragraphId: string,
  payload: {
    question: string;
    mode: TutorMode;
    model: string;
    thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
    useGoogleSearch: boolean;
    selectedText?: string;
    resetThread?: boolean;
  },
  onEvent: (eventName: string, data: unknown) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamSsePost(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}/ask`,
    payload,
    { onEvent, signal },
  );
}

