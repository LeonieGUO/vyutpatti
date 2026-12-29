import type {
  ActiveReviewQueueResponse,
  AiProviderId,
  AncientBookColumn,
  AncientBookEdition,
  AncientBookSummary,
  CollationManuscriptSummary,
  ManuscriptPlateManifest,
  AppSettings,
  AppUpdateStatus,
  ApplyAppUpdateResult,
  BridgeCapabilities,
  BridgeTaskAction,
  BridgeTaskRecord,
  DocumentRecord,
  DocumentSummary,
  DomainFocus,
  DualCollateResult,
  DwBlogSourceId,
  DwBlogsResponse,
  FolderRecord,
  GeminiAccountEngine,
  GeminiAccountStatus,
  GlossCapabilities,
  GlossCorpusResponse,
  GlossLang,
  TangutOcrEngineMode,
  GrammarKbRecord,
  InterpretationStance,
  KbSession,
  LeipzigGlossResult,
  LibrarySearchHit,
  LiteratureReviewRecord,
  MorphemeConcordanceResponse,
  NotesHubResponse,
  NotesMap,
  OutlineItem,
  ParagraphItem,
  ParallelEditionDetailResponse,
  ParallelEditionSummary,
  PhoneticGlossaryEntry,
  ReaderSearchResult,
  ReadingProgress,
  ReviewDiscipline,
  ReviewOrganizationMode,
  StandaloneNote,
  StorageInfo,
  LibraryCompositionSummary,
  StyleGuideRecord,
  StudyTimeSummary,
  TagRecord,
  TangutCatalogEntry,
  TangutCatalogMeta,
  TangutDictEntry,
  TangutDictExample,
  TangutDictMeta,
  TangutLexiconLookupResult,
  TreebankStats,
  TutorMode,
  UdCompareResponse,
  UdCrossLinguisticResponse,
  UdTreebankMeta,
  UsageDashboardSummary,
  VoxFiguraStatus,
  ConlluSentence,
  GrewSearchResponse,
} from './types';

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `請求失敗 (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function fetchSettings(): Promise<AppSettings> {
  const res = await fetch('/api/settings');
  return handleJson<AppSettings>(res);
}

export async function updateSettings(
  patch: Partial<AppSettings> & {
    apiKey?: string;
    openaiApiKey?: string;
    webdavPassword?: string;
    voxfiguraToken?: string;
  },
): Promise<AppSettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJson<AppSettings>(res);
}

export async function testAiProviderApi(payload: {
  provider: AiProviderId;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}): Promise<{ ok: boolean; provider: AiProviderId; model: string; latencyMs: number; message: string }> {
  const res = await fetch('/api/providers/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function testWebDavApi(payload: {
  url: string;
  username: string;
  password?: string;
}): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const res = await fetch('/api/sync/webdav/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchVoxFiguraStatusApi(url?: string): Promise<VoxFiguraStatus> {
  const qs = url ? `?url=${encodeURIComponent(url)}` : '';
  const res = await fetch(`/api/tangut-voice/voxfigura/status${qs}`);
  return handleJson<VoxFiguraStatus>(res);
}

export async function testVoxFiguraApi(payload: {
  url?: string;
  token?: string;
}): Promise<VoxFiguraStatus> {
  const res = await fetch('/api/tangut-voice/voxfigura/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<VoxFiguraStatus>(res);
}

export async function pushWebDavApi(payload?: {
  url?: string;
  username?: string;
  password?: string;
}): Promise<{ ok: boolean; uploadedCount: number; skippedCount: number; totalBytes: number; syncedAt: string }> {
  const res = await fetch('/api/sync/webdav/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return handleJson(res);
}

export async function pullWebDavApi(payload?: {
  url?: string;
  username?: string;
  password?: string;
}): Promise<{ ok: boolean; downloadedCount: number; skippedCount: number; totalBytes: number; syncedAt: string }> {
  const res = await fetch('/api/sync/webdav/pull', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return handleJson(res);
}

export async function triggerSyncNow(): Promise<{ ok: boolean }> {
  const res = await fetch('/api/sync/now', { method: 'POST' });
  return handleJson(res);
}

export async function fetchUsageSummary(forceDetect = false): Promise<UsageDashboardSummary> {
  const res = await fetch(`/api/usage/summary${forceDetect ? '?detect=1' : ''}`);
  return handleJson<UsageDashboardSummary>(res);
}

export interface HomeSummaryResponse {
  corpusEntries: number;
  corpusSentences: number;
  tangutRules: number;
  catalogEntries: number;
  usage: UsageDashboardSummary | null;
}

export async function fetchHomeSummary(): Promise<HomeSummaryResponse> {
  const res = await fetch('/api/home/summary');
  return handleJson<HomeSummaryResponse>(res);
}

export async function resetUsageLog(): Promise<{ ok: boolean; summary: UsageDashboardSummary }> {
  const res = await fetch('/api/usage/reset', { method: 'DELETE' });
  return handleJson(res);
}

export async function fetchStorageInfo(): Promise<StorageInfo> {
  const res = await fetch('/api/storage/info');
  return handleJson<StorageInfo>(res);
}

export async function switchStorageDirectory(payload: {
  targetDir: string;
  migrateExisting?: boolean;
  cleanOldLocalPdfs?: boolean;
}): Promise<{
  ok: boolean;
  previousDir: string;
  currentDir: string;
  migrated: boolean;
  storageInfo: StorageInfo;
}> {
  const res = await fetch('/api/storage/switch-dir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function purgeCompletedPdfs(): Promise<{
  ok: boolean;
  purgedCount: number;
  stats: StorageInfo;
}> {
  const res = await fetch('/api/storage/purge-completed-pdfs', { method: 'POST' });
  return handleJson(res);
}

export async function formatHmstPreview(payload: {
  rawText?: string;
  fallbackTitle?: string;
  authors?: string;
  sourceUrl?: string;
}): Promise<{ hmstTitle: string; authors?: string }> {
  const res = await fetch('/api/ai/format-hmst', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function formatDocumentHmst(
  docId: string,
): Promise<{ document: DocumentRecord; hmstTitle: string }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/format-hmst`, {
    method: 'POST',
  });
  return handleJson(res);
}

