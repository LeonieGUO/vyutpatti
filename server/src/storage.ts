import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportBilingualMarkdown } from './bilingualParser.js';
import { createSampleDocument } from './sampleData.js';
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

export const ADVISOR_BLOGS_FOLDER_ID = 'folder-advisor-blogs';

export interface DetectedCloudDrive {
  provider: 'google-drive' | 'icloud';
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

  fs.writeFileSync(
    POINTER_PATH,
    JSON.stringify({ dataDir: targetDir, updatedAt: new Date().toISOString() }, null, 2),
    'utf-8',
  );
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
  const fp = getFoldersPath();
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
    return normalized;
  } catch {
    const seeded = defaultFolders();
    saveFolders(seeded);
    return seeded;
  }
}

export function saveFolders(folders: FolderRecord[]): FolderRecord[] {
  ensureDataDirs();
  fs.writeFileSync(getFoldersPath(), JSON.stringify(folders, null, 2), 'utf-8');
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
  const tp = getTagsPath();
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
    return raw.sort((a, b) => {
      const sa = a.starred ? 0 : 1;
      const sb = b.starred ? 0 : 1;
      if (sa !== sb) return sa - sb;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  } catch {
    const seeded = defaultTags();
    saveTags(seeded);
    return seeded;
  }
}

export function saveTags(tags: TagRecord[]): TagRecord[] {
  ensureDataDirs();
  fs.writeFileSync(getTagsPath(), JSON.stringify(tags, null, 2), 'utf-8');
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
  fs.mkdirSync(getDocsDir(), { recursive: true });
  fs.mkdirSync(path.join(getDataDir(), 'inbox'), { recursive: true });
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
  const entries = fs.readdirSync(docsDir).filter((name) => {
    const full = path.join(docsDir, name);
    return fs.statSync(full).isDirectory() && fs.existsSync(path.join(full, 'doc.json'));
  });

  if (entries.length === 0) {
    const { doc, notes } = createSampleDocument();
    saveDocument(doc);
    saveNotes(doc.id, notes);
  }

  // Seed bundled Juyongguan trilingual sample corpus on fresh installations (never overwrites existing user corpus)
  if (process.env.VYUTPATTI_SKIP_STARTER_SEED !== '1') {
    const glossCachePath = path.join(getDataDir(), 'gloss_cache.json');
    const starterCorpusPath = path.join(
      PROJECT_ROOT,
      'server',
      'philology',
      'starter-data',
      'juyongguan_gloss_corpus.json',
    );
    if (!fs.existsSync(glossCachePath) && fs.existsSync(starterCorpusPath)) {
      try {
        fs.copyFileSync(starterCorpusPath, glossCachePath);
      } catch (err) {
        console.warn('[Starter Corpus] Failed to seed bundled Juyongguan corpus:', err);
      }
    }
  }
}

export function getSettings(): AppSettings {
  ensureDataDirs();
  const sp = getSettingsPath();
  if (!fs.existsSync(sp)) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(sp, 'utf-8')) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      customFonts: {
        ...DEFAULT_SETTINGS.customFonts,
        ...(raw.customFonts || {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  ensureDataDirs();
  const current = getSettings();
  const next: AppSettings = {
    ...current,
    ...partial,
    customFonts: {
      ...current.customFonts,
      ...(partial.customFonts || {}),
    },
  };
  fs.writeFileSync(getSettingsPath(), JSON.stringify(next, null, 2), 'utf-8');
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
  const docsDir = getDocsDir();
  const dirs = fs.readdirSync(docsDir);
  const summaries: DocumentSummary[] = [];

  for (const name of dirs) {
    const dPath = path.join(docsDir, name, 'doc.json');
    if (!fs.existsSync(dPath)) continue;
    try {
      const doc = JSON.parse(fs.readFileSync(dPath, 'utf-8')) as DocumentRecord;
      const notes = getNotes(doc.id);
      const noteCount = Object.values(notes).reduce(
        (acc, t) => acc + Math.ceil((t.messages?.length || 0) / 2),
        0,
      );
      const userNoteCount = doc.paragraphs.filter((p) => Boolean(p.userNote?.trim())).length;
      const bookmarkCount = doc.paragraphs.filter((p) => p.bookmarked).length;

      summaries.push({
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
      });
    } catch {
      // Skip corrupted doc directory
    }
  }

  return summaries.sort((a, b) => {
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
    fs.writeFileSync(path.join(dir, 'doc.json'), JSON.stringify(doc, null, 2), 'utf-8');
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
  fs.writeFileSync(path.join(dir, 'doc.json'), JSON.stringify(doc, null, 2), 'utf-8');
  emitChange('document', doc.id);
  return doc;
}

export function saveReadingProgress(id: string, progress: ReadingProgress): ReadingProgress | null {
  const doc = getDocument(id);
  if (!doc) return null;
  doc.readingProgress = progress;
  const dir = docDir(doc.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'doc.json'), JSON.stringify(doc, null, 2), 'utf-8');
  return progress;
}

export function getDocument(id: string): DocumentRecord | null {
  const dPath = path.join(docDir(id), 'doc.json');
  if (!fs.existsSync(dPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(dPath, 'utf-8')) as DocumentRecord;
  } catch {
    return null;
  }
}

export function saveDocument(doc: DocumentRecord): DocumentRecord {
  const dir = docDir(doc.id);
  fs.mkdirSync(dir, { recursive: true });
  doc.updatedAt = new Date().toISOString();
  doc.paragraphs = doc.paragraphs.map((p, idx) => ({ ...p, index: idx }));
  fs.writeFileSync(path.join(dir, 'doc.json'), JSON.stringify(doc, null, 2), 'utf-8');
  fs.writeFileSync(path.join(dir, 'bilingual.md'), exportBilingualMarkdown(doc), 'utf-8');
  emitChange('document', doc.id);
  return doc;
}

export function deleteDocument(id: string): boolean {
  const dir = docDir(id);
  if (!fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  emitChange('documents', id);
  return true;
}

export function getNotes(docId: string): NotesMap {
  const nPath = path.join(docDir(docId), 'notes.json');
  if (!fs.existsSync(nPath)) return {};
  try {
    return JSON.parse(fs.readFileSync(nPath, 'utf-8')) as NotesMap;
  } catch {
    return {};
  }
}

export function saveNotes(docId: string, notes: NotesMap): NotesMap {
  const dir = docDir(docId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'notes.json'), JSON.stringify(notes, null, 2), 'utf-8');
  emitChange('notes', docId);
  return notes;
}

export function savePdfBuffer(docId: string, buffer: Buffer): string {
  const dir = docDir(docId);
  fs.mkdirSync(dir, { recursive: true });
  const pdfPath = path.join(dir, 'source.pdf');
  fs.writeFileSync(pdfPath, buffer);
  return pdfPath;
}

export function getPdfPath(docId: string): string | null {
  const pdfPath = path.join(docDir(docId), 'source.pdf');
  return fs.existsSync(pdfPath) ? pdfPath : null;
}

export function deletePdfFile(docId: string): boolean {
  const pdfPath = path.join(docDir(docId), 'source.pdf');
  if (!fs.existsSync(pdfPath)) return false;
  fs.unlinkSync(pdfPath);
  return true;
}

export function getBilingualMdPath(docId: string): string {
  return path.join(docDir(docId), 'bilingual.md');
}

export function getKbSessions(): KbSession[] {
  ensureDataDirs();
  const kp = getKbSessionsPath();
  if (!fs.existsSync(kp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(kp, 'utf-8')) as KbSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveKbSessions(sessions: KbSession[]): KbSession[] {
  ensureDataDirs();
  fs.writeFileSync(getKbSessionsPath(), JSON.stringify(sessions, null, 2), 'utf-8');
  emitChange('kb');
  return sessions;
}

export function getStandaloneNotes(): StandaloneNote[] {
  ensureDataDirs();
  const fp = getStandaloneNotesPath();
  if (!fs.existsSync(fp)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as StandaloneNote[];
    return Array.isArray(parsed)
      ? parsed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
  } catch {
    return [];
  }
}

export function saveStandaloneNotes(notes: StandaloneNote[]): StandaloneNote[] {
  ensureDataDirs();
  const sorted = [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  fs.writeFileSync(getStandaloneNotesPath(), JSON.stringify(sorted, null, 2), 'utf-8');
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
      ? parsed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      : [];
  } catch {
    return [];
  }
}

export function saveLiteratureReviews(
  reviews: LiteratureReviewRecord[],
): LiteratureReviewRecord[] {
  ensureDataDirs();
  const sorted = [...reviews].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  fs.writeFileSync(getLiteratureReviewsPath(), JSON.stringify(sorted, null, 2), 'utf-8');
  emitChange('kb');
  return sorted;
}

export function getStorageStats(): {
  dataDir: string;
  isDefaultLocal: boolean;
  totalBytes: number;
  pdfBytes: number;
  textAndNotesBytes: number;
  pdfCount: number;
  completedPdfCount: number;
  documentCount: number;
} {
  ensureDataDirs();
  const activeDir = getDataDir();
  let totalBytes = 0;
  let pdfBytes = 0;
  let pdfCount = 0;
  let completedPdfCount = 0;

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const st = fs.statSync(full);
        totalBytes += st.size;
        if (entry.name === 'source.pdf') {
          pdfBytes += st.size;
          pdfCount += 1;
        }
      }
    }
  };
  walk(activeDir);

  const docs = listDocuments();
  for (const d of docs) {
    if (
      d.pdfInfo &&
      d.pdfInfo.translatedUntilPage >= d.pdfInfo.totalPages &&
      getPdfPath(d.id)
    ) {
      completedPdfCount += 1;
    }
  }

  return {
    dataDir: activeDir,
    isDefaultLocal: activeDir === DEFAULT_DATA_DIR,
    totalBytes,
    pdfBytes,
    textAndNotesBytes: Math.max(0, totalBytes - pdfBytes),
    pdfCount,
    completedPdfCount,
    documentCount: docs.length,
  };
}
