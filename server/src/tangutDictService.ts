import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { getDataDir } from './storage.js';

const require = createRequire(import.meta.url);

interface SqliteStatement {
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

type DatabaseSyncCtor = new (location: string, options?: { readOnly?: boolean }) => SqliteDatabase;

let cachedSqliteCtor: DatabaseSyncCtor | null | undefined;
function getDatabaseSyncCtor(): DatabaseSyncCtor | null {
  if (cachedSqliteCtor !== undefined) return cachedSqliteCtor;
  try {
    const mod = require('node:sqlite') as { DatabaseSync?: DatabaseSyncCtor };
    cachedSqliteCtor = typeof mod?.DatabaseSync === 'function' ? mod.DatabaseSync : null;
  } catch {
    cachedSqliteCtor = null;
  }
  return cachedSqliteCtor;
}

interface DbCache {
  sourcePath: string;
  localPath: string;
  mtimeMs: number;
  size: number;
  db: SqliteDatabase;
}

let textDbCache: DbCache | null = null;
let pagesDbCache: DbCache | null = null;

function findTextDbSource(): string | null {
  const candidates = [
    path.join(getDataDir(), 'tangut_dict_text.sqlite'),
    path.join(os.homedir(), '.vyutpatti-dictionaries', 'tangut_dict_text.sqlite'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function findPagesDbSource(): string | null {
  const candidates = [
    path.join(os.homedir(), '.vyutpatti-dictionaries', 'li_fanwen_pages.sqlite'),
    path.join(getDataDir(), 'li_fanwen_pages.sqlite'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function openReadOnlyMirroredDb(
  sourcePath: string,
  cacheName: string,
  current: DbCache | null,
  mirrorToTmp: boolean,
): DbCache | null {
  const Ctor = getDatabaseSyncCtor();
  if (!Ctor) return null;

  let st: fs.Stats;
  try {
    st = fs.statSync(sourcePath);
  } catch {
    return null;
  }
  const mtimeMs = Math.floor(st.mtimeMs);
  const size = st.size;

  if (
    current &&
    current.sourcePath === sourcePath &&
    current.mtimeMs === mtimeMs &&
    current.size === size
  ) {
    return current;
  }

  if (current) {
    try {
      current.db.close();
    } catch {
      // ignore
    }
  }

  let openPath = sourcePath;
  if (mirrorToTmp) {
    // Mirror onto local NVMe/tmpfs so Google Drive / Cloud Run GCS FUSE never sees SQLite lock files
    const dir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
    fs.mkdirSync(dir, { recursive: true });
    openPath = path.join(dir, cacheName);
    let needCopy = true;
    try {
      const dst = fs.statSync(openPath);
      if (dst.size === size && Math.floor(dst.mtimeMs) === mtimeMs) {
        needCopy = false;
      }
    } catch {
      needCopy = true;
    }
    if (needCopy) {
      const tmpCopy = `${openPath}.tmp.${process.pid}`;
      fs.copyFileSync(sourcePath, tmpCopy);
      fs.renameSync(tmpCopy, openPath);
      try {
        fs.utimesSync(openPath, st.atime, st.mtime);
      } catch {
        // ignore
      }
    }
  }

  const db = new Ctor(openPath, { readOnly: true });
  return { sourcePath, localPath: openPath, mtimeMs, size, db };
}

function getTextDb(): SqliteDatabase | null {
  const src = findTextDbSource();
  if (!src) return null;
  textDbCache = openReadOnlyMirroredDb(src, 'tangut_dict_text.sqlite', textDbCache, true);
  return textDbCache?.db || null;
}

function getPagesDb(): SqliteDatabase | null {
  const src = findPagesDbSource();
  if (!src) return null;
  // Local ~/.vyutpatti-dictionaries is already on local SSD; mirror only if inside getDataDir()
  const needsMirror = src.startsWith(path.resolve(getDataDir()));
  pagesDbCache = openReadOnlyMirroredDb(src, 'li_fanwen_pages.sqlite', pagesDbCache, needsMirror);
  return pagesDbCache?.db || null;
}

export interface TangutDictMeta {
  available: boolean;
  hanHeads: number;
  hanWords: number;
  hanExamples: number;
  liIndexKeys: number;
  liPagesAvailable: boolean;
  liPagesTotal: number;
  books: Array<{ name: string; count: number }>;
}

export function getTangutDictMeta(): TangutDictMeta {
  const db = getTextDb();
  const hasPages = Boolean(getPagesDb());
  if (!db) {
    return {
      available: false,
      hanHeads: 0,
      hanWords: 0,
      hanExamples: 0,
      liIndexKeys: 0,
      liPagesAvailable: hasPages,
      liPagesTotal: 0,
      books: [],
    };
  }
  const metaRows = db.prepare('SELECT k, v FROM dict_meta').all();
  const meta: Record<string, string> = {};
  for (const r of metaRows) meta[String(r.k)] = String(r.v);

  const bookRows = db
    .prepare(
      `SELECT citation_book AS name, COUNT(*) AS count
       FROM han_examples
       GROUP BY citation_book
       ORDER BY count DESC
       LIMIT 36`,
    )
    .all();

  return {
    available: true,
    hanHeads: Number(meta.hanHeads || 0),
    hanWords: Number(meta.hanWords || 0),
    hanExamples: Number(meta.hanExamples || 0),
    liIndexKeys: Number(meta.liIndexKeys || 0),
    liPagesAvailable: hasPages,
    liPagesTotal: Number(meta.liPagesTotal || 0),
    books: bookRows.map((r) => ({ name: String(r.name), count: Number(r.count) })),
  };
}

export interface TangutDictExample {
  id: number;
  exTangut: string;
  exChinese: string;
  citation: string;
  citationBook: string;
  headwords: string[];
  glossContext: string;
}

export function searchTangutDictExamples(params?: {
  query?: string;
  book?: string;
  limit?: number;
  offset?: number;
}): {
  available: boolean;
  totalExamples: number;
  filteredExamples: number;
  examples: TangutDictExample[];
} {
  const db = getTextDb();
  if (!db) {
    return { available: false, totalExamples: 0, filteredExamples: 0, examples: [] };
  }
  const q = (params?.query || '').trim();
  const book = (params?.book || '').trim();
  const limit = Math.min(100, Math.max(1, Number(params?.limit) || 30));
  const offset = Math.max(0, Number(params?.offset) || 0);

  const totalExamples = Number(db.prepare('SELECT COUNT(*) AS c FROM han_examples').get()?.c || 0);

  const whereParts: string[] = ['1=1'];
  const args: unknown[] = [];
  if (book && book !== 'all') {
    whereParts.push('citation_book = ?');
    args.push(book);
  }
  if (q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    for (const term of terms) {
      whereParts.push('INSTR(search_blob_lower, ?) > 0');
      args.push(term);
    }
  }

  const whereSql = whereParts.join(' AND ');
  const filteredExamples = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM han_examples WHERE ${whereSql}`).get(...args)?.c || 0,
  );
  const rows = db
    .prepare(
      `SELECT id, ex_tangut, ex_chinese, citation, citation_book, headwords_csv, gloss_context
       FROM han_examples
       WHERE ${whereSql}
       ORDER BY id ASC
       LIMIT ? OFFSET ?`,
    )
    .all(...args, limit, offset);

  return {
    available: true,
    totalExamples,
    filteredExamples,
    examples: rows.map((r) => ({
      id: Number(r.id),
      exTangut: String(r.ex_tangut || ''),
      exChinese: String(r.ex_chinese || ''),
      citation: String(r.citation || ''),
      citationBook: String(r.citation_book || ''),
      headwords: String(r.headwords_csv || '')
        .split(/\s+/)
        .filter(Boolean),
      glossContext: String(r.gloss_context || ''),
    })),
  };
}

export interface TangutDictEntry {
  id: number;
  headword: string;
  entryType: 'head' | 'word';
  reading: string;
  gongReading: string;
  rhyme: string;
  klsCode: string;
  fourCorner: string;
  strokes: string;
  chineseTrans: string;
  glossSummary: string;
  shapeNote: string;
  phonNote: string;
  sourcePage: string;
  exampleCount: number;
  examples: Array<{ et: string; ez: string; citation: string; book: string }>;
  liPages: string[];
}

export function searchTangutDictEntries(params?: {
  query?: string;
  entryType?: 'all' | 'head' | 'word';
  limit?: number;
  offset?: number;
}): {
  available: boolean;
  totalEntries: number;
  filteredEntries: number;
  liPagesAvailable: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  entries: TangutDictEntry[];
} {
  const db = getTextDb();
  const liPagesAvailable = Boolean(getPagesDb());
  if (!db) {
    return {
      available: false,
      totalEntries: 0,
      filteredEntries: 0,
      liPagesAvailable,
      directLiPages: [],
      entries: [],
    };
  }

  const q = (params?.query || '').trim();
  const entryType = params?.entryType === 'head' || params?.entryType === 'word' ? params.entryType : 'all';
  const limit = Math.min(80, Math.max(1, Number(params?.limit) || 24));
  const offset = Math.max(0, Number(params?.offset) || 0);

  const totalEntries = Number(db.prepare('SELECT COUNT(*) AS c FROM han_entries').get()?.c || 0);

  const whereParts: string[] = ['1=1'];
  const args: unknown[] = [];
  if (entryType !== 'all') {
    whereParts.push('entry_type = ?');
    args.push(entryType);
  }
  if (q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    for (const term of terms) {
      whereParts.push('INSTR(search_blob_lower, ?) > 0');
      args.push(term);
    }
  }

  const whereSql = whereParts.join(' AND ');
  const filteredEntries = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM han_entries WHERE ${whereSql}`).get(...args)?.c || 0,
  );

  // Float exact headword matches first when searching
  const orderSql = q
    ? "ORDER BY CASE WHEN headword = ? THEN 0 WHEN entry_type = 'head' THEN 1 ELSE 2 END, example_count DESC, id ASC"
    : "ORDER BY CASE WHEN entry_type = 'head' THEN 0 ELSE 1 END, example_count DESC, id ASC";
  const orderArgs = q ? [q] : [];

  const rows = db
    .prepare(
      `SELECT id, headword, entry_type, reading, gong_reading, rhyme, kls_code,
              four_corner, strokes, chinese_trans, gloss_summary, shape_note,
              phon_note, source_page, examples_json, example_count
       FROM han_entries
       WHERE ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`,
    )
    .all(...args, ...orderArgs, limit, offset);

  const liLookupStmt = db.prepare('SELECT DISTINCT page_id FROM li_index WHERE lookup_key = ?');

  const getLiPagesForHeadword = (hw: string): string[] => {
    const chars = Array.from(hw).filter((ch) => /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(ch));
    const pages: string[] = [];
    const seen = new Set<string>();
    for (const ch of chars.slice(0, 4)) {
      const hits = liLookupStmt.all(ch);
      for (const h of hits) {
        const pid = String(h.page_id || '');
        if (pid && !seen.has(pid)) {
          seen.add(pid);
          pages.push(pid);
        }
      }
    }
    return pages;
  };

  // Direct Li Fanwen lookup for exact Tangut character or 4-6 digit four-corner query
  const directLiPages: Array<{ key: string; pageId: string }> = [];
  if (q) {
    const directHits = liLookupStmt.all(q);
    for (const h of directHits) {
      directLiPages.push({ key: q, pageId: String(h.page_id) });
    }
  }

  return {
    available: true,
    totalEntries,
    filteredEntries,
    liPagesAvailable,
    directLiPages,
    entries: rows.map((r) => {
      let examples: TangutDictEntry['examples'] = [];
      try {
        examples = JSON.parse(String(r.examples_json || '[]')) as TangutDictEntry['examples'];
      } catch {
        examples = [];
      }
      const hw = String(r.headword || '');
      return {
        id: Number(r.id),
        headword: hw,
        entryType: String(r.entry_type) === 'word' ? 'word' : 'head',
        reading: String(r.reading || ''),
        gongReading: String(r.gong_reading || ''),
        rhyme: String(r.rhyme || ''),
        klsCode: String(r.kls_code || ''),
        fourCorner: String(r.four_corner || ''),
        strokes: String(r.strokes || ''),
        chineseTrans: String(r.chinese_trans || ''),
        glossSummary: String(r.gloss_summary || ''),
        shapeNote: String(r.shape_note || ''),
        phonNote: String(r.phon_note || ''),
        sourcePage: String(r.source_page || ''),
        exampleCount: Number(r.example_count || 0),
        examples,
        liPages: getLiPagesForHeadword(hw),
      };
    }),
  };
}

export function getLiFanwenPagePng(pageId: string): Buffer | null {
  const clean = pageId.trim().toUpperCase();
  if (!/^JXH\d{3,4}$/.test(clean)) {
    return null;
  }
  const db = getPagesDb();
  if (!db) return null;
  const row = db.prepare('SELECT png FROM li_pages WHERE page_id = ?').get(clean);
  if (!row || !row.png) return null;
  const raw = row.png as Uint8Array | Buffer;
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
}