export async function optimizeDocumentLayoutApi(
  docId: string,
): Promise<{
  ok: boolean;
  document: DocumentRecord;
  changedCount: number;
  tablesAligned: number;
  slidesFixed: number;
}> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/optimize-layout`, {
    method: 'POST',
  });
  return handleJson(res);
}

export async function searchKnowledgeBaseApi(
  query: string,
  docIds?: string[],
): Promise<{ query: string; hits: LibrarySearchHit[] }> {
  const params = new URLSearchParams({ q: query });
  if (docIds && docIds.length > 0) {
    params.set('docIds', docIds.join(','));
  }
  const res = await fetch(`/api/kb/search?${params.toString()}`);
  return handleJson(res);
}

export async function searchReaderLibraryApi(params: {
  query: string;
  scope?: 'all' | 'metadata' | 'fulltext';
  folderId?: string;
  maxMatchesPerDoc?: number;
}): Promise<ReaderSearchResult> {
  const qs = new URLSearchParams({ q: params.query });
  if (params.scope) qs.set('scope', params.scope);
  if (params.folderId && params.folderId !== 'all') qs.set('folderId', params.folderId);
  if (params.maxMatchesPerDoc) qs.set('maxMatchesPerDoc', String(params.maxMatchesPerDoc));
  const res = await fetch(`/api/reader/search?${qs.toString()}`);
  return handleJson(res);
}

export async function fetchKbSessions(): Promise<KbSession[]> {
  const res = await fetch('/api/kb/sessions');
  const data = await handleJson<{ sessions: KbSession[] }>(res);
  return data.sessions;
}

export async function deleteKbSession(id: string): Promise<KbSession[]> {
  const res = await fetch(`/api/kb/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  const data = await handleJson<{ sessions: KbSession[] }>(res);
  return data.sessions;
}

export async function syncKnowledgeBaseCloud(docIds?: string[]): Promise<{
  storeName: string;
  syncedCount: number;
  skippedCount: number;
  errors: { docId: string; title: string; error: string }[];
}> {
  const res = await fetch('/api/kb/sync-cloud', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ docIds }),
  });
  return handleJson(res);
}

export async function askKnowledgeBase(
  payload: {
    sessionId?: string;
    question: string;
    selectedDocIds: string[];
    model: string;
    thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
    useCloudStore: boolean;
    useGoogleSearch: boolean;
    useLocalOllama?: boolean;
    localOllamaModel?: string;
  },
  onEvent: (eventName: string, data: unknown) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamSsePost('/api/kb/ask', payload, { onEvent, signal });
}

export async function fetchLocalOllamaStatusApi(): Promise<{
  running: boolean;
  baseUrl: string;
  models: string[];
  recommendedModel: string | null;
}> {
  const res = await fetch('/api/voice/local-status');
  return handleJson(res);
}

export async function transcribeVoiceAudioApi(
  audioBlob: Blob,
  options?: {
    mode?: 'ask' | 'dictate';
    contextHint?: string;
    model?: string;
  },
): Promise<{ text: string; modelUsed: string }> {
  const formData = new FormData();
  const mime = audioBlob.type || 'audio/webm';
  const ext = mime.includes('mp4') || mime.includes('m4a')
    ? 'm4a'
    : mime.includes('ogg')
      ? 'ogg'
      : mime.includes('wav')
        ? 'wav'
        : 'webm';
  formData.append('audio', audioBlob, `recording.${ext}`);
  formData.append('mimeType', mime);
  formData.append('mode', options?.mode || 'ask');
  if (options?.contextHint) formData.append('contextHint', options.contextHint);
  if (options?.model) formData.append('model', options.model);

  const res = await fetch('/api/voice/transcribe', {
    method: 'POST',
    body: formData,
  });
  return handleJson(res);
}

