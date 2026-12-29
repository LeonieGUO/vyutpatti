import 'dotenv/config';
import compression from 'compression';
import cors from 'cors';
import express, { type Response } from 'express';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import {
  authGuardMiddleware,
  clearSessionCookie,
  createSessionToken,
  isAuthEnabled,
  isRequestAuthenticated,
  setSessionCookie,
  verifyPassword,
} from './auth.js';
import {
  createCorsOptionsDelegate,
  createCsrfOriginGuardMiddleware,
  createLanAuthRequirementMiddleware,
  createLocalHostAdminMiddleware,
  createLoginRateLimiter,
  isLoopbackBindHost,
  resolveBindHost,
  validateAccountEmail,
  validateGcpProjectId,
} from './security.js';
import {
  exportBilingualMarkdown,
  exportObsidianNotesMarkdown,
  parseBilingualMarkdown,
  parseGeminiPairOutput,
  splitTextIntoSections,
} from './bilingualParser.js';
import { optimizeDocumentLayout } from './layoutOptimizer.js';
import {
  applyGeminiWebPasteToTask,
  createZeroTokenTask,
  deleteBridgeTask,
  dispatchTaskToAntigravity,
  extractPdfPagesLocallyAsync,
  getBridgeCapabilities,
  listBridgeTasks,
} from './bridgeService.js';
import {
  flushStudyTimeStore,
  getStudyTimeSummary,
  recordStudyTimeHeartbeat,
  resetStudyTimeStore,
} from './studyTimeService.js';
import { getLibraryCompositionSummary } from './libraryMeterService.js';
import { applyAppUpdate, checkAppUpdate } from './appUpdateService.js';
import {
  checkVoxFiguraStatus,
  synthesizeWithVoxFigura,
} from './voxfiguraBridgeService.js';
import {
  getCachedDwBlogs,
  htmlToAcademicMarkdown,
  syncDwBlogs,
  type DwBlogSourceId,
} from './dwBlogsService.js';
import {
  autoRunBridgeTask,
  getGeminiAccountStatus,
  launchGeminiAccountLogin,
} from './geminiAccountService.js';
import {
  checkAndUpdateFlagrainModel,
  getFlagrainStatus,
  readCursiveAtlas,
  runLocalFlagrainGlyphOcr,
  startFlagrainAutoUpdateScheduler,
  type FlagrainCursiveMode,
} from './flagrainOcrService.js';
import {
  inspectPdfBuffer,
  polishDictatedText,
  slicePdfToBase64,
  streamParagraphTutor,
  streamTranslatePdfBatch,
  streamTranslateTextSection,
  transcribeAndPolishAudio,
} from './geminiService.js';
import {
  exportDualOcrLinesToTex,
  getVyutpattiOcrStatus,
  runTangutDualCollateOcr,
  saveCollationFeedback,
  type CollationFeedbackLine,
  type DualOcrTexLineInput,
  type TangutOcrEngineMode,
} from './vyutpattiOcrService.js';
import {
  generateLeipzigGloss,
  getGlossCapabilities,
  preprocessWithVakbod,
  runVakbodOcrOnly,
  streamGenerateLeipzigGloss,
  type GlossLang,
} from './glossService.js';
import {
  addCorpusInterpretation,
  clearRuntimeGlossCache,
  deleteCorpusInterpretation,
  deleteGlossCorpusEntry,
  getGrammarKb,
  getTangutGrammarRuleCount,
  listActiveReviewQueue,
  listGlossCorpus,
  listMorphemeConcordance,
  mergeGrammarRules,
  saveGlossBlocksToCorpus,
  saveGrammarKb,
  syncParagraphGlossToCorpus,
  updateGlossCorpusEntry,
  type CorpusVerificationStatus,
  type GrammarLanguage,
  type InterpretationStance,
} from './grammarKbService.js';
import {
  formatDwBlogHmstTitle,
  generateHmstCitation,
  searchKnowledgeBase,
  searchReaderLibrary,
  streamKnowledgeBaseAsk,
  syncDocumentsToGeminiCloud,
} from './knowledgeBaseService.js';
import {
  exportLiteratureReviewMarkdown,
  streamGenerateLiteratureReview,
} from './literatureReviewService.js';
import { extractHeuristicOutline, generateAiOutline } from './outlineService.js';
import {
  AI_PROVIDER_PRESETS,
  getActiveAiProvider,
  hasOpenAiCompatKey,
  getLocalOllamaStatus,
  testOpenAiCompatConnection,
} from './openaiCompatService.js';
import {
  pullLibraryFromWebDav,
  pushLibraryToWebDav,
  testWebDavConnection,
} from './webdavSyncService.js';
import { getParallelEdition, listParallelEditions } from './parallelEditionService.js';
import { warmupCorpusStoreAsync } from './corpusStore.js';
import {
  deleteCustomAncientBook,
  extractTextForAncientBook,
  getAncientBookById,
  listAncientBooks,
  saveCustomAncientBook,
  updateAncientBookColumn,
  updateAncientBookColumnsBatch,
  type AncientBookEdition,
} from './ancientBookService.js';
import {
  buildManuscriptCollationTexWithMeta,
  buildManuscriptCollationTxtWithMeta,
  compileTexSourceToPdf,
  computeTexStats,
  findXelatexBinary,
  getCollationManuscriptDetail,
  listCollationManuscripts,
  resolvePlateFilePath,
  uploadManuscriptPlates,
  type ManuscriptTexBorderTheme,
  type ManuscriptTexFontPreset,
  type ManuscriptTexLayoutStyle,
} from './manuscriptCollationService.js';
import {
  applyPhoneticGlossaryToDocument,
  extractPhoneticGlossaryHeuristic,
  extractPhoneticGlossaryWithAi,
  formatWylieHmst,
  inferHmstCategory,
  normalizeHmstWylieRaw,
} from './phoneticGlossaryService.js';
import {
  applyExtractedStyleGuide,
  detectHmstVersionLabel,
  getStyleGuide,
  refreshStyleGuideFromDocumentWithApi,
  saveStyleGuide,
} from './styleGuideService.js';
import {
  getTangutCatalogMeta,
  searchTangutCatalog,
} from './tangutCatalogService.js';
import {
  ensureTangutDictionariesBootstrapped,
  getHanXiaomangPagePng,
  getLiFanwenPagePng,
  getTangutDictBootstrapStatus,
  getTangutDictMeta,
  lookupTangutLexicon,
  searchTangutDictEntries,
  searchTangutDictExamples,
  stepHanXiaomangPage,
} from './tangutDictService.js';
import {
  findSimilarTangutGlyphs,
  getTangutCangjieRoots,
  listTangutRadicals,
  queryTangutIme,
  searchTangutByChineseMeaning,
  searchTangutByRadicals,
  type TangutImeMode,
} from './tangutImeService.js';
import {
  compareUdTreebanks,
  computeTreebankStats,
  deleteCustomUdTreebank,
  exportUdTreebankConllu,
  getCrossLinguisticUdMatrix,
  getUdSentence,
  listUdTreebanks,
  searchUdTreebank,
  uploadCustomUdTreebank,
} from './udSyntaxService.js';
import { AVAILABLE_MODELS } from './prompts.js';
import {
  ADVISOR_BLOGS_FOLDER_ID,
  deleteDocument,
  deletePdfFile,
  detectCloudDrives,
  ensureDataDirs,
  ensureTagsRegistered,
  getDocument,
  getFolders,
  getInboxDir,
  getKbSessions,
  getLanUrls,
  getLiteratureReviews,
  getNotes,
  getPdfPath,
  getSettings,
  getStandaloneNotes,
  getStorageStats,
  getTags,
  hasPrivateDwBlogsFolder,
  listDocuments,
  reorderDocuments,
  reorderFolders,
  resolveApiKey,
  saveDocument,
  saveDocumentOutline,
  saveFolders,
  saveKbSessions,
  saveLiteratureReviews,
  saveNotes,
  getDataDir,
  savePdfBuffer,
  saveReadingProgress,
  saveSettings,
  saveStandaloneNotes,
  saveTags,
  seedSampleIfEmpty,
  setStorageChangeListener,
  switchDataDirectory,
} from './storage.js';
import {
  getAutoSyncStatus,
  notifyDataChanged,
  registerSyncClient,
  scheduleQuietCloudPush,
  startPeriodicCloudSync,
  triggerImmediateSync,
} from './syncService.js';
import type {
  BookmarkLink,
  DocumentRecord,
  DomainFocus,
  FolderRecord,
  KbMessage,
  KbSession,
  LiteratureReviewRecord,
  NoteMessage,
  OutlineItem,
  ReviewDiscipline,
  ReviewOrganizationMode,
  StandaloneNote,
  TagRecord,
  TutorMode,
} from './types.js';
import {
  clearUsageLog,
  getUsageDashboardSummary,
  startPeriodicPlanMonitor,
} from './usageService.js';
import { extractWordToAcademicMarkdown } from './wordParser.js';
import {
  convertTangutFile,
  convertTangutText,
  getTangutConverterMeta,
  type FontOverrideScheme,
  type TangutFontScheme,
} from './tangutConverterService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readAppVersion(): string {
  try {
    const pkgPath = path.resolve(__dirname, '../../package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return pkg.version || '1.25.0';
  } catch {
    return '1.25.0';
  }
}

const APP_VERSION = readAppVersion();
const SERVER_STARTED_AT_MS = Date.now();

ensureDataDirs();
seedSampleIfEmpty();
setStorageChangeListener(notifyDataChanged);
startPeriodicCloudSync();
startPeriodicPlanMonitor();

const app = express();
const PORT = Number(process.env.PORT) || 3188;
const BIND_HOST = resolveBindHost();
const IS_LOOPBACK_BIND = isLoopbackBindHost(BIND_HOST);
const requireLocalHostAdmin = createLocalHostAdminMiddleware();
const loginRateLimiter = createLoginRateLimiter({ windowMs: 60_000, maxFailures: 10 });

app.use(cors(createCorsOptionsDelegate(PORT)));
app.use(createCsrfOriginGuardMiddleware(PORT));
app.use(createLanAuthRequirementMiddleware(isAuthEnabled));
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      if (req.path === '/api/events') return false;
      const accept = String(req.headers.accept || '');
      if (accept.includes('text/event-stream')) return false;
      return compression.filter(req, res);
    },
  }),
);
app.use(express.json({ limit: '25mb' }));
// Prevent stale API caching across iPad/iPhone Safari & multi-device sessions
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use(authGuardMiddleware);

const IS_CLOUD_RUN = Boolean(process.env.K_SERVICE);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 80 * 1024 * 1024 },
});

function initSse(res: Response) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
}

function sendSse(res: Response, event: string, data: unknown) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// --- Health, Auth & Meta ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'vyutpatti',
    version: APP_VERSION,
    startedAtMs: SERVER_STARTED_AT_MS,
    isCloud: IS_CLOUD_RUN,
    authRequired: isAuthEnabled(),
    hasApiKey: Boolean(resolveApiKey() || hasOpenAiCompatKey()),
    activeProvider: getActiveAiProvider(),
    models: AVAILABLE_MODELS,
  });
});

// --- Real-Time Multi-Device Sync Stream (SSE) & Auto Cloud Sync ---
app.get('/api/events', (_req, res) => {
  registerSyncClient(res);
});

app.get('/api/sync/status', (_req, res) => {
  res.json(getAutoSyncStatus());
});

app.post('/api/sync/now', async (_req, res) => {
  try {
    const status = await triggerImmediateSync();
    res.json({ ok: true, status });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '同步失敗。' });
  }
});

// --- Local Desktop Auto-Update Check & One-Click GitHub Update ---
app.get('/api/app-update/status', async (req, res) => {
  try {
    const force = req.query.force === '1' || req.query.force === 'true';
    const status = await checkAppUpdate(force);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法檢查 GitHub 更新。' });
  }
});

app.post('/api/app-update/apply', requireLocalHostAdmin, async (_req, res) => {
  try {
    const result = await applyAppUpdate();
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      willRestart: false,
      error: err instanceof Error ? err.message : '更新失敗，請稍後再試。',
    });
  }
});

// --- Personal Notes & Bookmarks Hub ("我的筆記" Folder) ---
app.get('/api/notes-hub', (_req, res) => {
  const summaries = listDocuments();
  const paragraphNotes: Array<{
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
  }> = [];

  for (const s of summaries) {
    // Fast skip: documents with zero AI notes, user notes, and bookmarks never contribute to notes-hub
    if ((s.noteCount || 0) === 0 && (s.userNoteCount || 0) === 0 && (s.bookmarkCount || 0) === 0) {
      continue;
    }
    const doc = getDocument(s.id);
    if (!doc) continue;
    const aiNotes = getNotes(doc.id);
    for (const p of doc.paragraphs) {
      const thread = aiNotes[p.id];
      const geminiReplyCount = thread
        ? thread.messages.filter((m) => m.role === 'assistant').length
        : 0;
      const hasUserNote = Boolean(p.userNote?.trim());
      if (hasUserNote || p.bookmarked || geminiReplyCount > 0) {
        const lastAi = thread?.messages
          .filter((m) => m.role === 'assistant')
          .slice(-1)[0];
        paragraphNotes.push({
          docId: doc.id,
          docTitle: doc.title,
          paragraphId: p.id,
          paragraphIndex: p.index,
          source: p.source,
          translation: p.translation,
          bookmarked: Boolean(p.bookmarked),
          userNote: p.userNote || '',
          tags: p.tags || [],
          geminiReplyCount,
          geminiPreview: lastAi?.content.slice(0, 260),
          updatedAt: p.userNoteUpdatedAt || lastAi?.createdAt || doc.updatedAt,
        });
      }
    }
  }

  paragraphNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const standaloneNotes = getStandaloneNotes();

  res.json({
    paragraphNotes,
    standaloneNotes,
    counts: {
      total: paragraphNotes.length + standaloneNotes.length,
      userNotes: paragraphNotes.filter((n) => Boolean(n.userNote.trim())).length,
      bookmarks: paragraphNotes.filter((n) => n.bookmarked).length,
      geminiNotes: paragraphNotes.filter((n) => n.geminiReplyCount > 0).length,
      standalone: standaloneNotes.length,
    },
  });
});

