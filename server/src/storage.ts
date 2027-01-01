import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as zlib from 'node:zlib';
import { exportBilingualMarkdown } from './bilingualParser.js';
import {
  buildFastCloudStorageStats,
  computeStorageStatsAsync,
  type StorageStatsResult,
} from './cloudWarmup.js';
import { createNishidaSampleDocument, createSampleDocument } from './sampleData.js';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type DocumentRecord,
  type DocumentSummary,
  type FolderRecord,
  type KbSession,
  type LiteratureReviewRecord,
  type NotesMap,
  type OutlineItem,
  type ReadingProgress,
  type StandaloneNote,
  type TagRecord,
} from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_DATA_DIR = path.join(PROJECT_ROOT, 'data');
const POINTER_PATH = path.join(PROJECT_ROOT, '.vyutpatti_data_dir.json');

/**
 * Atomically writes a file by flushing to a sibling temp file first and renaming into place.
 * Prevents truncated/corrupted JSON when `Vyutpatti-Library/` is synced by Google Drive / iCloud.
 */
export function writeFileAtomic(filePath: string, data: string | Uint8Array): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
  try {
    if (typeof data === 'string') {
      fs.writeFileSync(tmpPath, data, 'utf-8');
    } else {
      fs.writeFileSync(tmpPath, data);
    }
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function writeJsonAtomic(filePath: string, value: unknown, indent = 2): void {
  const text = indent > 0 ? JSON.stringify(value, null, indent) : JSON.stringify(value);
  writeFileAtomic(filePath, text);
}

const fileWriteLockChains = new Map<string, Promise<unknown>>();

/**
 * Serializes concurrent async read-modify-write operations targeting the same file path
 * so parallel HTTP requests cannot silently overwrite each other's updates (lost-update race).
 */
export function withFileWriteLock<T>(filePath: string, fn: () => Promise<T> | T): Promise<T> {
  const key = path.resolve(filePath);
  const prev = fileWriteLockChains.get(key) || Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(() => fn());
  const cleanup = next.finally(() => {
    if (fileWriteLockChains.get(key) === cleanup) {
      fileWriteLockChains.delete(key);
    }
  });
  fileWriteLockChains.set(key, cleanup);
  return next;
}

type StorageChangeKind =
  | 'documents'
  | 'document'
  | 'notes'
  | 'standalone_notes'
  | 'folders'
  | 'settings'
  | 'kb'
  | 'all';

let onStorageChanged: ((kind: StorageChangeKind, docId?: string) => void) | null = null;

export function setStorageChangeListener(
  listener: (kind: StorageChangeKind, docId?: string) => void,
): void {
  onStorageChanged = listener;
}

function emitChange(kind: StorageChangeKind, docId?: string): void {
  try {
    onStorageChanged?.(kind, docId);
  } catch {
    // never break persistence on listener error
  }
}

export function getDataDir(): string {
  if (process.env.VYUTPATTI_DATA_DIR?.trim()) {
    return path.resolve(process.env.VYUTPATTI_DATA_DIR.trim());
  }
  if (fs.existsSync(POINTER_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(POINTER_PATH, 'utf-8')) as { dataDir?: string };
      if (parsed.dataDir && typeof parsed.dataDir === 'string' && parsed.dataDir.trim()) {
        return path.resolve(parsed.dataDir.trim());
      }
    } catch {
      // ignore corrupted pointer
    }
  }
  return DEFAULT_DATA_DIR;
}

function getDocsDir(): string {
  return path.join(getDataDir(), 'documents');
}
function getSettingsPath(): string {
  return path.join(getDataDir(), 'settings.json');
}
function getFoldersPath(): string {
  return path.join(getDataDir(), 'folders.json');
}
function getTagsPath(): string {
  return path.join(getDataDir(), 'tags.json');
}
function getKbSessionsPath(): string {
  return path.join(getDataDir(), 'kb_sessions.json');
}
function getStandaloneNotesPath(): string {
  return path.join(getDataDir(), 'standalone_notes.json');
}
function getLiteratureReviewsPath(): string {
  return path.join(getDataDir(), 'literature_reviews.json');
}
function getDocumentsIndexPath(): string {
  return path.join(getDataDir(), 'documents_index.json');
}

// =============================================================================
// High-Performance In-Memory + Persistent Disk Index Cache (Critical for Cloud Run gcsfuse)
// =============================================================================
interface DocumentIndexEntry {
  summary: DocumentSummary;
  docMtimeMs: number;
  docSize: number;
  notesMtimeMs: number;
  notesSize: number;
}

interface DocumentsIndexFile {
  version: 1;
  entries: Record<string, DocumentIndexEntry>;
}

const MAX_CACHED_DOCS = 20;
const CLOUD_CACHE_TTL_MS = 25_000;
const STORAGE_STATS_TTL_MS = 60_000;
const CLOUD_STORAGE_STATS_TTL_MS = 5 * 60_000;

let cacheActiveDir: string | null = null;
let ensuredDirPath: string | null = null;
let docIndexCache: { entries: Record<string, DocumentIndexEntry>; loadedAtMs: number } | null = null;
const docRecordLru = new Map<string, { doc: DocumentRecord; mtimeMs: number; size: number; cachedAtMs: number }>();
const notesLru = new Map<string, { notes: NotesMap; mtimeMs: number; size: number; cachedAtMs: number }>();
let settingsCache: { value: AppSettings; mtimeMs: number; size: number; cachedAtMs: number } | null = null;
let foldersCache: { value: FolderRecord[]; mtimeMs: number; size: number; cachedAtMs: number } | null = null;
let tagsCache: { value: TagRecord[]; mtimeMs: number; size: number; cachedAtMs: number } | null = null;
let standaloneNotesCache: { value: StandaloneNote[]; mtimeMs: number; size: number; cachedAtMs: number } | null = null;
let storageStatsCache: { value: StorageStatsResult; cachedAtMs: number } | null = null;
let storageStatsRefreshInFlight = false;