export async function polishVoiceTextApi(payload: {
  text: string;
  mode?: 'ask' | 'dictate';
  contextHint?: string;
  model?: string;
  useLocalOllama?: boolean;
  localOllamaModel?: string;
}): Promise<{ text: string; modelUsed: string }> {
  const res = await fetch('/api/voice/polish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchDwBlogs(refresh = false): Promise<DwBlogsResponse> {
  const res = await fetch(`/api/dw-blogs${refresh ? '?refresh=1' : ''}`);
  return handleJson<DwBlogsResponse>(res);
}

export async function syncDwBlogsApi(payload?: {
  page?: number;
  perPage?: number;
  source?: DwBlogSourceId | 'all';
  append?: boolean;
}): Promise<DwBlogsResponse> {
  const res = await fetch('/api/dw-blogs/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return handleJson<DwBlogsResponse>(res);
}

export async function prepareDwBlogTranslation(postId: string): Promise<{
  document: DocumentRecord;
  alreadyExists: boolean;
}> {
  const res = await fetch('/api/dw-blogs/prepare-translation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postId }),
  });
  return handleJson<{ document: DocumentRecord; alreadyExists: boolean }>(res);
}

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

export async function fetchGlossCapabilities(): Promise<GlossCapabilities> {
  const res = await fetch('/api/gloss/capabilities');
  return handleJson<GlossCapabilities>(res);
}

export async function runVakbodOcrApi(
  file: File,
  lang: GlossLang = 'auto',
  tangutEngine: TangutOcrEngineMode = 'vyutpatti',
): Promise<{ text: string; engine: string; lang: GlossLang; uncertainCount?: number }> {
  const form = new FormData();
  form.append('file', file);
  form.append('lang', lang);
  if (lang === 'tangut') {
    form.append('tangutEngine', tangutEngine);
  }
  const res = await fetch('/api/gloss/ocr', {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

export async function runTangutDualCollateApi(
  file: File,
  options?: {
    mode?: TangutOcrEngineMode;
    direction?: 'auto' | 'h' | 'v';
    script?: 'tangut' | 'auto';
  },
): Promise<DualCollateResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('mode', options?.mode || 'dual');
  form.append('direction', options?.direction || 'auto');
  form.append('script', options?.script || 'tangut');
  const res = await fetch('/api/gloss/ocr-collate', {
    method: 'POST',
    body: form,
  });
  return handleJson<DualCollateResult>(res);
}

export async function saveTangutCollateFeedbackApi(payload: {
  sourceName: string;
  lines: Array<{
    goldText: string;
    textA: string;
    textB: string;
    vertical: boolean;
    cropDataUrl?: string;
  }>;
}): Promise<{ ok: boolean; savedLines: number; feedbackDir: string }> {
  const res = await fetch('/api/gloss/ocr-collate/save-feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function translitWithVakbodApi(
  text: string,
  lang: GlossLang = 'auto',
): Promise<{
  script: string;
  normalized: string;
  transliteration: string;
  tangutHints?: string;
  usedVakbod: boolean;
}> {
  const res = await fetch('/api/gloss/translit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang }),
  });
  return handleJson(res);
}

export async function generateLeipzigGlossApi(payload: {
  text: string;
  lang?: GlossLang;
  model?: string;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
}): Promise<LeipzigGlossResult> {
  const res = await fetch('/api/gloss/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<LeipzigGlossResult>(res);
}

export async function streamLeipzigGlossApi(
  payload: {
    text: string;
    lang?: GlossLang;
    model?: string;
    includeSyntaxNote?: boolean;
    exampleStartNum?: number;
    forceRefresh?: boolean;
  },
  onEvent: (eventName: string, data: unknown) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamSsePost('/api/gloss/generate-stream', payload, { onEvent, signal });
}

export async function generateParagraphLeipzigGlossApi(
  docId: string,
  paragraphId: string,
  payload?: {
    selectedText?: string;
    lang?: GlossLang;
    model?: string;
    includeSyntaxNote?: boolean;
    replace?: boolean;
  },
): Promise<{ paragraph: ParagraphItem } & LeipzigGlossResult> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}/leipzig-gloss`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    },
  );
  return handleJson(res);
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
export async function streamSsePost(
  url: string,
  body: Record<string, unknown>,
  handlers: {
    onEvent: (eventName: string, data: unknown) => void;
    signal?: AbortSignal;
  },
): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: handlers.signal,
  });

  if (!res.ok) {
    let msg = `串流請求失敗 (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error) msg = errJson.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  if (!res.body) {
    throw new Error('伺服器未回傳串流主體。');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIdx: number;
    while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
      const rawBlock = buffer.slice(0, sepIdx);
      buffer = buffer.slice(sepIdx + 2);

      let eventName = 'message';
      const dataLines: string[] = [];

      for (const line of rawBlock.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (dataLines.length > 0) {
        const joined = dataLines.join('\n');
        try {
          handlers.onEvent(eventName, JSON.parse(joined));
        } catch {
          handlers.onEvent(eventName, { raw: joined });
        }
      }
    }
  }
}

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

// --- Living HMST Style Guide APIs ---
export async function fetchStyleGuide(): Promise<StyleGuideRecord> {
  const res = await fetch('/api/style-guide');
  const data = await handleJson<{ styleGuide: StyleGuideRecord }>(res);
  return data.styleGuide;
}

export async function updateStyleGuideApi(
  patch: Partial<StyleGuideRecord>,
): Promise<StyleGuideRecord> {
  const res = await fetch('/api/style-guide', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await handleJson<{ styleGuide: StyleGuideRecord }>(res);
  return data.styleGuide;
}

export async function refreshStyleGuideApi(docId?: string): Promise<StyleGuideRecord> {
  const res = await fetch('/api/style-guide/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ docId }),
  });
  const data = await handleJson<{ styleGuide: StyleGuideRecord }>(res);
  return data.styleGuide;
}

export async function replaceDocumentPdfApi(
  docId: string,
  file: File,
  options?: { zeroToken?: boolean; instruction?: string },
): Promise<{
  document: DocumentRecord;
  totalPages: number;
  detectedVersion?: string;
  bridgeTask?: BridgeTaskRecord | null;
}> {
  const form = new FormData();
  form.append('file', file);
  form.append('zeroToken', String(options?.zeroToken ?? true));
  if (options?.instruction) form.append('instruction', options.instruction);
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/replace-pdf`, {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

// --- Direct Google / Gemini Account & @Gemini Auto-Run APIs ---
export async function fetchBridgeStatus(): Promise<{
  capabilities: BridgeCapabilities;
  geminiAccount: GeminiAccountStatus;
  tasks: BridgeTaskRecord[];
}> {
  const res = await fetch('/api/bridge/status');
  return handleJson(res);
}

export async function updateGeminiAccountConfigApi(payload: {
  geminiAccountEmail?: string;
  preferGeminiAccountCli?: boolean;
}): Promise<{ status: GeminiAccountStatus }> {
  const res = await fetch('/api/gemini-account/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function launchGeminiAccountLoginApi(payload: {
  email?: string;
  provider?: 'gemini-cli' | 'agy-cli';
}): Promise<{
  launched: boolean;
  command: string;
  message: string;
  status: GeminiAccountStatus;
}> {
  const res = await fetch('/api/gemini-account/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function autoRunBridgeTaskStream(
  taskId: string,
  payload: {
    preferredEngine?: GeminiAccountEngine | 'auto';
    allowApiFallback?: boolean;
    geminiCliModel?: string;
    apiModel?: string;
    thinkingMode?: 'auto' | 'low' | 'medium' | 'high';
    mode?: 'append' | 'replace';
  },
  onEvent: (eventName: string, data: unknown) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamSsePost(`/api/bridge/tasks/${encodeURIComponent(taskId)}/auto-run`, payload, {
    onEvent,
    signal,
  });
}

export async function createBridgeTaskApi(payload: {
  docId?: string;
  title?: string;
  action: BridgeTaskAction;
  instruction: string;
  rawText?: string;
  file?: File;
  startPage?: number;
  endPage?: number;
  pagesPerBatch?: number;
}): Promise<BridgeTaskRecord> {
  if (payload.file) {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('action', payload.action);
    form.append('instruction', payload.instruction);
    if (payload.docId) form.append('docId', payload.docId);
    if (payload.title) form.append('title', payload.title);
    if (payload.startPage) form.append('startPage', String(payload.startPage));
    if (payload.endPage) form.append('endPage', String(payload.endPage));
    if (payload.pagesPerBatch) form.append('pagesPerBatch', String(payload.pagesPerBatch));
    const res = await fetch('/api/bridge/tasks', { method: 'POST', body: form });
    const data = await handleJson<{ task: BridgeTaskRecord }>(res);
    return data.task;
  }
  const res = await fetch('/api/bridge/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleJson<{ task: BridgeTaskRecord }>(res);
  return data.task;
}

export async function dispatchBridgeToAntigravityApi(taskId: string): Promise<{
  dispatched: boolean;
  conversationId?: string;
  message: string;
  task: BridgeTaskRecord;
}> {
  const res = await fetch(`/api/bridge/tasks/${encodeURIComponent(taskId)}/dispatch-antigravity`, {
    method: 'POST',
  });
  return handleJson(res);
}

export async function applyBridgePasteApi(
  taskId: string,
  payload: { pastedContent: string; mode: 'append' | 'replace'; batchIndex?: number },
): Promise<{ doc: DocumentRecord; addedCount: number; task: BridgeTaskRecord }> {
  const res = await fetch(`/api/bridge/tasks/${encodeURIComponent(taskId)}/apply-paste`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteBridgeTaskApi(taskId: string): Promise<void> {
  const res = await fetch(`/api/bridge/tasks/${encodeURIComponent(taskId)}`, {
    method: 'DELETE',
  });
  await handleJson(res);
}

// --- Built-in Philological Gloss Corpus & Grammar Knowledge Base ---
export async function fetchGlossCorpus(params?: {
  lang?: string;
  q?: string;
  source?: string;
  status?: 'all' | 'verified' | 'imported' | 'draft';
  hasApparatus?: boolean;
  hasParallels?: boolean;
  limit?: number;
  offset?: number;
}): Promise<GlossCorpusResponse> {
  const sp = new URLSearchParams();
  if (params?.lang) sp.set('lang', params.lang);
  if (params?.q) sp.set('q', params.q);
  if (params?.source) sp.set('source', params.source);
  if (params?.status) sp.set('status', params.status);
  if (params?.hasApparatus) sp.set('hasApparatus', '1');
  if (params?.hasParallels) sp.set('hasParallels', '1');
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/corpus?${sp.toString()}`);
  return handleJson<GlossCorpusResponse>(res);
}

export async function fetchParallelEditionsApi(): Promise<{
  editions: ParallelEditionSummary[];
}> {
  const res = await fetch('/api/parallel-editions');
  return handleJson(res);
}

export async function fetchParallelEditionDetailApi(
  id: string,
  params?: {
    q?: string;
    filter?: 'all' | 'collated' | 'trilingual' | 'notes';
    section?: string;
    limit?: number;
    offset?: number;
  },
): Promise<ParallelEditionDetailResponse> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.filter) sp.set('filter', params.filter);
  if (params?.section && params.section !== 'all') sp.set('section', params.section);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/parallel-editions/${encodeURIComponent(id)}?${sp.toString()}`);
  return handleJson<ParallelEditionDetailResponse>(res);
}

export async function fetchAncientBooksApi(): Promise<{
  books: AncientBookSummary[];
}> {
  const res = await fetch('/api/ancient-books');
  return handleJson(res);
}

export async function fetchAncientBookDetailApi(id: string): Promise<{
  book: AncientBookEdition;
}> {
  const res = await fetch(`/api/ancient-books/${encodeURIComponent(id)}`);
  return handleJson(res);
}

export async function extractAncientBookTextApi(file: File): Promise<{
  text: string;
  filename: string;
  ext: string;
  suggestedTitle: string;
  charCount: number;
  tangutCharCount: number;
  lineCount: number;
}> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/ancient-books/extract-text', {
    method: 'POST',
    body: fd,
  });
  return handleJson(res);
}

export async function saveAncientBookApi(book: AncientBookEdition): Promise<{
  book: AncientBookEdition;
  books: AncientBookSummary[];
}> {
  const res = await fetch('/api/ancient-books', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ book }),
  });
  return handleJson(res);
}

export async function deleteAncientBookApi(id: string): Promise<{
  ok: boolean;
  books: AncientBookSummary[];
}> {
  const res = await fetch(`/api/ancient-books/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export async function fetchCollationManuscriptsApi(): Promise<{
  manuscripts: CollationManuscriptSummary[];
}> {
  const res = await fetch('/api/collation/manuscripts');
  return handleJson(res);
}