app.get('/api/notes-hub/export', (_req, res) => {
  const summaries = listDocuments();
  const standaloneNotes = getStandaloneNotes();
  const lines: string[] = [
    '---',
    'title: "Vyutpatti 我的研讀筆記與書籤合集"',
    'tags: [vyutpatti, philology-notes, bookmarks]',
    `exported_at: ${new Date().toISOString()}`,
    '---',
    '',
    '# Vyutpatti 我的研讀筆記與書籤合集',
    '',
  ];

  if (standaloneNotes.length > 0) {
    lines.push('## 獨立研讀筆記', '');
    for (const sn of standaloneNotes) {
      lines.push(`### ${sn.title}`);
      if (sn.tags.length > 0) lines.push(`標籤：${sn.tags.map((t) => `#${t}`).join(' ')}`);
      lines.push('', sn.content, '', '---', '');
    }
  }

  lines.push('## 各篇論文段落筆記與書籤', '');
  for (const s of summaries) {
    const doc = getDocument(s.id);
    if (!doc) continue;
    const marked = doc.paragraphs.filter((p) => p.bookmarked || Boolean(p.userNote?.trim()));
    if (marked.length === 0) continue;
    lines.push(`### ${doc.title}`, '');
    for (const p of marked) {
      const tagStr = p.tags && p.tags.length > 0 ? ` ${p.tags.map((t) => `#${t}`).join(' ')}` : '';
      lines.push(`#### §${p.index + 1}${p.bookmarked ? ' ★ 書籤' : ''}${tagStr}`, '');
      if (p.source) lines.push(`> ${p.source.replace(/\n/g, '\n> ')}`, '>');
      if (p.translation) lines.push(`> ${p.translation.replace(/\n/g, '\n> ')}`, '');
      if (p.userNote?.trim()) {
        lines.push('**我的筆記：**', '', p.userNote.trim(), '');
      }
    }
  }

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent('Vyutpatti_我的筆記與書籤.md')}`,
  );
  res.send(lines.join('\n'));
});

app.post('/api/standalone-notes', (req, res) => {
  const title = String(req.body?.title || '').trim() || '未命名研讀筆記';
  const content = String(req.body?.content || '').trim();
  const tags = Array.isArray(req.body?.tags)
    ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean)
    : [];
  const now = new Date().toISOString();
  const note: StandaloneNote = {
    id: `sn-${uuidv4().slice(0, 8)}`,
    title,
    content,
    tags,
    linkedDocId: req.body?.linkedDocId ? String(req.body.linkedDocId) : undefined,
    linkedDocTitle: req.body?.linkedDocTitle ? String(req.body.linkedDocTitle) : undefined,
    linkedParagraphId: req.body?.linkedParagraphId ? String(req.body.linkedParagraphId) : undefined,
    linkedParagraphIndex:
      typeof req.body?.linkedParagraphIndex === 'number' ? req.body.linkedParagraphIndex : undefined,
    createdAt: now,
    updatedAt: now,
  };
  const all = getStandaloneNotes();
  all.unshift(note);
  saveStandaloneNotes(all);
  res.json({ note, standaloneNotes: all });
});

app.patch('/api/standalone-notes/:id', (req, res) => {
  const all = getStandaloneNotes();
  const note = all.find((n) => n.id === req.params.id);
  if (!note) {
    res.status(404).json({ error: '找不到此筆記。' });
    return;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    note.title = req.body.title.trim();
  }
  if (typeof req.body?.content === 'string') {
    note.content = req.body.content;
  }
  if (Array.isArray(req.body?.tags)) {
    note.tags = req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean);
  }
  note.updatedAt = new Date().toISOString();
  saveStandaloneNotes(all);
  res.json({ note, standaloneNotes: all });
});

app.delete('/api/standalone-notes/:id', (req, res) => {
  const next = getStandaloneNotes().filter((n) => n.id !== req.params.id);
  saveStandaloneNotes(next);
  res.json({ ok: true, standaloneNotes: next });
});

// --- Usage & Google Cloud Monitor ---
app.get('/api/usage/summary', async (req, res) => {
  const force = req.query.detect === '1';
  res.json(await getUsageDashboardSummary(force));
});

// Lightweight single-roundtrip Home Portal summary (<2 KB; avoids shipping 822 KB grammar_kb.json on homepage load)
app.get('/api/home/summary', async (_req, res) => {
  try {
    const corpus = listGlossCorpus({ lang: 'tangut', limit: 1 });
    const tangutRules = getTangutGrammarRuleCount();
    const catMeta = getTangutCatalogMeta();
    const usage = await getUsageDashboardSummary(false);
    res.json({
      corpusEntries: corpus.totalEntries || 0,
      corpusSentences: corpus.totalSentences || 0,
      tangutRules,
      catalogEntries: catMeta.totalEntries || 0,
      usage,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '載入首頁摘要失敗。' });
  }
});

app.delete('/api/usage/reset', async (_req, res) => {
  clearUsageLog();
  res.json({ ok: true, summary: await getUsageDashboardSummary(false) });
});

// --- Study & Reading Time Statistics (Stacked Bars) ---
app.post('/api/study-time/heartbeat', (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = recordStudyTimeHeartbeat({
      date: typeof body.date === 'string' ? body.date : undefined,
      module: typeof body.module === 'string' ? body.module : 'reader',
      seconds: Number(body.seconds) || 0,
      docId: typeof body.docId === 'string' ? body.docId : undefined,
      docTitle: typeof body.docTitle === 'string' ? body.docTitle : undefined,
      docAuthor: typeof body.docAuthor === 'string' ? body.docAuthor : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '記錄研讀時間失敗。' });
  }
});

app.get('/api/study-time/summary', (req, res) => {
  try {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    res.json(getStudyTimeSummary(date));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '載入研讀時間統計失敗。' });
  }
});

app.delete('/api/study-time/reset', (_req, res) => {
  try {
    res.json({ ok: true, summary: resetStudyTimeStore() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '重置研讀統計失敗。' });
  }
});

// --- Library Data Composition Meter (Bencho Context Meter) ---
app.get('/api/library/composition', (req, res) => {
  try {
    const force = req.query.refresh === '1';
    res.json(getLibraryCompositionSummary(force));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '載入資料庫組成統計失敗。' });
  }
});

process.once('beforeExit', () => {
  try {
    flushStudyTimeStore();
  } catch {
    // ignore
  }
});

app.get('/api/auth/status', (req, res) => {
  res.json({
    authRequired: isAuthEnabled(),
    authenticated: isRequestAuthenticated(req),
    isCloud: IS_CLOUD_RUN,
  });
});

app.post('/api/auth/login', (req, res) => {
  const clientKey = IS_CLOUD_RUN
    ? String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'cloud').split(',')[0].trim()
    : String(req.socket?.remoteAddress || 'local');
  const limitCheck = loginRateLimiter.check(clientKey);
  if (!limitCheck.allowed) {
    res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
    res.status(429).json({
      error: `密碼嘗試次數過多，請於 ${limitCheck.retryAfterSec} 秒後再試。`,
    });
    return;
  }
  const password = String(req.body?.password || '');
  if (!verifyPassword(password)) {
    loginRateLimiter.recordFailure(clientKey);
    res.status(401).json({ error: '存取密碼不正確，請重新輸入。' });
    return;
  }
  loginRateLimiter.reset(clientKey);
  const token = createSessionToken();
  setSessionCookie(req, res, token);
  res.json({ ok: true, authenticated: true });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/shutdown', requireLocalHostAdmin, (_req, res) => {
  if (IS_CLOUD_RUN) {
    res.status(403).json({ error: '雲端模式不允許遠端關閉容器。' });
    return;
  }
  res.json({ ok: true });
  setTimeout(() => process.exit(0), 120);
});

// --- Automatic Background Scanners (Inbox PDF/MD drop-folder + DW's Blogs + Cloud Drive) ---
let inboxScanning = false;

async function scanInboxFolder(): Promise<{ importedCount: number; titles: string[] }> {
  if (inboxScanning) return { importedCount: 0, titles: [] };
  inboxScanning = true;
  const importedTitles: string[] = [];
  try {
    const inbox = getInboxDir();
    const processedDir = path.join(inbox, 'processed');
    const entries = fs.readdirSync(inbox, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isFile() || entry.name.startsWith('.')) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (
        ext !== '.md' &&
        ext !== '.markdown' &&
        ext !== '.pdf' &&
        ext !== '.txt' &&
        ext !== '.docx' &&
        ext !== '.doc'
      ) {
        continue;
      }

      const fullPath = path.join(inbox, entry.name);
      const baseTitle = entry.name.replace(/\.(md|markdown|pdf|txt|docx|doc)$/i, '');
      const now = new Date().toISOString();

      try {
        if (ext === '.docx' || ext === '.doc') {
          const buffer = fs.readFileSync(fullPath);
          const { markdown, isLikelyBilingual } = await extractWordToAcademicMarkdown(
            buffer,
            entry.name,
          );
          let title = baseTitle;
          let authors: string | undefined;
          let citation: string | undefined;
          if (resolveApiKey()) {
            try {
              const hmst = await generateHmstCitation({
                rawText: markdown.slice(0, 3800),
                fallbackTitle: title,
              });
              title = hmst.hmstTitle;
              citation = hmst.hmstTitle;
              if (hmst.authors) authors = hmst.authors;
            } catch {
              // keep fallback
            }
          }
          const docId = `doc-${uuidv4().slice(0, 10)}`;
          if (isLikelyBilingual) {
            const parsed = parseBilingualMarkdown(markdown);
            const doc: DocumentRecord = {
              id: docId,
              title,
              authors,
              citation,
              sourceLang: 'mixed',
              domain: 'buddhist_philology',
              createdAt: now,
              updatedAt: now,
              originType: 'markdown',
              paragraphs: parsed.paragraphs,
            };
            saveDocument(doc);
            saveNotes(doc.id, {});
            importedTitles.push(doc.title);
          } else {
            const sections = splitTextIntoSections(markdown, 4200);
            const doc: DocumentRecord = {
              id: docId,
              title,
              authors,
              citation,
              sourceLang: 'mixed',
              domain: 'buddhist_philology',
              createdAt: now,
              updatedAt: now,
              originType: 'text',
              textQueue: {
                remainingSections: sections,
                totalSections: sections.length,
                translatedSections: 0,
              },
              paragraphs: [],
            };
            saveDocument(doc);
            saveNotes(doc.id, {});
            importedTitles.push(doc.title);
          }
        } else if (ext === '.pdf') {
          const buffer = fs.readFileSync(fullPath);
          const info = await inspectPdfBuffer(buffer);
          let title = info.title || baseTitle;
          let authors = info.author || undefined;
          let citation: string | undefined;

          if (resolveApiKey()) {
            try {
              const page1 = await slicePdfToBase64(buffer, 1, 1);
              const hmst = await generateHmstCitation({
                pdfFirstPageBase64: page1.base64,
                fallbackTitle: title,
                authors,
              });
              title = hmst.hmstTitle;
              citation = hmst.hmstTitle;
              if (hmst.authors) authors = hmst.authors;
            } catch {
              // keep fallback
            }
          }

          const docId = `pdf-${uuidv4().slice(0, 10)}`;
          savePdfBuffer(docId, buffer);
          const doc: DocumentRecord = {
            id: docId,
            title,
            authors,
            citation,
            sourceLang: 'mixed',
            domain: 'buddhist_philology',
            createdAt: now,
            updatedAt: now,
            originType: 'pdf',
            pdfInfo: {
              filename: entry.name,
              totalPages: info.totalPages,
              translatedUntilPage: 0,
              pagesPerBatch: 5,
            },
            paragraphs: [],
          };
          saveDocument(doc);
          saveNotes(doc.id, {});
          importedTitles.push(doc.title);
        } else {
          const raw = fs.readFileSync(fullPath, 'utf-8');
          const parsed = parseBilingualMarkdown(raw);
          if (parsed.paragraphs.length > 0) {
            let title = parsed.title || baseTitle;
            let authors = parsed.authors;
            let citation: string | undefined;

            if (resolveApiKey()) {
              try {
                const hmst = await generateHmstCitation({
                  rawText: raw.slice(0, 3800),
                  fallbackTitle: title,
                  authors,
                });
                title = hmst.hmstTitle;
                citation = hmst.hmstTitle;
                if (hmst.authors) authors = hmst.authors;
              } catch {
                // keep fallback
              }
            }

            const doc: DocumentRecord = {
              id: `doc-${uuidv4().slice(0, 10)}`,
              title,
              authors,
              citation,
              sourceLang: 'mixed',
              domain: 'buddhist_philology',
              createdAt: now,
              updatedAt: now,
              originType: 'markdown',
              paragraphs: parsed.paragraphs,
            };
            saveDocument(doc);
            saveNotes(doc.id, {});
            importedTitles.push(doc.title);
          }
        }

        fs.mkdirSync(processedDir, { recursive: true });
        fs.renameSync(fullPath, path.join(processedDir, `${Date.now()}_${entry.name}`));
      } catch {
        // Leave unreadable file untouched
      }
    }
  } finally {
    inboxScanning = false;
  }
  return { importedCount: importedTitles.length, titles: importedTitles };
}

// Run inbox scan every 45s & DW's Blogs background sync every 6 hours
setInterval(() => {
  void scanInboxFolder().catch(() => {});
}, 45_000);

setInterval(() => {
  if (!hasPrivateDwBlogsFolder()) return;
  void syncDwBlogs({ page: 1, perPage: 25, source: 'all', append: true }).catch(() => {});
}, 6 * 60 * 60 * 1000);

// Initial non-blocking background scans shortly after boot
setTimeout(() => {
  void scanInboxFolder().catch(() => {});
  if (!hasPrivateDwBlogsFolder()) return;
  const cached = getCachedDwBlogs();
  const stale = !cached || Date.now() - new Date(cached.updatedAt).getTime() > 6 * 60 * 60 * 1000;
  if (stale) {
    void syncDwBlogs({ page: 1, perPage: 25, source: 'all', append: true }).catch(() => {});
  }
}, 4000);

app.post('/api/storage/scan-inbox', async (_req, res) => {
  const result = await scanInboxFolder();
  res.json({ ok: true, ...result, inboxDir: getInboxDir() });
});

// --- Storage Info, Cloud Drive Detection & Live Directory Migration ---
app.get('/api/storage/info', (_req, res) => {
  const stats = getStorageStats();
  const settings = getSettings();
  res.json({
    ...stats,
    inboxDir: getInboxDir(),
    bindHost: BIND_HOST,
    lanEnabled: !IS_LOOPBACK_BIND,
    lanUrls: IS_LOOPBACK_BIND ? [] : getLanUrls(PORT),
    cloudFileSearchStoreName: settings.cloudFileSearchStoreName || null,
    detectedCloudDrives: detectCloudDrives(),
  });
});

app.post('/api/storage/switch-dir', requireLocalHostAdmin, (req, res) => {
  try {
    const targetDir = String(req.body?.targetDir || '').trim();
    const migrateExisting = req.body?.migrateExisting !== false;
    const cleanOldLocalPdfs = Boolean(req.body?.cleanOldLocalPdfs);
    const result = switchDataDirectory(targetDir, { migrateExisting, cleanOldLocalPdfs });
    const stats = getStorageStats();
    const settings = getSettings();
    res.json({
      ok: true,
      ...result,
      storageInfo: {
        ...stats,
        inboxDir: getInboxDir(),
        bindHost: BIND_HOST,
        lanEnabled: !IS_LOOPBACK_BIND,
        lanUrls: IS_LOOPBACK_BIND ? [] : getLanUrls(PORT),
        cloudFileSearchStoreName: settings.cloudFileSearchStoreName || null,
        detectedCloudDrives: detectCloudDrives(),
      },
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? `切換書庫目錄失敗：${err.message}` : '切換書庫目錄失敗。',
    });
  }
});

app.post('/api/storage/purge-completed-pdfs', (_req, res) => {
  const docs = listDocuments();
  let purgedCount = 0;
  for (const d of docs) {
    if (d.pdfInfo && d.pdfInfo.translatedUntilPage >= d.pdfInfo.totalPages) {
      if (deletePdfFile(d.id)) purgedCount += 1;
    }
  }
  res.json({ ok: true, purgedCount, stats: getStorageStats() });
});

// --- HMST (Hamburg Manual of Style for Tibetology) Auto-Citation ---
app.post('/api/ai/format-hmst', async (req, res) => {
  try {
    const { rawText, fallbackTitle, authors, sourceUrl } = req.body || {};
    const result = await generateHmstCitation({
      rawText: typeof rawText === 'string' ? rawText : undefined,
      fallbackTitle: typeof fallbackTitle === 'string' ? fallbackTitle : undefined,
      authors: typeof authors === 'string' ? authors : undefined,
      sourceUrl: typeof sourceUrl === 'string' ? sourceUrl : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'HMST 引著格式生成失敗。',
    });
  }
});

app.post('/api/documents/:id/format-hmst', async (req, res) => {
  try {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }

    let pdfFirstPageBase64: string | undefined;
    const pdfPath = getPdfPath(doc.id);
    if (pdfPath && doc.paragraphs.length < 2) {
      try {
        const sliced = await slicePdfToBase64(fs.readFileSync(pdfPath), 1, 1);
        pdfFirstPageBase64 = sliced.base64;
      } catch {
        // ignore
      }
    }

    const snippet = doc.paragraphs
      .slice(0, 6)
      .map((p) => p.source || p.translation)
      .join('\n\n');

    const result = await generateHmstCitation({
      rawText: snippet,
      pdfFirstPageBase64,
      fallbackTitle: doc.title,
      authors: doc.authors,
      sourceUrl: doc.sourceUrl,
    });

    doc.title = result.hmstTitle;
    doc.citation = result.hmstTitle;
    if (result.authors) doc.authors = result.authors;
    saveDocument(doc);

    res.json({ document: doc, hmstTitle: result.hmstTitle });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'HMST 引著格式化失敗。',
    });
  }
});

// --- Zero-Token Auto Table Alignment & PPT/PDF Messy-Layout Optimization ---
app.post('/api/documents/:id/optimize-layout', (req, res) => {
  try {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }

    const result = optimizeDocumentLayout(doc);
    if (result.changedCount > 0) {
      saveDocument(result.document);
    }

    res.json({
      ok: true,
      document: result.document,
      changedCount: result.changedCount,
      tablesAligned: result.tablesAligned,
      slidesFixed: result.slidesFixed,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '排版自動整理失敗。',
    });
  }
});

// --- NotebookLM Knowledge Base: Search, Sessions, Cloud Sync, Multi-Doc Chat ---
app.get('/api/kb/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  const docIdsParam = String(req.query.docIds || '').trim();
  const docIds = docIdsParam ? docIdsParam.split(',').filter(Boolean) : undefined;
  const hits = searchKnowledgeBase(q, docIds, 80);
  res.json({ query: q, hits });
});

app.get('/api/reader/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rawScope = String(req.query.scope || 'all').trim();
  const scope: 'all' | 'metadata' | 'fulltext' =
    rawScope === 'metadata' || rawScope === 'fulltext' ? rawScope : 'all';
  const folderId = String(req.query.folderId || '').trim() || undefined;
  const maxMatchesPerDoc = Math.min(Math.max(Number(req.query.maxMatchesPerDoc) || 5, 1), 20);
  const result = searchReaderLibrary({
    query: q,
    scope,
    folderId,
    maxMatchesPerDoc,
  });
  res.json(result);
});

app.get('/api/kb/sessions', (_req, res) => {
  res.json({ sessions: getKbSessions() });
});

app.post('/api/kb/sessions', (req, res) => {
  const sessions = getKbSessions();
  const selectedDocIds = Array.isArray(req.body?.selectedDocIds)
    ? req.body.selectedDocIds.map(String)
    : listDocuments().map((d) => d.id);
  const title = String(req.body?.title || '').trim() || '新跨文獻研究對話';
  const session: KbSession = {
    id: `kb-${uuidv4().slice(0, 8)}`,
    title,
    selectedDocIds,
    messages: [],
    updatedAt: new Date().toISOString(),
  };
  sessions.unshift(session);
  saveKbSessions(sessions);
  res.json({ session, sessions });
});

app.delete('/api/kb/sessions/:id', (req, res) => {
  const sessions = getKbSessions().filter((s) => s.id !== req.params.id);
  saveKbSessions(sessions);
  res.json({ ok: true, sessions });
});

app.post('/api/kb/sync-cloud', async (req, res) => {
  try {
    const docIds = Array.isArray(req.body?.docIds) ? req.body.docIds.map(String) : undefined;
    const result = await syncDocumentsToGeminiCloud(docIds);
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '同步至 Google 雲端知識庫失敗。',
    });
  }
});

app.post('/api/kb/ask', async (req, res) => {
  const settings = getSettings();
  const {
    sessionId,
    question,
    selectedDocIds = [],
    model = settings.defaultModel || 'gemini-4-neon',
    thinkingLevel = settings.defaultThinkingLevel || 'medium',
    useCloudStore = false,
    useGoogleSearch = false,
    useLocalOllama = false,
    localOllamaModel,
  } = req.body || {};

  if (!question || typeof question !== 'string' || !question.trim()) {
    res.status(400).json({ error: '請輸入跨文獻提問。' });
    return;
  }

  const docIds = Array.isArray(selectedDocIds) ? selectedDocIds.map(String) : [];
  if (docIds.length === 0 && !useCloudStore) {
    res.status(400).json({ error: '請先勾選至少一篇知識庫文獻，或啟用 Google 雲端語義索引。' });
    return;
  }

  const sessions = getKbSessions();
  let session = sessions.find((s) => s.id === sessionId);
  const isNewSession = !session;
  if (!session) {
    session = {
      id: `kb-${uuidv4().slice(0, 8)}`,
      title: question.trim().slice(0, 32),
      selectedDocIds: docIds,
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    sessions.unshift(session);
  }

  // If selected sources changed, reset interaction chain so Gemini gets the updated source bundle
  const sameSources =
    session.selectedDocIds.length === docIds.length &&
    session.selectedDocIds.every((id) => docIds.includes(id));
  const previousInteractionId = sameSources ? session.lastInteractionId : undefined;
  session.selectedDocIds = docIds;

  const userMsg: KbMessage = {
    id: `kbm-${uuidv4().slice(0, 8)}`,
    role: 'user',
    content: question.trim(),
    createdAt: new Date().toISOString(),
  };

  initSse(res);

  try {
    const result = await streamKnowledgeBaseAsk({
      question: question.trim(),
      selectedDocIds: docIds,
      model: String(model),
      thinkingLevel,
      useCloudStore: Boolean(useCloudStore),
      useGoogleSearch: Boolean(useGoogleSearch),
      useLocalOllama: Boolean(useLocalOllama),
      localOllamaModel: typeof localOllamaModel === 'string' ? localOllamaModel : undefined,
      previousInteractionId,
      onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
      onThoughtDelta: (thought) => sendSse(res, 'thought', { text: thought }),
      onCitations: (citations) => sendSse(res, 'citations', { citations }),
    });

    const assistantMsg: KbMessage = {
      id: `kbm-${uuidv4().slice(0, 8)}`,
      role: 'assistant',
      content: result.fullText,
      model: result.modelUsed || String(model),
      thoughtSummary: result.thoughtSummary || undefined,
      sources: result.sources,
      citations: result.citations.length > 0 ? result.citations : undefined,
      usedCloudStore: result.usedCloudStore,
      createdAt: new Date().toISOString(),
    };

    if (isNewSession || session.messages.length === 0) {
      session.title = question.trim().slice(0, 36);
    }
    session.lastInteractionId = result.interactionId || session.lastInteractionId;
    session.messages.push(userMsg, assistantMsg);
    session.updatedAt = new Date().toISOString();

    const ordered = [session, ...sessions.filter((s) => s.id !== session!.id)];
    saveKbSessions(ordered);

    sendSse(res, 'done', { session, sessions: ordered });
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : '知識庫檢索問答失敗。',
    });
  } finally {
    res.end();
  }
});

// --- Voice Dictation & Typeless-Style Academic Polishing ---
app.get('/api/voice/local-status', async (_req, res) => {
  try {
    const status = await getLocalOllamaStatus();
    res.json(status);
  } catch {
    res.json({ running: false, baseUrl: 'http://127.0.0.1:11434', models: [], recommendedModel: null });
  }
});

app.post('/api/voice/transcribe', upload.single('audio'), async (req, res) => {
  try {
    let audioBase64 = '';
    let mimeType = '';
    if (req.file?.buffer) {
      audioBase64 = req.file.buffer.toString('base64');
      mimeType = req.file.mimetype || String(req.body?.mimeType || 'audio/webm');
    } else if (typeof req.body?.audioBase64 === 'string' && req.body.audioBase64.trim()) {
      audioBase64 = req.body.audioBase64.trim();
      mimeType = String(req.body?.mimeType || 'audio/webm');
    }

    if (!audioBase64) {
      res.status(400).json({ error: '未收到錄音檔，請重新錄製後再試。' });
      return;
    }

    const mode = req.body?.mode === 'dictate' ? 'dictate' : 'ask';
    const contextHint = typeof req.body?.contextHint === 'string' ? req.body.contextHint : undefined;
    const model = typeof req.body?.model === 'string' ? req.body.model : undefined;

    const result = await transcribeAndPolishAudio({
      audioBase64,
      mimeType,
      mode,
      contextHint,
      model,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '語音辨識與潤飾失敗。',
    });
  }
});

app.post('/api/voice/polish', async (req, res) => {
  try {
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    if (!rawText.trim()) {
      res.status(400).json({ error: '請提供欲潤飾的口述文字。' });
      return;
    }
    const mode = req.body?.mode === 'dictate' ? 'dictate' : 'ask';
    const contextHint = typeof req.body?.contextHint === 'string' ? req.body.contextHint : undefined;
    const model = typeof req.body?.model === 'string' ? req.body.model : undefined;
    const useLocalOllama = Boolean(req.body?.useLocalOllama);
    const localOllamaModel =
      typeof req.body?.localOllamaModel === 'string' ? req.body.localOllamaModel : undefined;

    const result = await polishDictatedText({
      rawText,
      mode,
      contextHint,
      model,
      useLocalOllama,
      localOllamaModel,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '語音文字潤飾失敗。',
    });
  }
});

// --- Settings ---
app.get('/api/settings', (_req, res) => {
  const settings = getSettings();
  const hasEnvKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  const maskedKey = settings.apiKey
    ? `${settings.apiKey.slice(0, 6)}••••••${settings.apiKey.slice(-4)}`
    : '';
  const maskedOpenAiKey = settings.openaiApiKey
    ? `${settings.openaiApiKey.slice(0, 6)}••••••${settings.openaiApiKey.slice(-4)}`
    : '';
  res.json({
    ...settings,
    apiKey: undefined,
    openaiApiKey: undefined,
    webdavPassword: undefined,
    voxfiguraToken: undefined,
    hasStoredApiKey: Boolean(settings.apiKey),
    hasEnvApiKey: hasEnvKey,
    hasStoredOpenAiKey: Boolean(settings.openaiApiKey),
    maskedOpenAiKey,
    hasWebDavPassword: Boolean(settings.webdavPassword),
    hasVoxFiguraToken: Boolean(settings.voxfiguraToken),
    hasApiKey: Boolean(resolveApiKey() || hasOpenAiCompatKey()),
    activeProvider: getActiveAiProvider(),
    maskedApiKey: maskedKey,
    models: AVAILABLE_MODELS,
    aiProviders: AI_PROVIDER_PRESETS,
  });
});

app.put('/api/settings', (req, res) => {
  const body = req.body || {};
  const update = { ...body };
  try {
    if (update.geminiAccountEmail !== undefined) {
      update.geminiAccountEmail = validateAccountEmail(update.geminiAccountEmail);
    }
    if (update.gcpProjectId !== undefined) {
      update.gcpProjectId = validateGcpProjectId(update.gcpProjectId);
    }
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '設定欄位格式不正確。' });
    return;
  }
  // If secret fields are omitted or undefined, preserve existing secrets; empty string clears them
  if (update.apiKey === undefined) {
    delete update.apiKey;
  }
  if (update.openaiApiKey === undefined) {
    delete update.openaiApiKey;
  }
  if (update.webdavPassword === undefined) {
    delete update.webdavPassword;
  }
  if (update.voxfiguraToken === undefined) {
    delete update.voxfiguraToken;
  }
  const saved = saveSettings(update);
  const hasEnvKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  const maskedKey = saved.apiKey
    ? `${saved.apiKey.slice(0, 6)}••••••${saved.apiKey.slice(-4)}`
    : '';
  const maskedOpenAiKey = saved.openaiApiKey
    ? `${saved.openaiApiKey.slice(0, 6)}••••••${saved.openaiApiKey.slice(-4)}`
    : '';
  res.json({
    ...saved,
    apiKey: undefined,
    openaiApiKey: undefined,
    webdavPassword: undefined,
    voxfiguraToken: undefined,
    hasStoredApiKey: Boolean(saved.apiKey),
    hasEnvApiKey: hasEnvKey,
    hasStoredOpenAiKey: Boolean(saved.openaiApiKey),
    maskedOpenAiKey,
    hasWebDavPassword: Boolean(saved.webdavPassword),
    hasVoxFiguraToken: Boolean(saved.voxfiguraToken),
    hasApiKey: Boolean(resolveApiKey() || hasOpenAiCompatKey()),
    activeProvider: getActiveAiProvider(),
    maskedApiKey: maskedKey,
    models: AVAILABLE_MODELS,
    aiProviders: AI_PROVIDER_PRESETS,
  });
});

// --- Mainland China / OpenAI-Compatible AI Provider Presets & Connection Test ---
app.get('/api/providers', (_req, res) => {
  res.json({
    activeProvider: getActiveAiProvider(),
    providers: AI_PROVIDER_PRESETS,
  });
});

app.post('/api/providers/test', async (req, res) => {
  try {
    const settings = getSettings();
    const provider = req.body?.provider || settings.aiProvider || 'deepseek';
    const baseUrl = req.body?.baseUrl ?? settings.openaiBaseUrl;
    const apiKey =
      typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()
        ? req.body.apiKey.trim()
        : settings.openaiApiKey;
    const model = req.body?.model ?? settings.openaiModel;
    const result = await testOpenAiCompatConnection({ provider, baseUrl, apiKey, model });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: err instanceof Error ? err.message : '介面測試失敗。' });
  }
});

// --- Mainland China Cloud Sync: WebDAV (Nutstore 堅果雲 / Alist / Nextcloud / NAS) ---
app.post('/api/sync/webdav/test', async (req, res) => {
  try {
    const settings = getSettings();
    const result = await testWebDavConnection({
      url: String(req.body?.url || settings.webdavUrl || ''),
      username: String(req.body?.username || settings.webdavUsername || ''),
      password:
        typeof req.body?.password === 'string' && req.body.password.trim()
          ? req.body.password.trim()
          : String(settings.webdavPassword || ''),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, message: err instanceof Error ? err.message : 'WebDAV 連線測試失敗。' });
  }
});

app.post('/api/sync/webdav/push', async (req, res) => {
  try {
    const result = await pushLibraryToWebDav({
      url: req.body?.url,
      username: req.body?.username,
      password: req.body?.password,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'WebDAV 上傳同步失敗。' });
  }
});

app.post('/api/sync/webdav/pull', async (req, res) => {
  try {
    const result = await pullLibraryFromWebDav({
      url: req.body?.url,
      username: req.body?.username,
      password: req.body?.password,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'WebDAV 拉取同步失敗。' });
  }
});

// --- DW's Blogs Feed & 1-Click Translation Pipeline ---
function enrichDwPosts(cache: ReturnType<typeof getCachedDwBlogs>) {
  const docs = listDocuments();
  const docByUrl = new Map(docs.filter((d) => d.sourceUrl).map((d) => [d.sourceUrl!, d]));
  const posts = (cache?.posts || []).map((post) => {
    const existing = docByUrl.get(post.url);
    return {
      id: post.id,
      sourceId: post.sourceId,
      sourceName: post.sourceName,
      title: post.title,
      url: post.url,
      publishedAt: post.publishedAt,
      excerpt: post.excerpt,
      hasFullContent: post.markdownContent.length > 120,
      existingDocId: existing?.id,
      translatedParagraphCount: existing?.paragraphCount || 0,
      remainingSections: existing?.textQueue?.remainingCount || 0,
    };
  });
  return {
    updatedAt: cache?.updatedAt || null,
    errors: cache?.errors || [],
    posts,
  };
}

app.get('/api/dw-blogs', async (req, res) => {
  if (!hasPrivateDwBlogsFolder()) {
    res.status(404).json({ error: '此內部博客功能未在此書庫啟用。' });
    return;
  }
  const refresh = req.query.refresh === '1';
  let cache = getCachedDwBlogs();
  if (!cache || refresh) {
    cache = await syncDwBlogs({ page: 1, perPage: 25, source: 'all', append: false });
  }
  res.json(enrichDwPosts(cache));
});

app.post('/api/dw-blogs/sync', async (req, res) => {
  if (!hasPrivateDwBlogsFolder()) {
    res.status(404).json({ error: '此內部博客功能未在此書庫啟用。' });
    return;
  }
  const page = Math.max(1, Number(req.body?.page) || 1);
  const perPage = Math.max(5, Math.min(50, Number(req.body?.perPage) || 25));
  const source = (req.body?.source || 'all') as DwBlogSourceId | 'all';
  const append = Boolean(req.body?.append);

  const cache = await syncDwBlogs({ page, perPage, source, append });
  res.json(enrichDwPosts(cache));
});

app.post('/api/dw-blogs/prepare-translation', async (req, res) => {
  if (!hasPrivateDwBlogsFolder()) {
    res.status(404).json({ error: '此內部博客功能未在此書庫啟用。' });
    return;
  }
  try {
    const postId = String(req.body?.postId || '').trim();
    const cache = getCachedDwBlogs();
    const post = cache?.posts.find((p) => p.id === postId);

    if (!post) {
      res.status(404).json({ error: '找不到此博客文章，請先點擊「同步最新文章」。' });
      return;
    }

    // Check if this post already has a bilingual document
    const existingSummary = listDocuments().find((d) => d.sourceUrl === post.url);
    if (existingSummary) {
      const existingDoc = getDocument(existingSummary.id);
      if (existingDoc) {
        res.json({ document: existingDoc, alreadyExists: true });
        return;
      }
    }

    let contentMd = post.markdownContent;
    // If feed content looks like a short excerpt, fetch the full article page
    if (!contentMd || contentMd.length < 220) {
      try {
        const pageRes = await fetch(post.url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(15000),
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          const extracted = extractArticleFromHtml(html);
          if (extracted.text.length > contentMd.length) {
            contentMd = extracted.text;
          }
        }
      } catch {
        // Use cached feed content as fallback
      }
    }

    if (!contentMd || contentMd.trim().length < 20) {
      res.status(400).json({ error: '此篇文章正文過短或為純圖片貼文，無法自動擷取文本。' });
      return;
    }

    const fullMarkdown = `# ${post.title}\n\n${contentMd}`;
    const sections = splitTextIntoSections(fullMarkdown, 4200);
    const now = new Date().toISOString();
    const hmstTitle = formatDwBlogHmstTitle(post.title, post.sourceName, post.publishedAt);

    const doc: DocumentRecord = {
      id: `dw-${uuidv4().slice(0, 10)}`,
      title: hmstTitle,
      authors: 'Dorji Wangchuk',
      citation: hmstTitle,
      sourceLang: 'mixed',
      domain: 'buddhist_philology',
      folderId: ADVISOR_BLOGS_FOLDER_ID,
      sourceUrl: post.url,
      createdAt: now,
      updatedAt: now,
      originType: 'text',
      textQueue: {
        remainingSections: sections,
        totalSections: sections.length,
        translatedSections: 0,
      },
      paragraphs: [],
    };

    saveDocument(doc);
    saveNotes(doc.id, {});
    res.json({ document: doc, alreadyExists: false });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? `準備翻譯失敗：${err.message}` : '準備翻譯失敗。',
    });
  }
});

