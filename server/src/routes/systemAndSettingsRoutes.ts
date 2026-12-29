import { Router } from 'express';
import { type RouteContext } from './context.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { clearSessionCookie, createSessionToken, isAuthEnabled, isRequestAuthenticated, setSessionCookie, verifyPassword } from '../auth.js';
import { validateAccountEmail, validateGcpProjectId } from '../security.js';
import { parseBilingualMarkdown, splitTextIntoSections } from '../bilingualParser.js';
import { flushStudyTimeStore, getStudyTimeSummary, recordStudyTimeHeartbeat, resetStudyTimeStore } from '../studyTimeService.js';
import { getLibraryCompositionSummary } from '../libraryMeterService.js';
import { applyAppUpdate, checkAppUpdate } from '../appUpdateService.js';
import { buildLibraryBackupZip, restoreLibraryBackupZip } from '../backupService.js';
import { getCachedDwBlogs, syncDwBlogs } from '../dwBlogsService.js';
import { inspectPdfBuffer, slicePdfToBase64 } from '../geminiService.js';
import { getTangutGrammarRuleCount, listGlossCorpus } from '../grammarKbService.js';
import { generateHmstCitation } from '../knowledgeBaseService.js';
import { AI_PROVIDER_PRESETS, getActiveAiProvider, hasOpenAiCompatKey, testOpenAiCompatConnection } from '../openaiCompatService.js';
import { pullLibraryFromWebDav, pushLibraryToWebDav, testWebDavConnection } from '../webdavSyncService.js';
import { getTangutCatalogMeta } from '../tangutCatalogService.js';
import { AVAILABLE_MODELS } from '../prompts.js';
import { deletePdfFile, detectCloudDrives, getInboxDir, getLanUrls, getSettings, getStorageStats, hasPrivateDwBlogsFolder, listDocuments, resolveApiKey, saveDocument, saveNotes, savePdfBuffer, saveSettings, switchDataDirectory } from '../storage.js';
import { getAutoSyncStatus, registerSyncClient, triggerImmediateSync } from '../syncService.js';
import type { DocumentRecord } from '../types.js';
import { clearUsageLog, getUsageDashboardSummary } from '../usageService.js';
import {
  optionalNumber,
  optionalString,
  requireString,
  respondValidationError,
} from '../validation.js';
import { extractWordToAcademicMarkdown } from '../wordParser.js';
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