export async function fetchCollationManuscriptDetailApi(bookId: string): Promise<{
  book: AncientBookEdition;
  manifest: ManuscriptPlateManifest | null;
}> {
  const res = await fetch(`/api/collation/manuscripts/${encodeURIComponent(bookId)}`);
  return handleJson(res);
}

export async function updateCollationColumnApi(
  bookId: string,
  colId: string,
  patch: {
    text?: string;
    subText?: string;
    label?: string;
    folioRef?: string;
  },
): Promise<{
  ok: boolean;
  book: AncientBookEdition;
  column: AncientBookColumn;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/columns/${encodeURIComponent(colId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return handleJson(res);
}

export async function uploadCollationPlatesApi(
  bookId: string,
  files: File[],
  options?: { startFolio?: number; replaceExisting?: boolean },
): Promise<{
  ok: boolean;
  manifest: ManuscriptPlateManifest;
  manuscripts: CollationManuscriptSummary[];
}> {
  const fd = new FormData();
  for (const f of files) fd.append('files', f);
  if (options?.startFolio) fd.append('startFolio', String(options.startFolio));
  if (options?.replaceExisting !== undefined) {
    fd.append('replaceExisting', options.replaceExisting ? 'true' : 'false');
  }
  const res = await fetch(`/api/collation/manuscripts/${encodeURIComponent(bookId)}/plates`, {
    method: 'POST',
    body: fd,
  });
  return handleJson(res);
}

export async function runPlateDualCollateOcrApi(
  bookId: string,
  filename: string,
  options?: {
    mode?: TangutOcrEngineMode;
    direction?: 'auto' | 'h' | 'v';
    script?: 'tangut' | 'auto';
  },
): Promise<DualCollateResult> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/plates/${encodeURIComponent(filename)}/dual-ocr`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options || {}),
    },
  );
  return handleJson<DualCollateResult>(res);
}

export async function updateCollationColumnsBatchApi(
  bookId: string,
  updates: Array<{ colId: string; text: string }>,
): Promise<{
  ok: boolean;
  book: AncientBookEdition;
  updatedCount: number;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/columns-batch`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates }),
    },
  );
  return handleJson(res);
}

