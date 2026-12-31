import * as fs from 'node:fs';
import * as path from 'node:path';
import { getDataDir, writeFileAtomic } from './storage.js';
import { createZipBuffer, extractZipEntries, type ExtractedZipEntry, type ZipEntryInput } from './zipArchiveUtils.js';

export { createZipBuffer, type ExtractedZipEntry };

const SKIP_DIRS = new Set([
  'pdfs',
  'inbox',
  'ocr_real_pairs',
  'node_modules',
  '.git',
  'tmp',
]);

const SKIP_FILES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'gloss_runtime_cache.json',
]);

const SKIP_EXTENSIONS = new Set([
  '.sqlite',
  '.sqlite-wal',
  '.sqlite-shm',
  '.db',
  '.db-wal',
  '.db-shm',
  '.tmp',
  '.pdf',
  '.zip',
  '.tar',
  '.gz',
  '.mp3',
  '.wav',
  '.m4a',
]);

const MAX_SINGLE_FILE_BYTES = 15 * 1024 * 1024;
const MAX_TOTAL_BACKUP_BYTES = 120 * 1024 * 1024;

const SECRET_FIELD_RE = /(apikey|api_key|secret|token|password|credential|cookie)/i;

function redactObjectSecrets(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactObjectSecrets(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_FIELD_RE.test(k)) {
        out[k] = typeof v === 'string' && v.trim() ? '[REDACTED]' : '';
      } else {
        out[k] = redactObjectSecrets(v);
      }
    }
    return out;
  }
  return value;
}

/**
 * Strips API keys, passwords, and tokens from `settings.json` before including
 * it in a portable backup snapshot.
 */
export function sanitizeSettingsForBackup(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson);
    const cleaned = redactObjectSecrets(parsed);
    return JSON.stringify(cleaned, null, 2);
  } catch {
    return JSON.stringify({ note: 'settings.json could not be parsed and was omitted for safety' }, null, 2);
  }
}

export interface LibraryBackupResult {
  buffer: Buffer;
  filename: string;
  fileCount: number;
  totalBytes: number;
}

export function buildLibraryBackupZip(customDataDir?: string): LibraryBackupResult {
  const rootDir = path.resolve(customDataDir || getDataDir());
  const entries: ZipEntryInput[] = [];
  let totalUncompressedBytes = 0;

  const walk = (dir: string, relPrefix: string) => {
    if (!fs.existsSync(dir)) return;
    const items = fs.readdirSync(dir, { withFileTypes: true }).toSorted((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (item.name.startsWith('.') && item.name !== '.vyutpatti') continue;
      const fullPath = path.join(dir, item.name);
      const relPath = relPrefix ? `${relPrefix}/${item.name}` : item.name;
      if (item.isDirectory()) {
        if (SKIP_DIRS.has(item.name)) continue;
        walk(fullPath, relPath);
      } else if (item.isFile()) {
        if (SKIP_FILES.has(item.name)) continue;
        const ext = path.extname(item.name).toLowerCase();
        if (SKIP_EXTENSIONS.has(ext)) continue;
        const stat = fs.statSync(fullPath);
        if (stat.size > MAX_SINGLE_FILE_BYTES) continue;
        if (totalUncompressedBytes + stat.size > MAX_TOTAL_BACKUP_BYTES) continue;

        let data: Buffer;
        if (relPath === 'settings.json') {
          const sanitized = sanitizeSettingsForBackup(fs.readFileSync(fullPath, 'utf8'));
          data = Buffer.from(sanitized, 'utf8');
        } else {
          data = fs.readFileSync(fullPath);
        }
        entries.push({ name: relPath, data });
        totalUncompressedBytes += data.length;
      }
    }
  };

  walk(rootDir, '');

  const manifest = {
    app: 'vyutpatti',
    format: 'vyutpatti-library-snapshot-v1',
    createdAt: new Date().toISOString(),
    fileCount: entries.length,
    totalUncompressedBytes,
    secretsRedacted: true,
    note: 'API keys, tokens, and passwords in settings.json are automatically redacted. Large raw PDFs and SQLite caches are excluded.',
  };
  entries.unshift({
    name: 'backup_manifest.json',
    data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'),
  });

  const buffer = createZipBuffer(entries);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  return {
    buffer,
    filename: `vyutpatti-library-backup-${stamp}.zip`,
    fileCount: entries.length,
    totalBytes: buffer.length,
  };
}

function isSafeBackupRelPath(rawName: string): boolean {
  if (!rawName || rawName.includes('\0') || rawName.includes('\\')) return false;
  if (rawName.startsWith('/') || /^[A-Za-z]:/.test(rawName)) return false;
  const segments = rawName.split('/');
  if (segments.some((s) => !s || s === '.' || s === '..')) return false;
  if (SKIP_DIRS.has(segments[0])) return false;
  const base = segments[segments.length - 1];
  if (SKIP_FILES.has(base)) return false;
  const ext = path.extname(base).toLowerCase();
  if (SKIP_EXTENSIONS.has(ext)) return false;
  return true;
}

function mergeRestoredSettingsPreservingSecrets(existingRaw: string | null, incomingRaw: string): string {
  const incoming = JSON.parse(incomingRaw) as Record<string, unknown>;
  if (!existingRaw) {
    // Strip `[REDACTED]` placeholders so fresh installs don't store literal `[REDACTED]`
    const clean = (obj: Record<string, unknown>): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (SECRET_FIELD_RE.test(k) && v === '[REDACTED]') out[k] = '';
        else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = clean(v as Record<string, unknown>);
        else out[k] = v;
      }
      return out;
    };
    return JSON.stringify(clean(incoming), null, 2);
  }
  const existing = JSON.parse(existingRaw) as Record<string, unknown>;
  const mergeObj = (
    cur: Record<string, unknown>,
    next: Record<string, unknown>,
  ): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...cur };
    for (const [k, v] of Object.entries(next)) {
      if (SECRET_FIELD_RE.test(k)) {
        if (v === '[REDACTED]' || v === '' || v === null || v === undefined) {
          out[k] = cur[k] ?? '';
        } else {
          out[k] = v;
        }
      } else if (
        v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        cur[k] &&
        typeof cur[k] === 'object' &&
        !Array.isArray(cur[k])
      ) {
        out[k] = mergeObj(cur[k] as Record<string, unknown>, v as Record<string, unknown>);
      } else {
        out[k] = v;
      }
    }
    return out;
  };
  return JSON.stringify(mergeObj(existing, incoming), null, 2);
}