export function createSystemAndSettingsRouter(ctx: RouteContext): Router {
  const router = Router();
  // --- Health, Auth & Meta ---
  router.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'vyutpatti',
      version: ctx.appVersion,
      startedAtMs: ctx.serverStartedAtMs,
      isCloud: ctx.isCloudRun,
      authRequired: isAuthEnabled(),
      hasApiKey: Boolean(resolveApiKey() || hasOpenAiCompatKey()),
      activeProvider: getActiveAiProvider(),
      models: AVAILABLE_MODELS,
    });
  });

  // --- Real-Time Multi-Device Sync Stream (SSE) & Auto Cloud Sync ---
  router.get('/api/events', (_req, res) => {
    registerSyncClient(res);
  });

  router.get('/api/sync/status', (_req, res) => {
    res.json(getAutoSyncStatus());
  });

  router.post('/api/sync/now', async (_req, res) => {
    try {
      const status = await triggerImmediateSync();
      res.json({ ok: true, status });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '同步失敗。' });
    }
  });

  // --- Local Desktop Auto-Update Check & One-Click GitHub Update ---
  router.get('/api/app-update/status', async (req, res) => {
    try {
      const force = req.query.force === '1' || req.query.force === 'true';
      const status = await checkAppUpdate(force);
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法檢查 GitHub 更新。' });
    }
  });

  router.post('/api/app-update/apply', ctx.requireLocalHostAdmin, async (_req, res) => {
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

  // --- Usage & Google Cloud Monitor ---
  router.get('/api/usage/summary', async (req, res) => {
    const force = req.query.detect === '1';
    res.json(await getUsageDashboardSummary(force));
  });

  // Lightweight single-roundtrip Home Portal summary (<2 KB; avoids shipping 822 KB grammar_kb.json on homepage load)
  router.get('/api/home/summary', async (_req, res) => {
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

  router.delete('/api/usage/reset', async (_req, res) => {
    clearUsageLog();
    res.json({ ok: true, summary: await getUsageDashboardSummary(false) });
  });

  // --- Study & Reading Time Statistics (Stacked Bars) ---
  router.post('/api/study-time/heartbeat', (req, res) => {
    try {
      const result = recordStudyTimeHeartbeat({
        date: optionalString(req.body, 'date', { maxLength: 32 }),
        module: optionalString(req.body, 'module', { maxLength: 48 }) || 'reader',
        seconds: optionalNumber(req.body, 'seconds', { min: 0, max: 3600 }) ?? 0,
        docId: optionalString(req.body, 'docId', { maxLength: 128 }),
        docTitle: optionalString(req.body, 'docTitle', { maxLength: 300 }),
        docAuthor: optionalString(req.body, 'docAuthor', { maxLength: 200 }),
      });
      res.json(result);
    } catch (err) {
      if (respondValidationError(res, err)) return;
      res.status(500).json({ error: err instanceof Error ? err.message : '記錄研讀時間失敗。' });
    }
  });

  router.get('/api/study-time/summary', (req, res) => {
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : undefined;
      res.json(getStudyTimeSummary(date));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '載入研讀時間統計失敗。' });
    }
  });

  router.delete('/api/study-time/reset', (_req, res) => {
    try {
      res.json({ ok: true, summary: resetStudyTimeStore() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '重置研讀統計失敗。' });
    }
  });

  // --- Library Data Composition Meter (Bencho Context Meter) ---
  router.get('/api/library/composition', (req, res) => {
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

  router.get('/api/auth/status', (req, res) => {
    res.json({
      authRequired: isAuthEnabled(),
      authenticated: isRequestAuthenticated(req),
      isCloud: ctx.isCloudRun,
    });
  });

  router.post('/api/auth/login', (req, res) => {
    const clientKey = ctx.isCloudRun
      ? String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'cloud').split(',')[0].trim()
      : String(req.socket?.remoteAddress || 'local');
    const limitCheck = ctx.loginRateLimiter.check(clientKey);
    if (!limitCheck.allowed) {
      res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
      res.status(429).json({
        error: `密碼嘗試次數過多，請於 ${limitCheck.retryAfterSec} 秒後再試。`,
      });
      return;
    }
    let password: string;
    try {
      password = requireString(req.body, 'password', {
        maxLength: 512,
        trim: false,
        message: '請輸入存取密碼。',
      });
    } catch (err) {
      if (respondValidationError(res, err)) return;
      throw err;
    }
    if (!verifyPassword(password)) {
      ctx.loginRateLimiter.recordFailure(clientKey);
      res.status(401).json({ error: '存取密碼不正確，請重新輸入。' });
      return;
    }
    ctx.loginRateLimiter.reset(clientKey);
    const token = createSessionToken();
    setSessionCookie(req, res, token);
    res.json({ ok: true, authenticated: true });
  });

  router.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.post('/api/shutdown', ctx.requireLocalHostAdmin, (_req, res) => {
    if (ctx.isCloudRun) {
      res.status(403).json({ error: '雲端模式不允許遠端關閉容器。' });
      return;
    }
    res.json({ ok: true });
    setTimeout(() => process.exit(0), 120);
  });

  // --- Automatic Background Scanners (Inbox PDF/MD drop-folder + DW's Blogs + Cloud Drive) ---
  router.post('/api/storage/scan-inbox', async (_req, res) => {
    const result = await scanInboxFolder();
    res.json({ ok: true, ...result, inboxDir: getInboxDir() });
  });

  // --- Storage Info, Cloud Drive Detection & Live Directory Migration ---
  router.get('/api/storage/info', (_req, res) => {
    const stats = getStorageStats();
    const settings = getSettings();
    res.json({
      ...stats,
      inboxDir: getInboxDir(),
      bindHost: ctx.bindHost,
      lanEnabled: !ctx.isLoopbackBind,
      lanUrls: ctx.isLoopbackBind ? [] : getLanUrls(ctx.port),
      cloudFileSearchStoreName: settings.cloudFileSearchStoreName || null,
      detectedCloudDrives: detectCloudDrives(),
    });
  });

  router.post('/api/storage/switch-dir', ctx.requireLocalHostAdmin, (req, res) => {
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
          bindHost: ctx.bindHost,
          lanEnabled: !ctx.isLoopbackBind,
          lanUrls: ctx.isLoopbackBind ? [] : getLanUrls(ctx.port),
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

  router.get('/api/storage/backup-snapshot', ctx.requireLocalHostAdmin, (_req, res) => {
    try {
      const snap = buildLibraryBackupZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${snap.filename}"`);
      res.setHeader('X-Vyutpatti-Backup-Files', String(snap.fileCount));
      res.send(snap.buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? `書庫備份匯出失敗：${err.message}` : '書庫備份匯出失敗。',
      });
    }
  });

  router.post(
    '/api/storage/restore-snapshot',
    ctx.requireLocalHostAdmin,
    ctx.upload.single('file'),
    (req, res) => {
      try {
        if (!req.file?.buffer) {
          res.status(400).json({ error: '請先選擇 Vyutpatti 書庫備份檔（.zip）。' });
          return;
        }
        const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';
        const result = restoreLibraryBackupZip(req.file.buffer, undefined, { dryRun });
        res.json(result);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : '還原書庫備份失敗。',
        });
      }
    },
  );

  router.post('/api/storage/purge-completed-pdfs', (_req, res) => {
    const docs = listDocuments();
    let purgedCount = 0;
    for (const d of docs) {
      if (d.pdfInfo && d.pdfInfo.translatedUntilPage >= d.pdfInfo.totalPages) {
        if (deletePdfFile(d.id)) purgedCount += 1;
      }
    }
    res.json({ ok: true, purgedCount, stats: getStorageStats() });
  });

  // --- Settings ---
  router.get('/api/settings', (_req, res) => {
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

  router.put('/api/settings', (req, res) => {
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
  router.get('/api/providers', (_req, res) => {
    res.json({
      activeProvider: getActiveAiProvider(),
      providers: AI_PROVIDER_PRESETS,
    });
  });

  router.post('/api/providers/test', async (req, res) => {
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
  router.post('/api/sync/webdav/test', async (req, res) => {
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

  router.post('/api/sync/webdav/push', async (req, res) => {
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

  router.post('/api/sync/webdav/pull', async (req, res) => {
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
  return router;
}

let inboxScannerInterval: ReturnType<typeof setInterval> | null = null;
let dwBlogsSyncInterval: ReturnType<typeof setInterval> | null = null;
let scannerBootTimer: ReturnType<typeof setTimeout> | null = null;

export function startBackgroundScanners(): void {
  if (inboxScannerInterval) return;
  // Run inbox scan every 45s & DW's Blogs background sync every 6 hours
  inboxScannerInterval = setInterval(() => {
    void scanInboxFolder().catch(() => {});
  }, 45_000);
  inboxScannerInterval.unref();

  dwBlogsSyncInterval = setInterval(() => {
    if (!hasPrivateDwBlogsFolder()) return;
    void syncDwBlogs({ page: 1, perPage: 25, source: 'all', append: true }).catch(() => {});
  }, 6 * 60 * 60 * 1000);
  dwBlogsSyncInterval.unref();

  // Initial non-blocking background scans shortly after boot
  scannerBootTimer = setTimeout(() => {
    scannerBootTimer = null;
    void scanInboxFolder().catch(() => {});
    if (!hasPrivateDwBlogsFolder()) return;
    const cached = getCachedDwBlogs();
    const stale = !cached || Date.now() - new Date(cached.updatedAt).getTime() > 6 * 60 * 60 * 1000;
    if (stale) {
      void syncDwBlogs({ page: 1, perPage: 25, source: 'all', append: true }).catch(() => {});
    }
  }, 4000);
  scannerBootTimer.unref();
}

export function stopBackgroundScanners(): void {
  if (scannerBootTimer) {
    clearTimeout(scannerBootTimer);
    scannerBootTimer = null;
  }
  if (inboxScannerInterval) {
    clearInterval(inboxScannerInterval);
    inboxScannerInterval = null;
  }
  if (dwBlogsSyncInterval) {
    clearInterval(dwBlogsSyncInterval);
    dwBlogsSyncInterval = null;
  }
}