export interface CollationTexExportStats {
  folioCount: number;
  columnCount: number;
  tangutChars: number;
  glossCount: number;
  lineCount: number;
  byteLength: number;
}

export async function exportCollationTexApi(
  bookId: string,
  params: {
    scope: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute';
    folioNumber?: number;
    halfFilter?: 'both' | 'right' | 'left';
    includeGlosses?: boolean;
    includeSubText?: boolean;
    showExampleHeader?: boolean;
    pageBreakPerFolio?: boolean;
    standalone?: boolean;
    layoutStyle?: 'woodblock' | 'table' | 'horizontal' | 'leipzig';
    borderTheme?: 'black' | 'red' | 'bamboo';
    fontPreset?: 'auto' | 'macos' | 'overleaf' | 'babelstone';
    glossPkg?: 'expex' | 'gb4e';
    tangutFont?: string;
    cjkFont?: string;
    mainFont?: string;
    sourceName?: string;
    lines?: Array<{
      page?: number;
      vertical: boolean;
      bbox: [number, number, number, number];
      pageWidth?: number;
      pageHeight?: number;
      text: string;
    }>;
  },
): Promise<{
  ok: boolean;
  filename: string;
  tex: string;
  stats?: CollationTexExportStats;
  xelatexAvailable?: boolean;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/export-tex`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  return handleJson(res);
}

export async function exportCollationTxtApi(
  bookId: string,
  params: {
    scope?: 'folio' | 'book';
    folioNumber?: number;
    halfFilter?: 'both' | 'right' | 'left';
    showExampleHeader?: boolean;
    includeTranslation?: boolean;
    includeFolioHeaders?: boolean;
    columnGap?: number;
  },
): Promise<{
  ok: boolean;
  filename: string;
  txt: string;
  stats?: CollationTexExportStats;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/export-txt`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  return handleJson(res);
}

export async function compileCollationTexPdfApi(
  bookId: string,
  params: { tex: string; filename?: string },
): Promise<{ blob: Blob; filename: string; compileMs?: number }> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/compile-tex-pdf`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  if (!res.ok) {
    let msg = `XeLaTeX 編譯失敗 (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const m = cd.match(/filename="([^"]+)"/i);
  const fallbackName = (params.filename || `${bookId}.tex`).replace(/\.tex$/i, '') + '.pdf';
  const msHeader = res.headers.get('X-Compile-Ms');
  const compileMs = msHeader ? Number(msHeader) : undefined;
  return {
    blob,
    filename: m?.[1] || fallbackName,
    compileMs: Number.isFinite(compileMs) ? compileMs : undefined,
  };
}

