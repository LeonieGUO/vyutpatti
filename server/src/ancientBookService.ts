import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDataDir } from './storage.js';
export { extractTextForAncientBook } from './ancientBookTextExtractor.js';
import type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  AncientBookLayoutConfig,
  AncientBookSummary,
} from '../../shared/dist/contracts/syntaxAndClassicsContracts.js';

export type {
  AncientBookColumn,
  AncientBookEdition,
  AncientBookFolio,
  AncientBookLayoutConfig,
  AncientBookSummary,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getAncientBooksPath(): string {
  return path.join(getDataDir(), 'ancient_books.json');
}

function loadBooksFromFile(filePath: string): AncientBookEdition[] {
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as
      | AncientBookEdition[]
      | { books?: AncientBookEdition[] };
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.books)) return raw.books;
    return [];
  } catch {
    return [];
  }
}

function loadStarterAncientBooks(): AncientBookEdition[] {
  const names = ['suijin_ancient_books.json', 'ezang15_ancient_books.json'];
  const out: AncientBookEdition[] = [];
  const seen = new Set<string>();
  for (const name of names) {
    const candidates = [
      path.resolve(__dirname, `../philology/starter-data/${name}`),
      path.resolve(__dirname, `../../server/philology/starter-data/${name}`),
    ];
    for (const fp of candidates) {
      const loaded = loadBooksFromFile(fp);
      if (loaded.length > 0) {
        for (const b of loaded) {
          if (!seen.has(b.id)) {
            out.push(b);
            seen.add(b.id);
          }
        }
        break;
      }
    }
  }
  return out;
}

function loadAncientBooks(): AncientBookEdition[] {
  const userBooks = loadBooksFromFile(getAncientBooksPath());
  const starterBooks = loadStarterAncientBooks();
  const seen = new Set(userBooks.map((b) => b.id));
  const merged = [...userBooks];
  for (const sb of starterBooks) {
    if (!seen.has(sb.id)) {
      merged.push(sb);
      seen.add(sb.id);
    }
  }
  return merged;
}

export function listAncientBooks(): AncientBookSummary[] {
  const books = loadAncientBooks();
  return books.map((b) => {
    const folios = Array.isArray(b.folios) ? b.folios : [];
    let columnCount = 0;
    const keySet = new Set<string>();
    for (const f of folios) {
      for (const col of [...(f.rightHalf || []), ...(f.leftHalf || [])]) {
        columnCount += 1;
        for (const k of col.entryKeys || []) {
          if (k) keySet.add(k);
        }
      }
    }
    const { folios: _omit, ...rest } = b;
    void _omit;
    return {
      ...rest,
      folioCount: folios.length,
      columnCount,
      entryCount: keySet.size,
    };
  });
}

export function getAncientBookById(id: string): AncientBookEdition | null {
  const clean = (id || '').trim();
  if (!clean) return null;
  const books = loadAncientBooks();
  return books.find((b) => b.id === clean || b.sourceDoc === clean) || null;
}

function writeAncientBooksAtomically(books: AncientBookEdition[]): void {
  const target = getAncientBooksPath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(books, null, 2), 'utf-8');
  fs.renameSync(tmp, target);
}

export function saveCustomAncientBook(book: AncientBookEdition): AncientBookEdition {
  const cleanId = (book.id || `custom-${Date.now()}`)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 80);
  const now = new Date().toISOString();
  const normalized: AncientBookEdition = {
    ...book,
    id: cleanId || `custom-${Date.now()}`,
    title: (book.title || '未命名西夏古籍排印本').trim(),
    sourceDoc: (book.sourceDoc || book.title || '自訂古籍排印').trim(),
    isCustom: true,
    columnsPerHalfPage: Math.max(2, Math.min(16, Math.round(Number(book.columnsPerHalfPage) || 6))),
    charsPerColumn: Math.max(4, Math.min(36, Math.round(Number(book.charsPerColumn) || 16))),
    folios: Array.isArray(book.folios) ? book.folios : [],
    updatedAt: now,
  };

  const userBooks = loadBooksFromFile(getAncientBooksPath());
  const existingIdx = userBooks.findIndex((b) => b.id === normalized.id);
  if (existingIdx >= 0) {
    userBooks[existingIdx] = normalized;
  } else {
    userBooks.unshift(normalized);
  }
  writeAncientBooksAtomically(userBooks);
  return normalized;
}