// --- Folders & Bookmark Collections ---
app.get('/api/folders', (_req, res) => {
  res.json({ folders: getFolders() });
});

app.post('/api/folders', (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ error: '請輸入收藏夾名稱。' });
    return;
  }
  const folders = getFolders();
  const folder: FolderRecord = {
    id: `folder-${uuidv4().slice(0, 8)}`,
    name,
    links: [],
    createdAt: new Date().toISOString(),
  };
  folders.push(folder);
  saveFolders(folders);
  res.json({ folder, folders });
});

app.put('/api/folders/reorder', (req, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds)
    ? req.body.orderedIds.map(String)
    : [];
  const folders = reorderFolders(orderedIds);
  res.json({ folders });
});

app.patch('/api/folders/:id', (req, res) => {
  const folders = getFolders();
  const folder = folders.find((f) => f.id === req.params.id);
  if (!folder) {
    res.status(404).json({ error: '找不到此收藏夾。' });
    return;
  }
  const name = String(req.body?.name || '').trim();
  if (name) folder.name = name;
  saveFolders(folders);
  res.json({ folder, folders });
});

app.delete('/api/folders/:id', (req, res) => {
  const folders = getFolders();
  const next = folders.filter((f) => f.id !== req.params.id);
  if (next.length === folders.length) {
    res.status(404).json({ error: '找不到此收藏夾。' });
    return;
  }
  saveFolders(next);
  // Move documents inside deleted folder back to uncategorized
  for (const summary of listDocuments()) {
    if (summary.folderId === req.params.id) {
      const full = getDocument(summary.id);
      if (full) {
        delete full.folderId;
        saveDocument(full);
      }
    }
  }
  res.json({ ok: true, folders: next });
});

app.post('/api/folders/:id/links', (req, res) => {
  const folders = getFolders();
  const folder = folders.find((f) => f.id === req.params.id);
  if (!folder) {
    res.status(404).json({ error: '找不到此收藏夾。' });
    return;
  }
  const rawUrl = String(req.body?.url || '').trim();
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    res.status(400).json({ error: '請輸入有效的 http:// 或 https:// 網址。' });
    return;
  }
  let fallbackTitle = rawUrl;
  try {
    fallbackTitle = new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    // ignore
  }
  const title = String(req.body?.title || '').trim() || fallbackTitle;
  const note = String(req.body?.note || '').trim() || undefined;
  const link: BookmarkLink = {
    id: `link-${uuidv4().slice(0, 8)}`,
    title,
    url: rawUrl,
    note,
    createdAt: new Date().toISOString(),
  };
  folder.links.push(link);
  saveFolders(folders);
  res.json({ link, folders });
});

app.delete('/api/folders/:id/links/:linkId', (req, res) => {
  const folders = getFolders();
  const folder = folders.find((f) => f.id === req.params.id);
  if (!folder) {
    res.status(404).json({ error: '找不到此收藏夾。' });
    return;
  }
  folder.links = folder.links.filter((l) => l.id !== req.params.linkId);
  saveFolders(folders);
  res.json({ ok: true, folders });
});

// --- Literature Review Studio (Chronological Exegetical History, Genealogy & Thematic Synthesis) ---
app.get('/api/reviews', (_req, res) => {
  res.json({ reviews: getLiteratureReviews() });
});

app.post('/api/reviews/generate', async (req, res) => {
  const settings = getSettings();
  const {
    docIds = [],
    topic = '',
    title = '',
    organizationMode = 'both',
    discipline = 'auto',
    includeUserNotes = true,
    useGoogleSearch = false,
    model = settings.defaultModel || 'gemini-4-neon',
    thinkingLevel = settings.defaultThinkingLevel || 'medium',
  } = req.body || {};

  const cleanDocIds = Array.isArray(docIds) ? docIds.map(String).filter(Boolean) : [];
  if (cleanDocIds.length === 0) {
    res.status(400).json({ error: '請至少勾選一篇要納入文獻綜述的文章。' });
    return;
  }

  const safeOrg: ReviewOrganizationMode =
    organizationMode === 'chronological' || organizationMode === 'thematic' ? organizationMode : 'both';
  const safeDiscipline: ReviewDiscipline =
    discipline === 'buddhist_studies' || discipline === 'linguistics' || discipline === 'general'
      ? discipline
      : 'auto';

  initSse(res);

  try {
    sendSse(res, 'status', {
      message: `正在彙整 ${cleanDocIds.length} 篇文獻並梳理年代考釋史與學術譜系…`,
    });

    const result = await streamGenerateLiteratureReview({
      docIds: cleanDocIds,
      topic: String(topic || '').trim() || undefined,
      organizationMode: safeOrg,
      discipline: safeDiscipline,
      includeUserNotes: Boolean(includeUserNotes),
      useGoogleSearch: Boolean(useGoogleSearch),
      model: String(model),
      thinkingLevel,
      onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
      onThoughtDelta: (thought) => sendSse(res, 'thought', { text: thought }),
      onCitations: (citations) => sendSse(res, 'citations', { citations }),
    });

    const now = new Date().toISOString();
    const defaultTitle = String(topic || '').trim()
      ? `文獻綜述：${String(topic).trim()}`
      : `文獻綜述（${result.selectedDocTitles.length} 篇 · ${now.slice(0, 10)}）`;

    const record: LiteratureReviewRecord = {
      id: `rev-${uuidv4().slice(0, 8)}`,
      title: String(title || '').trim() || defaultTitle,
      topic: String(topic || '').trim() || undefined,
      selectedDocIds: cleanDocIds,
      selectedDocTitles: result.selectedDocTitles,
      organizationMode: safeOrg,
      discipline: safeDiscipline,
      includeUserNotes: Boolean(includeUserNotes),
      usedGoogleSearch: Boolean(useGoogleSearch),
      model: String(model),
      content: result.fullText,
      thoughtSummary: result.thoughtSummary || undefined,
      citations: result.citations.length > 0 ? result.citations : undefined,
      createdAt: now,
      updatedAt: now,
    };

    const existing = getLiteratureReviews();
    const updated = saveLiteratureReviews([record, ...existing]);
    sendSse(res, 'done', { review: record, reviews: updated });
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : '文獻綜述生成失敗。',
    });
  } finally {
    res.end();
  }
});

app.patch('/api/reviews/:id', (req, res) => {
  const all = getLiteratureReviews();
  const target = all.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: '找不到此文獻綜述。' });
    return;
  }
  if (typeof req.body?.title === 'string' && req.body.title.trim()) {
    target.title = req.body.title.trim();
  }
  if (typeof req.body?.content === 'string') {
    target.content = req.body.content;
  }
  target.updatedAt = new Date().toISOString();
  const updated = saveLiteratureReviews(all);
  res.json({ review: target, reviews: updated });
});

app.delete('/api/reviews/:id', (req, res) => {
  const next = getLiteratureReviews().filter((r) => r.id !== req.params.id);
  const updated = saveLiteratureReviews(next);
  res.json({ ok: true, reviews: updated });
});