export async function fetchMorphemeConcordanceApi(params?: {
  lang?: string;
  q?: string;
  minCount?: number;
  divergentOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<MorphemeConcordanceResponse> {
  const sp = new URLSearchParams();
  if (params?.lang) sp.set('lang', params.lang);
  if (params?.q) sp.set('q', params.q);
  if (params?.minCount) sp.set('minCount', String(params.minCount));
  if (params?.divergentOnly) sp.set('divergentOnly', '1');
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/corpus/concordance?${sp.toString()}`);
  return handleJson<MorphemeConcordanceResponse>(res);
}

export async function fetchActiveReviewQueue(params?: {
  scope?: 'imported' | 'draft' | 'all';
  focus?: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain';
  source?: string;
  limit?: number;
}): Promise<ActiveReviewQueueResponse> {
  const sp = new URLSearchParams();
  if (params?.scope) sp.set('scope', params.scope);
  if (params?.focus) sp.set('focus', params.focus);
  if (params?.source) sp.set('source', params.source);
  if (params?.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/corpus/review-queue?${sp.toString()}`);
  return handleJson<ActiveReviewQueueResponse>(res);
}

export async function addCorpusInterpretationApi(
  key: string,
  payload: {
    scholar: string;
    citation?: string;
    targetForm?: string;
    reading?: string;
    stance: InterpretationStance;
    commentary: string;
  },
): Promise<{ ok: boolean; entry: GlossCorpusResponse['entries'][number] }> {
  const res = await fetch(`/api/corpus/${encodeURIComponent(key)}/interpretations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteCorpusInterpretationApi(
  key: string,
  interpId: string,
): Promise<{ ok: boolean; entry: GlossCorpusResponse['entries'][number] }> {
  const res = await fetch(
    `/api/corpus/${encodeURIComponent(key)}/interpretations/${encodeURIComponent(interpId)}`,
    { method: 'DELETE' },
  );
  return handleJson(res);
}

export async function fetchGrammarKb(): Promise<GrammarKbRecord> {
  const res = await fetch('/api/grammar-kb');
  const data = await handleJson<{ grammarKb: GrammarKbRecord }>(res);
  return data.grammarKb;
}

export async function saveGlossToCorpusApi(payload: {
  markdown: string;
  sourceDoc?: string;
  lang?: 'tangut' | 'tibetan' | 'sanskrit';
  status?: 'verified' | 'imported' | 'draft';
  engine?: string;
  reviewerNote?: string;
}): Promise<{ ok: boolean; savedCount: number; totalEntries: number; status: 'verified' | 'imported' | 'draft' }> {
  const res = await fetch('/api/corpus/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateGlossCorpusEntryApi(
  key: string,
  patch: {
    status?: 'verified' | 'imported' | 'draft';
    sourceDoc?: string;
    reviewerNote?: string;
    markdown?: string;
  },
): Promise<{ ok: boolean; entry: GlossCorpusResponse['entries'][number] }> {
  const res = await fetch(`/api/corpus/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function deleteGlossCorpusEntryApi(key: string): Promise<{ ok: boolean; totalEntries: number }> {
  const res = await fetch(`/api/corpus/${encodeURIComponent(key)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export async function clearRuntimeGlossCacheApi(): Promise<{ ok: boolean; clearedCount: number }> {
  const res = await fetch('/api/corpus/clear-runtime-cache', { method: 'POST' });
  return handleJson(res);
}

// --- Local Private Tangut Dictionaries (Han Xiaomang & Li Fanwen) ---
export async function fetchTangutDictMetaApi(): Promise<TangutDictMeta> {
  const res = await fetch('/api/tangut-dict/meta');
  return handleJson<TangutDictMeta>(res);
}

export async function searchTangutDictExamplesApi(params?: {
  q?: string;
  book?: string;
  dictSource?: 'all' | 'han' | 'li';
  limit?: number;
  offset?: number;
}): Promise<{
  available: boolean;
  totalExamples: number;
  filteredExamples: number;
  examples: TangutDictExample[];
}> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.book) sp.set('book', params.book);
  if (params?.dictSource && params.dictSource !== 'all') sp.set('dictSource', params.dictSource);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/tangut-dict/examples?${sp.toString()}`);
  return handleJson(res);
}

export async function searchTangutDictEntriesApi(params?: {
  q?: string;
  type?: 'all' | 'head' | 'word';
  limit?: number;
  offset?: number;
}): Promise<{
  available: boolean;
  totalEntries: number;
  filteredEntries: number;
  liPagesAvailable: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  entries: TangutDictEntry[];
}> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.type) sp.set('type', params.type);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/tangut-dict/entries?${sp.toString()}`);
  return handleJson(res);
}

export function getLiFanwenPageUrl(pageId: string): string {
  return `/api/tangut-dict/li-page/${encodeURIComponent(pageId)}`;
}

export function getHanXiaomangPageUrl(pageId: string): string {
  return `/api/tangut-dict/han-page/${encodeURIComponent(pageId)}`;
}

export async function stepHanXiaomangPageApi(
  pageId: string,
  delta: number,
): Promise<string | null> {
  const res = await fetch(
    `/api/tangut-dict/han-page-step/${encodeURIComponent(pageId)}?delta=${delta >= 0 ? 1 : -1}`,
  );
  const data = await handleJson<{ pageId: string | null }>(res);
  return data.pageId || null;
}

export async function batchGlossTangutDictDraftsApi(params: {
  book?: string;
  q?: string;
  limit?: number;
}): Promise<{ ok: boolean; addedCount: number; skippedCount: number; failedCount: number }> {
  const res = await fetch('/api/tangut-dict/batch-gloss-drafts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

// --- Unified Tangut Lexicon & Grammar Lookup ---
export async function lookupTangutLexiconApi(params: {
  q: string;
  fuzzy?: boolean;
  limit?: number;
}): Promise<TangutLexiconLookupResult> {
  const sp = new URLSearchParams();
  sp.set('q', params.q);
  if (params.fuzzy === false) sp.set('fuzzy', '0');
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/lookup?${sp.toString()}`);
  return handleJson<TangutLexiconLookupResult>(res);
}

export async function getTangutCangjieRootsApi(): Promise<import('./types').TangutCangjieRootsResponse> {
  const res = await fetch('/api/tangut-ime/cangjie-roots');
  return handleJson<import('./types').TangutCangjieRootsResponse>(res);
}

// --- Tangut Online IME, Radicals, Similar Glyphs & Chinese-Semantic Lookup ---
export async function queryTangutImeApi(params: {
  mode?: import('./types').TangutImeMode;
  q: string;
  page?: number;
  pageSize?: number;
}): Promise<import('./types').TangutImeQueryResult> {
  const sp = new URLSearchParams();
  if (params.mode) sp.set('mode', params.mode);
  sp.set('q', params.q);
  if (params.page) sp.set('page', String(params.page));
  if (params.pageSize) sp.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/tangut-ime/query?${sp.toString()}`);
  return handleJson(res);
}

export async function fetchTangutRadicalsApi(params?: {
  position?: string;
  limit?: number;
}): Promise<{ totalRadicals: number; radicals: import('./types').TangutRadicalInfo[] }> {
  const sp = new URLSearchParams();
  if (params?.position && params.position !== 'all') sp.set('position', params.position);
  if (params?.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/radicals?${sp.toString()}`);
  return handleJson(res);
}