export function deleteCustomAncientBook(id: string): { deleted: boolean } {
  const clean = (id || '').trim();
  if (!clean) return { deleted: false };
  const userBooks = loadBooksFromFile(getAncientBooksPath());
  const next = userBooks.filter((b) => b.id !== clean);
  if (next.length === userBooks.length) {
    return { deleted: false };
  }
  writeAncientBooksAtomically(next);
  return { deleted: true };
}

function resolveMutableUserBook(
  bookId: string,
): { userBooks: AncientBookEdition[]; idx: number; targetBook: AncientBookEdition } | null {
  const userBooks = loadBooksFromFile(getAncientBooksPath());
  const existingIdx = userBooks.findIndex((b) => b.id === bookId || b.sourceDoc === bookId);
  if (existingIdx >= 0) {
    return { userBooks, idx: existingIdx, targetBook: userBooks[existingIdx] };
  }
  const fallback = getAncientBookById(bookId);
  if (!fallback) return null;
  const cloned = JSON.parse(JSON.stringify(fallback)) as AncientBookEdition;
  userBooks.unshift(cloned);
  return { userBooks, idx: 0, targetBook: cloned };
}

export function updateAncientBookColumn(
  bookId: string,
  colId: string,
  patch: {
    text?: string;
    subText?: string;
    label?: string;
    folioRef?: string;
  },
): { book: AncientBookEdition; column: AncientBookColumn } | null {
  const cleanBookId = (bookId || '').trim();
  const cleanColId = (colId || '').trim();
  if (!cleanBookId || !cleanColId) return null;

  const resolved = resolveMutableUserBook(cleanBookId);
  if (!resolved) return null;
  const { userBooks, idx, targetBook } = resolved;

  let updatedCol: AncientBookColumn | null = null;
  for (const folio of targetBook.folios || []) {
    for (const col of [...(folio.rightHalf || []), ...(folio.leftHalf || [])]) {
      if (col.id === cleanColId) {
        if (typeof patch.text === 'string') col.text = patch.text;
        if (typeof patch.subText === 'string') {
          col.subText = patch.subText.trim() ? patch.subText : undefined;
        }
        if (typeof patch.label === 'string') {
          col.label = patch.label.trim() ? patch.label.trim() : undefined;
        }
        if (typeof patch.folioRef === 'string') {
          col.folioRef = patch.folioRef.trim() ? patch.folioRef.trim() : undefined;
        }
        updatedCol = col;
        break;
      }
    }
    if (updatedCol) break;
  }

  if (!updatedCol) return null;
  targetBook.updatedAt = new Date().toISOString();
  userBooks[idx] = targetBook;
  writeAncientBooksAtomically(userBooks);
  return { book: targetBook, column: updatedCol };
}

export function updateAncientBookColumnsBatch(
  bookId: string,
  updates: Array<{ colId: string; text: string }>,
): { book: AncientBookEdition; updatedCount: number } | null {
  const cleanBookId = (bookId || '').trim();
  if (!cleanBookId || !Array.isArray(updates) || updates.length === 0) return null;

  const patchMap = new Map<string, string>();
  for (const u of updates) {
    if (u && typeof u.colId === 'string' && typeof u.text === 'string') {
      patchMap.set(u.colId.trim(), u.text);
    }
  }
  if (patchMap.size === 0) return null;

  const resolved = resolveMutableUserBook(cleanBookId);
  if (!resolved) return null;
  const { userBooks, idx, targetBook } = resolved;

  let updatedCount = 0;
  for (const folio of targetBook.folios || []) {
    for (const col of [...(folio.rightHalf || []), ...(folio.leftHalf || [])]) {
      if (patchMap.has(col.id)) {
        col.text = patchMap.get(col.id)!;
        updatedCount += 1;
      }
    }
  }

  if (updatedCount === 0) return null;
  targetBook.updatedAt = new Date().toISOString();
  userBooks[idx] = targetBook;
  writeAncientBooksAtomically(userBooks);
  return { book: targetBook, updatedCount };
}