app.get('/api/reviews/:id/export', (req, res) => {
  const target = getLiteratureReviews().find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: '找不到此文獻綜述。' });
    return;
  }
  const md = exportLiteratureReviewMarkdown(target);
  const safeTitle = target.title.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 80) || 'Vyutpatti_文獻綜述';
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename*=UTF-8''${encodeURIComponent(`${safeTitle}.md`)}`,
  );
  res.send(md);
});

// --- Leipzig Gloss & VākBod OCR-Only Bridge (Zero DharmaMitra Query APIs, Low-Token Gemini) ---
app.get('/api/gloss/capabilities', (_req, res) => {
  res.json(getGlossCapabilities());
});

app.get('/api/vyutpatti-ocr/status', (_req, res) => {
  res.json(getVyutpattiOcrStatus());
});

app.post('/api/gloss/ocr', upload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: '請上傳 PDF 或圖片檔案。' });
    return;
  }
  const rawLang = String(req.body?.lang || 'auto').toLowerCase();
  const lang: GlossLang =
    rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
  const rawCursive = String(req.body?.cursiveMode || 'auto').toLowerCase();
  const cursiveMode: FlagrainCursiveMode =
    rawCursive === 'cursive' || rawCursive === 'off' ? rawCursive : 'auto';
  const rawEngine = String(req.body?.tangutEngine || 'vyutpatti').toLowerCase();
  const tangutEngine: TangutOcrEngineMode =
    rawEngine === 'dual' || rawEngine === 'mixocr' ? rawEngine : 'vyutpatti';
  try {
    const result = await runVakbodOcrOnly({
      buffer: req.file.buffer,
      filename: req.file.originalname || 'upload.png',
      lang,
      cursiveMode,
      tangutEngine,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'VākBod OCR 執行失敗。',
    });
  }
});

app.post('/api/gloss/ocr-collate', upload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: '請上傳西夏文 PDF 或圖片檔案。' });
    return;
  }
  const rawMode = String(req.body?.mode || 'dual').toLowerCase();
  const mode: TangutOcrEngineMode =
    rawMode === 'vyutpatti' || rawMode === 'mixocr' ? rawMode : 'dual';
  const rawDir = String(req.body?.direction || 'auto').toLowerCase();
  const direction: 'auto' | 'h' | 'v' =
    rawDir === 'h' || rawDir === 'v' ? rawDir : 'auto';
  const rawScript = String(req.body?.script || 'tangut').toLowerCase();
  const script: 'tangut' | 'auto' = rawScript === 'auto' ? 'auto' : 'tangut';
  try {
    const result = await runTangutDualCollateOcr({
      buffer: req.file.buffer,
      filename: req.file.originalname || 'upload.png',
      mode,
      direction,
      script,
      includeCrops: true,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '雙引擎西夏文機器校勘失敗。',
    });
  }
});

app.post('/api/gloss/ocr-collate/save-feedback', (req, res) => {
  const sourceName = String(req.body?.sourceName || 'upload');
  const rawLines = Array.isArray(req.body?.lines) ? (req.body.lines as CollationFeedbackLine[]) : [];
  if (rawLines.length === 0) {
    res.status(400).json({ error: '沒有可儲存的校對行資料。' });
    return;
  }
  try {
    const saved = saveCollationFeedback({ sourceName, lines: rawLines });
    res.json({ ok: true, ...saved });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '儲存本機私密校對集失敗。',
    });
  }
});

app.post('/api/gloss/translit', async (req, res) => {
  const text = String(req.body?.text || '');
  const rawLang = String(req.body?.lang || 'auto').toLowerCase();
  const lang: GlossLang =
    rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
  try {
    const result = await preprocessWithVakbod(text, lang);
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '本機轉寫處理失敗。',
    });
  }
});

app.post('/api/gloss/generate', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ error: '請先輸入或 OCR 擷取梵語、藏語或西夏語文本。' });
    return;
  }
  const rawLang = String(req.body?.lang || 'auto').toLowerCase();
  const lang: GlossLang =
    rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
  const settings = getSettings();
  const model =
    (typeof req.body?.model === 'string' && req.body.model.trim()) ||
    settings.translationModel ||
    'gemini-4-neon';
  const includeSyntaxNote = Boolean(req.body?.includeSyntaxNote);
  const exampleStartNum =
    typeof req.body?.exampleStartNum === 'number' && Number.isFinite(req.body.exampleStartNum)
      ? Math.max(1, Math.round(req.body.exampleStartNum))
      : undefined;

  try {
    const result = await generateLeipzigGloss({
      text,
      lang,
      model,
      includeSyntaxNote,
      exampleStartNum,
      label: `工作台萊比錫標註 (${lang})`,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Gemini 萊比錫標註失敗。',
    });
  }
});

app.post('/api/gloss/generate-stream', async (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ error: '請先輸入或 OCR 擷取梵語、藏語或西夏語文本。' });
    return;
  }
  const rawLang = String(req.body?.lang || 'auto').toLowerCase();
  const lang: GlossLang =
    rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
  const settings = getSettings();
  const model =
    (typeof req.body?.model === 'string' && req.body.model.trim()) ||
    settings.translationModel ||
    'gemini-4-neon';
  const includeSyntaxNote = Boolean(req.body?.includeSyntaxNote);
  const forceRefresh = Boolean(req.body?.forceRefresh);
  const preferAccountOAuth = Boolean(req.body?.preferAccountOAuth);
  const exampleStartNum =
    typeof req.body?.exampleStartNum === 'number' && Number.isFinite(req.body.exampleStartNum)
      ? Math.max(1, Math.round(req.body.exampleStartNum))
      : undefined;

  initSse(res);
  try {
    const result = await streamGenerateLeipzigGloss({
      text,
      lang,
      model,
      includeSyntaxNote,
      exampleStartNum,
      forceRefresh,
      preferAccountOAuth,
      label: `工作台萊比錫標註 (${lang})`,
      onStatus: (message) => sendSse(res, 'status', { message }),
      onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
    });
    sendSse(res, 'done', result);
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : 'Gemini 萊比錫標註失敗。',
    });
  } finally {
    res.end();
  }
});

app.post('/api/documents/:id/paragraphs/:pid/leipzig-gloss', async (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const para = doc.paragraphs.find((p) => p.id === req.params.pid);
  if (!para) {
    res.status(404).json({ error: '找不到此段落。' });
    return;
  }

  const selectedText = typeof req.body?.selectedText === 'string' ? req.body.selectedText.trim() : '';
  const targetText = selectedText || para.source || para.translation;
  if (!targetText.trim()) {
    res.status(400).json({ error: '此段落沒有可標註的原文內容。' });
    return;
  }

  const rawLang = String(req.body?.lang || 'auto').toLowerCase();
  const lang: GlossLang =
    rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
  const settings = getSettings();
  const model =
    (typeof req.body?.model === 'string' && req.body.model.trim()) ||
    settings.translationModel ||
    'gemini-4-neon';
  const includeSyntaxNote = Boolean(req.body?.includeSyntaxNote);

  try {
    const result = await generateLeipzigGloss({
      text: targetText,
      lang,
      model,
      includeSyntaxNote,
      label: `${doc.title.slice(0, 24)} · §${para.index + 1}`,
    });

    // Persist inline Leipzig gloss directly on the paragraph (append if user glossed a second selection)
    para.glossMarkdown =
      selectedText && para.glossMarkdown && !req.body?.replace
        ? `${para.glossMarkdown.trim()}\n\n${result.markdown}`
        : result.markdown;
    const isVerifiedCacheHit =
      result.engineUsed === 'cache' && result.cacheStatus === 'verified';
    para.glossVerified = isVerifiedCacheHit;
    para.glossVerifiedAt = isVerifiedCacheHit ? new Date().toISOString() : undefined;
    saveDocument(doc);

    res.json({
      paragraph: para,
      ...result,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '段落萊比錫標註失敗。',
    });
  }
});

// --- Documents CRUD ---
app.get('/api/documents', (_req, res) => {
  res.json({ documents: listDocuments() });
});

app.put('/api/documents/reorder', (req, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds)
    ? req.body.orderedIds.map(String)
    : [];
  const documents = reorderDocuments(orderedIds);
  res.json({ documents });
});

app.get('/api/documents/:id', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const notes = getNotes(doc.id);
  res.json({ document: doc, notes });
});

app.post('/api/documents/:id/outline', async (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const useHeuristicOnly = Boolean(req.body?.heuristicOnly);
  try {
    const settings = getSettings();
    const model =
      (typeof req.body?.model === 'string' && req.body.model.trim()) ||
      settings.translationModel ||
      'gemini-4-neon';
    const outline = useHeuristicOnly
      ? extractHeuristicOutline(doc)
      : await generateAiOutline(doc, model);
    const updated = saveDocumentOutline(doc.id, outline, { manual: false });
    res.json({ document: updated || doc, outline });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'AI 章節結構識別失敗。',
    });
  }
});

app.put('/api/documents/:id/outline', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const rawItems = Array.isArray(req.body?.outline) ? req.body.outline : null;
  if (!rawItems) {
    res.status(400).json({ error: '請提供有效的目錄陣列。' });
    return;
  }

  const paraById = new Map(doc.paragraphs.map((p) => [p.id, p]));
  const sanitized: OutlineItem[] = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    let para = typeof r.paragraphId === 'string' ? paraById.get(r.paragraphId) : undefined;
    if (!para && typeof r.paragraphIndex === 'number' && Number.isFinite(r.paragraphIndex)) {
      const idx = Math.max(0, Math.min(Math.round(r.paragraphIndex), Math.max(0, doc.paragraphs.length - 1)));
      para = doc.paragraphs[idx];
    }
    if (!para) continue;

    const title = String(r.title || '').replace(/\s+/g, ' ').trim();
    if (!title) continue;

    const rawLevel = typeof r.level === 'number' && Number.isFinite(r.level) ? Math.round(r.level) : 1;
    const level = Math.min(Math.max(rawLevel, 1), 4) as 1 | 2 | 3 | 4;
    const sourceTitle = typeof r.sourceTitle === 'string' ? r.sourceTitle.trim() || undefined : undefined;
    const summary = typeof r.summary === 'string' ? r.summary.trim() || undefined : undefined;
    const id =
      typeof r.id === 'string' && r.id.trim()
        ? r.id.trim()
        : `manual-ol-${uuidv4().slice(0, 8)}`;
    const source: OutlineItem['source'] =
      r.source === 'ai' || r.source === 'heuristic' || r.source === 'manual' ? r.source : 'manual';

    sanitized.push({
      id,
      paragraphId: para.id,
      paragraphIndex: para.index,
      title,
      sourceTitle,
      level,
      summary,
      source,
    });
  }

  sanitized.sort((a, b) => a.paragraphIndex - b.paragraphIndex);
  const updated = saveDocumentOutline(doc.id, sanitized, { manual: true });
  res.json({ document: updated || doc, outline: sanitized });
});

app.put('/api/documents/:id/progress', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const paragraphId = String(req.body?.paragraphId || '').trim();
  const paragraphIndex =
    typeof req.body?.paragraphIndex === 'number' && Number.isFinite(req.body.paragraphIndex)
      ? Math.max(0, Math.min(Math.round(req.body.paragraphIndex), Math.max(0, doc.paragraphs.length - 1)))
      : 0;
  const scrollRatio =
    typeof req.body?.scrollRatio === 'number' && Number.isFinite(req.body.scrollRatio)
      ? Math.max(0, Math.min(1, req.body.scrollRatio))
      : undefined;

  if (!paragraphId) {
    res.status(400).json({ error: '缺少 paragraphId。' });
    return;
  }

  const saved = saveReadingProgress(doc.id, {
    paragraphId,
    paragraphIndex,
    scrollRatio,
    updatedAt: new Date().toISOString(),
  });
  scheduleQuietCloudPush();
  res.json({ ok: true, readingProgress: saved });
});

app.delete('/api/documents/:id', (req, res) => {
  const ok = deleteDocument(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  res.json({ ok: true });
});

// Update document metadata or single paragraph (edit translation/source/bookmark)
app.patch('/api/documents/:id', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const { title, authors, domain, sourceLang, folderId, tags } = req.body || {};
  if (typeof title === 'string' && title.trim()) {
    doc.title = title.trim();
    doc.citation = doc.title;
  }
  if (typeof authors === 'string') doc.authors = authors.trim();
  if (domain) doc.domain = domain;
  if (sourceLang) doc.sourceLang = sourceLang;
  if (Array.isArray(tags)) {
    const cleanTags = Array.from(
      new Set(tags.map((t: unknown) => String(t).replace(/^#+/, '').trim()).filter(Boolean)),
    );
    doc.tags = cleanTags;
    ensureTagsRegistered(cleanTags);
  }
  if (folderId === null || folderId === '') {
    delete doc.folderId;
  } else if (typeof folderId === 'string') {
    doc.folderId = folderId;
  }
  saveDocument(doc);
  res.json({ document: doc, tags: getTags() });
});

// --- Custom User Tags Library (Create, Star/Favorite, Rename, Recolor, Delete) ---
app.get('/api/tags', (_req, res) => {
  res.json({ tags: getTags() });
});

app.post('/api/tags', (req, res) => {
  const name = String(req.body?.name || '').replace(/^#+/, '').trim();
  if (!name) {
    res.status(400).json({ error: '請輸入標籤名稱。' });
    return;
  }
  const tags = getTags();
  const duplicate = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (duplicate) {
    res.json({ tag: duplicate, tags });
    return;
  }
  const tag: TagRecord = {
    id: `tag-${uuidv4().slice(0, 8)}`,
    name,
    starred: Boolean(req.body?.starred),
    color: typeof req.body?.color === 'string' && req.body.color.trim() ? req.body.color.trim() : 'gold',
    createdAt: new Date().toISOString(),
  };
  tags.push(tag);
  saveTags(tags);
  res.json({ tag, tags: getTags() });
});

app.patch('/api/tags/:id', (req, res) => {
  const tags = getTags();
  const target = tags.find((t) => t.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: '找不到此標籤。' });
    return;
  }
  const oldName = target.name;
  if (typeof req.body?.name === 'string') {
    const nextName = req.body.name.replace(/^#+/, '').trim();
    if (nextName && nextName !== oldName) {
      target.name = nextName;
      // Propagate renamed tag across all documents that carry it
      for (const summary of listDocuments()) {
        if (summary.tags?.includes(oldName)) {
          const full = getDocument(summary.id);
          if (full && Array.isArray(full.tags)) {
            full.tags = Array.from(
              new Set(full.tags.map((t) => (t === oldName ? nextName : t))),
            );
            saveDocument(full);
          }
        }
      }
    }
  }
  if (typeof req.body?.starred === 'boolean') {
    target.starred = req.body.starred;
  }
  if (typeof req.body?.color === 'string' && req.body.color.trim()) {
    target.color = req.body.color.trim();
  }
  saveTags(tags);
  res.json({ tag: target, tags: getTags() });
});

app.delete('/api/tags/:id', (req, res) => {
  const tags = getTags();
  const target = tags.find((t) => t.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: '找不到此標籤。' });
    return;
  }
  const next = tags.filter((t) => t.id !== req.params.id);
  saveTags(next);
  // Remove deleted tag from documents
  for (const summary of listDocuments()) {
    if (summary.tags?.includes(target.name)) {
      const full = getDocument(summary.id);
      if (full && Array.isArray(full.tags)) {
        full.tags = full.tags.filter((t) => t !== target.name);
        saveDocument(full);
      }
    }
  }
  res.json({ ok: true, tags: getTags() });
});

app.patch('/api/documents/:id/paragraphs/:pid', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const para = doc.paragraphs.find((p) => p.id === req.params.pid);
  if (!para) {
    res.status(404).json({ error: '找不到此段落。' });
    return;
  }
  const oldSource = para.source;
  const oldGlossMarkdown = para.glossMarkdown;
  const {
    source,
    translation,
    pageRange,
    kind,
    bookmarked,
    userNote,
    tags,
    glossMarkdown,
    syncCorpus,
    verifyGloss,
  } = req.body || {};

  if (typeof source === 'string') para.source = source;
  if (typeof translation === 'string') para.translation = translation;
  if (typeof pageRange === 'string') {
    const cleaned = pageRange.trim();
    para.pageRange = cleaned || undefined;
  } else if (pageRange === null) {
    delete para.pageRange;
  }
  if (
    typeof kind === 'string' &&
    ['heading', 'paragraph', 'blockquote', 'gloss', 'footnote', 'list'].includes(kind)
  ) {
    para.kind = kind as typeof para.kind;
  }
  if (typeof bookmarked === 'boolean') para.bookmarked = bookmarked;
  if (typeof glossMarkdown === 'string') {
    para.glossMarkdown = glossMarkdown.trim() || undefined;
    if (!para.glossMarkdown) {
      delete para.glossVerified;
      delete para.glossVerifiedAt;
    }
  } else if (glossMarkdown === null) {
    delete para.glossMarkdown;
    delete para.glossVerified;
    delete para.glossVerifiedAt;
  }
  if (typeof userNote === 'string') {
    para.userNote = userNote;
    para.userNoteUpdatedAt = new Date().toISOString();
  }
  if (Array.isArray(tags)) {
    para.tags = tags.map((t: unknown) => String(t).trim()).filter(Boolean);
  }
  saveDocument(doc);
  scheduleQuietCloudPush();

  // Full-site live sync: editing transcription or Leipzig gloss in Reader automatically
  // updates the Corpus, Morpheme Concordance, Lexicon Lookup, Grammar/Terminology KB & local gloss memory.
  let corpusSync: {
    syncedCount: number;
    updatedKeys: string[];
    removedStaleKeys: string[];
    totalEntries: number;
    syncedTermsCount: number;
    syncedTerms: string[];
  } | undefined;
  const shouldSyncCorpus =
    syncCorpus !== false &&
    (typeof glossMarkdown === 'string' || typeof source === 'string' || verifyGloss === true);
  if (shouldSyncCorpus) {
    try {
      corpusSync = syncParagraphGlossToCorpus({
        oldMarkdown: verifyGloss === true ? undefined : oldGlossMarkdown,
        newMarkdown: para.glossMarkdown,
        oldSource,
        newSource: para.source,
        sourceDoc: doc.title,
        status: 'verified',
        engine: verifyGloss === true ? 'reader-verified' : 'reader-manual-edit',
        includeUnchangedCompounds: verifyGloss === true,
      });
      if (corpusSync.syncedCount > 0 && para.glossMarkdown) {
        para.glossVerified = true;
        para.glossVerifiedAt = new Date().toISOString();
        saveDocument(doc);
      }
      if (
        corpusSync.syncedCount > 0 ||
        corpusSync.removedStaleKeys.length > 0 ||
        corpusSync.syncedTermsCount > 0
      ) {
        notifyDataChanged('all');
        scheduleQuietCloudPush();
      }
    } catch (err) {
      console.warn('[Reader->Corpus Sync] non-fatal sync warning:', err);
    }
  }

  res.json({ paragraph: para, corpusSync });
});

app.delete('/api/documents/:id/paragraphs/:pid', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const idx = doc.paragraphs.findIndex((p) => p.id === req.params.pid);
  if (idx === -1) {
    res.status(404).json({ error: '找不到此段落。' });
    return;
  }
  const [removed] = doc.paragraphs.splice(idx, 1);
  // Re-index remaining paragraphs cleanly (0..N-1)
  const indexById = new Map<string, number>();
  doc.paragraphs.forEach((p, i) => {
    p.index = i;
    indexById.set(p.id, i);
  });

  // Keep outline references synchronized after deletion
  if (Array.isArray(doc.outline) && doc.outline.length > 0) {
    doc.outline = doc.outline
      .filter((item) => item.paragraphId !== removed.id)
      .map((item) => {
        const nextIdx = indexById.get(item.paragraphId);
        return typeof nextIdx === 'number' ? { ...item, paragraphIndex: nextIdx } : item;
      });
  }

  if (doc.readingProgress) {
    if (doc.readingProgress.paragraphId === removed.id) {
      const fallback = doc.paragraphs[Math.min(idx, doc.paragraphs.length - 1)];
      if (fallback) {
        doc.readingProgress = {
          ...doc.readingProgress,
          paragraphId: fallback.id,
          paragraphIndex: fallback.index,
          updatedAt: new Date().toISOString(),
        };
      } else {
        delete doc.readingProgress;
      }
    } else {
      const nextIdx = indexById.get(doc.readingProgress.paragraphId);
      if (typeof nextIdx === 'number') {
        doc.readingProgress = {
          ...doc.readingProgress,
          paragraphIndex: nextIdx,
        };
      }
    }
  }

  saveDocument(doc);

  // Clean up any orphaned Gemini notes tied to the deleted paragraph
  try {
    const notesMap = getNotes(doc.id);
    if (notesMap[removed.id]) {
      delete notesMap[removed.id];
      saveNotes(doc.id, notesMap);
    }
  } catch (err) {
    console.warn('[Paragraph Delete] non-fatal notes cleanup warning:', err);
  }

  notifyDataChanged('all');
  scheduleQuietCloudPush();

  res.json({
    ok: true,
    deletedId: removed.id,
    remainingCount: doc.paragraphs.length,
    paragraphs: doc.paragraphs,
    outline: doc.outline,
    readingProgress: doc.readingProgress,
  });
});

// --- Document Phonetic Transcription ↔ HMST Tibetan Wylie Glossary ---
app.post('/api/documents/:id/phonetic-glossary/extract', async (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  try {
    const useAi = Boolean(req.body?.useAi);
    const merge = req.body?.merge !== false;
    const model = String(req.body?.model || 'gemini-4-hydrogen');

    const extracted = useAi
      ? await extractPhoneticGlossaryWithAi(doc, model)
      : extractPhoneticGlossaryHeuristic(doc);

    let nextEntries = extracted;
    if (merge && Array.isArray(doc.phoneticGlossary) && doc.phoneticGlossary.length > 0) {
      const mergedMap = new Map<string, (typeof extracted)[number]>();
      for (const existing of doc.phoneticGlossary) {
        mergedMap.set(existing.phonetic.toLowerCase(), existing);
      }
      for (const item of extracted) {
        const key = item.phonetic.toLowerCase();
        if (!mergedMap.has(key)) {
          mergedMap.set(key, item);
        }
      }
      nextEntries = Array.from(mergedMap.values()).sort((a, b) =>
        a.phonetic.localeCompare(b.phonetic, 'en', { sensitivity: 'base' }),
      );
    }

    doc.phoneticGlossary = nextEntries;
    saveDocument(doc);
    notifyDataChanged('documents', doc.id);
    scheduleQuietCloudPush();

    res.json({
      document: doc,
      extractedCount: extracted.length,
      totalCount: nextEntries.length,
      mode: useAi ? 'ai' : 'heuristic',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '附錄音寫對照表萃取失敗。',
    });
  }
});

app.put('/api/documents/:id/phonetic-glossary', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const rawEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  const cleaned = rawEntries
    .map((item: Record<string, unknown>) => {
      const phonetic = String(item?.phonetic || '').trim();
      const wylieRaw = normalizeHmstWylieRaw(String(item?.wylie || ''));
      if (!phonetic || !wylieRaw) return null;
      const cat =
        item?.category === 'proper_noun' || item?.category === 'title' || item?.category === 'term'
          ? item.category
          : inferHmstCategory(wylieRaw, phonetic);
      const formatted = formatWylieHmst(wylieRaw, cat);
      return {
        id: String(item?.id || uuidv4().slice(0, 10)),
        phonetic,
        wylie: formatted.plain,
        category: cat,
        note: typeof item?.note === 'string' && item.note.trim() ? item.note.trim() : undefined,
        sourcePage:
          typeof item?.sourcePage === 'string' && item.sourcePage.trim()
            ? item.sourcePage.trim()
            : undefined,
      };
    })
    .filter(Boolean);

  doc.phoneticGlossary = cleaned;
  saveDocument(doc);
  notifyDataChanged('documents', doc.id);
  scheduleQuietCloudPush();
  res.json({ document: doc, totalCount: cleaned.length });
});

app.post('/api/documents/:id/phonetic-glossary/apply', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const result = applyPhoneticGlossaryToDocument(doc);
  if (result.annotatedParagraphs > 0) {
    saveDocument(doc);
    notifyDataChanged('documents', doc.id);
    scheduleQuietCloudPush();
  }
  res.json({
    document: doc,
    annotatedParagraphs: result.annotatedParagraphs,
    annotatedMatches: result.annotatedMatches,
  });
});

// --- Import 1: Existing Bilingual Markdown ---
app.post('/api/import/markdown', async (req, res) => {
  const {
    markdown,
    title,
    authors,
    sourceLang = 'mixed',
    domain = 'buddhist_philology',
    folderId,
    autoHmst = true,
  } = req.body || {};

  if (!markdown || typeof markdown !== 'string' || !markdown.trim()) {
    res.status(400).json({ error: '請提供 Markdown 內容。' });
    return;
  }

  const parsed = parseBilingualMarkdown(markdown);
  if (parsed.paragraphs.length === 0) {
    res.status(400).json({ error: '未能解析出有效段落。' });
    return;
  }

  let finalTitle = (title && title.trim()) || parsed.title || '未命名雙語文獻';
  let finalAuthors = (authors && authors.trim()) || parsed.authors;
  let citation: string | undefined;

  if (autoHmst && (!title || !title.trim()) && resolveApiKey()) {
    try {
      const hmst = await generateHmstCitation({
        rawText: markdown.slice(0, 3800),
        fallbackTitle: finalTitle,
        authors: finalAuthors,
      });
      finalTitle = hmst.hmstTitle;
      citation = hmst.hmstTitle;
      if (hmst.authors) finalAuthors = hmst.authors;
    } catch {
      // keep fallback title cleanly
    }
  }

  const now = new Date().toISOString();
  const doc: DocumentRecord = {
    id: `doc-${uuidv4().slice(0, 10)}`,
    title: finalTitle,
    authors: finalAuthors,
    citation,
    sourceLang,
    domain: domain as DomainFocus,
    folderId: typeof folderId === 'string' && folderId.trim() ? folderId.trim() : undefined,
    createdAt: now,
    updatedAt: now,
    originType: 'markdown',
    paragraphs: parsed.paragraphs,
  };

  saveDocument(doc);
  saveNotes(doc.id, {});
  res.json({ document: doc });
});

// Preview bilingual Markdown parsing without saving
app.post('/api/import/markdown/preview', (req, res) => {
  const { markdown } = req.body || {};
  if (!markdown || typeof markdown !== 'string') {
    res.status(400).json({ error: '請提供 Markdown 內容。' });
    return;
  }
  const parsed = parseBilingualMarkdown(markdown);
  res.json({
    title: parsed.title,
    authors: parsed.authors,
    totalParagraphs: parsed.paragraphs.length,
    preview: parsed.paragraphs.slice(0, 6),
  });
});

// --- Import 2: Upload PDF (register + inspect pages) ---
app.post('/api/import/pdf/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: '請上傳 PDF 檔案。' });
      return;
    }

    const info = await inspectPdfBuffer(req.file.buffer);
    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const cleanFilename = originalName.replace(/\.pdf$/i, '');
    const explicitTitle = req.body?.title ? String(req.body.title).trim() : '';
    let title = explicitTitle || info.title || cleanFilename;
    let authors = (req.body?.authors && String(req.body.authors).trim()) || info.author || '';
    let citation: string | undefined;
    const autoHmst = req.body?.autoHmst !== 'false';
    const domain = (req.body?.domain || 'buddhist_philology') as DomainFocus;
    const sourceLang = String(req.body?.sourceLang || 'mixed');
    const folderId = req.body?.folderId ? String(req.body.folderId).trim() : undefined;
    const pagesPerBatch = Math.max(1, Math.min(20, Number(req.body?.pagesPerBatch) || 5));

    if (autoHmst && !explicitTitle && resolveApiKey()) {
      try {
        const page1 = await slicePdfToBase64(req.file.buffer, 1, 1);
        const hmst = await generateHmstCitation({
          pdfFirstPageBase64: page1.base64,
          fallbackTitle: title,
          authors,
        });
        title = hmst.hmstTitle;
        citation = hmst.hmstTitle;
        if (hmst.authors) authors = hmst.authors;
      } catch {
        // fallback gracefully
      }
    }

    const now = new Date().toISOString();
    const docId = `pdf-${uuidv4().slice(0, 10)}`;

    savePdfBuffer(docId, req.file.buffer);

    const doc: DocumentRecord = {
      id: docId,
      title,
      authors: authors || undefined,
      citation,
      sourceLang,
      domain,
      folderId: folderId || undefined,
      createdAt: now,
      updatedAt: now,
      originType: 'pdf',
      pdfInfo: {
        filename: originalName,
        totalPages: info.totalPages,
        translatedUntilPage: 0,
        pagesPerBatch,
      },
      paragraphs: [],
    };

    saveDocument(doc);
    saveNotes(doc.id, {});

    res.json({ document: doc });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? `PDF 解析失敗：${err.message}` : 'PDF 解析失敗。',
    });
  }
});

// Translate next (or specified) page batch of a PDF document via SSE
app.post('/api/documents/:id/translate-pdf-batch', async (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc || !doc.pdfInfo) {
    res.status(404).json({ error: '找不到對應的 PDF 文獻。' });
    return;
  }

  const pdfPath = getPdfPath(doc.id);
  if (!pdfPath) {
    res.status(404).json({ error: '原始 PDF 檔案不存在。' });
    return;
  }

  const settings = getSettings();
  const model = String(req.body?.model || settings.translationModel || 'gemini-4-hydrogen');
  const pagesPerBatch = Number(req.body?.pagesPerBatch) || doc.pdfInfo.pagesPerBatch || 5;
  const startPage =
    Number(req.body?.startPage) || Math.min(doc.pdfInfo.translatedUntilPage + 1, doc.pdfInfo.totalPages);
  const endPage = Number(req.body?.endPage) || Math.min(startPage + pagesPerBatch - 1, doc.pdfInfo.totalPages);

  initSse(res);

  try {
    const buffer = fs.readFileSync(pdfPath);
    const sliced = await slicePdfToBase64(buffer, startPage, endPage);
    const pageRangeLabel =
      sliced.actualStart === sliced.actualEnd
        ? `第 ${sliced.actualStart} 頁`
        : `第 ${sliced.actualStart}–${sliced.actualEnd} 頁`;

    sendSse(res, 'status', {
      message: `正在透過 ${model} 解析並翻譯 ${pageRangeLabel}（共 ${sliced.totalPages} 頁）…`,
      startPage: sliced.actualStart,
      endPage: sliced.actualEnd,
    });

    const lastPara = doc.paragraphs[doc.paragraphs.length - 1];
    const previousContextHint = lastPara
      ? `原文：${lastPara.source}\n譯文：${lastPara.translation}`
      : undefined;

    const { fullText } = await streamTranslatePdfBatch({
      pdfBase64: sliced.base64,
      pageRangeLabel,
      startPage: sliced.actualStart,
      endPage: sliced.actualEnd,
      domain: doc.domain,
      model,
      previousContextHint,
      phoneticGlossary: doc.phoneticGlossary,
      callbacks: {
        onTextDelta: (delta) => {
          sendSse(res, 'delta', { text: delta });
        },
      },
    });

    const newParagraphs = parseGeminiPairOutput(fullText, doc.paragraphs.length, pageRangeLabel);
    doc.paragraphs.push(...newParagraphs);
    doc.pdfInfo.translatedUntilPage = Math.max(doc.pdfInfo.translatedUntilPage, sliced.actualEnd);
    doc.pdfInfo.pagesPerBatch = pagesPerBatch;
    saveDocument(doc);

    sendSse(res, 'done', {
      document: doc,
      addedCount: newParagraphs.length,
      pageRangeLabel,
    });
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : 'PDF 雙語翻譯過程發生錯誤。',
    });
  } finally {
    res.end();
  }
});

// --- Import 3: Raw Foreign Text / Markdown -> Chunked Bilingual Translation ---
app.post('/api/import/text', async (req, res) => {
  const {
    text,
    title = '',
    authors = '',
    sourceLang = 'en',
    domain = 'buddhist_philology',
    folderId,
    maxCharsPerSection = 4200,
    autoHmst = true,
  } = req.body || {};

  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: '請貼上外語原文內容。' });
    return;
  }

  const sections = splitTextIntoSections(text, Number(maxCharsPerSection) || 4200);
  if (sections.length === 0) {
    res.status(400).json({ error: '無法切分有效段落。' });
    return;
  }

  let finalTitle = String(title || '').trim() || '未命名論文草稿';
  let finalAuthors = String(authors || '').trim() || undefined;
  let citation: string | undefined;

  if (autoHmst && !String(title || '').trim() && resolveApiKey()) {
    try {
      const hmst = await generateHmstCitation({
        rawText: text.slice(0, 3800),
        fallbackTitle: finalTitle,
        authors: finalAuthors,
      });
      finalTitle = hmst.hmstTitle;
      citation = hmst.hmstTitle;
      if (hmst.authors) finalAuthors = hmst.authors;
    } catch {
      // keep fallback
    }
  }

  const now = new Date().toISOString();
  const doc: DocumentRecord = {
    id: `txt-${uuidv4().slice(0, 10)}`,
    title: finalTitle,
    authors: finalAuthors,
    citation,
    sourceLang,
    domain: domain as DomainFocus,
    folderId: typeof folderId === 'string' && folderId.trim() ? folderId.trim() : undefined,
    createdAt: now,
    updatedAt: now,
    originType: 'text',
    textQueue: {
      remainingSections: sections,
      totalSections: sections.length,
      translatedSections: 0,
    },
    paragraphs: [],
  };

  saveDocument(doc);
  saveNotes(doc.id, {});
  res.json({ document: doc });
});

// --- Import 4: Fetch Blog / Web Article URL -> Chunked Bilingual Translation ---
function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

function extractArticleFromHtml(html: string): { title?: string; text: string } {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : undefined;

  // Prefer <article>, WordPress entry-content, Blogspot post-body, or <main>
  const containerMatch =
    html.match(/<div[^>]+class=["'][^"']*(?:entry-content|post-body)[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<footer|<div[^>]+class=["'][^"']*(?:post-footer|sharedaddy|entry-footer))/i) ||
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
    html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

  const body = containerMatch ? containerMatch[1] : html;
  return { title, text: htmlToAcademicMarkdown(body) };
}

app.post('/api/import/url', async (req, res) => {
  try {
    const rawUrl = String(req.body?.url || '').trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      res.status(400).json({ error: '請輸入有效的 http:// 或 https:// 文章網址。' });
      return;
    }

    const response = await fetch(rawUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
    });

    if (!response.ok) {
      res.status(400).json({ error: `無法抓取該網頁（HTTP ${response.status}）。` });
      return;
    }

    const html = await response.text();
    const extracted = extractArticleFromHtml(html);
    if (!extracted.text || extracted.text.length < 40) {
      res.status(400).json({ error: '未能從該網址解析出正文，建議複製文章內容改用「外語文本翻譯」貼上。' });
      return;
    }

    const domain = (req.body?.domain || 'buddhist_philology') as DomainFocus;
    const customTitle = String(req.body?.title || '').trim();
    const autoHmst = req.body?.autoHmst !== false;
    const folderId =
      typeof req.body?.folderId === 'string' && req.body.folderId.trim()
        ? req.body.folderId.trim()
        : rawUrl.includes('sudharmablog.wordpress.com') || rawUrl.includes('philologia-tibetica.blogspot.com')
          ? ADVISOR_BLOGS_FOLDER_ID
          : undefined;

    const sections = splitTextIntoSections(extracted.text, 4200);
    const now = new Date().toISOString();
    const host = new URL(rawUrl).hostname.replace(/^www\./, '');

    let finalTitle = customTitle || extracted.title || host;
    let finalAuthors: string | undefined = host;
    let citation: string | undefined;

    if (autoHmst && !customTitle && resolveApiKey()) {
      try {
        const hmst = await generateHmstCitation({
          rawText: extracted.text.slice(0, 3500),
          fallbackTitle: finalTitle,
          sourceUrl: rawUrl,
        });
        finalTitle = hmst.hmstTitle;
        citation = hmst.hmstTitle;
        if (hmst.authors) finalAuthors = hmst.authors;
      } catch {
        // keep fallback
      }
    }

    const doc: DocumentRecord = {
      id: `web-${uuidv4().slice(0, 10)}`,
      title: finalTitle,
      authors: finalAuthors,
      citation,
      sourceLang: 'mixed',
      domain,
      folderId,
      sourceUrl: rawUrl,
      createdAt: now,
      updatedAt: now,
      originType: 'text',
      textQueue: {
        remainingSections: sections,
        totalSections: sections.length,
        translatedSections: 0,
      },
      paragraphs: [],
    };

    saveDocument(doc);
    saveNotes(doc.id, {});
    res.json({ document: doc });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? `網址抓取失敗：${err.message}` : '網址抓取失敗。',
    });
  }
});

app.post('/api/documents/:id/translate-text-batch', async (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc || !doc.textQueue || doc.textQueue.remainingSections.length === 0) {
    res.status(400).json({ error: '此文獻已全部翻譯完成或無待翻譯章節。' });
    return;
  }

  const settings = getSettings();
  const model = String(req.body?.model || settings.translationModel || 'gemini-4-hydrogen');
  const nextSection = doc.textQueue.remainingSections[0];
  const sectionIdx = doc.textQueue.translatedSections;
  const totalSections = doc.textQueue.totalSections;

  initSse(res);

  try {
    sendSse(res, 'status', {
      message: `正在翻譯第 ${sectionIdx + 1} / ${totalSections} 節…`,
    });

    const lastPara = doc.paragraphs[doc.paragraphs.length - 1];
    const previousContextHint = lastPara
      ? `原文：${lastPara.source}\n譯文：${lastPara.translation}`
      : undefined;

    const { fullText } = await streamTranslateTextSection({
      sectionText: nextSection,
      sectionIndex: sectionIdx,
      totalSections,
      domain: doc.domain,
      model,
      previousContextHint,
      phoneticGlossary: doc.phoneticGlossary,
      callbacks: {
        onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
      },
    });

    const newParagraphs = parseGeminiPairOutput(
      fullText,
      doc.paragraphs.length,
      `第 ${sectionIdx + 1} 節`,
    );
    doc.paragraphs.push(...newParagraphs);
    doc.textQueue.remainingSections = doc.textQueue.remainingSections.slice(1);
    doc.textQueue.translatedSections += 1;
    saveDocument(doc);

    sendSse(res, 'done', {
      document: doc,
      addedCount: newParagraphs.length,
      remainingSections: doc.textQueue.remainingSections.length,
    });
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : '章節翻譯發生錯誤。',
    });
  } finally {
    res.end();
  }
});

// --- Import 5: Word Document (.docx / .doc) ---
app.post('/api/import/word', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: '請選擇或拖拽 Word 檔案（.docx / .doc）。' });
      return;
    }

    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const cleanFilename = originalName.replace(/\.(docx|doc)$/i, '');
    const { markdown, isLikelyBilingual } = await extractWordToAcademicMarkdown(
      req.file.buffer,
      originalName,
    );

    const mode = String(req.body?.mode || 'auto'); // 'auto' | 'bilingual' | 'translate'
    const treatAsBilingual = mode === 'bilingual' || (mode === 'auto' && isLikelyBilingual);

    const explicitTitle = req.body?.title ? String(req.body.title).trim() : '';
    const autoHmst = req.body?.autoHmst !== 'false';
    const domain = (req.body?.domain || 'buddhist_philology') as DomainFocus;
    const folderId = req.body?.folderId ? String(req.body.folderId).trim() : undefined;

    let finalTitle = explicitTitle || cleanFilename;
    let finalAuthors: string | undefined =
      req.body?.authors ? String(req.body.authors).trim() || undefined : undefined;
    let citation: string | undefined;

    if (autoHmst && !explicitTitle && resolveApiKey()) {
      try {
        const hmst = await generateHmstCitation({
          rawText: markdown.slice(0, 3800),
          fallbackTitle: finalTitle,
          authors: finalAuthors,
        });
        finalTitle = hmst.hmstTitle;
        citation = hmst.hmstTitle;
        if (hmst.authors) finalAuthors = hmst.authors;
      } catch {
        // keep fallback title cleanly
      }
    }

    const now = new Date().toISOString();
    const docId = `word-${uuidv4().slice(0, 10)}`;

    if (treatAsBilingual) {
      const parsed = parseBilingualMarkdown(markdown);
      if (parsed.paragraphs.length === 0) {
        res.status(400).json({ error: '未能從 Word 檔案解析出有效段落。' });
        return;
      }
      const doc: DocumentRecord = {
        id: docId,
        title: finalTitle,
        authors: finalAuthors || parsed.authors,
        citation,
        sourceLang: 'mixed',
        domain,
        folderId: folderId || undefined,
        createdAt: now,
        updatedAt: now,
        originType: 'markdown',
        paragraphs: parsed.paragraphs,
      };
      saveDocument(doc);
      saveNotes(doc.id, {});
      res.json({ document: doc, needsTranslation: false, detectedBilingual: true });
      return;
    }

    const sections = splitTextIntoSections(markdown, 4200);
    if (sections.length === 0) {
      res.status(400).json({ error: '未能從 Word 檔案切分有效章節。' });
      return;
    }
    const doc: DocumentRecord = {
      id: docId,
      title: finalTitle,
      authors: finalAuthors,
      citation,
      sourceLang: 'mixed',
      domain,
      folderId: folderId || undefined,
      createdAt: now,
      updatedAt: now,
      originType: 'text',
      textQueue: {
        remainingSections: sections,
        totalSections: sections.length,
        translatedSections: 0,
      },
      paragraphs: [],
    };
    saveDocument(doc);
    saveNotes(doc.id, {});
    res.json({ document: doc, needsTranslation: true, detectedBilingual: false });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Word 文檔匯入失敗。',
    });
  }
});

// --- Gemini Paragraph Tutor (Streaming SSE) ---
app.post('/api/documents/:id/paragraphs/:pid/ask', async (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }

  const paraIdx = doc.paragraphs.findIndex((p) => p.id === req.params.pid);
  if (paraIdx === -1) {
    res.status(404).json({ error: '找不到此段落。' });
    return;
  }

  const para = doc.paragraphs[paraIdx];
  const settings = getSettings();
  const {
    question,
    mode = 'quick',
    model = settings.defaultModel || 'gemini-4-neon',
    thinkingLevel = settings.defaultThinkingLevel || 'medium',
    useGoogleSearch = false,
    selectedText = '',
    resetThread = false,
  } = req.body || {};

  if (!question || typeof question !== 'string' || !question.trim()) {
    res.status(400).json({ error: '請輸入提問內容。' });
    return;
  }

  const notesMap = getNotes(doc.id);
  const existingThread = notesMap[para.id] || {
    paragraphId: para.id,
    messages: [],
  };

  // Only chain previous_interaction_id when continuing the same thread & not resetting
  const previousInteractionId = resetThread ? undefined : existingThread.lastInteractionId;

  const userMsg: NoteMessage = {
    id: `msg-${uuidv4().slice(0, 10)}`,
    role: 'user',
    content: question.trim(),
    mode: mode as TutorMode,
    selectedText: selectedText ? String(selectedText).trim() : undefined,
    createdAt: new Date().toISOString(),
  };

  initSse(res);

  try {
    const result = await streamParagraphTutor({
      mode: mode as TutorMode,
      domain: doc.domain,
      model: String(model),
      thinkingLevel,
      useGoogleSearch: Boolean(useGoogleSearch),
      paperTitle: doc.title,
      paragraphIndex: paraIdx,
      paragraphSource: para.source,
      paragraphTranslation: para.translation,
      prevParagraph: paraIdx > 0 ? doc.paragraphs[paraIdx - 1] : undefined,
      nextParagraph: paraIdx < doc.paragraphs.length - 1 ? doc.paragraphs[paraIdx + 1] : undefined,
      selectedText: userMsg.selectedText,
      userQuestion: userMsg.content,
      previousInteractionId,
      callbacks: {
        onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
        onThoughtDelta: (thought) => sendSse(res, 'thought', { text: thought }),
        onCitations: (citations) => sendSse(res, 'citations', { citations }),
      },
    });

    const assistantMsg: NoteMessage = {
      id: `msg-${uuidv4().slice(0, 10)}`,
      role: 'assistant',
      content: result.fullText,
      mode: mode as TutorMode,
      model: String(model),
      thoughtSummary: result.thoughtSummary || undefined,
      citations: result.citations.length > 0 ? result.citations : undefined,
      interactionId: result.interactionId,
      createdAt: new Date().toISOString(),
    };

    const updatedThread = {
      paragraphId: para.id,
      lastInteractionId: result.interactionId || existingThread.lastInteractionId,
      messages: [...existingThread.messages, userMsg, assistantMsg],
    };

    notesMap[para.id] = updatedThread;
    saveNotes(doc.id, notesMap);

    sendSse(res, 'done', {
      thread: updatedThread,
      assistantMessage: assistantMsg,
    });
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : 'Gemini 回答時發生錯誤。',
    });
  } finally {
    res.end();
  }
});

// Clear or delete a paragraph's Q&A thread
app.delete('/api/documents/:id/paragraphs/:pid/notes', (req, res) => {
  const notesMap = getNotes(req.params.id);
  delete notesMap[req.params.pid];
  saveNotes(req.params.id, notesMap);
  res.json({ ok: true });
});

// Delete a single Q&A message pair or message
app.delete('/api/documents/:id/paragraphs/:pid/notes/:msgId', (req, res) => {
  const notesMap = getNotes(req.params.id);
  const thread = notesMap[req.params.pid];
  if (!thread) {
    res.status(404).json({ error: '找不到筆記。' });
    return;
  }
  thread.messages = thread.messages.filter((m) => m.id !== req.params.msgId);
  if (thread.messages.length === 0) {
    delete notesMap[req.params.pid];
  } else {
    notesMap[req.params.pid] = thread;
  }
  saveNotes(req.params.id, notesMap);
  res.json({ thread: notesMap[req.params.pid] || null });
});

// --- Export Markdown (Clean Bilingual or Obsidian Annotated Notes) ---
app.get('/api/documents/:id/export', (req, res) => {
  const doc = getDocument(req.params.id);
  if (!doc) {
    res.status(404).json({ error: '找不到此文獻。' });
    return;
  }
  const type = String(req.query.type || 'bilingual');
  const notes = getNotes(doc.id);
  const content =
    type === 'obsidian'
      ? exportObsidianNotesMarkdown(doc, notes)
      : exportBilingualMarkdown(doc);

  const safeTitle = doc.title
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, '_')
    .slice(0, 60);
  const suffix = type === 'obsidian' ? '_Obsidian筆記' : '_雙語對照';
  const filename = encodeURIComponent(`${safeTitle}${suffix}.md`);

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
  res.send(content);
});

// --- Living HMST Style Guide Routes ---
app.get('/api/style-guide', (_req, res) => {
  try {
    const guide = getStyleGuide();
    res.json({ styleGuide: guide });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 HMST 規範。' });
  }
});

app.put('/api/style-guide', (req, res) => {
  try {
    const current = getStyleGuide();
    const body = req.body || {};
    const next = {
      ...current,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      versionLabel:
        typeof body.versionLabel === 'string' && body.versionLabel.trim()
          ? body.versionLabel.trim()
          : current.versionLabel,
      linkedDocId:
        typeof body.linkedDocId === 'string' ? body.linkedDocId || undefined : current.linkedDocId,
      linkedDocTitle:
        typeof body.linkedDocTitle === 'string'
          ? body.linkedDocTitle || undefined
          : current.linkedDocTitle,
      customAddendum:
        typeof body.customAddendum === 'string' ? body.customAddendum : current.customAddendum,
      promptPacks:
        body.promptPacks && typeof body.promptPacks === 'object'
          ? { ...current.promptPacks, ...body.promptPacks }
          : current.promptPacks,
      sections:
        body.sections && typeof body.sections === 'object'
          ? { ...current.sections, ...body.sections }
          : current.sections,
    };
    const saved = saveStyleGuide(next);
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ styleGuide: saved });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '儲存 HMST 規範失敗。' });
  }
});

app.post('/api/style-guide/refresh', async (req, res) => {
  try {
    const docId = typeof req.body?.docId === 'string' ? req.body.docId : undefined;
    const saved = await refreshStyleGuideFromDocumentWithApi(docId);
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ styleGuide: saved });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '重新萃取 HMST 規範失敗。' });
  }
});

app.post('/api/style-guide/import', (req, res) => {
  try {
    const extracted = req.body?.styleGuide;
    if (!extracted || typeof extracted !== 'object') {
      res.status(400).json({ error: '缺少有效的規範 JSON。' });
      return;
    }
    const saved = applyExtractedStyleGuide(
      extracted,
      req.body?.linkedDoc,
      req.body?.source || 'antigravity',
      req.body?.note,
    );
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ styleGuide: saved });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '匯入 HMST 規範失敗。' });
  }
});

// Replace source PDF on an existing document (ideal for periodic HMST updates without losing bookmarks/notes!)
app.post('/api/documents/:id/replace-pdf', upload.single('file'), async (req, res) => {
  try {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到指定文獻。' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: '請上傳新的 PDF 檔案。' });
      return;
    }
    const pdfMeta = await inspectPdfBuffer(req.file.buffer);
    savePdfBuffer(doc.id, req.file.buffer);
    const pdfPath = getPdfPath(doc.id) || undefined;

    let detectedVersion: string | undefined;
    if (pdfPath) {
      try {
        const pages = await extractPdfPagesLocallyAsync(pdfPath);
        if (pages.length > 0) {
          detectedVersion = detectHmstVersionLabel(
            pages
              .slice(0, 2)
              .map((p) => p.text)
              .join('\n'),
          );
        }
      } catch {
        // ignore if PDF has no extractable text layer
      }
    }

    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    doc.pdfInfo = {
      filename: originalName,
      totalPages: pdfMeta.totalPages,
      translatedUntilPage: 0,
      pagesPerBatch: doc.pdfInfo?.pagesPerBatch || 5,
    };
    if (detectedVersion && /HMST|Hamburg Manual of Style/i.test(doc.title)) {
      doc.title = doc.title.replace(
        /version of [A-Za-z]+\s+\d{1,2},\s+\d{4}/i,
        `version of ${detectedVersion}`,
      );
      if (doc.citation) {
        doc.citation = doc.citation.replace(
          /version of [A-Za-z]+\s+\d{1,2},\s+\d{4}/i,
          `version of ${detectedVersion}`,
        );
      }
    }
    doc.updatedAt = new Date().toISOString();
    saveDocument(doc);

    const zeroToken = String(req.body?.zeroToken || 'true') === 'true';
    let bridgeTask = null;
    if (zeroToken) {
      bridgeTask = await createZeroTokenTask({
        docId: doc.id,
        title: doc.title,
        action: 'update_hmst',
        instruction:
          String(req.body?.instruction || '').trim() ||
          `更新新版 HMST（${detectedVersion || originalName}，共 ${pdfMeta.totalPages} 頁）：保留原書籤與筆記，完整對照翻譯全部頁面並標註精確頁碼與腳註，同時重新萃取最新規範同步寫入 style_guide.json。`,
        uploadedPdfPath: pdfPath,
      });
    }

    notifyDataChanged('documents', doc.id);
    scheduleQuietCloudPush();
    res.json({
      document: doc,
      totalPages: pdfMeta.totalPages,
      detectedVersion,
      bridgeTask,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '更新 PDF 檔案失敗。' });
  }
});

// --- Built-in Philological Grammar Knowledge Base & Gloss Corpus ---
app.get('/api/corpus', (req, res) => {
  try {
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'tangut';
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const source = typeof req.query.source === 'string' ? req.query.source : 'all';
    const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
    const status: 'all' | CorpusVerificationStatus =
      rawStatus === 'verified' || rawStatus === 'imported' || rawStatus === 'draft'
        ? rawStatus
        : 'all';
    const hasApparatus = req.query.hasApparatus === '1' || req.query.hasApparatus === 'true';
    const hasParallels = req.query.hasParallels === '1' || req.query.hasParallels === 'true';
    const limit = Number(req.query.limit) || 40;
    const offset = Number(req.query.offset) || 0;
    const data = listGlossCorpus({ lang, query, source, status, hasApparatus, hasParallels, limit, offset });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取語料庫。' });
  }
});

app.get('/api/parallel-editions', (_req, res) => {
  try {
    res.json({ editions: listParallelEditions() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取多語勘同語料列表。' });
  }
});

app.get('/api/parallel-editions/:id', (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const rawFilter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
    const filter: 'all' | 'collated' | 'trilingual' | 'notes' =
      rawFilter === 'collated' || rawFilter === 'trilingual' || rawFilter === 'notes'
        ? rawFilter
        : 'all';
    const section = typeof req.query.section === 'string' ? req.query.section : 'all';
    const limit = Number(req.query.limit) || 80;
    const offset = Number(req.query.offset) || 0;
    const data = getParallelEdition(req.params.id, { query, filter, section, limit, offset });
    if (!data) {
      res.status(404).json({ error: '找不到指定的多語勘同文本。' });
      return;
    }
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取多語勘同文本。' });
  }
});

app.get('/api/ancient-books', (_req, res) => {
  try {
    res.json({ books: listAncientBooks() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取古籍豎排典籍列表。' });
  }
});

app.post('/api/ancient-books/extract-text', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: '請選擇要匯入的檔案（支援 .txt、.md、.docx、.doc、.pdf、.csv、.json）。' });
      return;
    }
    const decodedName = Buffer.from(req.file.originalname || 'transcription.txt', 'latin1').toString('utf8');
    const finalName = /[\u4e00-\u9fff\u{17000}-\u{18DFF}]/u.test(decodedName)
      ? decodedName
      : req.file.originalname || 'transcription.txt';
    const extracted = await extractTextForAncientBook(req.file.buffer, finalName);
    if (!extracted.text) {
      res.status(422).json({
        error:
          extracted.ext === '.pdf'
            ? '此 PDF 未包含可提取的文字層（可能為純掃描圖版），請先使用 OCR 辨識後再匯入錄文。'
            : '檔案中未偵測到可用文字內容。',
      });
      return;
    }
    res.json(extracted);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '檔案文字提取失敗，請確認檔案格式是否完整。',
    });
  }
});

app.post('/api/ancient-books', (req, res) => {
  try {
    const payload = req.body as AncientBookEdition | { book?: AncientBookEdition };
    const book = (payload && 'book' in payload && payload.book ? payload.book : payload) as AncientBookEdition;
    if (!book || !Array.isArray(book.folios) || book.folios.length === 0) {
      res.status(400).json({ error: '排印內容不能為空，請至少輸入一行錄文再儲存。' });
      return;
    }
    const saved = saveCustomAncientBook(book);
    res.json({ book: saved, books: listAncientBooks() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '儲存自訂古籍豎排本失敗。' });
  }
});

app.delete('/api/ancient-books/:id', (req, res) => {
  try {
    const result = deleteCustomAncientBook(req.params.id);
    if (!result.deleted) {
      res.status(404).json({ error: '找不到指定的自訂古籍排印本（內建典籍不可刪除）。' });
      return;
    }
    res.json({ ok: true, books: listAncientBooks() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '刪除自訂古籍排印本失敗。' });
  }
});

app.get('/api/ancient-books/:id', (req, res) => {
  try {
    const book = getAncientBookById(req.params.id);
    if (!book) {
      res.status(404).json({ error: '找不到指定的古籍豎排典籍。' });
      return;
    }
    res.json({ book });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取古籍豎排典籍。' });
  }
});

// =============================================================================
// Plate Collation Workbench (圖版對校 — Local Plates + Vertical + Leipzig)
// =============================================================================

app.get('/api/collation/manuscripts', (_req, res) => {
  try {
    res.json({ manuscripts: listCollationManuscripts() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '無法讀取圖版對校目錄。',
    });
  }
});

app.get('/api/collation/manuscripts/:bookId', (req, res) => {
  try {
    const detail = getCollationManuscriptDetail(req.params.bookId);
    if (!detail) {
      res.status(404).json({ error: '找不到指定的古籍典籍。' });
      return;
    }
    res.json(detail);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '無法載入原件圖版與豎排錄文。',
    });
  }
});

app.get('/api/collation/plates/:bookId/:filename', (req, res) => {
  try {
    const filePath = resolvePlateFilePath(req.params.bookId, req.params.filename);
    if (!filePath) {
      res.status(404).json({ error: '找不到對應的原件圖版影像。' });
      return;
    }
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(filePath);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '圖版影像讀取失敗。',
    });
  }
});

app.put('/api/collation/manuscripts/:bookId/columns/:colId', (req, res) => {
  try {
    const body = (req.body || {}) as {
      text?: string;
      subText?: string;
      label?: string;
      folioRef?: string;
    };
    const result = updateAncientBookColumn(req.params.bookId, req.params.colId, {
      text: typeof body.text === 'string' ? body.text : undefined,
      subText: typeof body.subText === 'string' ? body.subText : undefined,
      label: typeof body.label === 'string' ? body.label : undefined,
      folioRef: typeof body.folioRef === 'string' ? body.folioRef : undefined,
    });
    if (!result) {
      res.status(404).json({ error: '找不到指定的古籍列次。' });
      return;
    }
    res.json({ ok: true, book: result.book, column: result.column });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '儲存對校列次失敗。',
    });
  }
});

app.post('/api/collation/manuscripts/:bookId/plates', upload.array('files', 120), async (req, res) => {
  try {
    const uploaded = Array.isArray(req.files) ? req.files : [];
    if (uploaded.length === 0) {
      res.status(400).json({ error: '請選擇原件圖版 PDF 或圖片檔（JPG/PNG/WebP）。' });
      return;
    }
    const startFolio = Number(req.body?.startFolio) || 1;
    const replaceExisting = req.body?.replaceExisting !== 'false' && req.body?.replaceExisting !== '0';
    const manifest = await uploadManuscriptPlates(
      req.params.bookId,
      uploaded.map((f) => ({
        buffer: f.buffer,
        originalname: Buffer.from(f.originalname || 'plate.jpg', 'latin1').toString('utf8'),
        mimetype: f.mimetype,
      })),
      { startFolio, replaceExisting },
    );
    res.json({ ok: true, manifest, manuscripts: listCollationManuscripts() });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '原件圖版匯入失敗。',
    });
  }
});

app.put('/api/collation/manuscripts/:bookId/columns-batch', (req, res) => {
  try {
    const rawUpdates = Array.isArray(req.body?.updates)
      ? (req.body.updates as Array<{ colId: string; text: string }>)
      : [];
    if (rawUpdates.length === 0) {
      res.status(400).json({ error: '請提供至少一筆需要更新的列次。' });
      return;
    }
    const result = updateAncientBookColumnsBatch(req.params.bookId, rawUpdates);
    if (!result) {
      res.status(404).json({ error: '找不到指定的典籍或列次。' });
      return;
    }
    res.json({ ok: true, book: result.book, updatedCount: result.updatedCount });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '批次寫回豎排列次失敗。',
    });
  }
});

app.post('/api/collation/manuscripts/:bookId/plates/:filename/dual-ocr', async (req, res) => {
  try {
    const filePath = resolvePlateFilePath(req.params.bookId, req.params.filename);
    if (!filePath) {
      res.status(404).json({ error: '找不到對應的原件圖版檔案。' });
      return;
    }
    const rawMode = String(req.body?.mode || 'dual').toLowerCase();
    const mode: TangutOcrEngineMode =
      rawMode === 'vyutpatti' || rawMode === 'mixocr' ? rawMode : 'dual';
    const rawDir = String(req.body?.direction || 'v').toLowerCase();
    const direction: 'auto' | 'h' | 'v' =
      rawDir === 'h' || rawDir === 'auto' ? rawDir : 'v';
    const rawScript = String(req.body?.script || 'tangut').toLowerCase();
    const script: 'tangut' | 'auto' = rawScript === 'auto' ? 'auto' : 'tangut';
    const buffer = fs.readFileSync(filePath);
    const result = await runTangutDualCollateOcr({
      buffer,
      filename: path.basename(filePath),
      mode,
      direction,
      script,
      includeCrops: true,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '圖版雙引擎西夏文機器校勘失敗。',
    });
  }
});

app.post('/api/collation/manuscripts/:bookId/export-tex', async (req, res) => {
  try {
    const detail = getCollationManuscriptDetail(req.params.bookId);
    if (!detail) {
      res.status(404).json({ error: '找不到指定的古籍典籍。' });
      return;
    }
    const body = (req.body || {}) as {
      scope?: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute';
      folioNumber?: number;
      halfFilter?: 'both' | 'right' | 'left';
      includeGlosses?: boolean;
      includeSubText?: boolean;
      showExampleHeader?: boolean;
      pageBreakPerFolio?: boolean;
      standalone?: boolean;
      layoutStyle?: ManuscriptTexLayoutStyle;
      borderTheme?: ManuscriptTexBorderTheme;
      fontPreset?: ManuscriptTexFontPreset;
      glossPkg?: 'expex' | 'gb4e';
      tangutFont?: string;
      cjkFont?: string;
      mainFont?: string;
      sourceName?: string;
      lines?: DualOcrTexLineInput[];
    };
    const scope = body.scope || 'folio';
    const glossPkg: 'expex' | 'gb4e' = body.glossPkg === 'gb4e' ? 'gb4e' : 'expex';
    const safeBookId = detail.book.id.replace(/[^a-zA-Z0-9._-]/g, '_');
    const xelatexAvailable = Boolean(findXelatexBinary());

    if (scope === 'dual-ocr-flow' || scope === 'dual-ocr-absolute') {
      const lines = Array.isArray(body.lines) ? body.lines : [];
      if (lines.length === 0) {
        res.status(400).json({ error: '沒有可匯出的雙引擎 OCR 行資料。' });
        return;
      }
      const layoutMode = scope === 'dual-ocr-absolute' ? 'absolute' : 'flow';
      const tex = await exportDualOcrLinesToTex({
        sourceName: body.sourceName || safeBookId,
        title: `${detail.book.title}${body.folioNumber ? ` · 第${body.folioNumber}葉` : ''}`,
        layoutMode,
        glossPkg,
        tangutFont: body.tangutFont,
        cjkFont: body.cjkFont,
        mainFont: body.mainFont,
        standalone: body.standalone !== false,
        lines,
      });
      const suffix = layoutMode === 'absolute' ? 'abs' : 'ocr';
      res.json({
        ok: true,
        filename: `${safeBookId}_f${body.folioNumber || 1}_${suffix}.tex`,
        tex,
        stats: computeTexStats(tex, 1, lines.length, 0),
        xelatexAvailable,
      });
      return;
    }

    const layoutStyle: ManuscriptTexLayoutStyle =
      body.layoutStyle === 'table' || body.layoutStyle === 'horizontal' || body.layoutStyle === 'leipzig'
        ? body.layoutStyle
        : 'woodblock';
    const needGlosses = layoutStyle === 'leipzig' || body.includeGlosses !== false;

    const glossEntries = needGlosses
      ? listGlossCorpus({ lang: 'tangut', source: detail.book.sourceDoc, limit: 5000 }).entries.map((e) => ({
          key: e.key,
          glossMarkdown: e.markdown,
          location: e.key,
        }))
      : [];

    const { tex, stats } = buildManuscriptCollationTexWithMeta({
      book: detail.book,
      scope: scope === 'book' ? 'book' : 'folio',
      folioNumber: typeof body.folioNumber === 'number' ? body.folioNumber : undefined,
      halfFilter: body.halfFilter === 'right' || body.halfFilter === 'left' ? body.halfFilter : 'both',
      includeGlosses: needGlosses,
      includeSubText: body.includeSubText !== false,
      showExampleHeader: body.showExampleHeader !== false,
      pageBreakPerFolio: typeof body.pageBreakPerFolio === 'boolean' ? body.pageBreakPerFolio : undefined,
      standalone: body.standalone !== false,
      layoutStyle,
      borderTheme:
        body.borderTheme === 'red' || body.borderTheme === 'bamboo' ? body.borderTheme : 'black',
      fontPreset:
        body.fontPreset === 'macos' || body.fontPreset === 'overleaf' || body.fontPreset === 'babelstone'
          ? body.fontPreset
          : 'auto',
      glossEntries,
      glossPkg,
      tangutFont: body.tangutFont,
      cjkFont: body.cjkFont,
      mainFont: body.mainFont,
    });
    const styleSuffix =
      layoutStyle === 'leipzig'
        ? '_leipzig'
        : layoutStyle === 'horizontal'
          ? '_horiz'
          : layoutStyle === 'table'
            ? '_tbl'
            : '';
    const filename =
      scope === 'book'
        ? `${safeBookId}_full${styleSuffix}.tex`
        : `${safeBookId}_folio${body.folioNumber || 1}${styleSuffix}.tex`;
    res.json({ ok: true, filename, tex, stats, xelatexAvailable });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '匯出 XeLaTeX (.tex) 失敗。',
    });
  }
});

app.post('/api/collation/manuscripts/:bookId/export-txt', (req, res) => {
  try {
    const detail = getCollationManuscriptDetail(req.params.bookId);
    if (!detail) {
      res.status(404).json({ error: `找不到寫本：${req.params.bookId}` });
      return;
    }
    const body = (req.body || {}) as {
      scope?: 'folio' | 'book';
      folioNumber?: number;
      halfFilter?: 'both' | 'right' | 'left';
      showExampleHeader?: boolean;
      includeTranslation?: boolean;
      includeFolioHeaders?: boolean;
      columnGap?: number;
    };
    const scope = body.scope === 'book' ? 'book' : 'folio';
    const safeBookId = detail.book.id.replace(/[^a-zA-Z0-9._-]/g, '_');

    const glossEntries = listGlossCorpus({
      lang: 'tangut',
      source: detail.book.sourceDoc,
      limit: 5000,
    }).entries.map((e) => ({
      key: e.key,
      glossMarkdown: e.markdown,
      location: e.key,
    }));

    const { txt, stats } = buildManuscriptCollationTxtWithMeta({
      book: detail.book,
      scope,
      folioNumber: typeof body.folioNumber === 'number' ? body.folioNumber : undefined,
      halfFilter: body.halfFilter === 'right' || body.halfFilter === 'left' ? body.halfFilter : 'both',
      showExampleHeader: body.showExampleHeader !== false,
      includeTranslation: body.includeTranslation !== false,
      includeFolioHeaders: body.includeFolioHeaders !== false,
      columnGap: typeof body.columnGap === 'number' ? body.columnGap : 2,
      glossEntries,
    });

    const filename =
      scope === 'book'
        ? `${safeBookId}_full_leipzig.txt`
        : `${safeBookId}_folio${body.folioNumber || 1}_leipzig.txt`;
    res.json({ ok: true, filename, txt, stats });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '匯出純文字對齊檔 (.txt) 失敗。',
    });
  }
});

app.post('/api/collation/manuscripts/:bookId/compile-tex-pdf', async (req, res) => {
  try {
    const body = (req.body || {}) as { tex?: string; filename?: string };
    const tex = typeof body.tex === 'string' ? body.tex : '';
    if (!tex.trim()) {
      res.status(400).json({ error: '缺少可編譯的 XeLaTeX 原始碼。' });
      return;
    }
    if (tex.length > 4_000_000) {
      res.status(413).json({ error: 'XeLaTeX 原始碼過大，請改下載 .tex 後於本機編譯。' });
      return;
    }
    const { pdfBuffer, pdfFilename, compileMs } = await compileTexSourceToPdf(
      tex,
      body.filename || req.params.bookId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${pdfFilename}"`);
    res.setHeader('X-Compile-Ms', String(compileMs));
    res.send(pdfBuffer);
  } catch (err) {
    const e = err as Error & { code?: string; logTail?: string };
    const status = e.code === 'XELATEX_NOT_FOUND' ? 501 : 422;
    res.status(status).json({
      error: e.message || '本機 XeLaTeX 編譯 PDF 失敗。',
      xelatexMissing: e.code === 'XELATEX_NOT_FOUND',
      logTail: e.logTail || '',
    });
  }
});

