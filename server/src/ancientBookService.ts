import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';
import { getDataDir } from './storage.js';
import { extractWordToAcademicMarkdown } from './wordParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AncientBookColumn {
  id: string;
  kind: 'preface_title' | 'preface_line' | 'main_title' | 'couplet' | 'colophon';
  text: string;
  subText?: string;
  label?: string;
  folioRef?: string;
  entryKeys: string[];
}

export interface AncientBookFolio {
  folioNumber: number;
  folioLabel: string;
  section: string;
  rightHalf: AncientBookColumn[];
  leftHalf: AncientBookColumn[];
}

export interface AncientBookLayoutConfig {
  paperTheme: 'xuan_black' | 'xuan_red' | 'bamboo_green' | 'dark_gold';
  borderStyle: 'double_outer' | 'single' | 'left_right_double';
  fishtailStyle: 'double' | 'single' | 'white' | 'none';
  showGridLines: boolean;
  hasCenterSpine: boolean;
  banxinWidthPx: number;
  fontSizeRem: number;
  letterSpacingEm: number;
  colMinWidthPx: number;
  marginTopPx: number;
  marginBottomPx: number;
  lineMode: 'preserve_lines' | 'flow_wrap';
  punctuationMode: 'keep' | 'period_only' | 'strip' | 'floating';
  enableVrainMarkup: boolean;
  pageNumberStyle: 'chinese' | 'arabic';
  headerNote?: string;
}

export interface AncientBookEdition {
  id: string;
  title: string;
  tangutTitle?: string;
  runningTitle?: string;
  hasCenterSpine?: boolean;
  subtitle?: string;
  sourceDoc: string;
  citation?: string;
  description?: string;
  isCustom?: boolean;
  rawSourceText?: string;
  layoutConfig?: AncientBookLayoutConfig;
  coverImages?: {
    main: string;
    sub?: string;
    caption?: string;
  };
  columnsPerHalfPage: number;
  charsPerColumn: number;
  folios: AncientBookFolio[];
  updatedAt: string;
}

export type AncientBookSummary = Omit<AncientBookEdition, 'folios'> & {
  folioCount: number;
  columnCount: number;
  entryCount: number;
};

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

  const userBooks = loadBooksFromFile(getAncientBooksPath());
  let idx = userBooks.findIndex((b) => b.id === cleanBookId || b.sourceDoc === cleanBookId);
  let targetBook: AncientBookEdition | null = idx >= 0 ? userBooks[idx] : null;

  if (!targetBook) {
    const fallback = getAncientBookById(cleanBookId);
    if (!fallback) return null;
    targetBook = JSON.parse(JSON.stringify(fallback)) as AncientBookEdition;
    userBooks.unshift(targetBook);
    idx = 0;
  }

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

  const userBooks = loadBooksFromFile(getAncientBooksPath());
  let idx = userBooks.findIndex((b) => b.id === cleanBookId || b.sourceDoc === cleanBookId);
  let targetBook: AncientBookEdition | null = idx >= 0 ? userBooks[idx] : null;

  if (!targetBook) {
    const fallback = getAncientBookById(cleanBookId);
    if (!fallback) return null;
    targetBook = JSON.parse(JSON.stringify(fallback)) as AncientBookEdition;
    userBooks.unshift(targetBook);
    idx = 0;
  }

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

function countTangutChars(text: string): number {
  let n = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    if (cp >= 0x17000 && cp <= 0x18dff) n += 1;
  }
  return n;
}

function parseCsvLinesToText(raw: string): string {
  const rows = raw.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim());
  if (rows.length < 2) return raw;
  const delim = rows[0].includes('\t') ? '\t' : ',';
  const splitLine = (ln: string) => ln.split(delim).map((c) => c.trim().replace(/^"|"$/g, ''));
  const headers = splitLine(rows[0]).map((h) => h.toLowerCase());

  // Special support for Guillaume Jacques / tinbreaker Leilin character-per-row CSV (`character` + `page number`)
  const chIdx = headers.findIndex((h) => h === 'character' || h === 'char' || h === '字');
  const pgIdx = headers.findIndex((h) => h === 'page number' || h === 'page' || h === 'line' || h === '行號');
  if (chIdx >= 0 && pgIdx >= 0) {
    const grouped = new Map<string, string[]>();
    const order: string[] = [];
    for (const r of rows.slice(1)) {
      const cols = splitLine(r);
      const ch = cols[chIdx] || '';
      const pg = cols[pgIdx] || '';
      if (!ch || !pg) continue;
      if (!grouped.has(pg)) {
        grouped.set(pg, []);
        order.push(pg);
      }
      grouped.get(pg)!.push(ch);
    }
    if (order.length > 0) {
      return order.map((pg) => grouped.get(pg)!.join('')).join('\n');
    }
  }

  // Generic text / tangut / ex column extraction
  const textIdx = headers.findIndex((h) =>
    ['tangut', 'ex', 'text', '原文', '錄文', '西夏文', 'content'].includes(h),
  );
  if (textIdx >= 0) {
    return rows
      .slice(1)
      .map((r) => splitLine(r)[textIdx] || '')
      .filter(Boolean)
      .join('\n');
  }
  return raw;
}

export async function extractTextForAncientBook(
  buffer: Buffer,
  originalName: string,
): Promise<{
  text: string;
  filename: string;
  ext: string;
  suggestedTitle: string;
  charCount: number;
  tangutCharCount: number;
  lineCount: number;
}> {
  const safeName = originalName || 'transcription.txt';
  const ext = path.extname(safeName).toLowerCase();
  const suggestedTitle = path.basename(safeName, ext).trim() || '未命名西夏古籍排印本';
  let text: string;

  if (ext === '.docx' || ext === '.doc') {
    try {
      const rawRes = await mammoth.extractRawText({ buffer });
      text = (rawRes.value || '').trim();
    } catch {
      const fallback = await extractWordToAcademicMarkdown(buffer, safeName);
      text = (fallback.markdown || '').trim();
    }
  } else if (ext === '.pdf') {
    const extracted = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
    text = pages
      .map((p) => String(p || '').trim())
      .filter(Boolean)
      .join('\n%\n');
  } else if (ext === '.csv' || ext === '.tsv') {
    text = parseCsvLinesToText(buffer.toString('utf-8'));
  } else if (ext === '.json') {
    const raw = buffer.toString('utf-8');
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (typeof parsed.rawSourceText === 'string' && parsed.rawSourceText.trim()) {
        text = parsed.rawSourceText;
      } else if (Array.isArray(parsed.folios)) {
        const lines: string[] = [];
        for (const f of parsed.folios as AncientBookFolio[]) {
          for (const col of [...(f.rightHalf || []), ...(f.leftHalf || [])]) {
            if (col.text) lines.push(col.text);
          }
          lines.push('%');
        }
        text = lines.join('\n');
      } else if (Array.isArray(parsed.paragraphs)) {
        text = (parsed.paragraphs as Array<{ source?: string; translation?: string }>)
          .map((p) => (p.source || p.translation || '').trim())
          .filter(Boolean)
          .join('\n');
      } else {
        text = raw;
      }
    } catch {
      text = raw;
    }
  } else {
    // .txt, .md, .markdown, and any plain-text transcription
    text = buffer.toString('utf-8');
  }

  text = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  const lines = text ? text.split('\n').filter((l) => l.trim().length > 0) : [];

  return {
    text,
    filename: safeName,
    ext: ext || '.txt',
    suggestedTitle,
    charCount: Array.from(text.replace(/\s+/g, '')).length,
    tangutCharCount: countTangutChars(text),
    lineCount: lines.length,
  };
}
