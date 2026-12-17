import * as fs from 'node:fs';
import * as path from 'node:path';
import { getDataDir, getSettings, invalidateStorageCaches, saveSettings } from './storage.js';

export interface WebDavConfig {
  url: string;
  username: string;
  password: string;
}

function buildAuthHeader(username: string, password: string): string {
  const token = Buffer.from(`${username}:${password}`, 'utf-8').toString('base64');
  return `Basic ${token}`;
}

function normalizeWebDavUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

async function ensureRemoteDir(baseUrl: string, relDir: string, authHeader: string): Promise<void> {
  const parts = relDir.split('/').filter(Boolean);
  let cur = baseUrl;
  for (const seg of parts) {
    cur = `${cur}/${encodeURIComponent(seg)}`;
    const resp = await fetch(`${cur}/`, {
      method: 'MKCOL',
      headers: { Authorization: authHeader },
    });
    // 201 Created, 405 Already Exists, 301/409 (Nutstore returns 405 or 201)
    if (!resp.ok && resp.status !== 405 && resp.status !== 301 && resp.status !== 409) {
      throw new Error(`WebDAV 建立目錄失敗 (${relDir}): HTTP ${resp.status}`);
    }
  }
}

export async function testWebDavConnection(cfg: WebDavConfig): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
}> {
  const baseUrl = normalizeWebDavUrl(cfg.url);
  if (!baseUrl || !cfg.username.trim() || !cfg.password.trim()) {
    return { ok: false, latencyMs: 0, message: '請填寫完整的 WebDAV 位址、帳號與應用密碼。' };
  }
  const t0 = Date.now();
  const auth = buildAuthHeader(cfg.username.trim(), cfg.password.trim());
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    // Try PROPFIND on target folder; if 404, try creating it with MKCOL
    let resp = await fetch(`${baseUrl}/`, {
      method: 'PROPFIND',
      signal: ctrl.signal,
      headers: { Authorization: auth, Depth: '0' },
    });
    if (resp.status === 404) {
      resp = await fetch(`${baseUrl}/`, {
        method: 'MKCOL',
        signal: ctrl.signal,
        headers: { Authorization: auth },
      });
    }
    clearTimeout(timer);
    const latencyMs = Date.now() - t0;
    if (resp.ok || resp.status === 207 || resp.status === 201 || resp.status === 405) {
      return {
        ok: true,
        latencyMs,
        message: `WebDAV 連線成功（${latencyMs}ms · 支援堅果雲 / Alist / Nextcloud）`,
      };
    }
    return {
      ok: false,
      latencyMs,
      message: `WebDAV 驗證失敗 (HTTP ${resp.status})：請檢查帳號與「應用密碼」（堅果雲需使用第三方應用密碼）。`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      message: err instanceof Error ? err.message : '無法連線至 WebDAV 伺服器',
    };
  }
}

const CORE_SYNC_FILES = [
  'documents_index.json',
  'folders.json',
  'tags.json',
  'standalone_notes.json',
  'style_guide.json',
  'grammar_kb.json',
  'parallel_editions.json',
  'usage_log.json',
];

function collectSyncRelativeFiles(dataDir: string): string[] {
  const out: string[] = [];
  for (const name of CORE_SYNC_FILES) {
    if (fs.existsSync(path.join(dataDir, name))) {
      out.push(name);
    }
  }
  // Sync gloss_cache.json if under 45 MB (covers curated personal corpus cleanly)
  const gcPath = path.join(dataDir, 'gloss_cache.json');
  if (fs.existsSync(gcPath)) {
    const st = fs.statSync(gcPath);
    if (st.size <= 45 * 1024 * 1024) {
      out.push('gloss_cache.json');
    }
  }
  // Sync each document's JSON/notes/markdown (skip huge raw PDF binaries so WebDAV stays fast)
  const docsDir = path.join(dataDir, 'documents');
  if (fs.existsSync(docsDir)) {
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      for (const fname of ['doc.json', 'notes.json', 'bilingual.md']) {
        const full = path.join(docsDir, entry.name, fname);
        if (fs.existsSync(full)) {
          out.push(`documents/${entry.name}/${fname}`);
        }
      }
    }
  }
  return out;
}

