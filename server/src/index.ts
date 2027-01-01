import 'dotenv/config';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { authGuardMiddleware, isAuthEnabled } from './auth.js';
import { warmupCloudSqliteMirrorsAsync } from './cloudWarmup.js';
import { closeCorpusStore, warmupCorpusStoreAsync } from './corpusStore.js';
import {
  startFlagrainAutoUpdateScheduler,
  stopFlagrainAutoUpdateScheduler,
} from './flagrainOcrService.js';
import { createBridgeAndToolsRouter } from './routes/bridgeAndToolsRoutes.js';
import type { RouteContext } from './routes/context.js';
import { createDocumentsAndImportRouter } from './routes/documentsAndImportRoutes.js';
import { createGlossAndCorpusRouter } from './routes/glossAndCorpusRoutes.js';
import { createNotesAndLibraryRouter } from './routes/notesAndLibraryRoutes.js';
import {
  createSystemAndSettingsRouter,
  startBackgroundScanners,
  stopBackgroundScanners,
} from './routes/systemAndSettingsRoutes.js';
import { createTangutLexiconRouter } from './routes/tangutLexiconRoutes.js';
import {
  createCorsOptionsDelegate,
  createCsrfOriginGuardMiddleware,
  createLanAuthRequirementMiddleware,
  createLocalHostAdminMiddleware,
  createLoginRateLimiter,
  createSecurityHeadersMiddleware,
  createSlidingWindowRateLimiter,
  createStructuredRequestLogger,
  isLoopbackBindHost,
  resolveBindHost,
} from './security.js';
import {
  createExpressErrorHandler,
  createTieredJsonBodyParser,
  wrapAsyncRouter,
} from './validation.js';
import {
  ensureDataDirs,
  getDataDir,
  getLanUrls,
  refreshStorageStatsAsync,
  seedSampleIfEmpty,
  setStorageChangeListener,
} from './storage.js';
import {
  notifyDataChanged,
  startPeriodicCloudSync,
  stopPeriodicCloudSync,
} from './syncService.js';
import { ensureTangutDictionariesBootstrapped } from './tangutDictService.js';
import { startPeriodicPlanMonitor, stopPeriodicPlanMonitor } from './usageService.js';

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
const IS_CLOUD_RUN = Boolean(process.env.K_SERVICE);

const routeContext: RouteContext = {
  port: PORT,
  bindHost: BIND_HOST,
  isLoopbackBind: IS_LOOPBACK_BIND,
  isCloudRun: IS_CLOUD_RUN,
  appVersion: APP_VERSION,
  serverStartedAtMs: SERVER_STARTED_AT_MS,
  upload: multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 80 * 1024 * 1024 },
  }),
  requireLocalHostAdmin: createLocalHostAdminMiddleware(),
  loginRateLimiter: createLoginRateLimiter({ windowMs: 60_000, maxFailures: 10 }),
};

app.use(createSecurityHeadersMiddleware());
app.use(createStructuredRequestLogger());
app.use(cors(createCorsOptionsDelegate(PORT)));
app.use(createCsrfOriginGuardMiddleware(PORT));
app.use(createLanAuthRequirementMiddleware(isAuthEnabled));
app.use(
  '/api/import/url',
  createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    errorMessage: '網址匯入請求過於頻繁，請稍候再試。',
  }),
);
app.use(
  '/api/collation/:bookId/compile-pdf',
  createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 12,
    errorMessage: 'XeLaTeX PDF 編譯請求過於頻繁，請稍候再試。',
  }),
);
app.use(
  '/api/storage/backup-snapshot',
  createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
    errorMessage: '書庫快照匯出過於頻繁，請稍候再試。',
  }),
);
app.use(
  '/api/storage/restore-snapshot',
  createSlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 6,
    errorMessage: '書庫快照還原請求過於頻繁，請稍候再試。',
  }),
);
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
app.use(createTieredJsonBodyParser());
// Prevent stale API caching across iPad/iPhone Safari & multi-device sessions
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use(authGuardMiddleware);

// Mount modular domain routers (all wrapped so Express 4 async rejections forward cleanly to error middleware)
app.use(wrapAsyncRouter(createSystemAndSettingsRouter(routeContext)));
app.use(wrapAsyncRouter(createNotesAndLibraryRouter(routeContext)));
app.use(wrapAsyncRouter(createDocumentsAndImportRouter(routeContext)));
app.use(wrapAsyncRouter(createGlossAndCorpusRouter(routeContext)));
app.use(wrapAsyncRouter(createTangutLexiconRouter(routeContext)));
app.use(wrapAsyncRouter(createBridgeAndToolsRouter(routeContext)));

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
        } else if (rel.includes('/fonts/') || rel.includes('/wasm/') || /\.(woff2?|ttf|otf|wasm|jpg|jpeg|png|webp|svg)$/i.test(rel)) {
          res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
        } else if (rel.includes('/webdata/')) {
          // Content-hashed via `?v=<sha>` from webdataUrl(); cache aggressively with revalidation safety
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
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

// Global 4-argument Express JSON error handler (must be registered after all routes)
app.use(createExpressErrorHandler());

const server = app.listen(PORT, BIND_HOST, () => {
  console.log(`\n📚 Vyutpatti · ཚིག་དོན་རིག་པ། running on http://127.0.0.1:${PORT} (bind: ${BIND_HOST})`);
  if (!IS_LOOPBACK_BIND) {
    const lan = getLanUrls(PORT);
    if (lan.length > 0) {
      console.log(
        `📱 Multi-device LAN access (${isAuthEnabled() ? 'password-protected' : 'WARNING: set VYUTPATTI_ACCESS_PASSWORD to unlock'}): ${lan.join(' | ')}\n`,
      );
    }
  }
  startBackgroundScanners();
  startFlagrainAutoUpdateScheduler();
  // Pre-warm corpus SQLite handle & off-thread sync so first page open never stalls on large gloss_cache.json
  warmupCorpusStoreAsync(path.join(getDataDir(), 'gloss_cache.json'));
  // On Cloud Run, stream large GCS FUSE SQLite mirrors & storage stats asynchronously in the background
  if (IS_CLOUD_RUN) {
    warmupCloudSqliteMirrorsAsync(getDataDir());
    refreshStorageStatsAsync();
  }
  // Automatically download bundled Tangut dictionary pack on fresh local installs if missing
  void ensureTangutDictionariesBootstrapped();
});

let shuttingDown = false;
function gracefulShutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[Vyutpatti] Received ${signal}, shutting down cleanly…`);
  stopBackgroundScanners();
  stopPeriodicCloudSync();
  stopPeriodicPlanMonitor();
  stopFlagrainAutoUpdateScheduler();
  const forceExitTimer = setTimeout(() => {
    closeCorpusStore();
    process.exit(0);
  }, 5_000);
  forceExitTimer.unref();
  server.close(() => {
    clearTimeout(forceExitTimer);
    closeCorpusStore();
    process.exit(0);
  });
  // Immediately close open SSE (/api/events) and HTTP keep-alive sockets so shutdown never stalls
  server.closeAllConnections?.();
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