app.get('/api/corpus/concordance', (req, res) => {
  try {
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'tangut';
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const minCount = Number(req.query.minCount) || 1;
    const divergentOnly = req.query.divergentOnly === '1' || req.query.divergentOnly === 'true';
    const limit = Number(req.query.limit) || 30;
    const offset = Number(req.query.offset) || 0;
    const data = listMorphemeConcordance({ lang, query, minCount, divergentOnly, limit, offset });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法建立語素考釋索引。' });
  }
});

app.get('/api/corpus/review-queue', (req, res) => {
  try {
    const rawScope = typeof req.query.scope === 'string' ? req.query.scope : 'imported';
    const scope: 'imported' | 'draft' | 'all' =
      rawScope === 'draft' || rawScope === 'all' ? rawScope : 'imported';
    const rawFocus = typeof req.query.focus === 'string' ? req.query.focus : 'all';
    const focus: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain' =
      rawFocus === 'ambiguous_particles' ||
      rawFocus === 'non_yueji_tags' ||
      rawFocus === 'glued_affixes' ||
      rawFocus === 'uncertain'
        ? rawFocus
        : 'all';
    const source = typeof req.query.source === 'string' ? req.query.source : 'all';
    const limit = Number(req.query.limit) || 25;
    const data = listActiveReviewQueue({ scope, focus, source, limit });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法建立主動學習審校佇列。' });
  }
});