export async function pushLibraryToWebDav(override?: Partial<WebDavConfig>): Promise<{
  ok: boolean;
  uploadedCount: number;
  skippedCount: number;
  totalBytes: number;
  syncedAt: string;
}> {
  const s = getSettings();
  const baseUrl = normalizeWebDavUrl(override?.url || s.webdavUrl || '');
  const username = (override?.username || s.webdavUsername || '').trim();
  const password = (override?.password || s.webdavPassword || '').trim();
  if (!baseUrl || !username || !password) {
    throw new Error('請先在「設定 → 雲端與同步」完成 WebDAV 連線設定。');
  }

  const auth = buildAuthHeader(username, password);
  const dataDir = getDataDir();
  const relFiles = collectSyncRelativeFiles(dataDir);

  // Ensure root & documents folders exist
  await fetch(`${baseUrl}/`, { method: 'MKCOL', headers: { Authorization: auth } }).catch(() => null);
  const createdDirs = new Set<string>();

  let uploadedCount = 0;
  let skippedCount = 0;
  let totalBytes = 0;

  // Upload a manifest file so pull knows exact document list without fragile XML parsing
  const manifest = {
    version: 1,
    updatedAt: new Date().toISOString(),
    files: relFiles,
  };

  for (const rel of relFiles) {
    const dirPart = path.posix.dirname(rel);
    if (dirPart && dirPart !== '.' && !createdDirs.has(dirPart)) {
      await ensureRemoteDir(baseUrl, dirPart, auth);
      createdDirs.add(dirPart);
    }
    const fullPath = path.join(dataDir, rel);
    const bytes = fs.readFileSync(fullPath);
    const remotePath = rel
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const resp = await fetch(`${baseUrl}/${remotePath}`, {
      method: 'PUT',
      headers: {
        Authorization: auth,
        'Content-Type': rel.endsWith('.json') ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8',
      },
      body: bytes,
    });
    if (resp.ok || resp.status === 201 || resp.status === 204) {
      uploadedCount += 1;
      totalBytes += bytes.length;
    } else {
      skippedCount += 1;
    }
  }

  await fetch(`${baseUrl}/vyutpatti_webdav_manifest.json`, {
    method: 'PUT',
    headers: { Authorization: auth, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(manifest, null, 2),
  });

  const syncedAt = new Date().toISOString();
  saveSettings({ webdavLastSyncAt: syncedAt });
  return { ok: true, uploadedCount, skippedCount, totalBytes, syncedAt };
}

export async function pullLibraryFromWebDav(override?: Partial<WebDavConfig>): Promise<{
  ok: boolean;
  downloadedCount: number;
  skippedCount: number;
  totalBytes: number;
  syncedAt: string;
}> {
  const s = getSettings();
  const baseUrl = normalizeWebDavUrl(override?.url || s.webdavUrl || '');
  const username = (override?.username || s.webdavUsername || '').trim();
  const password = (override?.password || s.webdavPassword || '').trim();
  if (!baseUrl || !username || !password) {
    throw new Error('請先在「設定 → 雲端與同步」完成 WebDAV 連線設定。');
  }

  const auth = buildAuthHeader(username, password);
  const manifestResp = await fetch(`${baseUrl}/vyutpatti_webdav_manifest.json`, {
    headers: { Authorization: auth },
  });
  if (!manifestResp.ok) {
    throw new Error(
      `WebDAV 目錄尚無同步清單（HTTP ${manifestResp.status}）。請先在已匯入文檔的裝置上點擊「上傳至 WebDAV」。`,
    );
  }
  const manifest = (await manifestResp.json()) as { files?: string[] };
  const files = Array.isArray(manifest.files) ? manifest.files : [];

  const dataDir = getDataDir();
  let downloadedCount = 0;
  let skippedCount = 0;
  let totalBytes = 0;

  for (const rel of files) {
    // Path traversal guard
    if (!rel || rel.includes('..') || path.isAbsolute(rel)) {
      skippedCount += 1;
      continue;
    }
    const remotePath = rel
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const resp = await fetch(`${baseUrl}/${remotePath}`, {
      headers: { Authorization: auth },
    });
    if (!resp.ok) {
      skippedCount += 1;
      continue;
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    const localPath = path.join(dataDir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(localPath), { recursive: true });
    fs.writeFileSync(localPath, buf);
    downloadedCount += 1;
    totalBytes += buf.length;
  }

  invalidateStorageCaches();
  const syncedAt = new Date().toISOString();
  saveSettings({ webdavLastSyncAt: syncedAt });
  return { ok: true, downloadedCount, skippedCount, totalBytes, syncedAt };
}