export async function searchTangutByRadicalsApi(params: {
  components: string[];
  position?: string;
  strokes?: number;
  limit?: number;
}): Promise<{
  components: string[];
  position: string;
  total: number;
  matches: import('./types').TangutRadicalCharMatch[];
}> {
  const sp = new URLSearchParams();
  sp.set('components', params.components.join(','));
  if (params.position && params.position !== 'all') sp.set('position', params.position);
  if (params.strokes) sp.set('strokes', String(params.strokes));
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/by-radical?${sp.toString()}`);
  return handleJson(res);
}

export async function findSimilarTangutGlyphsApi(params: {
  char: string;
  limit?: number;
}): Promise<{
  target: string;
  targetInfo: import('./types').TangutRadicalCharMatch | null;
  similar: import('./types').SimilarGlyphMatch[];
}> {
  const sp = new URLSearchParams();
  sp.set('char', params.char);
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/similar?${sp.toString()}`);
  return handleJson(res);
}

export async function searchTangutByChineseApi(params: {
  q: string;
  limit?: number;
}): Promise<{
  query: string;
  normalizedQuery: string;
  total: number;
  matches: import('./types').ChineseMeaningMatch[];
}> {
  const sp = new URLSearchParams();
  sp.set('q', params.q);
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/by-chinese?${sp.toString()}`);
  return handleJson(res);
}

// --- Zhang Enfu (2024) Extant Tangut & Khara-Khoto Manuscript Catalog ---
export async function fetchTangutCatalogMetaApi(): Promise<TangutCatalogMeta> {
  const res = await fetch('/api/tangut-catalog/meta');
  return handleJson<TangutCatalogMeta>(res);
}

export async function searchTangutCatalogApi(params?: {
  q?: string;
  collection?: string;
  source?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  available: boolean;
  totalEntries: number;
  filteredEntries: number;
  entries: TangutCatalogEntry[];
}> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.collection && params.collection !== 'all') sp.set('collection', params.collection);
  if (params?.source && params.source !== 'all') sp.set('source', params.source);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/tangut-catalog/search?${sp.toString()}`);
  return handleJson(res);
}

// --- Built-in Tangut Font Converter ---
export type TangutFontScheme = 'auto' | 'unicode' | 'jys' | 'tw_tangut' | 'tw_xmxh' | 'lid';
export type TangutFontOverrideScheme = Exclude<TangutFontScheme, 'auto'> | 'ignore';

export interface DocFontInventoryItem {
  name: string;
  runCount: number;
  charCount: number;
  convertedCount: number;
  detectedScheme: Exclude<TangutFontScheme, 'auto'> | null;
  appliedScheme: TangutFontOverrideScheme | null;
  sample: string;
  locations?: string[];
}

export interface DocxPartStats {
  body: number;
  footnotes: number;
  endnotes: number;
  headersFooters: number;
  comments: number;
}

export interface TangutConverterMeta {
  version: string;
  source: string;
  counts: Record<string, number>;
  schemes: Array<{ id: TangutFontScheme; label: string; desc: string }>;
}

export interface TangutTextConvertResult {
  output: string;
  convertedCount: number;
  unchangedCount: number;
  unmappedChars: string[];
  detectedSource: Exclude<TangutFontScheme, 'auto'>;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
}

export interface TangutFileConvertResult extends TangutTextConvertResult {
  filename: string;
  outputFilename: string;
  outputMime: string;
  outputBase64: string;
  fileType: 'docx' | 'pdf' | 'text';
  detectedFontsInDoc?: Record<string, number>;
  allFontsInDoc?: DocFontInventoryItem[];
  partStats?: DocxPartStats;
  outputWordFont?: string;
  pageCount?: number;
  previewTruncated?: boolean;
  convertedFromLegacyDoc?: boolean;
}

export async function fetchTangutConverterMeta(): Promise<TangutConverterMeta> {
  const res = await fetch('/api/tangut-converter/meta');
  return handleJson<TangutConverterMeta>(res);
}

export async function checkLocalTangutGlosserHealthApi(url?: string): Promise<{
  ok: boolean;
  url: string;
  engine?: string;
  model?: string;
  error?: string;
}> {
  const sp = new URLSearchParams();
  if (url?.trim()) sp.set('url', url.trim());
  const res = await fetch(`/api/tangut-glosser/health?${sp.toString()}`);
  return handleJson(res);
}

export async function fetchFlagrainStatusApi(): Promise<import('./types').FlagrainModelStatus> {
  const res = await fetch('/api/flagrain/status');
  return handleJson(res);
}

