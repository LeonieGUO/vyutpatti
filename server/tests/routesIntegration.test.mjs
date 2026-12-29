import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';

// Isolate all filesystem writes/reads inside a fresh temporary library directory
const TMP_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-routes-it-'));
process.env.VYUTPATTI_DATA_DIR = TMP_DATA_DIR;
delete process.env.VYUTPATTI_ACCESS_PASSWORD;
delete process.env.K_SERVICE;

const { authGuardMiddleware, isAuthEnabled } = await import('../dist/auth.js');
const { ensureDataDirs } = await import('../dist/storage.js');
const {
  createCorsOptionsDelegate,
  createCsrfOriginGuardMiddleware,
  createLanAuthRequirementMiddleware,
  createLocalHostAdminMiddleware,
  createLoginRateLimiter,
} = await import('../dist/security.js');
const { createSystemAndSettingsRouter } = await import('../dist/routes/systemAndSettingsRoutes.js');
const { createNotesAndLibraryRouter } = await import('../dist/routes/notesAndLibraryRoutes.js');
const { createDocumentsAndImportRouter } = await import('../dist/routes/documentsAndImportRoutes.js');
const { createGlossAndCorpusRouter } = await import('../dist/routes/glossAndCorpusRoutes.js');
const { createTangutLexiconRouter } = await import('../dist/routes/tangutLexiconRoutes.js');
const { createBridgeAndToolsRouter } = await import('../dist/routes/bridgeAndToolsRoutes.js');

ensureDataDirs();

function createFullTestServer() {
  return new Promise((resolve) => {
    const app = express();
    let assignedPort = 0;
    const getPort = () => assignedPort;

    app.use((req, res, next) => cors(createCorsOptionsDelegate(getPort()))(req, res, next));
    app.use((req, res, next) => createCsrfOriginGuardMiddleware(getPort())(req, res, next));
    app.use(createLanAuthRequirementMiddleware(isAuthEnabled));
    app.use(express.json({ limit: '5mb' }));
    app.use(authGuardMiddleware);

    const routeContext = {
      port: 3188,
      bindHost: '127.0.0.1',
      isLoopbackBind: true,
      isCloudRun: false,
      appVersion: '1.54.0-test',
      serverStartedAtMs: Date.now(),
      upload: multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }),
      requireLocalHostAdmin: createLocalHostAdminMiddleware(),
      loginRateLimiter: createLoginRateLimiter({ windowMs: 60_000, maxFailures: 10 }),
    };

    app.use(createSystemAndSettingsRouter(routeContext));
    app.use(createNotesAndLibraryRouter(routeContext));
    app.use(createDocumentsAndImportRouter(routeContext));
    app.use(createGlossAndCorpusRouter(routeContext));
    app.use(createTangutLexiconRouter(routeContext));
    app.use(createBridgeAndToolsRouter(routeContext));
    app.all('/api/*', (req, res) => {
      res.status(404).json({ error: `Not found: ${req.method} ${req.path}` });
    });

    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      assignedPort = typeof addr === 'object' && addr ? addr.port : 0;
      routeContext.port = assignedPort;
      resolve({ server, baseUrl: `http://127.0.0.1:${assignedPort}` });
    });
  });
}

