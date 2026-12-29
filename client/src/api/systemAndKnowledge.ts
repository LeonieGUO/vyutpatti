import type {
  AiProviderId,
  AppSettings,
  AppUpdateStatus,
  ApplyAppUpdateResult,
  BridgeCapabilities,
  BridgeTaskAction,
  BridgeTaskRecord,
  DocumentRecord,
  DwBlogSourceId,
  DwBlogsResponse,
  GeminiAccountEngine,
  GeminiAccountStatus,
  KbSession,
  LibrarySearchHit,
  ReaderSearchResult,
  StorageInfo,
  LibraryCompositionSummary,
  StyleGuideRecord,
  StudyTimeSummary,
  UsageDashboardSummary,
  VoxFiguraStatus,
} from '../types';
import { handleJson, streamSsePost } from './http';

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

