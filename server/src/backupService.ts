import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { getDataDir } from './storage.js';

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
    const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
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