test('HTTP route integration across all 6 modular Express routers & security middleware', async (t) => {
  const { server, baseUrl } = await createFullTestServer();
  t.after(async () => {
    await new Promise((r) => server.close(() => r(undefined)));
    fs.rmSync(TMP_DATA_DIR, { recursive: true, force: true });
  });

  await t.test('System & Settings router: /api/health, /api/auth/status, /api/storage/info', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const authRes = await fetch(`${baseUrl}/api/auth/status`);
    assert.equal(authRes.status, 200);
    const auth = await authRes.json();
    assert.equal(typeof auth.authRequired, 'boolean');
    assert.equal(typeof auth.authenticated, 'boolean');

    const storageRes = await fetch(`${baseUrl}/api/storage/info`);
    assert.equal(storageRes.status, 200);
    const storage = await storageRes.json();
    assert.equal(fs.realpathSync(storage.dataDir), fs.realpathSync(TMP_DATA_DIR));
    assert.equal(storage.lanEnabled, false);
  });

  await t.test('Backup & Restore HTTP routes: export ZIP, dryRun preview, apply restore & missing-file 400', async () => {
    const snapRes = await fetch(`${baseUrl}/api/storage/backup-snapshot`);
    assert.equal(snapRes.status, 200);
    assert.match(snapRes.headers.get('content-type') || '', /application\/zip/);
    assert.ok(Number(snapRes.headers.get('x-vyutpatti-backup-files')) >= 1);
    const zipBytes = Buffer.from(await snapRes.arrayBuffer());
    assert.equal(zipBytes.readUInt32LE(0), 0x04034b50, 'Backup HTTP response must be a valid PKZIP');

    // Plain HTML form multipart POST without X-Vyutpatti-Admin header must be rejected with 415
    const noHdrFd = new FormData();
    noHdrFd.append('file', new Blob([zipBytes], { type: 'application/zip' }), 'backup.zip');
    const noHdrRes = await fetch(`${baseUrl}/api/storage/restore-snapshot?dryRun=1`, {
      method: 'POST',
      body: noHdrFd,
    });
    assert.equal(noHdrRes.status, 415);

    // Empty multipart FormData with X-Vyutpatti-Admin header must return 400 JSON
    const emptyFd = new FormData();
    const emptyRes = await fetch(`${baseUrl}/api/storage/restore-snapshot`, {
      method: 'POST',
      headers: { 'X-Vyutpatti-Admin': '1' },
      body: emptyFd,
    });
    assert.equal(emptyRes.status, 400);

    // Dry-run preview via multipart FormData
    const dryFd = new FormData();
    dryFd.append('file', new Blob([zipBytes], { type: 'application/zip' }), 'backup.zip');
    const dryRes = await fetch(`${baseUrl}/api/storage/restore-snapshot?dryRun=1`, {
      method: 'POST',
      headers: { 'X-Vyutpatti-Admin': '1' },
      body: dryFd,
    });
    assert.equal(dryRes.status, 200);
    const dryBody = await dryRes.json();
    assert.equal(dryBody.ok, true);
    assert.equal(dryBody.dryRun, true);

    // Apply restore via multipart FormData
    const applyFd = new FormData();
    applyFd.append('file', new Blob([zipBytes], { type: 'application/zip' }), 'backup.zip');
    const applyRes = await fetch(`${baseUrl}/api/storage/restore-snapshot`, {
      method: 'POST',
      headers: { 'X-Vyutpatti-Admin': '1' },
      body: applyFd,
    });
    assert.equal(applyRes.status, 200);
    const applyBody = await applyRes.json();
    assert.equal(applyBody.ok, true);
    assert.equal(applyBody.dryRun, false);

    // Cross-site Origin must be rejected with 403 by CSRF guard
    const csrfRes = await fetch(`${baseUrl}/api/storage/restore-snapshot`, {
      method: 'POST',
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(csrfRes.status, 403);
  });

  await t.test('Notes & Library router: folders CRUD + /api/notes-hub', async () => {
    const createRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Integration Test Folder' }),
    });
    assert.equal(createRes.status, 200);
    const created = await createRes.json();
    const folderId = created.folder?.id || created.id;
    assert.ok(folderId, 'POST /api/folders should return folder id');

    const listRes = await fetch(`${baseUrl}/api/folders`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    const folders = Array.isArray(listData) ? listData : listData.folders;
    assert.ok(folders.some((f) => f.id === folderId && f.name === 'Integration Test Folder'));

    const delRes = await fetch(`${baseUrl}/api/folders/${encodeURIComponent(folderId)}`, {
      method: 'DELETE',
    });
    assert.equal(delRes.status, 200);

    const notesHubRes = await fetch(`${baseUrl}/api/notes-hub`);
    assert.equal(notesHubRes.status, 200);
  });

  await t.test('Documents & Import router: list, 404 missing doc, and SSRF guard on /api/import/url', async () => {
    const docsRes = await fetch(`${baseUrl}/api/documents`);
    assert.equal(docsRes.status, 200);

    const missingRes = await fetch(`${baseUrl}/api/documents/nonexistent-doc-id-xyz`);
    assert.equal(missingRes.status, 404);

    // Cloud metadata endpoint SSRF attempt must be blocked with 400
    const metaRes = await fetch(`${baseUrl}/api/import/url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://169.254.169.254/latest/meta-data/' }),
    });
    assert.equal(metaRes.status, 400);
    const metaBody = await metaRes.json();
    assert.match(String(metaBody.error || ''), /SSRF|不允許|禁止存取|無效/);

    // Loopback SSRF attempt must be blocked with 400
    const loopRes = await fetch(`${baseUrl}/api/import/url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `${baseUrl}/api/health` }),
    });
    assert.equal(loopRes.status, 400);
  });

  await t.test('Gloss & Corpus router: /api/corpus and /api/ud/treebanks', async () => {
    const corpusRes = await fetch(`${baseUrl}/api/corpus?limit=5`);
    assert.equal(corpusRes.status, 200);

    const udRes = await fetch(`${baseUrl}/api/ud/treebanks`);
    assert.equal(udRes.status, 200);
    const ud = await udRes.json();
    assert.ok(Array.isArray(ud.treebanks));
  });

  await t.test('Tangut Lexicon router: /api/tangut-lexicon/radicals & local private overlay', async () => {
    const radRes = await fetch(`${baseUrl}/api/tangut-lexicon/radicals?limit=5`);
    assert.equal(radRes.status, 200);
    const rad = await radRes.json();
    assert.ok(Array.isArray(rad.radicals));

    const overlayRes = await fetch(`${baseUrl}/api/tangut-lexicon/buddhist-overlay`);
    assert.equal(overlayRes.status, 200);
    const overlay = await overlayRes.json();
    assert.equal(overlay.available, false);
    assert.equal(overlay.reason, 'not_built');

    const verbOverlayRes = await fetch(`${baseUrl}/api/tangut-lexicon/verb-overlay`);
    assert.equal(verbOverlayRes.status, 200);
    const verbOverlay = await verbOverlayRes.json();
    assert.equal(verbOverlay.available, false);
    assert.equal(verbOverlay.reason, 'not_built');
  });

  await t.test('Bridge & Tools router: /api/tangut-converter/meta & login shell-injection rejection', async () => {
    const metaRes = await fetch(`${baseUrl}/api/tangut-converter/meta`);
    assert.equal(metaRes.status, 200);

    const badLoginRes = await fetch(`${baseUrl}/api/gemini-account/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'evil@example.com;id', provider: 'gemini-cli' }),
    });
    assert.equal(badLoginRes.status, 400);
  });

  await t.test('CSRF Origin & Sec-Fetch-Site guards reject cross-site state mutations with 403', async () => {
    const evilOriginRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
      },
      body: JSON.stringify({ name: 'Should Not Create' }),
    });
    assert.equal(evilOriginRes.status, 403);

    const crossSiteRes = await fetch(`${baseUrl}/api/folders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ name: 'Should Not Create 2' }),
    });
    assert.equal(crossSiteRes.status, 403);
  });
});