function isCloudEnv(): boolean {
  return Boolean(process.env.K_SERVICE);
}

export function invalidateStorageCaches(): void {
  ensuredDirPath = null;
  docIndexCache = null;
  docRecordLru.clear();
  notesLru.clear();
  settingsCache = null;
  foldersCache = null;
  tagsCache = null;
  standaloneNotesCache = null;
  storageStatsCache = null;
}

function syncCacheDir(): string {
  const dir = getDataDir();
  if (cacheActiveDir !== dir) {
    invalidateStorageCaches();
    cacheActiveDir = dir;
  }
  return dir;
}

function safeFileStamp(filePath: string): { exists: boolean; mtimeMs: number; size: number } {
  try {
    const st = fs.statSync(filePath);
    return { exists: true, mtimeMs: Math.floor(st.mtimeMs), size: st.size };
  } catch {
    return { exists: false, mtimeMs: 0, size: 0 };
  }
}

function lruSet<T>(map: Map<string, T>, key: string, val: T, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  if (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

function buildDocumentSummary(doc: DocumentRecord, notes: NotesMap): DocumentSummary {
  const noteCount = Object.values(notes).reduce(
    (acc, t) => acc + Math.ceil((t.messages?.length || 0) / 2),
    0,
  );
  const userNoteCount = doc.paragraphs.filter((p) => Boolean(p.userNote?.trim())).length;
  const bookmarkCount = doc.paragraphs.filter((p) => p.bookmarked).length;

  return {
    id: doc.id,
    title: doc.title,
    authors: doc.authors,
    citation: doc.citation,
    sourceLang: doc.sourceLang,
    domain: doc.domain,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    folderId: doc.folderId,
    sortOrder: doc.sortOrder,
    sourceUrl: doc.sourceUrl,
    cloudSyncedAt: doc.cloudSyncedAt,
    originType: doc.originType,
    paragraphCount: doc.paragraphs.length,
    noteCount,
    userNoteCount,
    bookmarkCount,
    pdfInfo: doc.pdfInfo,
    textQueue: doc.textQueue
      ? {
          totalSections: doc.textQueue.totalSections,
          translatedSections: doc.textQueue.translatedSections,
          remainingCount: doc.textQueue.remainingSections.length,
        }
      : undefined,
    readingProgress: doc.readingProgress,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function loadDiskDocumentsIndex(): Record<string, DocumentIndexEntry> {
  const idxPath = getDocumentsIndexPath();
  if (!fs.existsSync(idxPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(idxPath, 'utf-8')) as Partial<DocumentsIndexFile>;
    if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === 'object') {
      return parsed.entries;
    }
  } catch {
    // ignore corrupt index and rebuild cleanly
  }
  return {};
}

function persistDocumentsIndex(entries: Record<string, DocumentIndexEntry>): void {
  try {
    const payload: DocumentsIndexFile = { version: 1, entries };
    writeJsonAtomic(getDocumentsIndexPath(), payload, 0);
  } catch {
    // non-fatal if filesystem is temporarily read-only
  }
}

function updateSingleDocumentIndex(doc: DocumentRecord, notes?: NotesMap): void {
  syncCacheDir();
  const dir = docDir(doc.id);
  const dStamp = safeFileStamp(path.join(dir, 'doc.json'));
  const nStamp = safeFileStamp(path.join(dir, 'notes.json'));
  const resolvedNotes = notes ?? getNotes(doc.id);
  const summary = buildDocumentSummary(doc, resolvedNotes);
  const entries = docIndexCache ? { ...docIndexCache.entries } : loadDiskDocumentsIndex();
  entries[doc.id] = {
    summary,
    docMtimeMs: dStamp.mtimeMs,
    docSize: dStamp.size,
    notesMtimeMs: nStamp.mtimeMs,
    notesSize: nStamp.size,
  };
  docIndexCache = { entries, loadedAtMs: Date.now() };
  persistDocumentsIndex(entries);
}

function removeSingleDocumentIndex(id: string): void {
  syncCacheDir();
  const entries = docIndexCache ? { ...docIndexCache.entries } : loadDiskDocumentsIndex();
  if (id in entries) {
    delete entries[id];
    docIndexCache = { entries, loadedAtMs: Date.now() };
    persistDocumentsIndex(entries);
  }
}

export const ADVISOR_BLOGS_FOLDER_ID = 'folder-advisor-blogs';

export interface DetectedCloudDrive {
  provider: 'google-drive' | 'icloud' | 'nutstore' | 'baidu-netdisk' | 'aliyun-drive' | 'onedrive';
  label: string;
  mountPath: string;
  suggestedPath: string;
}

export function detectCloudDrives(): DetectedCloudDrive[] {
  const results: DetectedCloudDrive[] = [];
  const home = os.homedir();
  const cloudStorage = path.join(home, 'Library', 'CloudStorage');

  if (fs.existsSync(cloudStorage)) {
    try {
      const entries = fs.readdirSync(cloudStorage, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const full = path.join(cloudStorage, entry.name);
        if (/^GoogleDrive/i.test(entry.name)) {
          // Find "My Drive" or localized equivalent inside Google Drive mount
          let base = full;
          for (const candidate of ['My Drive', '我的雲端硬碟', '我的云端硬盘']) {
            const sub = path.join(full, candidate);
            if (fs.existsSync(sub)) {
              base = sub;
              break;
            }
          }
          results.push({
            provider: 'google-drive',
            label: `Google Drive (${entry.name.replace(/^GoogleDrive-?/i, '') || '雲端硬碟'})`,
            mountPath: base,
            suggestedPath: path.join(base, 'Vyutpatti-Library'),
          });
        } else if (/^iCloud/i.test(entry.name)) {
          results.push({
            provider: 'icloud',
            label: `iCloud Drive (${entry.name})`,
            mountPath: full,
            suggestedPath: path.join(full, 'Vyutpatti-Library'),
          });
        }
      }
    } catch {
      // ignore permission errors
    }
  }

  // Windows Google Drive for Desktop virtual drives (G:\My Drive, H:\My Drive, etc.)
  if (process.platform === 'win32') {
    for (const letter of ['G', 'H', 'I', 'D', 'E', 'F']) {
      for (const subName of ['My Drive', '我的雲端硬碟', '我的云端硬盘']) {
        const candidate = `${letter}:\\${subName}`;
        try {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
            results.push({
              provider: 'google-drive',
              label: `Google Drive (${letter}:\\${subName})`,
              mountPath: candidate,
              suggestedPath: path.join(candidate, 'Vyutpatti-Library'),
            });
            break;
          }
        } catch {
          // ignore inaccessible drive letter
        }
      }
    }
  }

  // Legacy ~/Google Drive mount
  const legacyGDrive = path.join(home, 'Google Drive');
  if (fs.existsSync(legacyGDrive) && !results.some((r) => r.provider === 'google-drive')) {
    results.push({
      provider: 'google-drive',
      label: 'Google Drive (傳統目錄)',
      mountPath: legacyGDrive,
      suggestedPath: path.join(legacyGDrive, 'Vyutpatti-Library'),
    });
  }

  // China-mainland & universal desktop cloud sync drives (Nutstore 堅果雲, OneDrive, Baidu Netdisk, Aliyun Drive)
  const domesticCandidates: Array<{
    provider: DetectedCloudDrive['provider'];
    label: string;
    paths: string[];
  }> = [
    {
      provider: 'nutstore',
      label: '堅果雲 Nutstore',
      paths: [
        path.join(home, 'Nutstore Files'),
        path.join(home, '我的坚果云'),
        path.join(home, '我的堅果雲'),
        path.join(home, 'Documents', 'Nutstore Files'),
        path.join(home, 'Documents', '我的坚果云'),
      ],
    },
    {
      provider: 'onedrive',
      label: 'OneDrive（中／外通用同步盤）',
      paths: [
        path.join(home, 'OneDrive'),
        path.join(home, 'Library', 'CloudStorage', 'OneDrive-Personal'),
      ],
    },
    {
      provider: 'baidu-netdisk',
      label: '百度網盤同步空間',
      paths: [
        path.join(home, 'BaiduNetdisk'),
        path.join(home, '百度网盘'),
        path.join(home, 'Documents', 'BaiduNetdisk'),
      ],
    },
    {
      provider: 'aliyun-drive',
      label: '阿里雲盤同步目錄',
      paths: [
        path.join(home, 'AliyunDrive'),
        path.join(home, '阿里云盘'),
      ],
    },
  ];
  for (const cand of domesticCandidates) {
    for (const p of cand.paths) {
      try {
        if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
          results.push({
            provider: cand.provider,
            label: cand.label,
            mountPath: p,
            suggestedPath: path.join(p, 'Vyutpatti-Library'),
          });
          break;
        }
      } catch {
        // ignore inaccessible folder
      }
    }
  }

  return results;
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      // Copy if destination does not exist or source is newer
      let shouldCopy = !fs.existsSync(destPath);
      if (!shouldCopy) {
        const sStat = fs.statSync(srcPath);
        const dStat = fs.statSync(destPath);
        if (sStat.mtimeMs > dStat.mtimeMs) shouldCopy = true;
      }
      if (shouldCopy) {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  }
}

export function switchDataDirectory(
  rawTargetDir: string,
  options?: { migrateExisting?: boolean; cleanOldLocalPdfs?: boolean },
): {
  previousDir: string;
  currentDir: string;
  migrated: boolean;
} {
  const expanded = rawTargetDir.trim().replace(/^~(?=\/|$)/, os.homedir());
  if (!expanded) {
    throw new Error('請輸入有效的資料夾路徑。');
  }
  const targetDir = path.resolve(expanded);
  const previousDir = getDataDir();

  // Ensure target is creatable and writable
  fs.mkdirSync(targetDir, { recursive: true });
  const probeFile = path.join(targetDir, '.vyutpatti_write_test');
  fs.writeFileSync(probeFile, 'ok', 'utf-8');
  fs.unlinkSync(probeFile);

  let migrated = false;
  if (options?.migrateExisting !== false && targetDir !== previousDir && fs.existsSync(previousDir)) {
    const itemsToCopy = [
      'documents',
      'folders.json',
      'settings.json',
      'kb_sessions.json',
      'dw_blogs_cache.json',
      'standalone_notes.json',
      'usage_log.json',
    ];
    for (const item of itemsToCopy) {
      const src = path.join(previousDir, item);
      const dst = path.join(targetDir, item);
      if (!fs.existsSync(src)) continue;
      const stat = fs.statSync(src);
      if (stat.isDirectory()) {
        copyDirRecursive(src, dst);
      } else if (stat.isFile()) {
        if (!fs.existsSync(dst)) {
          fs.copyFileSync(src, dst);
        }
      }
    }
    migrated = true;

    if (options?.cleanOldLocalPdfs && previousDir === DEFAULT_DATA_DIR) {
      // Free old local copies of documents once safely migrated to cloud folder
      const oldDocs = path.join(previousDir, 'documents');
      if (fs.existsSync(oldDocs)) {
        fs.rmSync(oldDocs, { recursive: true, force: true });
      }
    }
  }

  writeJsonAtomic(POINTER_PATH, {
    dataDir: targetDir,
    updatedAt: new Date().toISOString(),
  });
  invalidateStorageCaches();
  ensureDataDirs();
  emitChange('all');

  return { previousDir, currentDir: targetDir, migrated };
}

function defaultFolders(): FolderRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'folder-tangut-studies',
      name: 'Tangut Studies',
      createdAt: now,
      links: [],
    },
    {
      id: 'folder-tibetan-sanskrit',
      name: 'Tibetan & Sanskrit Philology',
      createdAt: now,
      links: [],
    },
  ];
}