// --- Unified Tangut Lexicon & Grammar Phenomenon Lookup ---
app.get('/api/tangut-lexicon/lookup', (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const fuzzy = req.query.fuzzy !== '0' && req.query.fuzzy !== 'false';
    const limit = Number(req.query.limit) || 16;
    res.json(lookupTangutLexicon({ query, fuzzy, limit }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '西夏語辭書查詢失敗。' });
  }
});

// --- Tangut Online IME (Cangjie / Four-Corner / XHZD Serial / Phonetic / Chinese & English) ---
app.get('/api/tangut-ime/cangjie-roots', (_req, res) => {
  try {
    res.json(getTangutCangjieRoots());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏倉頡字根表。' });
  }
});

app.get('/api/tangut-ime/query', (req, res) => {
  try {
    const rawMode = typeof req.query.mode === 'string' ? req.query.mode : 'auto';
    const mode: TangutImeMode =
      rawMode === 'cangjie' ||
      rawMode === 'four_corner' ||
      rawMode === 'xhzd_no' ||
      rawMode === 'phonetic' ||
      rawMode === 'chinese'
        ? rawMode
        : 'auto';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const page = Number(req.query.page) || 1;
    const pageSize = Number(req.query.pageSize) || 5;
    res.json(queryTangutIme({ mode, q, page, pageSize }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '西夏文在線輸入法檢索失敗。' });
  }
});

