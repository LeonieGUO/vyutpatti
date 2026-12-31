import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { getDataDir, writeFileAtomic } from './storage.js';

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

// Standard IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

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

interface ZipEntryInput {
  name: string;
  data: Buffer;
}

/**
 * Zero-dependency RFC-1951 PKZIP builder supporting UTF-8 filenames (bit 11).
 */
export function createZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((Math.floor(now.getSeconds() / 2)) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });
    const crc = crc32(uncompressed);

    // Local file header (30 bytes + name)
    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4); // version needed: 2.0
    localHdr.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHdr.writeUInt16LE(8, 8); // compression: deflate
    localHdr.writeUInt16LE(dosTime, 10);
    localHdr.writeUInt16LE(dosDate, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(uncompressed.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);

    localChunks.push(localHdr, nameBuf, compressed);

    // Central directory header (46 bytes + name)
    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4); // version made by
    centralHdr.writeUInt16LE(20, 6); // version needed
    centralHdr.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHdr.writeUInt16LE(8, 10); // deflate
    centralHdr.writeUInt16LE(dosTime, 12);
    centralHdr.writeUInt16LE(dosDate, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(uncompressed.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);

    centralChunks.push(centralHdr, nameBuf);
    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, eocd]);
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

export interface ExtractedZipEntry {
  name: string;
  data: Buffer;
}

/**
 * Pure-Node PKZIP parser supporting Store (0) and Deflate (8) entries with CRC-32 verification.
 */
export function extractZipEntries(buf: Buffer): ExtractedZipEntry[] {
  if (!Buffer.isBuffer(buf) || buf.length < 22) {
    throw new Error('無效的 ZIP 檔案（檔案過小或非 ZIP 格式）。');
  }
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('找不到 ZIP 目錄結尾標記（檔案可能損毀或非標準 ZIP）。');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buf.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16);
  if (totalEntries > 5000) {
    throw new Error('備份壓縮檔內含過多檔案（超過 5,000 個上限）。');
  }
  if (centralDirOffset + centralDirSize > buf.length) {
    throw new Error('ZIP 中央目錄偏移超出檔案範圍。');
  }

  const entries: ExtractedZipEntry[] = [];
  let ptr = centralDirOffset;
  let totalUncompressed = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > buf.length || buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error('ZIP 中央目錄結構損毀。');
    }
    const method = buf.readUInt16LE(ptr + 10);
    const expectedCrc = buf.readUInt32LE(ptr + 16);
    const compressedSize = buf.readUInt32LE(ptr + 20);
    const uncompressedSize = buf.readUInt32LE(ptr + 24);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);

    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue; // skip directory placeholder
    if (uncompressedSize > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`壓縮檔內單一檔案過大：${name}`);
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_BACKUP_BYTES) {
      throw new Error('解壓總體積超過安全上限（120 MB）。');
    }

    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`ZIP 本地檔頭損毀：${name}`);
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buf.length) {
      throw new Error(`ZIP 壓縮資料截斷：${name}`);
    }
    const rawSlice = buf.subarray(dataStart, dataEnd);
    let data: Buffer;
    if (method === 0) {
      data = Buffer.from(rawSlice);
    } else if (method === 8) {
      data = zlib.inflateRawSync(rawSlice);
    } else {
      throw new Error(`不支援的 ZIP 壓縮方式 (${method})：${name}`);
    }
    if (crc32(data) !== expectedCrc) {
      throw new Error(`ZIP CRC-32 校驗失敗（檔案已損毀）：${name}`);
    }
    entries.push({ name, data });
  }

  return entries;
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