/**
 * Returns true ONLY when the active library's folders.json explicitly contains the
 * private advisor blogs folder (`folder-dw-blogs`). Fresh public clones return false
 * so private/internal DW's Blogs feeds are never exposed or synced for other users.
 */
export function hasPrivateDwBlogsFolder(): boolean {
  const fp = getFoldersPath();
  if (!fs.existsSync(fp)) return false;
  try {
    const raw = JSON.parse(fs.readFileSync(fp, 'utf-8')) as FolderRecord[];
    return Array.isArray(raw) && raw.some((f) => f && f.id === ADVISOR_BLOGS_FOLDER_ID);
  } catch {
    return false;
  }
}

export function getFolders(): FolderRecord[] {
  ensureDataDirs();
  syncCacheDir();
  const fp = getFoldersPath();
  if (foldersCache) {
    if (isCloudEnv() && Date.now() - foldersCache.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      return foldersCache.value;
    }
    const st = safeFileStamp(fp);
    if (st.exists && st.mtimeMs === foldersCache.mtimeMs && st.size === foldersCache.size) {
      foldersCache.cachedAtMs = Date.now();
      return foldersCache.value;
    }
  }
  if (!fs.existsSync(fp)) {
    const seeded = defaultFolders();
    saveFolders(seeded);
    return seeded;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(fp, 'utf-8')) as FolderRecord[];
    if (!Array.isArray(raw)) {
      const seeded = defaultFolders();
      saveFolders(seeded);
      return seeded;
    }
    let migrated = false;
    const normalized = raw.map((f) => {
      if (f.id === ADVISOR_BLOGS_FOLDER_ID && f.name === '導師博客') {
        migrated = true;
        return { ...f, name: "DW's Blogs", links: Array.isArray(f.links) ? f.links : [] };
      }
      return {
        ...f,
        links: Array.isArray(f.links) ? f.links : [],
      };
    });
    if (migrated) saveFolders(normalized);
    const st = safeFileStamp(fp);
    foldersCache = { value: normalized, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
    return normalized;
  } catch (err) {
    console.warn('[storage] Transient error reading folders.json; preserving existing file:', err);
    if (foldersCache) return foldersCache.value;
    if (fs.existsSync(fp)) return defaultFolders();
    const seeded = defaultFolders();
    try {
      saveFolders(seeded);
    } catch {
      // ignore transient cloud FS write failure
    }
    return seeded;
  }
}