// --- Tangut Radical / Component Lookup ---
app.get('/api/tangut-lexicon/radicals', (req, res) => {
  try {
    const position = typeof req.query.position === 'string' ? req.query.position : 'all';
    const limit = Number(req.query.limit) || 120;
    res.json(listTangutRadicals({ position, limit }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏文部首部件表。' });
  }
});

app.get('/api/tangut-lexicon/by-radical', (req, res) => {
  try {
    const rawComps = typeof req.query.components === 'string' ? req.query.components : '';
    const components = rawComps
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const position = typeof req.query.position === 'string' ? req.query.position : 'all';
    const strokes = Number(req.query.strokes) || 0;
    const limit = Number(req.query.limit) || 80;
    res.json(searchTangutByRadicals({ components, position, strokes, limit }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '部首檢索西夏字失敗。' });
  }
});

// --- Tangut Visually Similar / Confusable Glyph Lookup ---
app.get('/api/tangut-lexicon/similar', (req, res) => {
  try {
    const char = typeof req.query.char === 'string' ? req.query.char : '';
    const limit = Number(req.query.limit) || 24;
    res.json(findSimilarTangutGlyphs({ char, limit }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '形近字檢索失敗。' });
  }
});

// --- Chinese Semantic -> Tangut Character Jump ---
app.get('/api/tangut-lexicon/by-chinese', (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = Number(req.query.limit) || 36;
    res.json(searchTangutByChineseMeaning({ q, limit }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '漢字近義西夏字檢索失敗。' });
  }
});

// --- Automatic Tangut Dictionary Data Pack Bootstrap Status & Trigger ---
app.get('/api/tangut-lexicon/bootstrap-status', (_req, res) => {
  res.json(getTangutDictBootstrapStatus());
});

app.post('/api/tangut-lexicon/bootstrap', (req, res) => {
  const textOnly = Boolean(req.body?.textOnly);
  void ensureTangutDictionariesBootstrapped({ textOnly, force: true });
  res.json(getTangutDictBootstrapStatus());
});

// --- Zhang Enfu (2024) Extant Tangut & Khara-Khoto Manuscript Catalog ---
app.get('/api/tangut-catalog/meta', (_req, res) => {
  try {
    res.json(getTangutCatalogMeta());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取黑水城文獻總目録資訊。' });
  }
});

app.get('/api/tangut-catalog/search', (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const collection = typeof req.query.collection === 'string' ? req.query.collection : 'all';
    const source = typeof req.query.source === 'string' ? req.query.source : 'all';
    const limit = Number(req.query.limit) || 40;
    const offset = Number(req.query.offset) || 0;
    res.json(searchTangutCatalog({ query, collection, source, limit, offset }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '檢索存世西夏文獻目錄失敗。' });
  }
});

// --- Local Private Tangut Dictionaries (Han Xiaomang & Li Fanwen) ---
app.get('/api/tangut-dict/meta', (_req, res) => {
  try {
    res.json(getTangutDictMeta());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏詞典資訊。' });
  }
});

app.get('/api/tangut-dict/examples', (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const book = typeof req.query.book === 'string' ? req.query.book : 'all';
    const rawDict = typeof req.query.dictSource === 'string' ? req.query.dictSource : 'all';
    const dictSource = rawDict === 'han' || rawDict === 'li' ? rawDict : 'all';
    const limit = Number(req.query.limit) || 30;
    const offset = Number(req.query.offset) || 0;
    res.json(searchTangutDictExamples({ query, book, dictSource, limit, offset }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '檢索詞典例句失敗。' });
  }
});

app.get('/api/tangut-dict/entries', (req, res) => {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const rawType = typeof req.query.type === 'string' ? req.query.type : 'all';
    const entryType = rawType === 'head' || rawType === 'word' ? rawType : 'all';
    const limit = Number(req.query.limit) || 24;
    const offset = Number(req.query.offset) || 0;
    res.json(searchTangutDictEntries({ query, entryType, limit, offset }));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '檢索詞典字頭失敗。' });
  }
});

app.get('/api/tangut-dict/li-page/:pageId', (req, res) => {
  try {
    const pageId = String(req.params.pageId || '');
    const png = getLiFanwenPagePng(pageId);
    if (!png) {
      res.status(404).json({ error: '本機未找到對應之李範文《簡明夏漢字典》掃描頁。' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(png);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '讀取詞典掃描頁失敗。' });
  }
});

app.get('/api/tangut-dict/han-page/:pageId', (req, res) => {
  try {
    const pageId = String(req.params.pageId || '');
    const png = getHanXiaomangPagePng(pageId);
    if (!png) {
      res.status(404).json({ error: '本機未找到對應之韓小忙《西夏文詞典》掃描頁。' });
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.send(png);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '讀取韓小忙詞典掃描頁失敗。' });
  }
});

app.get('/api/tangut-dict/han-page-step/:pageId', (req, res) => {
  try {
    const pageId = String(req.params.pageId || '');
    const delta = Number(req.query.delta || 1);
    const nextPageId = stepHanXiaomangPage(pageId, delta);
    res.json({ pageId: nextPageId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '翻頁查詢失敗。' });
  }
});

app.post('/api/tangut-dict/batch-gloss-drafts', async (req, res) => {
  try {
    const book = typeof req.body?.book === 'string' ? req.body.book : 'all';
    const query = typeof req.body?.q === 'string' ? req.body.q : '';
    const limit = Math.min(50, Math.max(1, Number(req.body?.limit) || 15));
    const settings = getSettings();
    const baseUrl = (settings.localTangutGlosserUrl || 'http://127.0.0.1:8765').replace(/\/+$/, '');

    // Verify local MLX engine is alive before starting batch
    const healthCtrl = new AbortController();
    const healthTimer = setTimeout(() => healthCtrl.abort(), 3000);
    const healthResp = await fetch(`${baseUrl}/health`, { signal: healthCtrl.signal }).catch(() => null);
    clearTimeout(healthTimer);
    if (!healthResp || !healthResp.ok) {
      res.status(503).json({
        error: `本地西夏語 MLX 模型（${baseUrl}）尚未啟動，請先於「設定 → 本地西夏語 NLP 模型」確認連線。`,
      });
      return;
    }

    const searchRes = searchTangutDictExamples({ query, book, limit: limit * 3, offset: 0 });
    const tangutCharRe = /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/gu;
    const folioClutterRe = /[（(]《[^》]{1,6}》\.?\s*\d+[a-z]?[；;、,\s\d《》.]*[）)]/g;

    let addedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const ex of searchRes.examples) {
      if (addedCount >= limit) break;
      const chars = ex.exTangut.match(tangutCharRe) || [];
      const cleanEx = chars.join('');
      if (chars.length < 3 || chars.length > 22) {
        skippedCount++;
        continue;
      }

      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 45000);
        const resp = await fetch(`${baseUrl}/gloss`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanEx, contextTranslation: ex.exChinese }),
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) {
          failedCount++;
          continue;
        }
        const data = (await resp.json()) as { markdown?: string; engine?: string };
        const rawMd = String(data.markdown || '');
        if (!rawMd.includes('\\gla ')) {
          failedCount++;
          continue;
        }
        // Clean folio clutter & enforce authoritative Han Xiaomang Chinese translation as \ft
        const cleanedLines = rawMd.split(/\r?\n/).map((line) => {
          if (line.trim().startsWith('\\glc ')) {
            return line.replace(folioClutterRe, '');
          }
          if (line.trim().startsWith('\\ft ') && ex.exChinese) {
            return `\\ft ${ex.exChinese}`;
          }
          return line;
        });
        const finalMd = cleanedLines.join('\n');
        saveGlossBlocksToCorpus({
          markdown: finalMd,
          sourceDoc: '韓小忙《西夏文詞典》（AI 預標註）',
          lang: 'tangut',
          status: 'draft',
          engine: data.engine || 'mlx-lora:qwen25-3b-tangut-v2',
          reviewerNote: ex.citation
            ? `韓小忙《西夏文詞典》原典出處：${ex.citation}`
            : `韓小忙《西夏文詞典》・${ex.citationBook}`,
        });
        addedCount++;
      } catch {
        failedCount++;
      }
    }

    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ ok: true, addedCount, skippedCount, failedCount });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '批次預標註失敗。' });
  }
});

app.post('/api/corpus/:key/interpretations', (req, res) => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key) {
      res.status(400).json({ error: '缺少語料鍵值。' });
      return;
    }
    const entry = addCorpusInterpretation(key, {
      scholar: String(req.body?.scholar || ''),
      citation: typeof req.body?.citation === 'string' ? req.body.citation : undefined,
      targetForm: typeof req.body?.targetForm === 'string' ? req.body.targetForm : undefined,
      reading: typeof req.body?.reading === 'string' ? req.body.reading : undefined,
      stance: typeof req.body?.stance === 'string' ? (req.body.stance as InterpretationStance) : undefined,
      commentary: String(req.body?.commentary || ''),
    });
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ ok: true, entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '新增學者考異失敗。' });
  }
});

app.delete('/api/corpus/:key/interpretations/:interpId', (req, res) => {
  try {
    const key = String(req.params.key || '').trim();
    const interpId = String(req.params.interpId || '').trim();
    if (!key || !interpId) {
      res.status(400).json({ error: '缺少條目鍵值。' });
      return;
    }
    const entry = deleteCorpusInterpretation(key, interpId);
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ ok: true, entry });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : '刪除考異失敗。' });
  }
});

app.post('/api/corpus/save', (req, res) => {
  try {
    const markdown = String(req.body?.markdown || '');
    const sourceDoc = typeof req.body?.sourceDoc === 'string' ? req.body.sourceDoc : undefined;
    const lang = typeof req.body?.lang === 'string' ? (req.body.lang as GrammarLanguage) : undefined;
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status : undefined;
    const status: CorpusVerificationStatus | undefined =
      rawStatus === 'verified' || rawStatus === 'imported' || rawStatus === 'draft'
        ? rawStatus
        : undefined;
    const engine = typeof req.body?.engine === 'string' ? req.body.engine : undefined;
    const reviewerNote = typeof req.body?.reviewerNote === 'string' ? req.body.reviewerNote : undefined;
    const result = saveGlossBlocksToCorpus({ markdown, sourceDoc, lang, status, engine, reviewerNote });
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '寫入個人語料庫失敗。' });
  }
});

app.patch('/api/corpus/:key', (req, res) => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key) {
      res.status(400).json({ error: '缺少語料鍵值。' });
      return;
    }
    const rawStatus = typeof req.body?.status === 'string' ? req.body.status : undefined;
    const status: CorpusVerificationStatus | undefined =
      rawStatus === 'verified' || rawStatus === 'imported' || rawStatus === 'draft'
        ? rawStatus
        : undefined;
    const sourceDoc = typeof req.body?.sourceDoc === 'string' ? req.body.sourceDoc : undefined;
    const reviewerNote = typeof req.body?.reviewerNote === 'string' ? req.body.reviewerNote : undefined;
    const markdown = typeof req.body?.markdown === 'string' ? req.body.markdown : undefined;

    const entry = updateGlossCorpusEntry(key, { status, sourceDoc, reviewerNote, markdown });
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ ok: true, entry });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '更新語料條目失敗。' });
  }
});

app.delete('/api/corpus/:key', (req, res) => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key) {
      res.status(400).json({ error: '缺少語料鍵值。' });
      return;
    }
    const result = deleteGlossCorpusEntry(key);
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : '刪除語料條目失敗。' });
  }
});

app.post('/api/corpus/clear-runtime-cache', (_req, res) => {
  try {
    const result = clearRuntimeGlossCache();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '清理 AI 暫存快取失敗。' });
  }
});

app.get('/api/grammar-kb', (_req, res) => {
  res.json({ grammarKb: getGrammarKb() });
});

app.post('/api/grammar-kb/merge', (req, res) => {
  try {
    const rawLang = String(req.body?.language || 'tangut').toLowerCase();
    const language: GrammarLanguage =
      rawLang === 'tibetan' || rawLang === 'sanskrit' ? rawLang : 'tangut';
    const sourceTitle = String(req.body?.sourceTitle || '').trim() || '未命名語法教材';
    const author = typeof req.body?.author === 'string' ? req.body.author.trim() : undefined;
    const rules = Array.isArray(req.body?.rules) ? req.body.rules : [];
    if (rules.length === 0) {
      res.status(400).json({ error: '請提供至少一條語法規則。' });
      return;
    }
    const updated = mergeGrammarRules({ language, sourceTitle, author, rules });
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ grammarKb: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '寫入語法知識庫失敗。' });
  }
});

app.put('/api/grammar-kb', (req, res) => {
  try {
    if (!req.body || !Array.isArray(req.body.rules)) {
      res.status(400).json({ error: '無效的語法知識庫格式。' });
      return;
    }
    const saved = saveGrammarKb(req.body);
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ grammarKb: saved });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '儲存語法知識庫失敗。' });
  }
});

// --- Direct Google / Gemini Account OAuth CLI & @Gemini Auto-Runner ---
app.get('/api/gemini-account/status', (_req, res) => {
  try {
    res.json({ status: getGeminiAccountStatus() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法偵測 Gemini 帳號狀態。' });
  }
});

app.post('/api/gemini-account/config', requireLocalHostAdmin, (req, res) => {
  try {
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.geminiAccountEmail === 'string') {
      patch.geminiAccountEmail = validateAccountEmail(req.body.geminiAccountEmail);
    }
    if (typeof req.body?.preferGeminiAccountCli === 'boolean') {
      patch.preferGeminiAccountCli = req.body.preferGeminiAccountCli;
    }
    saveSettings(patch);
    res.json({ status: getGeminiAccountStatus() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '儲存帳號設定失敗。' });
  }
});

app.post('/api/gemini-account/login', requireLocalHostAdmin, (req, res) => {
  try {
    const email =
      typeof req.body?.email === 'string' ? validateAccountEmail(req.body.email) : undefined;
    const provider = req.body?.provider === 'gemini-cli' ? 'gemini-cli' : 'agy-cli';
    const result = launchGeminiAccountLogin({ email, provider });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '啟動 Google 帳號登入流程失敗。' });
  }
});