export interface LibraryRestoreResult {
  ok: true;
  dryRun: boolean;
  restoredCount: number;
  skippedCount: number;
  files: string[];
  manifest?: Record<string, unknown>;
}

/**
 * Safely restores a Vyutpatti ZIP snapshot into `targetDataDir` with strict
 * Zip-Slip path containment and secret preservation for `settings.json`.
 */
export function restoreLibraryBackupZip(
  zipBuffer: Buffer,
  customDataDir?: string,
  opts?: { dryRun?: boolean },
): LibraryRestoreResult {
  const rootDir = path.resolve(customDataDir || getDataDir());
  const dryRun = Boolean(opts?.dryRun);
  const extracted = extractZipEntries(zipBuffer);

  let manifest: Record<string, unknown> | undefined;
  const files: string[] = [];
  let skippedCount = 0;

  for (const entry of extracted) {
    if (entry.name === 'backup_manifest.json') {
      try {
        manifest = JSON.parse(entry.data.toString('utf8')) as Record<string, unknown>;
      } catch {
        // ignore invalid manifest
      }
      continue;
    }
    if (!isSafeBackupRelPath(entry.name)) {
      if (entry.name.includes('..') || entry.name.startsWith('/') || entry.name.includes('\\')) {
        throw new Error(`偵測到不安全的壓縮檔路徑（Zip-Slip 防護已攔截）：${entry.name}`);
      }
      skippedCount += 1;
      continue;
    }

    const destPath = path.resolve(rootDir, entry.name);
    if (!destPath.startsWith(rootDir + path.sep)) {
      throw new Error(`偵測到越界路徑（Zip-Slip 防護已攔截）：${entry.name}`);
    }

    if (!dryRun) {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      if (entry.name === 'settings.json') {
        const existingRaw = fs.existsSync(destPath) ? fs.readFileSync(destPath, 'utf8') : null;
        const merged = mergeRestoredSettingsPreservingSecrets(existingRaw, entry.data.toString('utf8'));
        writeFileAtomic(destPath, merged);
      } else {
        writeFileAtomic(destPath, entry.data);
      }
    }
    files.push(entry.name);
  }

  return {
    ok: true,
    dryRun,
    restoredCount: files.length,
    skippedCount,
    files,
    manifest,
  };
}