export async function updateFlagrainModelApi(
  force = true,
): Promise<{ updated: boolean; status: import('./types').FlagrainModelStatus }> {
  const res = await fetch('/api/flagrain/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  return handleJson(res);
}

export async function convertTangutTextApi(payload: {
  text: string;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
}): Promise<TangutTextConvertResult> {
  const res = await fetch('/api/tangut-converter/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<TangutTextConvertResult>(res);
}

export async function convertTangutFileApi(payload: {
  file: File;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
  fontOverrides?: Record<string, TangutFontOverrideScheme>;
  outputWordFont?: string;
}): Promise<TangutFileConvertResult> {
  const form = new FormData();
  form.append('file', payload.file);
  form.append('sourceFont', payload.sourceFont);
  form.append('targetFont', payload.targetFont);
  if (payload.fontOverrides && Object.keys(payload.fontOverrides).length > 0) {
    form.append('fontOverrides', JSON.stringify(payload.fontOverrides));
  }
  if (payload.outputWordFont) {
    form.append('outputWordFont', payload.outputWordFont);
  }
  const res = await fetch('/api/tangut-converter/file', {
    method: 'POST',
    body: form,
  });
  return handleJson<TangutFileConvertResult>(res);
}

// =============================================================================
// Universal Dependencies Syntax Workbench API
// =============================================================================
export async function fetchUdTreebanksApi(): Promise<{ treebanks: UdTreebankMeta[] }> {
  const res = await fetch('/api/ud/treebanks');
  return handleJson(res);
}

export async function searchUdTreebankApi(payload: {
  treebankId: string;
  grewQuery?: string;
  headUpos?: string;
  depUpos?: string;
  deprel?: string;
  order?: 'any' | 'dep_before_head' | 'head_before_dep';
  keyword?: string;
  limit?: number;
}): Promise<GrewSearchResponse> {
  const res = await fetch('/api/ud/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<GrewSearchResponse>(res);
}

export async function fetchUdTreebankStatsApi(
  treebankId: string,
): Promise<{ stats: TreebankStats }> {
  const res = await fetch(`/api/ud/stats/${encodeURIComponent(treebankId)}`);
  return handleJson(res);
}

export async function compareUdTreebanksApi(
  idA: string,
  idB: string,
): Promise<UdCompareResponse> {
  const sp = new URLSearchParams({ a: idA, b: idB });
  const res = await fetch(`/api/ud/compare?${sp.toString()}`);
  return handleJson<UdCompareResponse>(res);
}

export async function fetchUdCrossLinguisticApi(): Promise<UdCrossLinguisticResponse> {
  const res = await fetch('/api/ud/cross-linguistic');
  return handleJson<UdCrossLinguisticResponse>(res);
}

export async function fetchUdSentenceApi(
  treebankId: string,
  sentId: string,
): Promise<{ sentence: ConlluSentence }> {
  const res = await fetch(
    `/api/ud/sentence/${encodeURIComponent(treebankId)}/${encodeURIComponent(sentId)}`,
  );
  return handleJson(res);
}

export async function uploadCustomUdTreebankApi(payload: {
  name: string;
  shortName?: string;
  language: string;
  languageCode?: string;
  family?: string;
  description?: string;
  file?: File;
  conlluContent?: string;
}): Promise<{ treebank: UdTreebankMeta; treebanks: UdTreebankMeta[] }> {
  if (payload.file) {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('name', payload.name);
    if (payload.shortName) form.append('shortName', payload.shortName);
    form.append('language', payload.language);
    if (payload.languageCode) form.append('languageCode', payload.languageCode);
    if (payload.family) form.append('family', payload.family);
    if (payload.description) form.append('description', payload.description);
    const res = await fetch('/api/ud/treebanks/upload', { method: 'POST', body: form });
    return handleJson(res);
  }
  const res = await fetch('/api/ud/treebanks/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteCustomUdTreebankApi(
  id: string,
): Promise<{ ok: boolean; treebanks: UdTreebankMeta[] }> {
  const res = await fetch(`/api/ud/treebanks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export interface TangutDictBootstrapStatus {
  phase: 'idle' | 'downloading' | 'ready' | 'partial' | 'error';
  textDbReady: boolean;
  liPagesReady: boolean;
  hanPagesReady: boolean;
  currentAsset?: string;
  currentLabel?: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  completedAssets: string[];
  releaseUrl: string;
  targetDir: string;
  error?: string;
  updatedAt: string;
}

export async function fetchTangutDictBootstrapStatusApi(): Promise<TangutDictBootstrapStatus> {
  const res = await fetch('/api/tangut-lexicon/bootstrap-status');
  return handleJson<TangutDictBootstrapStatus>(res);
}

export async function triggerTangutDictBootstrapApi(options?: {
  textOnly?: boolean;
}): Promise<TangutDictBootstrapStatus> {
  const res = await fetch('/api/tangut-lexicon/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {}),
  });
  return handleJson<TangutDictBootstrapStatus>(res);
}

// --- Study & Reading Time Statistics ---

export interface StudyTimeHeartbeatPayload {
  date: string;
  module: string;
  seconds: number;
  docId?: string;
  docTitle?: string;
  docAuthor?: string;
}

export async function postStudyTimeHeartbeat(
  payload: StudyTimeHeartbeatPayload,
  useKeepalive = false,
): Promise<{ ok: boolean; date: string; recordedSeconds: number }> {
  const res = await fetch('/api/study-time/heartbeat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    ...(useKeepalive ? { keepalive: true } : {}),
  });
  return handleJson(res);
}

export async function fetchStudyTimeSummary(date?: string): Promise<StudyTimeSummary> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  const res = await fetch(`/api/study-time/summary${qs}`);
  return handleJson<StudyTimeSummary>(res);
}

export async function resetStudyTimeApi(): Promise<{ ok: boolean; summary: StudyTimeSummary }> {
  const res = await fetch('/api/study-time/reset', { method: 'DELETE' });
  return handleJson(res);
}

// --- Library Data Composition Meter ---

export async function fetchLibraryComposition(refresh = false): Promise<LibraryCompositionSummary> {
  const res = await fetch(`/api/library/composition${refresh ? '?refresh=1' : ''}`);
  return handleJson<LibraryCompositionSummary>(res);
}

// --- Local Desktop Auto-Update (GitHub) ---

export async function fetchAppUpdateStatus(force = false): Promise<AppUpdateStatus> {
  const res = await fetch(`/api/app-update/status${force ? '?force=1' : ''}`);
  return handleJson<AppUpdateStatus>(res);
}

export async function applyAppUpdateApi(): Promise<ApplyAppUpdateResult> {
  const res = await fetch('/api/app-update/apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  return handleJson<ApplyAppUpdateResult>(res);
}