// --- Zero-Token Bridge & @Gemini Auto-Execution Routes ---
app.get('/api/bridge/status', (_req, res) => {
  try {
    res.json({
      capabilities: getBridgeCapabilities(),
      geminiAccount: getGeminiAccountStatus(),
      tasks: listBridgeTasks(),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 @Gemini 任務狀態。' });
  }
});

app.post('/api/bridge/tasks', upload.single('file'), async (req, res) => {
  try {
    const docId =
      typeof req.body?.docId === 'string' && req.body.docId.trim()
        ? req.body.docId.trim()
        : undefined;
    const action = (req.body?.action || 'full_translate') as
      | 'full_translate'
      | 'leipzig_gloss'
      | 'update_hmst'
      | 'custom_process'
      | 'literature_review'
      | 'style_extract';
    const instruction =
      String(req.body?.instruction || '').trim() ||
      '外語文獻逐段翻譯成中文；凡原文已是中文（無論簡體或繁體）皆原樣保留中文不作簡繁轉換。完整保留梵文 IAST、藏文威利/Unicode、西夏文與腳註，標明每段原始頁碼，並優先遵循現行 HMST 規範。';
    const startPage = req.body?.startPage ? Number(req.body.startPage) : undefined;
    const endPage = req.body?.endPage ? Number(req.body.endPage) : undefined;
    const pagesPerBatch = req.body?.pagesPerBatch ? Number(req.body.pagesPerBatch) : 5;

    let uploadedPdfPath: string | undefined;
    let rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : undefined;
    let title = typeof req.body?.title === 'string' ? req.body.title.trim() : undefined;

    if (req.file) {
      const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      if (!title) title = originalName.replace(/\.[^.]+$/, '');
      const lower = originalName.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const tmpDir = path.join(getInboxDir(), '_bridge_uploads');
        fs.mkdirSync(tmpDir, { recursive: true });
        uploadedPdfPath = path.join(
          tmpDir,
          `${Date.now()}_${originalName.replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]/g, '_')}`,
        );
        fs.writeFileSync(uploadedPdfPath, req.file.buffer);
      } else if (lower.endsWith('.docx') || lower.endsWith('.doc')) {
        const parsed = await extractWordToAcademicMarkdown(req.file.buffer, originalName);
        rawText = parsed.markdown;
      } else {
        rawText = req.file.buffer.toString('utf-8');
      }
    }

    const task = await createZeroTokenTask({
      docId,
      title,
      action,
      instruction,
      rawText,
      uploadedPdfPath,
      startPage,
      endPage,
      pagesPerBatch,
    });
    notifyDataChanged('all');
    res.json({ task });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '建立零 Token 任務失敗。' });
  }
});

app.post('/api/bridge/tasks/:id/auto-run', async (req, res) => {
  const controller = new AbortController();
  // IMPORTANT: Listen on `res.on('close')`, NOT `req.on('close')`!
  // In Node.js 18+, `req.on('close')` fires immediately once express.json() finishes reading the POST body.
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  initSse(res);
  try {
    const preferredEngine =
      req.body?.preferredEngine === 'gemini-cli' ||
      req.body?.preferredEngine === 'agy-cli' ||
      req.body?.preferredEngine === 'gemini-api'
        ? req.body.preferredEngine
        : 'gemini-api';
    const allowApiFallback = req.body?.allowApiFallback !== false;
    const geminiCliModel =
      typeof req.body?.geminiCliModel === 'string' ? req.body.geminiCliModel.trim() : undefined;
    const apiModel =
      typeof req.body?.apiModel === 'string' && req.body.apiModel.trim()
        ? req.body.apiModel.trim()
        : geminiCliModel;
    const rawThinking = String(req.body?.thinkingMode || 'auto').toLowerCase();
    const thinkingMode: 'auto' | 'low' | 'medium' | 'high' =
      rawThinking === 'low' || rawThinking === 'medium' || rawThinking === 'high'
        ? rawThinking
        : 'auto';
    const mode = req.body?.mode === 'replace' ? 'replace' : 'append';

    const result = await autoRunBridgeTask({
      taskId: req.params.id,
      preferredEngine,
      allowApiFallback,
      geminiCliModel,
      apiModel,
      thinkingMode,
      mode,
      signal: controller.signal,
      callbacks: {
        onStatus: (message, progress) => sendSse(res, 'status', { message, progress }),
        onDelta: (text) => sendSse(res, 'delta', { text }),
        onBatchDone: (info) => {
          notifyDataChanged('documents', info.docId);
          scheduleQuietCloudPush();
          sendSse(res, 'batch_done', info);
        },
      },
    });

    if (result.doc) {
      notifyDataChanged('documents', result.doc.id);
    } else {
      notifyDataChanged('all');
    }
    scheduleQuietCloudPush();
    sendSse(res, 'done', {
      task: result.task,
      docId: result.doc?.id,
      reviewId: result.review?.id,
      engineUsed: result.engineUsed,
      modelUsed: result.modelUsed,
      processedCount: result.processedCount,
    });
  } catch (err) {
    sendSse(res, 'error', {
      error: err instanceof Error ? err.message : '@Gemini 自動執行失敗。',
    });
  } finally {
    res.end();
  }
});

app.post('/api/bridge/tasks/:id/dispatch-antigravity', async (req, res) => {
  try {
    const result = await dispatchTaskToAntigravity(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '派發至 Antigravity 失敗。' });
  }
});

app.post('/api/bridge/tasks/:id/apply-paste', (req, res) => {
  try {
    const pastedContent = String(req.body?.pastedContent || '');
    const mode = req.body?.mode === 'replace' ? 'replace' : 'append';
    const batchIndex = typeof req.body?.batchIndex === 'number' ? req.body.batchIndex : undefined;
    const result = applyGeminiWebPasteToTask({
      taskId: req.params.id,
      batchIndex,
      pastedContent,
      mode,
    });
    notifyDataChanged('documents', result.doc.id);
    scheduleQuietCloudPush();
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '貼回解析失敗。' });
  }
});

app.delete('/api/bridge/tasks/:id', (req, res) => {
  const ok = deleteBridgeTask(req.params.id);
  if (!ok) {
    res.status(404).json({ error: '找不到任務。' });
    return;
  }
  res.json({ ok: true });
});

// --- Built-in Tangut Font Converter (Tangut Converter V1.5 Engine) ---
const VALID_SOURCE_SCHEMES = new Set<TangutFontScheme>([
  'auto',
  'unicode',
  'jys',
  'tw_tangut',
  'tw_xmxh',
  'lid',
]);
const VALID_TARGET_SCHEMES = new Set<Exclude<TangutFontScheme, 'auto'>>([
  'unicode',
  'jys',
  'tw_tangut',
  'tw_xmxh',
  'lid',
]);

app.get('/api/tangut-converter/meta', (_req, res) => {
  try {
    res.json(getTangutConverterMeta());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏字體對照表。' });
  }
});

// --- FlagRain Tangut MixOCR Local Engine & Auto-Updater ---
app.get('/api/flagrain/status', async (_req, res) => {
  try {
    const status = await getFlagrainStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 FlagRain OCR 模型狀態。' });
  }
});

app.post('/api/flagrain/update', async (req, res) => {
  try {
    const force = req.body?.force !== false;
    const result = await checkAndUpdateFlagrainModel({ autoApply: true, force });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '檢查或更新 FlagRain OCR 模型失敗。' });
  }
});

app.get('/api/flagrain/cursive-atlas', (_req, res) => {
  const atlas = readCursiveAtlas();
  if (!atlas) {
    res.status(404).json({ error: '尚未安裝本機 BabelStone 西夏草書 OCR 擴展字譜。' });
    return;
  }
  res.json(atlas);
});

app.post('/api/flagrain/glyph', upload.single('file'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: '請上傳裁切好的西夏單字圖片（支援草書寫本字形）。' });
    return;
  }
  const rawCursive = String(req.body?.cursiveMode || 'auto').toLowerCase();
  const cursiveMode: FlagrainCursiveMode =
    rawCursive === 'cursive' || rawCursive === 'off' ? rawCursive : 'auto';
  const topK = Math.max(1, Math.min(48, Number(req.body?.topK) || 24));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-glyph-'));
  const safeName = path.basename(req.file.originalname || 'glyph.png').replace(/[^\w.\-\u4e00-\u9fff]/g, '_') || 'glyph.png';
  const inputPath = path.join(tmpDir, safeName);
  fs.writeFileSync(inputPath, req.file.buffer);
  try {
    const result = await runLocalFlagrainGlyphOcr({ inputPath, cursiveMode, topK });
    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : '本機西夏單字／草書 OCR 辨識失敗。',
    });
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
});

// --- Local Fine-Tuned Tangut NLP Auto-Glosser Health Proxy ---
app.get('/api/tangut-glosser/health', async (req, res) => {
  const settings = getSettings();
  const rawUrl =
    (typeof req.query.url === 'string' && req.query.url.trim()) ||
    settings.localTangutGlosserUrl ||
    'http://127.0.0.1:8765';
  const baseUrl = rawUrl.replace(/\/+$/, '');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const resp = await fetch(`${baseUrl}/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      res.json({ ok: false, url: baseUrl, error: `HTTP ${resp.status}` });
      return;
    }
    const data = (await resp.json()) as {
      ok?: boolean;
      engine?: string;
      model?: string;
      version?: string;
      standard?: string;
    };
    res.json({
      ok: Boolean(data.ok),
      url: baseUrl,
      engine: data.engine || 'tangut-glosser',
      model: data.model || '',
      version: data.version || '',
      standard: data.standard || '',
    });
  } catch (err) {
    res.json({
      ok: false,
      url: baseUrl,
      error: err instanceof Error ? err.message : '無法連線至本地 Tangut Glosser 服務',
    });
  }
});

app.post('/api/tangut-converter/text', (req, res) => {
  try {
    const text = String(req.body?.text ?? '');
    const rawSource = String(req.body?.sourceFont || 'auto') as TangutFontScheme;
    const rawTarget = String(req.body?.targetFont || 'unicode') as Exclude<TangutFontScheme, 'auto'>;
    const sourceFont: TangutFontScheme = VALID_SOURCE_SCHEMES.has(rawSource) ? rawSource : 'auto';
    const targetFont: Exclude<TangutFontScheme, 'auto'> = VALID_TARGET_SCHEMES.has(rawTarget)
      ? rawTarget
      : 'unicode';
    const result = convertTangutText(text, sourceFont, targetFont);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '西夏字體文字轉換失敗。' });
  }
});

app.post('/api/tangut-converter/file', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: '請選擇或拖拽要轉換的 Word (.docx / .doc)、PDF 或文字檔案。' });
      return;
    }
    const rawSource = String(req.body?.sourceFont || 'auto') as TangutFontScheme;
    const rawTarget = String(req.body?.targetFont || 'unicode') as Exclude<TangutFontScheme, 'auto'>;
    const sourceFont: TangutFontScheme = VALID_SOURCE_SCHEMES.has(rawSource) ? rawSource : 'auto';
    const targetFont: Exclude<TangutFontScheme, 'auto'> = VALID_TARGET_SCHEMES.has(rawTarget)
      ? rawTarget
      : 'unicode';

    // Optional per-font scheme overrides (JSON object mapping font name -> scheme | 'ignore')
    let fontOverrides: Record<string, FontOverrideScheme> | undefined;
    const rawOverrides = typeof req.body?.fontOverrides === 'string' ? req.body.fontOverrides.trim() : '';
    if (rawOverrides) {
      try {
        const parsed = JSON.parse(rawOverrides) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const clean: Record<string, FontOverrideScheme> = {};
          for (const [k, v] of Object.entries(parsed)) {
            const val = String(v || '');
            if (val === 'ignore' || VALID_TARGET_SCHEMES.has(val as Exclude<TangutFontScheme, 'auto'>)) {
              clean[k] = val as FontOverrideScheme;
            }
          }
          if (Object.keys(clean).length > 0) {
            fontOverrides = clean;
          }
        }
      } catch {
        // ignore malformed fontOverrides JSON
      }
    }

    const outputWordFont =
      typeof req.body?.outputWordFont === 'string' && req.body.outputWordFont.trim()
        ? req.body.outputWordFont.trim().slice(0, 80)
        : undefined;

    // Multer decodes originalname as latin1 on some platforms; decode UTF-8 safely
    let originalName = file.originalname || 'document.txt';
    try {
      const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
      if (!decoded.includes('\ufffd') && /[\u4e00-\u9fff]/.test(decoded)) {
        originalName = decoded;
      }
    } catch {
      // keep originalName
    }
    const result = await convertTangutFile(file.buffer, originalName, sourceFont, targetFont, {
      fontOverrides,
      outputWordFont,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '西夏字體檔案轉換失敗。' });
  }
});

// =============================================================================
// Universal Dependencies Syntax Search, Statistics, Tree Visualization & Cross-Linguistic Comparison
// =============================================================================
app.get('/api/ud/treebanks', (_req, res) => {
  try {
    res.json({ treebanks: listUdTreebanks() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 UD 樹庫列表。' });
  }
});

app.post('/api/ud/search', (req, res) => {
  try {
    const {
      treebankId = 'txg_mica',
      grewQuery,
      headUpos,
      depUpos,
      deprel,
      order,
      keyword,
      limit,
    } = req.body || {};
    const result = searchUdTreebank({
      treebankId: String(treebankId || 'txg_mica'),
      grewQuery: typeof grewQuery === 'string' ? grewQuery : undefined,
      headUpos: typeof headUpos === 'string' ? headUpos : undefined,
      depUpos: typeof depUpos === 'string' ? depUpos : undefined,
      deprel: typeof deprel === 'string' ? deprel : undefined,
      order:
        order === 'dep_before_head' || order === 'head_before_dep' || order === 'any'
          ? order
          : 'any',
      keyword: typeof keyword === 'string' ? keyword : undefined,
      limit: limit ? Number(limit) : 60,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'UD 句法檢索失敗。' });
  }
});

app.get('/api/ud/stats/:treebankId', (req, res) => {
  try {
    const stats = computeTreebankStats(req.params.treebankId);
    res.json({ stats });
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : '找不到此樹庫統計。' });
  }
});

app.get('/api/ud/compare', (req, res) => {
  try {
    const a = String(req.query.a || 'txg_lotus');
    const b = String(req.query.b || 'txg_avatamsaka');
    res.json(compareUdTreebanks(a, b));
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '雙語料庫對比統計失敗。' });
  }
});

app.get('/api/ud/cross-linguistic', (_req, res) => {
  try {
    res.json(getCrossLinguisticUdMatrix());
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '跨語言 UD 類型學計算失敗。' });
  }
});

app.get('/api/ud/sentence/:treebankId/:sentId', (req, res) => {
  try {
    const sentence = getUdSentence(req.params.treebankId, req.params.sentId);
    if (!sentence) {
      res.status(404).json({ error: '找不到指定句法樹。' });
      return;
    }
    res.json({ sentence });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '讀取句法樹失敗。' });
  }
});

app.get('/api/ud/export/:treebankId', (req, res) => {
  try {
    const exported = exportUdTreebankConllu(req.params.treebankId);
    if (!exported) {
      res.status(404).json({ error: '找不到指定的樹庫。' });
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
    res.send(exported.content);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '匯出 CoNLL-U 失敗。' });
  }
});

app.post('/api/ud/treebanks/upload', upload.single('file'), (req, res) => {
  try {
    const conlluContent = req.file
      ? req.file.buffer.toString('utf-8')
      : String(req.body?.conlluContent || '');
    const name = String(req.body?.name || req.file?.originalname?.replace(/\.conllu$/i, '') || '').trim();
    if (!name) {
      res.status(400).json({ error: '請輸入自訂樹庫名稱。' });
      return;
    }
    const meta = uploadCustomUdTreebank({
      name,
      shortName: typeof req.body?.shortName === 'string' ? req.body.shortName : undefined,
      language: String(req.body?.language || 'Tibetan / Sino-Tibetan'),
      languageCode: typeof req.body?.languageCode === 'string' ? req.body.languageCode : 'und',
      family: typeof req.body?.family === 'string' ? req.body.family : 'Sino-Tibetan / Custom',
      description: typeof req.body?.description === 'string' ? req.body.description : undefined,
      conlluContent,
    });
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ treebank: meta, treebanks: listUdTreebanks() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : '上傳 CoNLL-U 樹庫失敗。' });
  }
});

app.delete('/api/ud/treebanks/:id', (req, res) => {
  try {
    const deleted = deleteCustomUdTreebank(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: '找不到可刪除的自訂樹庫（內建樹庫不可刪除）。' });
      return;
    }
    notifyDataChanged('all');
    scheduleQuietCloudPush();
    res.json({ ok: true, treebanks: listUdTreebanks() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : '刪除樹庫失敗。' });
  }
});

// --- Tangut Speech: Optional Local VoxFigura Neural Engine Bridge ---
app.get('/api/tangut-voice/voxfigura/status', async (req, res) => {
  try {
    const url = typeof req.query.url === 'string' && req.query.url.trim() ? req.query.url.trim() : undefined;
    const status = await checkVoxFiguraStatus(url);
    res.json(status);
  } catch (err) {
    res.status(400).json({
      reachable: false,
      enabled: false,
      url: String(req.query.url || ''),
      synthMode: 'neural',
      neuralReady: false,
      physicalReady: false,
      latencyMs: 0,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post('/api/tangut-voice/voxfigura/test', async (req, res) => {
  try {
    const url = typeof req.body?.url === 'string' && req.body.url.trim() ? req.body.url.trim() : undefined;
    const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
    const status = await checkVoxFiguraStatus(url, token);
    res.json(status);
  } catch (err) {
    res.status(400).json({
      reachable: false,
      enabled: false,
      url: String(req.body?.url || ''),
      synthMode: 'neural',
      neuralReady: false,
      physicalReady: false,
      latencyMs: 0,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.post('/api/tangut-voice/voxfigura/synthesize', async (req, res) => {
  try {
    const body = req.body || {};
    const result = await synthesizeWithVoxFigura({
      feet: body.feet,
      voice: body.voice === 'female' ? 'female' : 'male',
      rate: Number(body.rate) || 0.92,
      synthMode: body.synthMode === 'physical' ? 'physical' : (body.synthMode === 'neural' ? 'neural' : undefined),
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'VoxFigura 本機合成失敗。';
    res.status(502).json({ ok: false, error: message });
  }
});

// Serve built frontend in production with long-lived immutable caching for hashed assets & fonts
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(
    express.static(clientDist, {
      etag: true,
      lastModified: true,
      setHeaders: (res, filePath) => {
        const rel = filePath.replace(/\\/g, '/');
        if (rel.endsWith('/index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (rel.includes('/assets/')) {
          // Vite content-hashed JS/CSS chunks can be cached forever
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else if (rel.includes('/fonts/') || /\.(woff2?|ttf|otf|jpg|jpeg|png|webp|svg)$/i.test(rel)) {
          res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
        }
      },
    }),
  );
  app.all('/api/*', (req, res) => {
    res.status(404).json({
      error: `API 路由不存在 (${req.method} ${req.path})，若剛更新程式請重啟 Vyutpatti 伺服器。`,
    });
  });
  app.get('*', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, BIND_HOST, () => {
  console.log(`\n📚 Vyutpatti · ཚིག་དོན་རིག་པ། running on http://127.0.0.1:${PORT} (bind: ${BIND_HOST})`);
  if (!IS_LOOPBACK_BIND) {
    const lan = getLanUrls(PORT);
    if (lan.length > 0) {
      console.log(
        `📱 Multi-device LAN access (${isAuthEnabled() ? 'password-protected' : 'WARNING: set VYUTPATTI_ACCESS_PASSWORD to unlock'}): ${lan.join(' | ')}\n`,
      );
    }
  }
  startFlagrainAutoUpdateScheduler();
  // Pre-warm corpus SQLite handle & off-thread sync so first page open never stalls on large gloss_cache.json
  warmupCorpusStoreAsync(path.join(getDataDir(), 'gloss_cache.json'));
  // Automatically download bundled Tangut dictionary pack on fresh local installs if missing
  void ensureTangutDictionariesBootstrapped();
});
