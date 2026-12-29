import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { getCorpusEntryByKey, queryCorpusFromStore } from './corpusStore.js';
import {
  getGrammarKb,
  type CorpusVerificationStatus,
  type GlossCacheEntry,
  type GrammarRuleEntry,
} from './grammarKbService.js';
import { safeMirrorCopyFile } from './platformUtils.js';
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
  checkedAtMs?: number;
}

let textDbCache: DbCache | null = null;
let pagesDbCache: DbCache | null = null;
let hanPagesDbCache: DbCache | null = null;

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

function findHanPagesDbSource(): string | null {
  const candidates = [
    path.join(os.homedir(), '.vyutpatti-dictionaries', 'han_xiaomang_pages.sqlite'),
    path.join(getDataDir(), 'han_xiaomang_pages.sqlite'),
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

  const nowMs = Date.now();
  if (
    process.env.K_SERVICE &&
    current &&
    current.sourcePath === sourcePath &&
    current.checkedAtMs &&
    nowMs - current.checkedAtMs < 60_000
  ) {
    return current;
  }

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
    current.checkedAtMs = nowMs;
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
  const resolvedSource = path.resolve(sourcePath);
  const tmpRoots = [path.resolve(os.tmpdir())];
  try {
    const realTmp = fs.realpathSync(os.tmpdir());
    if (!tmpRoots.includes(realTmp)) tmpRoots.push(realTmp);
  } catch {
    // ignore
  }
  const sourceAlreadyInTmp = tmpRoots.some(
    (root) => resolvedSource === root || resolvedSource.startsWith(root + path.sep),
  );
  if (mirrorToTmp && !sourceAlreadyInTmp) {
    // Mirror onto local NVMe/tmpfs so Google Drive / Cloud Run GCS FUSE never sees SQLite lock files
    const dir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
    fs.mkdirSync(dir, { recursive: true });
    const srcHash = createHash('sha256').update(resolvedSource).digest('hex').slice(0, 12);
    const targetName = `${srcHash}_${cacheName}`;
    const targetPath = path.join(dir, targetName);
    openPath = safeMirrorCopyFile(sourcePath, targetPath, st);
    // Prune stale previous mirrors of the same cacheName (>10 min old)
    const cutoffMs = Date.now() - 10 * 60 * 1000;
    try {
      for (const entry of fs.readdirSync(dir)) {
        if (entry === targetName || !entry.endsWith(`_${cacheName}`)) continue;
        const stalePath = path.join(dir, entry);
        try {
          if (fs.statSync(stalePath).mtimeMs < cutoffMs) {
            fs.unlinkSync(stalePath);
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // ignore
    }
  }

  const db = new Ctor(openPath, { readOnly: true });
  return { sourcePath, localPath: openPath, mtimeMs, size, db, checkedAtMs: nowMs };
}

function getTextDb(): SqliteDatabase | null {
  const src = findTextDbSource();
  if (!src) return null;
  // Local ~/.vyutpatti-dictionaries is already on local SSD; mirror only if inside getDataDir()
  const needsMirror = path.resolve(src).startsWith(path.resolve(getDataDir()));
  textDbCache = openReadOnlyMirroredDb(src, 'tangut_dict_text.sqlite', textDbCache, needsMirror);
  return textDbCache?.db || null;
}

export function getTangutDictReadOnlyDb(): { db: SqliteDatabase; signature: string } | null {
  const src = findTextDbSource();
  if (!src) return null;
  const needsMirror = path.resolve(src).startsWith(path.resolve(getDataDir()));
  textDbCache = openReadOnlyMirroredDb(src, 'tangut_dict_text.sqlite', textDbCache, needsMirror);
  if (!textDbCache) return null;
  return {
    db: textDbCache.db,
    signature: `${textDbCache.sourcePath}:${textDbCache.mtimeMs}:${textDbCache.size}`,
  };
}

function getPagesDb(): SqliteDatabase | null {
  const src = findPagesDbSource();
  if (!src) return null;
  // Local ~/.vyutpatti-dictionaries is already on local SSD; mirror only if inside getDataDir()
  const needsMirror = src.startsWith(path.resolve(getDataDir()));
  pagesDbCache = openReadOnlyMirroredDb(src, 'li_fanwen_pages.sqlite', pagesDbCache, needsMirror);
  return pagesDbCache?.db || null;
}

function getHanPagesDb(): SqliteDatabase | null {
  const src = findHanPagesDbSource();
  if (!src) return null;
  const needsMirror = src.startsWith(path.resolve(getDataDir()));
  hanPagesDbCache = openReadOnlyMirroredDb(
    src,
    'han_xiaomang_pages.sqlite',
    hanPagesDbCache,
    needsMirror,
  );
  return hanPagesDbCache?.db || null;
}

function hasHanScanTable(db: SqliteDatabase): boolean {
  try {
    const row = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'han_scan_index'")
      .get();
    return Boolean(row?.name);
  } catch {
    return false;
  }
}

function hasRichDetailColumn(db: SqliteDatabase): boolean {
  try {
    const rows = db.prepare('PRAGMA table_info(han_entries)').all();
    return rows.some((r) => String(r.name || '') === 'rich_detail_json');
  } catch {
    return false;
  }
}

function hasTable(db: SqliteDatabase, tableName: string): boolean {
  try {
    const row = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(tableName);
    return Boolean(row?.name);
  } catch {
    return false;
  }
}

export interface HanScanPageRef {
  pageId: string;
  label: string;
}

export interface TangutDictMeta {
  available: boolean;
  hanHeads: number;
  hanWords: number;
  hanExamples: number;
  hanPagesAvailable: boolean;
  hanPagesTotal: number;
  liIndexKeys: number;
  liPagesAvailable: boolean;
  liPagesTotal: number;
  liOcrEntries: number;
  liOcrExamples: number;
  liOcrModel: string;
  books: Array<{ name: string; count: number }>;
}

export function getTangutDictMeta(): TangutDictMeta {
  const db = getTextDb();
  const hasPages = Boolean(getPagesDb());
  const hasHanPages = Boolean(getHanPagesDb());
  if (!db) {
    return {
      available: false,
      hanHeads: 0,
      hanWords: 0,
      hanExamples: 0,
      hanPagesAvailable: hasHanPages,
      hanPagesTotal: 0,
      liIndexKeys: 0,
      liPagesAvailable: hasPages,
      liPagesTotal: 0,
      liOcrEntries: 0,
      liOcrExamples: 0,
      liOcrModel: '',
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
    hanPagesAvailable: hasHanPages,
    hanPagesTotal: Number(meta.hanPagesTotal || 0),
    liIndexKeys: Number(meta.liIndexKeys || 0),
    liPagesAvailable: hasPages,
    liPagesTotal: Number(meta.liPagesTotal || 0),
    liOcrEntries: Number(meta.liOcrEntries || 0),
    liOcrExamples: Number(meta.liOcrExamples || 0),
    liOcrModel: String(meta.liOcrModel || ''),
    books: bookRows.map((r) => ({ name: String(r.name), count: Number(r.count) })),
  };
}

export interface TangutDictExample {
  id: number;
  dictSource: 'han' | 'li';
  pageId?: string;
  exTangut: string;
  exChinese: string;
  citation: string;
  citationBook: string;
  headwords: string[];
  glossContext: string;
  /** Matched aligned Leipzig gloss entry from the corpus (if pre-glossed / curated) */
  glossedKey?: string;
  glossedStatus?: CorpusVerificationStatus;
  glossedMarkdown?: string;
  glossedEngine?: string;
}

export interface LiFanwenOcrEntry {
  id: number;
  headword: string;
  liNumber: string;
  fourCorner: string;
  pageId: string;
  phonLine: string;
  englishGloss: string;
  chineseGloss: string;
  examples: TangutDictEntryExample[];
  rawOcrText: string;
  ocrModel: string;
}

const TANGUT_ONLY_RE = /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/gu;

function extractTangutOnly(s: string): string {
  return (s.match(TANGUT_ONLY_RE) || []).join('');
}

function lookupMatchedCorpusGloss(exTangut: string): GlossCacheEntry | null {
  const clean = extractTangutOnly(exTangut);
  if (!clean) return null;
  const key = createHash('md5').update(`tangut:${clean}`).digest('hex').slice(0, 24);
  const userEntry = getCorpusEntryByKey(path.join(getDataDir(), 'gloss_cache.json'), key);
  if (userEntry) return userEntry;

  // Fallback to pre-glossed dictionary examples embedded inside tangut_dict_text.sqlite
  const db = getTextDb();
  if (db && hasTable(db, 'dict_example_glosses')) {
    try {
      const row = db
        .prepare('SELECT status, markdown FROM dict_example_glosses WHERE key = ?')
        .get(key);
      if (row && row.markdown) {
        const st = String(row.status || 'draft');
        const resolvedStatus: CorpusVerificationStatus =
          st === 'verified' || st === 'imported' || st === 'draft' ? st : 'draft';
        return {
          key,
          lang: 'tangut',
          status: resolvedStatus,
          textSnippet: clean.slice(0, 48),
          markdown: String(row.markdown),
          sentences: [],
          detectedScript: 'Tangut',
          updatedAt: '',
        };
      }
    } catch {
      // ignore if embedded table unavailable
    }
  }
  return null;
}

export function searchTangutDictExamples(params?: {
  query?: string;
  book?: string;
  dictSource?: 'all' | 'han' | 'li';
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
  const hasLiEx = hasTable(db, 'li_examples');
  const rawSrc = params?.dictSource;
  const dictSource: 'all' | 'han' | 'li' =
    rawSrc === 'han' || rawSrc === 'li' ? rawSrc : 'all';
  const limit = Math.min(100, Math.max(1, Number(params?.limit) || 30));
  const offset = Math.max(0, Number(params?.offset) || 0);

  if (dictSource === 'li' && !hasLiEx) {
    return { available: true, totalExamples: 0, filteredExamples: 0, examples: [] };
  }

  const hanCount = Number(db.prepare('SELECT COUNT(*) AS c FROM han_examples').get()?.c || 0);
  const liCount = hasLiEx
    ? Number(db.prepare('SELECT COUNT(*) AS c FROM li_examples').get()?.c || 0)
    : 0;
  const totalExamples =
    dictSource === 'han' ? hanCount : dictSource === 'li' ? liCount : hanCount + liCount;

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

  let filteredExamples: number;
  let rows: Array<Record<string, unknown>>;

  if (dictSource === 'han' || (dictSource === 'all' && !hasLiEx)) {
    filteredExamples = Number(
      db.prepare(`SELECT COUNT(*) AS c FROM han_examples WHERE ${whereSql}`).get(...args)?.c || 0,
    );
    rows = db
      .prepare(
        `SELECT id, 'han' AS dict_source, '' AS page_id, ex_tangut, ex_chinese, citation, citation_book, headwords_csv, gloss_context
         FROM han_examples
         WHERE ${whereSql}
         ORDER BY id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);
  } else if (dictSource === 'li') {
    filteredExamples = Number(
      db.prepare(`SELECT COUNT(*) AS c FROM li_examples WHERE ${whereSql}`).get(...args)?.c || 0,
    );
    rows = db
      .prepare(
        `SELECT (id + 1000000) AS id, 'li' AS dict_source, page_id, ex_tangut, ex_chinese, citation, citation_book, headwords_csv, gloss_context
         FROM li_examples
         WHERE ${whereSql}
         ORDER BY id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);
  } else {
    const hanFiltered = Number(
      db.prepare(`SELECT COUNT(*) AS c FROM han_examples WHERE ${whereSql}`).get(...args)?.c || 0,
    );
    const liFiltered = Number(
      db.prepare(`SELECT COUNT(*) AS c FROM li_examples WHERE ${whereSql}`).get(...args)?.c || 0,
    );
    filteredExamples = hanFiltered + liFiltered;
    rows = db
      .prepare(
        `SELECT * FROM (
           SELECT id, 'han' AS dict_source, '' AS page_id, ex_tangut, ex_chinese, citation, citation_book, headwords_csv, gloss_context
           FROM han_examples
           WHERE ${whereSql}
           UNION ALL
           SELECT (id + 1000000) AS id, 'li' AS dict_source, page_id, ex_tangut, ex_chinese, citation, citation_book, headwords_csv, gloss_context
           FROM li_examples
           WHERE ${whereSql}
         )
         ORDER BY id ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...args, ...args, limit, offset);
  }

  return {
    available: true,
    totalExamples,
    filteredExamples,
    examples: rows.map((r) => {
      const exTangut = String(r.ex_tangut || '');
      const matched = lookupMatchedCorpusGloss(exTangut);
      const pid = String(r.page_id || '').trim();
      return {
        id: Number(r.id),
        dictSource: String(r.dict_source) === 'li' ? 'li' : 'han',
        pageId: pid || undefined,
        exTangut,
        exChinese: String(r.ex_chinese || ''),
        citation: String(r.citation || ''),
        citationBook: String(r.citation_book || ''),
        headwords: String(r.headwords_csv || '')
          .split(/\s+/)
          .filter(Boolean),
        glossContext: String(r.gloss_context || ''),
        glossedKey: matched?.key,
        glossedStatus: matched?.status,
        glossedMarkdown: matched?.markdown,
        glossedEngine: matched?.engine,
      };
    }),
  };
}

export interface TangutDictEntryExample {
  et: string;
  ez: string;
  citation: string;
  book: string;
  glossedKey?: string;
  glossedStatus?: CorpusVerificationStatus;
  glossedMarkdown?: string;
  glossedEngine?: string;
}

export interface TangutDictSense {
  num: string;
  text: string;
  examples: TangutDictEntryExample[];
}

export interface TangutDictCompoundBlock {
  headword: string;
  reading: string;
  gongReading: string;
  senses: TangutDictSense[];
}

export interface TangutDictRichDetail {
  verifyBadges?: string[];
  initialClass?: string;
  radical?: string;
  senses?: TangutDictSense[];
  compounds?: TangutDictCompoundBlock[];
  continuationNotes?: string[];
  editorNotes?: string[];
  scanSegmentSummary?: string;
  sourceFooters?: string[];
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
  examples: TangutDictEntryExample[];
  richDetail?: TangutDictRichDetail;
  liPages: string[];
  hanPages: HanScanPageRef[];
}

function enrichExampleWithGloss(
  ex: TangutDictEntryExample,
  memo: Map<string, GlossCacheEntry | null>,
): TangutDictEntryExample {
  const clean = extractTangutOnly(ex.et);
  if (!clean) return ex;
  let matched = memo.get(clean);
  if (matched === undefined) {
    matched = lookupMatchedCorpusGloss(clean);
    memo.set(clean, matched);
  }
  if (!matched) return ex;
  return {
    ...ex,
    glossedKey: matched.key,
    glossedStatus: matched.status,
    glossedMarkdown: matched.markdown,
    glossedEngine: matched.engine,
  };
}

function enrichEntryWithGlosses(
  entry: TangutDictEntry,
  memo: Map<string, GlossCacheEntry | null>,
): TangutDictEntry {
  const examples = (entry.examples || []).map((ex) => enrichExampleWithGloss(ex, memo));
  let richDetail = entry.richDetail;
  if (richDetail) {
    richDetail = {
      ...richDetail,
      senses: richDetail.senses?.map((s) => ({
        ...s,
        examples: (s.examples || []).map((ex) => enrichExampleWithGloss(ex, memo)),
      })),
      compounds: richDetail.compounds?.map((c) => ({
        ...c,
        senses: (c.senses || []).map((s) => ({
          ...s,
          examples: (s.examples || []).map((ex) => enrichExampleWithGloss(ex, memo)),
        })),
      })),
    };
  }
  return { ...entry, examples, richDetail };
}

function parseRichDetailJson(raw: unknown): TangutDictRichDetail | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '{}') return undefined;
  try {
    const parsed = JSON.parse(trimmed) as TangutDictRichDetail;
    return parsed && typeof parsed === 'object' ? parsed : undefined;
  } catch {
    return undefined;
  }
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
  hanPagesAvailable: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  directHanPages: Array<{ key: string; pageId: string; label: string }>;
  entries: TangutDictEntry[];
} {
  const db = getTextDb();
  const liPagesAvailable = Boolean(getPagesDb());
  const hanPagesAvailable = Boolean(getHanPagesDb());
  if (!db) {
    return {
      available: false,
      totalEntries: 0,
      filteredEntries: 0,
      liPagesAvailable,
      hanPagesAvailable,
      directLiPages: [],
      directHanPages: [],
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

  const richEnabled = hasRichDetailColumn(db);
  const richSelect = richEnabled ? ', rich_detail_json' : '';
  const rows = db
    .prepare(
      `SELECT id, headword, entry_type, reading, gong_reading, rhyme, kls_code,
              four_corner, strokes, chinese_trans, gloss_summary, shape_note,
              phon_note, source_page, examples_json, example_count${richSelect}
       FROM han_entries
       WHERE ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`,
    )
    .all(...args, ...orderArgs, limit, offset);

  const liLookupStmt = db.prepare('SELECT DISTINCT page_id FROM li_index WHERE lookup_key = ?');
  const hanScanEnabled = hasHanScanTable(db);
  const hanScanLookupStmt = hanScanEnabled
    ? db.prepare(
        'SELECT vol_label, page_id FROM han_scan_index WHERE lookup_key = ? ORDER BY page_order ASC',
      )
    : null;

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

  const getHanPagesForHeadword = (hw: string): HanScanPageRef[] => {
    if (!hanScanLookupStmt) return [];
    const chars = Array.from(hw).filter((ch) => /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(ch));
    const pages: HanScanPageRef[] = [];
    const seen = new Set<string>();
    // For single-char headwords, include all pages of that entry (e.g., 2–5 pages);
    // for compounds, include the first page of up to 2 constituent characters.
    const charLimit = chars.length <= 1 ? 1 : 2;
    const perCharLimit = chars.length <= 1 ? 8 : 2;
    for (const ch of chars.slice(0, charLimit)) {
      const hits = hanScanLookupStmt.all(ch).slice(0, perCharLimit);
      for (const h of hits) {
        const pid = String(h.page_id || '');
        const lbl = String(h.vol_label || pid);
        if (pid && !seen.has(pid)) {
          seen.add(pid);
          pages.push({ pageId: pid, label: lbl });
        }
      }
    }
    return pages;
  };

  // Direct Li Fanwen & Han Xiaomang lookup for exact Tangut character or code query
  const directLiPages: Array<{ key: string; pageId: string }> = [];
  const directHanPages: Array<{ key: string; pageId: string; label: string }> = [];
  if (q) {
    const directHits = liLookupStmt.all(q);
    for (const h of directHits) {
      directLiPages.push({ key: q, pageId: String(h.page_id) });
    }
    if (hanScanLookupStmt) {
      const seenHan = new Set<string>();
      for (const h of hanScanLookupStmt.all(q).slice(0, 8)) {
        const pid = String(h.page_id || '');
        if (pid && !seenHan.has(pid)) {
          seenHan.add(pid);
          directHanPages.push({
            key: q,
            pageId: pid,
            label: String(h.vol_label || pid),
          });
        }
      }
    }
  }

  return {
    available: true,
    totalEntries,
    filteredEntries,
    liPagesAvailable,
    hanPagesAvailable,
    directLiPages,
    directHanPages,
    entries: rows.map((r) => {
      let examples: TangutDictEntry['examples'];
      try {
        examples = JSON.parse(String(r.examples_json || '[]')) as TangutDictEntry['examples'];
      } catch {
        examples = [];
      }
      const hw = String(r.headword || '');
      const richDetail = richEnabled ? parseRichDetailJson(r.rich_detail_json) : undefined;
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
        glossSummary: resolveChineseGlossSummary(String(r.gloss_summary || ''), richDetail),
        shapeNote: String(r.shape_note || ''),
        phonNote: String(r.phon_note || ''),
        sourcePage: String(r.source_page || ''),
        exampleCount: Number(r.example_count || 0),
        examples,
        richDetail,
        liPages: getLiPagesForHeadword(hw),
        hanPages: getHanPagesForHeadword(hw),
      };
    }),
  };
}

const TANGUT_LEADING_RE = /^[\u{17000}-\u{18D7F}]/u;
const TANGUT_ANY_RE = /[\u{17000}-\u{18D7F}]/u;

function resolveChineseGlossSummary(rawGloss: string, richDetail?: TangutDictRichDetail): string {
  const gs = (rawGloss || '').trim();
  if (!gs || !TANGUT_LEADING_RE.test(gs)) return gs;
  if (richDetail && Array.isArray(richDetail.senses)) {
    for (const sn of richDetail.senses) {
      const txt = String(sn?.text || '').split('■')[0].trim();
      if (!txt) continue;
      let s = txt.replace(/^[\u{17000}-\u{18D7F}\s×□○·\-—：:]+/u, '').trim();
      const nextTxg = s.search(TANGUT_ANY_RE);
      if (nextTxg > 0) s = s.slice(0, nextTxg).trim();
      s = s
        .replace(/[（(](?:合编|合編|同音|文海|掌中珠|类林|類林|碎金|杂字|雜字|夏汉|夏漢|立[①-⑳]|[0-9]+\.[0-9]+[ab]?)[^）)]*[）)]/g, '')
        .trim();
      const m = s.match(/^[（(]([^）)]{1,10})[）)]\s*(.+)$/);
      if (m) {
        const headZh = m[1].trim();
        const bodyZh = m[2].replace(/^[\u{17000}-\u{18D7F}\s×□]+/u, '').split('。')[0].replace(/[。；;，,\s]+$/, '').trim();
        if (headZh && !TANGUT_LEADING_RE.test(headZh)) {
          return (bodyZh ? `${headZh}：${bodyZh}` : headZh).slice(0, 40);
        }
      }
      const clean = s.split('。')[0].replace(/[。；;，,\s]+$/, '').trim();
      if (clean && !TANGUT_LEADING_RE.test(clean)) return clean.slice(0, 40);
    }
  }
  const nonTxgParts = gs
    .split(/[；;]/)
    .map((p) => p.trim())
    .filter((p) => p && !TANGUT_LEADING_RE.test(p));
  return nonTxgParts.length ? nonTxgParts.join('；').slice(0, 40) : gs;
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

export function getHanXiaomangPagePng(pageId: string): Buffer | null {
  const clean = pageId.trim().toLowerCase();
  if (!/^v\d+_\d{3,5}$/.test(clean)) {
    return null;
  }
  const db = getHanPagesDb();
  if (!db) return null;
  const row = db.prepare('SELECT png_blob FROM han_pages WHERE page_id = ?').get(clean);
  if (!row || !row.png_blob) return null;
  const raw = row.png_blob as Uint8Array | Buffer;
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
}

export function stepHanXiaomangPage(pageId: string, delta: number): string | null {
  const clean = pageId.trim().toLowerCase();
  if (!/^v\d+_\d{3,5}$/.test(clean)) return null;
  const step = delta >= 0 ? 1 : -1;

  // Prefer local han_pages DB seq table, fallback to tangut_dict_text.sqlite han_page_seq
  const pagesDb = getHanPagesDb();
  if (pagesDb) {
    try {
      const cur = pagesDb.prepare('SELECT seq FROM han_pages WHERE page_id = ?').get(clean);
      if (cur && typeof cur.seq === 'number') {
        const next = pagesDb
          .prepare('SELECT page_id FROM han_pages WHERE seq = ?')
          .get(cur.seq + step);
        if (next?.page_id) return String(next.page_id);
      }
    } catch {
      // fallback
    }
  }

  const textDb = getTextDb();
  if (textDb) {
    try {
      const cur = textDb.prepare('SELECT seq FROM han_page_seq WHERE page_id = ?').get(clean);
      if (cur && typeof cur.seq === 'number') {
        const next = textDb
          .prepare('SELECT page_id FROM han_page_seq WHERE seq = ?')
          .get(cur.seq + step);
        if (next?.page_id) return String(next.page_id);
      }
    } catch {
      // ignore
    }
  }
  return null;
}

// --- Unified Tangut Lexicon & Grammatical Phenomenon Lookup (Exact + Fuzzy) ---

function normalizePhonFuzzy(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰ʰˑ·\-=.,;:'"`]/g, '')
    .replace(/ŋ/g, 'ng')
    .replace(/ɣ|ġ/g, 'g')
    .replace(/ə|ɨ/g, 'e')
    .replace(/ś|š/g, 's')
    .replace(/ź|ž/g, 'z')
    .replace(/ʔ/g, '')
    .toLowerCase()
    .trim();
}

export interface TangutLexiconLookupResult {
  query: string;
  fuzzy: boolean;
  dictAvailable: boolean;
  liPagesAvailable: boolean;
  hanPagesAvailable: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  directHanPages: Array<{ key: string; pageId: string; label: string }>;
  entries: TangutDictEntry[];
  liEntries: LiFanwenOcrEntry[];
  relatedCompounds: TangutDictEntry[];
  grammarRules: GrammarRuleEntry[];
  corpusTrustedTotal: number;
  corpusTrustedExamples: GlossCacheEntry[];
  corpusDraftTotal: number;
  corpusDraftExamples: GlossCacheEntry[];
  corpusGlossDistribution: Array<{ glc: string; count: number }>;
}

export function lookupTangutLexicon(params: {
  query: string;
  fuzzy?: boolean;
  limit?: number;
}): TangutLexiconLookupResult {
  const q = (params.query || '').trim();
  const fuzzy = params.fuzzy !== false;
  const limit = Math.min(40, Math.max(5, Number(params.limit) || 16));
  const liPagesAvailable = Boolean(getPagesDb());
  const hanPagesAvailable = Boolean(getHanPagesDb());
  const db = getTextDb();
  const corpusPath = path.join(getDataDir(), 'gloss_cache.json');

  if (!q) {
    return {
      query: '',
      fuzzy,
      dictAvailable: Boolean(db),
      liPagesAvailable,
      hanPagesAvailable,
      directLiPages: [],
      directHanPages: [],
      entries: [],
      liEntries: [],
      relatedCompounds: [],
      grammarRules: [],
      corpusTrustedTotal: 0,
      corpusTrustedExamples: [],
      corpusDraftTotal: 0,
      corpusDraftExamples: [],
      corpusGlossDistribution: [],
    };
  }

  // 1. Dictionary lookup (exact + optional fuzzy phonological / character expansion)
  let entries: TangutDictEntry[] = [];
  let liEntries: LiFanwenOcrEntry[] = [];
  let directLiPages: Array<{ key: string; pageId: string }> = [];
  let directHanPages: Array<{ key: string; pageId: string; label: string }> = [];
  let relatedCompounds: TangutDictEntry[] = [];

  if (db) {
    const primary = searchTangutDictEntries({ query: q, entryType: 'all', limit });
    entries = primary.entries;
    directLiPages = primary.directLiPages;
    directHanPages = primary.directHanPages;

    // Fuzzy phonological / Latin fallback when exact search returns few hits
    const isAsciiOrIpa = /^[A-Za-z0-9\u00C0-\u02AF\u1D00-\u1EFF¹²³⁴⁵⁶⁷⁸⁹⁰\-=.\s'ʔŋɣəɨśź]+$/.test(q);
    if (fuzzy && entries.length < 8 && isAsciiOrIpa) {
      const targetFuzzy = normalizePhonFuzzy(q);
      if (targetFuzzy.length >= 2) {
        const seenIds = new Set(entries.map((e) => e.id));
        const richEnabled = hasRichDetailColumn(db);
        const richSelect = richEnabled ? ', rich_detail_json' : '';
        const scanRows = db
          .prepare(
            `SELECT id, headword, entry_type, reading, gong_reading, rhyme, kls_code,
                    four_corner, strokes, chinese_trans, gloss_summary, shape_note,
                    phon_note, source_page, examples_json, example_count${richSelect}
             FROM han_entries
             WHERE entry_type = 'head'
             ORDER BY example_count DESC`,
          )
          .all();
        const liLookupStmt = db.prepare('SELECT DISTINCT page_id FROM li_index WHERE lookup_key = ?');
        const hanScanLookupStmt = hasHanScanTable(db)
          ? db.prepare('SELECT vol_label, page_id FROM han_scan_index WHERE lookup_key = ? ORDER BY page_order ASC')
          : null;
        for (const r of scanRows) {
          if (entries.length >= limit) break;
          const id = Number(r.id);
          if (seenIds.has(id)) continue;
          const r1 = normalizePhonFuzzy(String(r.reading || ''));
          const r2 = normalizePhonFuzzy(String(r.gong_reading || ''));
          if (
            r1 === targetFuzzy ||
            r2 === targetFuzzy ||
            (targetFuzzy.length >= 3 && (r1.includes(targetFuzzy) || r2.includes(targetFuzzy)))
          ) {
            seenIds.add(id);
            const hw = String(r.headword || '');
            const liHits = liLookupStmt.all(hw).map((h) => String(h.page_id || '')).filter(Boolean);
            const hanHits: HanScanPageRef[] = hanScanLookupStmt
              ? hanScanLookupStmt
                  .all(hw)
                  .slice(0, 8)
                  .map((h) => ({
                    pageId: String(h.page_id || ''),
                    label: String(h.vol_label || h.page_id || ''),
                  }))
                  .filter((h) => Boolean(h.pageId))
              : [];
            let exs: TangutDictEntry['examples'];
            try {
              exs = JSON.parse(String(r.examples_json || '[]')) as TangutDictEntry['examples'];
            } catch {
              exs = [];
            }
            entries.push({
              id,
              headword: hw,
              entryType: 'head',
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
              examples: exs,
              richDetail: richEnabled ? parseRichDetailJson(r.rich_detail_json) : undefined,
              liPages: liHits,
              hanPages: hanHits,
            });
          }
        }
      }
    }

    // Fuzzy CJK/Tangut multi-char character-by-character expansion if no exact match
    if (fuzzy && entries.length === 0) {
      const tangutChars = Array.from(extractTangutOnly(q));
      if (tangutChars.length >= 2) {
        const seenIds = new Set<number>();
        for (const ch of tangutChars.slice(0, 6)) {
          const sub = searchTangutDictEntries({ query: ch, entryType: 'head', limit: 3 });
          for (const e of sub.entries) {
            if (!seenIds.has(e.id)) {
              seenIds.add(e.id);
              entries.push(e);
            }
          }
        }
      }
    }

    // Enrich top matched dictionary entries' examples & compound examples with pre-glossed Leipzig alignments
    const glossMemo = new Map<string, GlossCacheEntry | null>();
    entries = entries.map((e, idx) => (idx < 8 ? enrichEntryWithGlosses(e, glossMemo) : e));

    // Also query Li Fanwen OCR structured entries (`li_entries`) when available
    if (hasTable(db, 'li_entries')) {
      const targetHeadwords: string[] = [];
      const seenHw = new Set<string>();
      const directTangutChars = Array.from(extractTangutOnly(q));
      for (const ch of directTangutChars) {
        if (!seenHw.has(ch)) {
          seenHw.add(ch);
          targetHeadwords.push(ch);
        }
      }
      // Only expand to matched Han headwords when user searched by reading/Chinese/code (not explicit Tangut chars)
      if (directTangutChars.length === 0) {
        for (const e of entries.slice(0, 6)) {
          if (e.entryType === 'head' && !seenHw.has(e.headword)) {
            seenHw.add(e.headword);
            targetHeadwords.push(e.headword);
          }
        }
      }

      const liRows: Array<Record<string, unknown>> = [];
      const seenLiIds = new Set<number>();
      if (targetHeadwords.length > 0) {
        const stmt = db.prepare(
          `SELECT id, headword, li_number, four_corner, page_id, phon_line,
                  english_gloss, chinese_gloss, examples_json, raw_ocr_text, ocr_model
           FROM li_entries
           WHERE headword = ?
           LIMIT 4`,
        );
        for (const hw of targetHeadwords.slice(0, 6)) {
          for (const row of stmt.all(hw)) {
            const rid = Number(row.id);
            if (!seenLiIds.has(rid)) {
              seenLiIds.add(rid);
              liRows.push(row);
            }
          }
        }
      }
      if (liRows.length === 0 && q.length >= 2) {
        const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
        const wParts = terms.map(() => 'INSTR(search_blob_lower, ?) > 0');
        const rows = db
          .prepare(
            `SELECT id, headword, li_number, four_corner, page_id, phon_line,
                    english_gloss, chinese_gloss, examples_json, raw_ocr_text, ocr_model
             FROM li_entries
             WHERE ${wParts.join(' AND ')}
             LIMIT 6`,
          )
          .all(...terms);
        for (const row of rows) {
          const rid = Number(row.id);
          if (!seenLiIds.has(rid)) {
            seenLiIds.add(rid);
            liRows.push(row);
          }
        }
      }

      liEntries = liRows.map((r) => {
        let exs: TangutDictEntryExample[];
        try {
          exs = JSON.parse(String(r.examples_json || '[]')) as TangutDictEntryExample[];
        } catch {
          exs = [];
        }
        return {
          id: Number(r.id),
          headword: String(r.headword || ''),
          liNumber: String(r.li_number || ''),
          fourCorner: String(r.four_corner || ''),
          pageId: String(r.page_id || ''),
          phonLine: String(r.phon_line || ''),
          englishGloss: String(r.english_gloss || ''),
          chineseGloss: String(r.chinese_gloss || ''),
          examples: exs.map((ex) => enrichExampleWithGloss(ex, glossMemo)),
          rawOcrText: String(r.raw_ocr_text || ''),
          ocrModel: String(r.ocr_model || 'mixocr-v4.9'),
        };
      });
    }

    // Related compounds containing the queried Tangut headword
    const tangutQ = extractTangutOnly(q);
    if (tangutQ.length >= 1) {
      const compRes = searchTangutDictEntries({ query: tangutQ, entryType: 'word', limit: 20 });
      const existingHw = new Set(entries.map((e) => e.headword));
      relatedCompounds = compRes.entries.filter((c) => !existingHw.has(c.headword)).slice(0, 16);
    }
  }

  // 2. Grammar & linguistic phenomenon detection across ALL Tangut grammar_kb rules
  const kb = getGrammarKb();
  const tangutRules = kb.rules.filter((r) => r.language === 'tangut');
  const tangutCharsInQuery = new Set(Array.from(extractTangutOnly(q)));
  // Also include top matched headword characters when user searched by reading/Chinese!
  for (const e of entries.slice(0, 3)) {
    if (e.entryType === 'head') {
      for (const ch of Array.from(extractTangutOnly(e.headword))) {
        tangutCharsInQuery.add(ch);
      }
    }
  }
  const qLower = q.toLowerCase();
  const qFuzzy = normalizePhonFuzzy(q);
  const scoredRules: Array<{ rule: GrammarRuleEntry; score: number }> = [];

  for (const rule of tangutRules) {
    let score = 0;
    const pats = rule.patterns || [];
    for (const p of pats) {
      if (!p) continue;
      if (p === q || (extractTangutOnly(q) && p === extractTangutOnly(q))) {
        score += 100;
      } else if (tangutCharsInQuery.size > 0 && Array.from(tangutCharsInQuery).some((c) => p.includes(c))) {
        score += 60;
      } else if (p.toLowerCase() === qLower) {
        score += 50;
      } else if (fuzzy && qFuzzy.length >= 2 && normalizePhonFuzzy(p) === qFuzzy) {
        score += 35;
      }
    }
    if (rule.glossTag && rule.glossTag.toLowerCase().includes(qLower) && qLower.length >= 2) {
      score += 45;
    }
    if (rule.title.toLowerCase().includes(qLower) || rule.rule.toLowerCase().includes(qLower)) {
      score += 25;
    }
    if (tangutCharsInQuery.size > 0 && Array.from(tangutCharsInQuery).some((c) => rule.rule.includes(c))) {
      score += 40;
    }
    if (score > 0) {
      scoredRules.push({ rule, score });
    }
  }
  scoredRules.sort((a, b) => b.score - a.score);
  const grammarRules = scoredRules.slice(0, 12).map((s) => s.rule);

  // 3. Whole-corpus aligned Leipzig examples (strictly separated into Trusted vs. Draft!)
  const corpusQueryTerm = extractTangutOnly(q) || (entries[0]?.headword ? entries[0].headword : q);
  const verifiedRes = queryCorpusFromStore(corpusPath, {
    lang: 'tangut',
    query: corpusQueryTerm,
    status: 'verified',
    limit: 12,
  });
  const importedRes = queryCorpusFromStore(corpusPath, {
    lang: 'tangut',
    query: corpusQueryTerm,
    status: 'imported',
    limit: 16,
  });
  const draftRes = queryCorpusFromStore(corpusPath, {
    lang: 'tangut',
    query: corpusQueryTerm,
    status: 'draft',
    limit: 16,
  });

  const corpusTrustedExamples = [...verifiedRes.entries, ...importedRes.entries].slice(0, 18);
  const corpusTrustedTotal = verifiedRes.filteredEntries + importedRes.filteredEntries;

  // Summarize gloss distribution across matched trusted corpus examples for the target Tangut word
  const glossDistMap = new Map<string, number>();
  const targetT = extractTangutOnly(corpusQueryTerm);
  if (targetT) {
    for (const entry of corpusTrustedExamples) {
      for (const s of entry.sentences || []) {
        for (const tok of s.tokens || []) {
          const tokT = extractTangutOnly(tok.gla || '');
          if (tokT && (tokT === targetT || tokT.includes(targetT))) {
            const g = (tok.glc || '').trim();
            if (g && g !== '—') {
              glossDistMap.set(g, (glossDistMap.get(g) || 0) + 1);
            }
          }
        }
      }
    }
  }
  const corpusGlossDistribution = Array.from(glossDistMap.entries())
    .map(([glc, count]) => ({ glc, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    query: q,
    fuzzy,
    dictAvailable: Boolean(db),
    liPagesAvailable,
    hanPagesAvailable,
    directLiPages,
    directHanPages,
    entries,
    liEntries,
    relatedCompounds,
    grammarRules,
    corpusTrustedTotal,
    corpusTrustedExamples,
    corpusDraftTotal: draftRes.filteredEntries,
    corpusDraftExamples: draftRes.entries,
    corpusGlossDistribution,
  };
}

// ============================================================================
// Automatic GitHub Release Dictionary Pack Bootstrap (for fresh git clones)
// ============================================================================

const DEFAULT_DICT_RELEASE_BASE =
  'https://github.com/LeonieGUO/vyutpatti/releases/download/dict-data-v1';

interface DictReleaseAssetDef {
  id: 'text_db';
  assetName: string;
  targetFile: string;
  label: string;
  gzipped: boolean;
  required: boolean;
}

/**
 * Only the structured text index is downloaded from GitHub Releases.
 * Scanned dictionary page packs (`han_xiaomang_pages.sqlite`, `li_fanwen_pages.sqlite`)
 * are strictly user-supplied / locally imported and never distributed by Vyutpatti.
 */
const DICT_RELEASE_ASSETS: DictReleaseAssetDef[] = [
  {
    id: 'text_db',
    assetName: 'tangut_dict_text.sqlite.gz',
    targetFile: 'tangut_dict_text.sqlite',
    label: '西夏語辭書文本索引與自動預標註庫',
    gzipped: true,
    required: true,
  },
];

export interface TangutDictBootstrapStatus {
  phase: 'idle' | 'downloading' | 'ready' | 'partial' | 'error';
  textDbReady: boolean;
  liPagesReady: boolean;
  hanPagesReady: boolean;
  scanPolicy: 'user-supplied-local-only';
  currentAsset?: string;
  currentLabel?: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  completedAssets: string[];
  releaseUrl: string;
  targetDir: string;
  error?: string;
  updatedAt: string;
}

const dictBootstrapState: TangutDictBootstrapStatus = {
  phase: 'idle',
  textDbReady: false,
  liPagesReady: false,
  hanPagesReady: false,
  scanPolicy: 'user-supplied-local-only',
  downloadedBytes: 0,
  totalBytes: 0,
  percent: 0,
  completedAssets: [],
  releaseUrl: process.env.VYUTPATTI_DICT_RELEASE_URL || DEFAULT_DICT_RELEASE_BASE,
  targetDir: path.join(os.homedir(), '.vyutpatti-dictionaries'),
  updatedAt: new Date().toISOString(),
};

let activeBootstrapPromise: Promise<TangutDictBootstrapStatus> | null = null;

function refreshAssetReadiness(): void {
  dictBootstrapState.textDbReady = Boolean(findTextDbSource());
  dictBootstrapState.liPagesReady = Boolean(findPagesDbSource());
  dictBootstrapState.hanPagesReady = Boolean(findHanPagesDbSource());
  const done: string[] = [];
  if (dictBootstrapState.textDbReady) done.push('text_db');
  if (dictBootstrapState.liPagesReady) done.push('li_pages');
  if (dictBootstrapState.hanPagesReady) done.push('han_pages');
  dictBootstrapState.completedAssets = done;
  if (dictBootstrapState.phase !== 'downloading') {
    if (dictBootstrapState.textDbReady) {
      dictBootstrapState.phase = 'ready';
      dictBootstrapState.percent = 100;
    }
  }
  dictBootstrapState.updatedAt = new Date().toISOString();
}

export function getTangutDictBootstrapStatus(): TangutDictBootstrapStatus {
  refreshAssetReadiness();
  return { ...dictBootstrapState };
}

const SQLITE_HEADER_MAGIC = Buffer.from('SQLite format 3\0', 'utf8');

function validateScanSqliteFile(filePath: string): { pageCount: number } {
  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size < 4096) {
    throw new Error('檔案過小或不是有效的 SQLite 資料庫。');
  }
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    if (!header.equals(SQLITE_HEADER_MAGIC)) {
      throw new Error('檔案標頭不符 SQLite 3 格式（請匯入本地掃描圖庫 .sqlite 檔）。');
    }
  } finally {
    fs.closeSync(fd);
  }
  const DatabaseSyncCtor = getDatabaseSyncCtor();
  if (!DatabaseSyncCtor) {
    throw new Error('Node.js 22.13+ 內建 node:sqlite 不可用，無法驗證本機 SQLite 掃描圖庫。');
  }
  const db = new DatabaseSyncCtor(filePath, { readOnly: true });
  try {
    const tbl = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pages'")
      .get();
    if (!tbl?.name) {
      throw new Error('此 SQLite 資料庫缺少 pages 掃描頁資料表，無法作為辭書掃描圖庫。');
    }
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM pages').get();
    const pageCount = Number(row?.cnt || 0);
    if (pageCount <= 0) {
      throw new Error('pages 資料表為空，請確認本機掃描圖庫已正確建置。');
    }
    return { pageCount };
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

export function importLocalDictionaryScanPack(params: {
  dict: 'han' | 'li';
  sourcePath?: string;
  buffer?: Buffer;
}): {
  dict: 'han' | 'li';
  targetFile: string;
  targetPath: string;
  pageCount: number;
  sizeBytes: number;
  status: TangutDictBootstrapStatus;
} {
  const targetFile = params.dict === 'han' ? 'han_xiaomang_pages.sqlite' : 'li_fanwen_pages.sqlite';
  const targetDir = path.join(os.homedir(), '.vyutpatti-dictionaries');
  fs.mkdirSync(targetDir, { recursive: true });
  const finalPath = path.join(targetDir, targetFile);
  const tmpPath = `${finalPath}.import.${process.pid}.${Date.now()}.tmp`;

  try {
    if (params.buffer && params.buffer.length > 0) {
      fs.writeFileSync(tmpPath, params.buffer);
    } else if (params.sourcePath) {
      const resolvedSrc = path.resolve(params.sourcePath.trim());
      if (!fs.existsSync(resolvedSrc) || !fs.statSync(resolvedSrc).isFile()) {
        throw new Error(`找不到指定路徑的本機檔案：${resolvedSrc}`);
      }
      if (resolvedSrc !== finalPath) {
        fs.copyFileSync(resolvedSrc, tmpPath);
      } else {
        const { pageCount } = validateScanSqliteFile(finalPath);
        refreshAssetReadiness();
        return {
          dict: params.dict,
          targetFile,
          targetPath: finalPath,
          pageCount,
          sizeBytes: fs.statSync(finalPath).size,
          status: getTangutDictBootstrapStatus(),
        };
      }
    } else {
      throw new Error('請提供本機 .sqlite 檔案上傳或有效路徑。');
    }

    const { pageCount } = validateScanSqliteFile(tmpPath);

    // Close existing cached DB handle before replacing file
    if (params.dict === 'han' && hanPagesDbCache) {
      try {
        hanPagesDbCache.db.close();
      } catch {
        // ignore
      }
      hanPagesDbCache = null;
    } else if (params.dict === 'li' && pagesDbCache) {
      try {
        pagesDbCache.db.close();
      } catch {
        // ignore
      }
      pagesDbCache = null;
    }

    fs.renameSync(tmpPath, finalPath);
    const sizeBytes = fs.statSync(finalPath).size;
    refreshAssetReadiness();
    return {
      dict: params.dict,
      targetFile,
      targetPath: finalPath,
      pageCount,
      sizeBytes,
      status: getTangutDictBootstrapStatus(),
    };
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    throw err;
  }
}

async function downloadSingleAsset(
  baseUrl: string,
  targetDir: string,
  asset: DictReleaseAssetDef,
): Promise<void> {
  fs.mkdirSync(targetDir, { recursive: true });
  const finalPath = path.join(targetDir, asset.targetFile);
  const tmpPath = `${finalPath}.download.${process.pid}.tmp`;
  const url = `${baseUrl.replace(/\/+$/, '')}/${asset.assetName}`;

  dictBootstrapState.currentAsset = asset.id;
  dictBootstrapState.currentLabel = asset.label;
  dictBootstrapState.downloadedBytes = 0;
  dictBootstrapState.totalBytes = 0;
  dictBootstrapState.percent = 0;
  dictBootstrapState.updatedAt = new Date().toISOString();

  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'Vyutpatti-DictBootstrap/1.46' },
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${asset.assetName}`);
  }
  const totalBytes = Number(res.headers.get('content-length') || 0);
  dictBootstrapState.totalBytes = totalBytes;

  let received = 0;
  const webReader = res.body.getReader();
  const nodeReadable = new Readable({
    async read() {
      try {
        const { done, value } = await webReader.read();
        if (done) {
          this.push(null);
          return;
        }
        received += value.byteLength;
        dictBootstrapState.downloadedBytes = received;
        if (totalBytes > 0) {
          dictBootstrapState.percent = Math.min(99, Math.round((received / totalBytes) * 100));
        }
        dictBootstrapState.updatedAt = new Date().toISOString();
        this.push(Buffer.from(value));
      } catch (err) {
        this.destroy(err instanceof Error ? err : new Error(String(err)));
      }
    },
  });

  try {
    const outStream = fs.createWriteStream(tmpPath);
    if (asset.gzipped) {
      await pipeline(nodeReadable, createGunzip(), outStream);
    } else {
      await pipeline(nodeReadable, outStream);
    }
    fs.renameSync(tmpPath, finalPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export async function ensureTangutDictionariesBootstrapped(options?: {
  textOnly?: boolean;
  force?: boolean;
}): Promise<TangutDictBootstrapStatus> {
  if (
    !options?.force &&
    (process.env.VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD === '1' ||
      process.env.NODE_ENV === 'test' ||
      Boolean(process.env.K_SERVICE))
  ) {
    return getTangutDictBootstrapStatus();
  }

  refreshAssetReadiness();
  const wanted = DICT_RELEASE_ASSETS.filter((a) => !options?.textOnly || a.required);
  const missing = wanted.filter((a) => {
    if (a.id === 'text_db') return !dictBootstrapState.textDbReady;
    return false;
  });

  if (missing.length === 0) {
    return getTangutDictBootstrapStatus();
  }

  if (activeBootstrapPromise) return activeBootstrapPromise;

  const baseUrl = process.env.VYUTPATTI_DICT_RELEASE_URL || DEFAULT_DICT_RELEASE_BASE;
  const targetDir = path.join(os.homedir(), '.vyutpatti-dictionaries');
  dictBootstrapState.releaseUrl = baseUrl;
  dictBootstrapState.targetDir = targetDir;
  dictBootstrapState.phase = 'downloading';
  dictBootstrapState.error = undefined;

  activeBootstrapPromise = (async () => {
    try {
      for (const asset of missing) {
        console.log(`📚 [DictBootstrap] Auto-downloading ${asset.assetName} from GitHub Release…`);
        await downloadSingleAsset(baseUrl, targetDir, asset);
        refreshAssetReadiness();
        console.log(`✅ [DictBootstrap] Installed ${asset.targetFile}`);
      }
      dictBootstrapState.currentAsset = undefined;
      dictBootstrapState.currentLabel = undefined;
      dictBootstrapState.phase = dictBootstrapState.textDbReady ? 'ready' : 'error';
      dictBootstrapState.percent = 100;
      dictBootstrapState.updatedAt = new Date().toISOString();
    } catch (err) {
      dictBootstrapState.error = err instanceof Error ? err.message : String(err);
      dictBootstrapState.phase = dictBootstrapState.textDbReady ? 'partial' : 'error';
      dictBootstrapState.updatedAt = new Date().toISOString();
      console.warn(`⚠️ [DictBootstrap] Dictionary download interrupted: ${dictBootstrapState.error}`);
    } finally {
      activeBootstrapPromise = null;
    }
    return getTangutDictBootstrapStatus();
  })();

  return activeBootstrapPromise;
}