export function saveFolders(folders: FolderRecord[]): FolderRecord[] {
  ensureDataDirs();
  syncCacheDir();
  const fp = getFoldersPath();
  writeJsonAtomic(fp, folders);
  const st = safeFileStamp(fp);
  foldersCache = { value: folders, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
  emitChange('folders');
  return folders;
}

function defaultTags(): TagRecord[] {
  const now = new Date().toISOString();
  return [
    { id: 'tag-tangut-buddhism', name: '西夏佛教', starred: true, color: 'gold', createdAt: now },
    { id: 'tag-tibetan-grammar', name: '藏地聲明學', starred: true, color: 'emerald', createdAt: now },
    { id: 'tag-rgyalrong-ling', name: '嘉絨語語言學', starred: true, color: 'indigo', createdAt: now },
    { id: 'tag-tibetan-ling', name: '藏語語言學', starred: true, color: 'teal', createdAt: now },
    { id: 'tag-nyingma', name: '藏傳佛教-寧瑪派', starred: true, color: 'crimson', createdAt: now },
  ];
}

export function getTags(): TagRecord[] {
  ensureDataDirs();
  syncCacheDir();
  const tp = getTagsPath();
  if (tagsCache) {
    if (isCloudEnv() && Date.now() - tagsCache.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      return tagsCache.value;
    }
    const st = safeFileStamp(tp);
    if (st.exists && st.mtimeMs === tagsCache.mtimeMs && st.size === tagsCache.size) {
      tagsCache.cachedAtMs = Date.now();
      return tagsCache.value;
    }
  }
  if (!fs.existsSync(tp)) {
    const seeded = defaultTags();
    saveTags(seeded);
    return seeded;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(tp, 'utf-8')) as TagRecord[];
    if (!Array.isArray(raw)) {
      const seeded = defaultTags();
      saveTags(seeded);
      return seeded;
    }
    const sorted = raw.toSorted((a, b) => {
      const sa = a.starred ? 0 : 1;
      const sb = b.starred ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
    const st = safeFileStamp(tp);
    tagsCache = { value: sorted, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
    return sorted;
  } catch (err) {
    console.warn('[storage] Transient error reading tags.json; preserving existing file:', err);
    if (tagsCache) return tagsCache.value;
    if (fs.existsSync(tp)) return defaultTags();
    const seeded = defaultTags();
    try {
      saveTags(seeded);
    } catch {
      // ignore transient cloud FS write failure
    }
    return seeded;
  }
}

export function saveTags(tags: TagRecord[]): TagRecord[] {
  ensureDataDirs();
  syncCacheDir();
  const tp = getTagsPath();
  writeJsonAtomic(tp, tags);
  const st = safeFileStamp(tp);
  tagsCache = { value: tags, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
  emitChange('folders');
  return tags;
}

export function ensureTagsRegistered(tagNames: string[]): TagRecord[] {
  const clean = Array.from(
    new Set(tagNames.map((t) => t.replace(/^#+/, '').trim()).filter(Boolean)),
  );
  const existing = getTags();
  const byName = new Set(existing.map((t) => t.name.toLowerCase()));
  let changed = false;
  const now = new Date().toISOString();
  for (const name of clean) {
    if (!byName.has(name.toLowerCase())) {
      existing.push({
        id: `tag-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        starred: false,
        color: 'gold',
        createdAt: now,
      });
      byName.add(name.toLowerCase());
      changed = true;
    }
  }
  return changed ? saveTags(existing) : existing;
}

export function ensureDataDirs(): void {
  const active = syncCacheDir();
  if (ensuredDirPath === active) {
    if (isCloudEnv() || fs.existsSync(path.join(active, 'documents'))) {
      return;
    }
  }
  fs.mkdirSync(getDocsDir(), { recursive: true });
  fs.mkdirSync(path.join(active, 'inbox'), { recursive: true });
  ensuredDirPath = active;
}

export function getInboxDir(): string {
  const dir = path.join(getDataDir(), 'inbox');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getLanUrls(port: number): string[] {
  const urls: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${port}`);
      }
    }
  }
  return Array.from(new Set(urls));
}

function docDir(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(getDocsDir(), safeId);
}

export function seedSampleIfEmpty(): void {
  ensureDataDirs();
  const docsDir = getDocsDir();
  const hasAnyDoc = fs.readdirSync(docsDir).some((name) => {
    const full = path.join(docsDir, name);
    try {
      return fs.statSync(full).isDirectory() && fs.existsSync(path.join(full, 'doc.json'));
    } catch {
      return false;
    }
  });

  if (!hasAnyDoc) {
    const nishida = createNishidaSampleDocument();
    if (nishida) {
      saveDocument(nishida.doc);
      saveNotes(nishida.doc.id, nishida.notes);
    }
    const { doc, notes } = createSampleDocument();
    saveDocument(doc);
    saveNotes(doc.id, notes);
  }

  // Seed bundled Juyongguan, Suijin, Ezang 15 & tinbreaker/tangut-text corpora on fresh installations
  if (process.env.VYUTPATTI_SKIP_STARTER_SEED !== '1') {
    const glossCachePath = path.join(getDataDir(), 'gloss_cache.json');
    const starterCorpusPath = path.join(
      PROJECT_ROOT,
      'server',
      'philology',
      'starter-data',
      'juyongguan_gloss_corpus.json',
    );
    const starterSuijinPath = path.join(
      PROJECT_ROOT,
      'server',
      'philology',
      'starter-data',
      'suijin_gloss_corpus.json',
    );
    const starterEzang15Path = path.join(
      PROJECT_ROOT,
      'server',
      'philology',
      'starter-data',
      'ezang15_gloss_corpus.json',
    );
    const starterTinbreakerGzPath = path.join(
      PROJECT_ROOT,
      'server',
      'philology',
      'starter-data',
      'tinbreaker_tangut_text_corpus.json.gz',
    );
    const starterTinbreakerPath = path.join(
      PROJECT_ROOT,
      'server',
      'philology',
      'starter-data',
      'tinbreaker_tangut_text_corpus.json',
    );
    if (!fs.existsSync(glossCachePath) && fs.existsSync(starterCorpusPath)) {
      try {
        const merged = JSON.parse(fs.readFileSync(starterCorpusPath, 'utf-8')) as Record<string, unknown>;
        const extraSources = [
          starterSuijinPath,
          starterEzang15Path,
          fs.existsSync(starterTinbreakerGzPath) ? starterTinbreakerGzPath : starterTinbreakerPath,
        ];
        for (const extraPath of extraSources) {
          if (fs.existsSync(extraPath)) {
            const rawText = extraPath.endsWith('.gz')
              ? zlib.gunzipSync(fs.readFileSync(extraPath)).toString('utf-8')
              : fs.readFileSync(extraPath, 'utf-8');
            const extraMap = JSON.parse(rawText) as Record<string, unknown>;
            Object.assign(merged, extraMap);
          }
        }
        writeJsonAtomic(glossCachePath, merged);
      } catch (err) {
        console.warn('[Starter Corpus] Failed to seed bundled starter corpora:', err);
      }
    }
  }
}

export function getSettings(): AppSettings {
  ensureDataDirs();
  syncCacheDir();
  const sp = getSettingsPath();
  if (settingsCache) {
    if (isCloudEnv() && Date.now() - settingsCache.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      return settingsCache.value;
    }
    const st = safeFileStamp(sp);
    if (st.exists && st.mtimeMs === settingsCache.mtimeMs && st.size === settingsCache.size) {
      settingsCache.cachedAtMs = Date.now();
      return settingsCache.value;
    }
  }
  if (!fs.existsSync(sp)) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(sp, 'utf-8')) as Partial<AppSettings>;
    const resolved: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...raw,
      customFonts: {
        ...DEFAULT_SETTINGS.customFonts,
        ...raw.customFonts,
      },
    };
    const st = safeFileStamp(sp);
    settingsCache = { value: resolved, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
    return resolved;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  ensureDataDirs();
  syncCacheDir();
  const current = getSettings();
  const next: AppSettings = {
    ...current,
    ...partial,
    customFonts: {
      ...current.customFonts,
      ...partial.customFonts,
    },
  };
  const sp = getSettingsPath();
  writeJsonAtomic(sp, next);
  const st = safeFileStamp(sp);
  settingsCache = { value: next, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
  emitChange('settings');
  return next;
}

export function resolveApiKey(): string | undefined {
  const settings = getSettings();
  const key =
    settings.apiKey?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    process.env.GOOGLE_API_KEY?.trim();
  return key || undefined;
}

export function listDocuments(): DocumentSummary[] {
  ensureDataDirs();
  syncCacheDir();
  const cloud = isCloudEnv();

  // Fast path: in-memory warm cache on Cloud Run (invalidated immediately on any mutation)
  if (cloud && docIndexCache && Date.now() - docIndexCache.loadedAtMs < CLOUD_CACHE_TTL_MS) {
    return Object.values(docIndexCache.entries)
      .map((e) => e.summary)
      .toSorted((a, b) => {
        const aOrder = typeof a.sortOrder === 'number' ? a.sortOrder : -1;
        const bOrder = typeof b.sortOrder === 'number' ? b.sortOrder : -1;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }

  const docsDir = getDocsDir();
  const dirs = fs.readdirSync(docsDir);
  const existingEntries: Record<string, DocumentIndexEntry> = docIndexCache
    ? { ...docIndexCache.entries }
    : loadDiskDocumentsIndex();
  const nextEntries: Record<string, DocumentIndexEntry> = {};
  let indexDirty = false;

  for (const name of dirs) {
    const cached = existingEntries[name];

    // On Cloud Run gcsfuse, trust persistent documents_index.json for known folders to avoid 130+ sequential GCS RPCs
    if (cloud && cached && cached.summary && cached.summary.id === name) {
      nextEntries[name] = cached;
      continue;
    }

    const dPath = path.join(docsDir, name, 'doc.json');
    const dStamp = safeFileStamp(dPath);
    if (!dStamp.exists) continue;
    const nPath = path.join(docsDir, name, 'notes.json');
    const nStamp = safeFileStamp(nPath);

    if (
      cached &&
      cached.summary &&
      cached.docMtimeMs === dStamp.mtimeMs &&
      cached.docSize === dStamp.size &&
      cached.notesMtimeMs === nStamp.mtimeMs &&
      cached.notesSize === nStamp.size
    ) {
      nextEntries[cached.summary.id] = cached;
      continue;
    }

    try {
      const doc = JSON.parse(fs.readFileSync(dPath, 'utf-8')) as DocumentRecord;
      const notes = getNotes(doc.id);
      const summary = buildDocumentSummary(doc, notes);
      nextEntries[doc.id] = {
        summary,
        docMtimeMs: dStamp.mtimeMs,
        docSize: dStamp.size,
        notesMtimeMs: nStamp.mtimeMs,
        notesSize: nStamp.size,
      };
      indexDirty = true;
    } catch (err) {
      // Preserve cached index entry on transient cloud/FileProvider read errors (e.g. Google Drive EDEADLK/-11)
      if (cached && cached.summary) {
        nextEntries[cached.summary.id] = cached;
      } else {
        console.warn(`[storage] Failed to read ${dPath}:`, err);
      }
    }
  }

  if (Object.keys(nextEntries).length !== Object.keys(existingEntries).length) {
    indexDirty = true;
  }

  docIndexCache = { entries: nextEntries, loadedAtMs: Date.now() };
  if (indexDirty || !fs.existsSync(getDocumentsIndexPath())) {
    persistDocumentsIndex(nextEntries);
  }

  return Object.values(nextEntries)
    .map((e) => e.summary)
    .toSorted((a, b) => {
      const aOrder = typeof a.sortOrder === 'number' ? a.sortOrder : -1;
      const bOrder = typeof b.sortOrder === 'number' ? b.sortOrder : -1;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function reorderFolders(orderedIds: string[]): FolderRecord[] {
  const current = getFolders();
  const byId = new Map(current.map((f) => [f.id, f]));
  const next: FolderRecord[] = [];
  const seen = new Set<string>();

  for (const id of orderedIds) {
    const found = byId.get(id);
    if (found && !seen.has(id)) {
      next.push(found);
      seen.add(id);
    }
  }
  for (const f of current) {
    if (!seen.has(f.id)) next.push(f);
  }
  return saveFolders(next);
}

export function reorderDocuments(orderedIds: string[]): DocumentSummary[] {
  const current = listDocuments();
  const fullOrder: string[] = [];
  const seen = new Set<string>();

  for (const id of orderedIds) {
    if (!seen.has(id)) {
      fullOrder.push(id);
      seen.add(id);
    }
  }
  for (const d of current) {
    if (!seen.has(d.id)) {
      fullOrder.push(d.id);
      seen.add(d.id);
    }
  }

  fullOrder.forEach((id, idx) => {
    const doc = getDocument(id);
    if (!doc) return;
    if (doc.sortOrder === idx) return;
    doc.sortOrder = idx;
    const dir = docDir(doc.id);
    fs.mkdirSync(dir, { recursive: true });
    const dPath = path.join(dir, 'doc.json');
    writeJsonAtomic(dPath, doc);
    const st = safeFileStamp(dPath);
    lruSet(docRecordLru, doc.id, { doc, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS);
    updateSingleDocumentIndex(doc);
  });

  emitChange('documents');
  return listDocuments();
}

export function saveDocumentOutline(
  id: string,
  outline: OutlineItem[],
  options?: { manual?: boolean },
): DocumentRecord | null {
  const doc = getDocument(id);
  if (!doc) return null;
  doc.outline = outline;
  if (options?.manual) {
    doc.outlineManuallyEdited = true;
  } else {
    doc.outlineGeneratedAt = new Date().toISOString();
    doc.outlineManuallyEdited = false;
  }
  const dir = docDir(doc.id);
  fs.mkdirSync(dir, { recursive: true });
  const dPath = path.join(dir, 'doc.json');
  writeJsonAtomic(dPath, doc);
  const st = safeFileStamp(dPath);
  lruSet(docRecordLru, doc.id, { doc, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS);
  updateSingleDocumentIndex(doc);
  emitChange('document', doc.id);
  return doc;
}

export function saveReadingProgress(id: string, progress: ReadingProgress): ReadingProgress | null {
  const doc = getDocument(id);
  if (!doc) return null;
  doc.readingProgress = progress;
  const dir = docDir(doc.id);
  fs.mkdirSync(dir, { recursive: true });
  const dPath = path.join(dir, 'doc.json');
  writeJsonAtomic(dPath, doc);
  const st = safeFileStamp(dPath);
  lruSet(docRecordLru, doc.id, { doc, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS);
  updateSingleDocumentIndex(doc);
  return progress;
}

export function getDocument(id: string): DocumentRecord | null {
  syncCacheDir();
  const dPath = path.join(docDir(id), 'doc.json');
  const cached = docRecordLru.get(id);
  if (cached) {
    if (isCloudEnv() && Date.now() - cached.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      return cached.doc;
    }
    const st = safeFileStamp(dPath);
    if (st.exists && st.mtimeMs === cached.mtimeMs && st.size === cached.size) {
      cached.cachedAtMs = Date.now();
      return cached.doc;
    }
    if (!st.exists) {
      docRecordLru.delete(id);
      return null;
    }
  }
  const st = safeFileStamp(dPath);
  if (!st.exists) return null;
  try {
    const doc = JSON.parse(fs.readFileSync(dPath, 'utf-8')) as DocumentRecord;
    lruSet(docRecordLru, id, { doc, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS);
    return doc;
  } catch {
    return null;
  }
}

export function saveDocument(doc: DocumentRecord): DocumentRecord {
  syncCacheDir();
  const dir = docDir(doc.id);
  fs.mkdirSync(dir, { recursive: true });
  doc.updatedAt = new Date().toISOString();
  doc.paragraphs = doc.paragraphs.map((p, idx) => ({ ...p, index: idx }));
  const dPath = path.join(dir, 'doc.json');
  writeJsonAtomic(dPath, doc);
  writeFileAtomic(path.join(dir, 'bilingual.md'), exportBilingualMarkdown(doc));
  const st = safeFileStamp(dPath);
  lruSet(docRecordLru, doc.id, { doc, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS);
  updateSingleDocumentIndex(doc);
  storageStatsCache = null;
  emitChange('document', doc.id);
  return doc;
}

export function deleteDocument(id: string): boolean {
  syncCacheDir();
  const dir = docDir(id);
  if (!fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  docRecordLru.delete(id);
  notesLru.delete(id);
  removeSingleDocumentIndex(id);
  storageStatsCache = null;
  emitChange('documents', id);
  return true;
}

export function getNotes(docId: string): NotesMap {
  syncCacheDir();
  const nPath = path.join(docDir(docId), 'notes.json');
  const cached = notesLru.get(docId);
  if (cached) {
    if (isCloudEnv() && Date.now() - cached.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      return cached.notes;
    }
    const st = safeFileStamp(nPath);
    if (!st.exists && cached.size === 0 && cached.mtimeMs === 0) {
      cached.cachedAtMs = Date.now();
      return cached.notes;
    }
    if (st.exists && st.mtimeMs === cached.mtimeMs && st.size === cached.size) {
      cached.cachedAtMs = Date.now();
      return cached.notes;
    }
  }
  const st = safeFileStamp(nPath);
  if (!st.exists) {
    lruSet(notesLru, docId, { notes: {}, mtimeMs: 0, size: 0, cachedAtMs: Date.now() }, MAX_CACHED_DOCS * 4);
    return {};
  }
  try {
    const notes = JSON.parse(fs.readFileSync(nPath, 'utf-8')) as NotesMap;
    lruSet(notesLru, docId, { notes, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS * 4);
    return notes;
  } catch {
    return {};
  }
}

export function saveNotes(docId: string, notes: NotesMap): NotesMap {
  syncCacheDir();
  const dir = docDir(docId);
  fs.mkdirSync(dir, { recursive: true });
  const nPath = path.join(dir, 'notes.json');
  writeJsonAtomic(nPath, notes);
  const st = safeFileStamp(nPath);
  lruSet(notesLru, docId, { notes, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() }, MAX_CACHED_DOCS * 4);
  const doc = getDocument(docId);
  if (doc) {
    updateSingleDocumentIndex(doc, notes);
  }
  emitChange('notes', docId);
  return notes;
}

export function savePdfBuffer(docId: string, buffer: Buffer): string {
  syncCacheDir();
  const dir = docDir(docId);
  fs.mkdirSync(dir, { recursive: true });
  const pdfPath = path.join(dir, 'source.pdf');
  writeFileAtomic(pdfPath, buffer);
  storageStatsCache = null;
  return pdfPath;
}

export function getPdfPath(docId: string): string | null {
  const pdfPath = path.join(docDir(docId), 'source.pdf');
  return fs.existsSync(pdfPath) ? pdfPath : null;
}

export function deletePdfFile(docId: string): boolean {
  syncCacheDir();
  const pdfPath = path.join(docDir(docId), 'source.pdf');
  if (!fs.existsSync(pdfPath)) return false;
  fs.unlinkSync(pdfPath);
  storageStatsCache = null;
  return true;
}

export function getKbSessions(): KbSession[] {
  ensureDataDirs();
  const kp = getKbSessionsPath();
  if (!fs.existsSync(kp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(kp, 'utf-8')) as KbSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[storage] Transient error reading kb_sessions.json:', err);
    return [];
  }
}

export function saveKbSessions(sessions: KbSession[]): KbSession[] {
  ensureDataDirs();
  writeJsonAtomic(getKbSessionsPath(), sessions);
  emitChange('kb');
  return sessions;
}

export function getStandaloneNotes(): StandaloneNote[] {
  ensureDataDirs();
  syncCacheDir();
  const fp = getStandaloneNotesPath();
  if (standaloneNotesCache) {
    if (isCloudEnv() && Date.now() - standaloneNotesCache.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      return standaloneNotesCache.value;
    }
    const st = safeFileStamp(fp);
    if (st.exists && st.mtimeMs === standaloneNotesCache.mtimeMs && st.size === standaloneNotesCache.size) {
      standaloneNotesCache.cachedAtMs = Date.now();
      return standaloneNotesCache.value;
    }
    if (!st.exists && standaloneNotesCache.size === 0 && standaloneNotesCache.mtimeMs === 0) {
      standaloneNotesCache.cachedAtMs = Date.now();
      return standaloneNotesCache.value;
    }
  }
  const st = safeFileStamp(fp);
  if (!st.exists) {
    standaloneNotesCache = { value: [], mtimeMs: 0, size: 0, cachedAtMs: Date.now() };
    return [];
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as StandaloneNote[];
    const sorted = Array.isArray(parsed)
      ? parsed.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
    standaloneNotesCache = { value: sorted, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
    return sorted;
  } catch (err) {
    console.warn('[storage] Transient error reading standalone_notes.json:', err);
    return standaloneNotesCache ? standaloneNotesCache.value : [];
  }
}

export function saveStandaloneNotes(notes: StandaloneNote[]): StandaloneNote[] {
  ensureDataDirs();
  syncCacheDir();
  const sorted = [...notes].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const fp = getStandaloneNotesPath();
  writeJsonAtomic(fp, sorted);
  const st = safeFileStamp(fp);
  standaloneNotesCache = { value: sorted, mtimeMs: st.mtimeMs, size: st.size, cachedAtMs: Date.now() };
  emitChange('standalone_notes');
  return sorted;
}

export function getLiteratureReviews(): LiteratureReviewRecord[] {
  ensureDataDirs();
  const fp = getLiteratureReviewsPath();
  if (!fs.existsSync(fp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as LiteratureReviewRecord[];
    return Array.isArray(parsed)
      ? parsed.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
  } catch (err) {
    console.warn('[storage] Transient error reading literature_reviews.json:', err);
    return [];
  }
}

export function saveLiteratureReviews(
  reviews: LiteratureReviewRecord[],
): LiteratureReviewRecord[] {
  ensureDataDirs();
  const sorted = [...reviews].toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  writeJsonAtomic(getLiteratureReviewsPath(), sorted);
  emitChange('kb');
  return sorted;
}

export function refreshStorageStatsAsync(): void {
  if (storageStatsRefreshInFlight) return;
  storageStatsRefreshInFlight = true;
  const activeDir = getDataDir();
  const docs = listDocuments();
  void computeStorageStatsAsync(activeDir, DEFAULT_DATA_DIR, getDocsDir(), docs)
    .then((value) => {
      if (getDataDir() === activeDir) {
        storageStatsCache = { value, cachedAtMs: Date.now() };
      }
    })
    .catch(() => undefined)
    .finally(() => {
      storageStatsRefreshInFlight = false;
    });
}

export function getStorageStats(): StorageStatsResult {
  ensureDataDirs();
  syncCacheDir();
  const cloud = isCloudEnv();
  const ttl = cloud ? CLOUD_STORAGE_STATS_TTL_MS : STORAGE_STATS_TTL_MS;
  if (storageStatsCache && Date.now() - storageStatsCache.cachedAtMs < ttl) {
    return storageStatsCache.value;
  }
  if (cloud) {
    refreshStorageStatsAsync();
    return storageStatsCache?.value ?? buildFastCloudStorageStats(getDataDir(), DEFAULT_DATA_DIR, listDocuments());
  }
  const activeDir = getDataDir();
  let totalBytes = 0;
  let pdfBytes = 0;
  let pdfCount = 0;
  let completedPdfCount = 0;
  const pdfDocIds = new Set<string>();
  const walk = (dir: string, parentDocId?: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, dir === getDocsDir() ? entry.name : parentDocId);
      else if (entry.isFile()) {
        const st = fs.statSync(full);
        totalBytes += st.size;
        if (entry.name === 'source.pdf') {
          pdfBytes += st.size;
          pdfCount += 1;
          if (parentDocId) pdfDocIds.add(parentDocId);
        }
      }
    }
  };
  walk(activeDir);
  const docs = listDocuments();
  for (const d of docs) {
    if (d.pdfInfo && d.pdfInfo.translatedUntilPage >= d.pdfInfo.totalPages && pdfDocIds.has(d.id)) {
      completedPdfCount += 1;
    }
  }
  const result: StorageStatsResult = {
    dataDir: activeDir,
    isDefaultLocal: activeDir === DEFAULT_DATA_DIR,
    totalBytes,
    pdfBytes,
    textAndNotesBytes: Math.max(0, totalBytes - pdfBytes),
    pdfCount,
    completedPdfCount,
    documentCount: docs.length,
  };
  storageStatsCache = { value: result, cachedAtMs: Date.now() };
  return result;
}
