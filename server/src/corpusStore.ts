import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import type {
  CorpusInterpretation,
  CorpusVerificationStatus,
  GlossCacheEntry,
  InterpretationStance,
  ParallelWitness,
} from './grammarKbService.js';

const require = createRequire(import.meta.url);

// Minimal structural interface for Node's built-in `node:sqlite` DatabaseSync
interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

type DatabaseSyncCtor = new (location: string) => SqliteDatabase;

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

const DRAFT_DEFAULT_SOURCES = new Set(['', '工作台即時標註', '個人閱讀器標註語料']);

export function resolveCorpusStatusInternal(
  entry: Partial<GlossCacheEntry>,
): CorpusVerificationStatus {
  if (entry.status === 'verified' || entry.status === 'imported' || entry.status === 'draft') {
    return entry.status;
  }
  const src = (entry.sourceDoc || '').trim();
  return DRAFT_DEFAULT_SOURCES.has(src) ? 'draft' : 'imported';
}

function buildSearchBlob(e: GlossCacheEntry): string {
  const parts: string[] = [
    e.textSnippet || '',
    e.sourceDoc || '',
    e.reviewerNote || '',
    e.markdown || '',
  ];
  for (const interp of e.interpretations || []) {
    if (interp.scholar) parts.push(interp.scholar);
    if (interp.citation) parts.push(interp.citation);
    if (interp.targetForm) parts.push(interp.targetForm);
    if (interp.reading) parts.push(interp.reading);
    if (interp.commentary) parts.push(interp.commentary);
  }
  for (const par of e.parallels || []) {
    if (par.label) parts.push(par.label);
    if (par.text) parts.push(par.text);
    if (par.translation) parts.push(par.translation);
    if (par.glossMarkdown) parts.push(par.glossMarkdown);
  }
  for (const s of e.sentences || []) {
    if (s.ex) parts.push(s.ex);
    if (s.ft) parts.push(s.ft);
    for (const t of s.tokens || []) {
      if (t.gla) parts.push(t.gla);
      if (t.glb) parts.push(t.glb);
      if (t.glc) parts.push(t.glc);
    }
  }
  return parts.join(' ');
}

function getFileStamp(filePath: string): { exists: boolean; mtimeMs: number; size: number } {
  try {
    const st = fs.statSync(filePath);
    return { exists: true, mtimeMs: Math.floor(st.mtimeMs), size: st.size };
  } catch {
    return { exists: false, mtimeMs: 0, size: 0 };
  }
}

function atomicWriteJson(filePath: string, data: Record<string, GlossCacheEntry>): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function loadRawJsonMap(filePath: string): Record<string, GlossCacheEntry> {
  if (!fs.existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, GlossCacheEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface SqliteHandle {
  jsonPath: string;
  dbPath: string;
  db: SqliteDatabase;
  syncedMtimeMs: number;
  syncedSize: number;
  lastStatCheckMs: number;
}

interface MemoryHandle {
  jsonPath: string;
  map: Record<string, GlossCacheEntry>;
  syncedMtimeMs: number;
  syncedSize: number;
}

let activeSqlite: SqliteHandle | null = null;
let activeMemory: MemoryHandle | null = null;

function computeLocalDbPath(jsonPath: string): string {
  const hash = createHash('sha256').update(path.resolve(jsonPath)).digest('hex').slice(0, 16);
  const baseDir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
  fs.mkdirSync(baseDir, { recursive: true });
  return path.join(baseDir, `corpus_${hash}.sqlite`);
}

const SCHEMA_VERSION = '3';

function initSqliteSchema(db: SqliteDatabase): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA temp_store = MEMORY;

    CREATE TABLE IF NOT EXISTS corpus_meta (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    );
  `);

  const curSchema = String(
    db.prepare("SELECT v FROM corpus_meta WHERE k = 'schemaVersion'").get()?.v || '',
  );
  if (curSchema !== SCHEMA_VERSION) {
    db.exec(`
      DROP TABLE IF EXISTS corpus_entries;
      DROP TABLE IF EXISTS corpus_tokens;
      DROP TABLE IF EXISTS corpus_fts;
      DELETE FROM corpus_meta;
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS corpus_entries (
      key TEXT PRIMARY KEY,
      lang TEXT NOT NULL,
      source_doc TEXT NOT NULL,
      status TEXT NOT NULL,
      engine TEXT,
      verified_at TEXT,
      reviewer_note TEXT,
      interpretations_json TEXT NOT NULL DEFAULT '[]',
      interpretation_count INTEGER NOT NULL DEFAULT 0,
      parallels_json TEXT NOT NULL DEFAULT '[]',
      parallel_count INTEGER NOT NULL DEFAULT 0,
      text_snippet TEXT NOT NULL,
      markdown TEXT NOT NULL,
      sentences_json TEXT NOT NULL,
      sentence_count INTEGER NOT NULL DEFAULT 0,
      syntax_note TEXT,
      detected_script TEXT NOT NULL,
      created_at TEXT,
      updated_at TEXT NOT NULL,
      search_blob_lower TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_corpus_lang_status_updated
      ON corpus_entries(lang, status, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_source
      ON corpus_entries(lang, source_doc);
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_apparatus
      ON corpus_entries(lang, interpretation_count);
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_parallels
      ON corpus_entries(lang, parallel_count);

    CREATE TABLE IF NOT EXISTS corpus_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_key TEXT NOT NULL,
      lang TEXT NOT NULL,
      source_doc TEXT NOT NULL,
      status_rank INTEGER NOT NULL,
      gla_norm TEXT NOT NULL,
      glb TEXT NOT NULL,
      glc TEXT NOT NULL,
      ex_text TEXT NOT NULL,
      ft_text TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_corpus_tokens_rank
      ON corpus_tokens(status_rank ASC, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_corpus_tokens_entry
      ON corpus_tokens(entry_key);
    CREATE INDEX IF NOT EXISTS idx_corpus_tokens_lang_gla
      ON corpus_tokens(lang, gla_norm);

    CREATE VIRTUAL TABLE IF NOT EXISTS corpus_fts USING fts5(
      entry_key UNINDEXED,
      content,
      tokenize = 'unicode61 remove_diacritics 0'
    );
  `);

  db.prepare(
    'INSERT INTO corpus_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
  ).run('schemaVersion', SCHEMA_VERSION);
}

function rowToEntry(row: Record<string, unknown>): GlossCacheEntry {
  let sentences: GlossCacheEntry['sentences'] = [];
  try {
    sentences = JSON.parse(String(row.sentences_json || '[]')) as GlossCacheEntry['sentences'];
  } catch {
    sentences = [];
  }
  let interpretations: CorpusInterpretation[] | undefined;
  try {
    const parsedInterp = JSON.parse(String(row.interpretations_json || '[]')) as CorpusInterpretation[];
    if (Array.isArray(parsedInterp) && parsedInterp.length > 0) {
      interpretations = parsedInterp;
    }
  } catch {
    interpretations = undefined;
  }
  let parallels: ParallelWitness[] | undefined;
  try {
    const parsedPar = JSON.parse(String(row.parallels_json || '[]')) as ParallelWitness[];
    if (Array.isArray(parsedPar) && parsedPar.length > 0) {
      parallels = parsedPar;
    }
  } catch {
    parallels = undefined;
  }
  return {
    key: String(row.key),
    lang: String(row.lang || 'tangut'),
    sourceDoc: String(row.source_doc || '') || undefined,
    status: resolveCorpusStatusInternal({
      status: row.status as CorpusVerificationStatus,
      sourceDoc: String(row.source_doc || ''),
    }),
    engine: row.engine ? String(row.engine) : undefined,
    verifiedAt: row.verified_at ? String(row.verified_at) : undefined,
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : undefined,
    interpretations,
    parallels,
    textSnippet: String(row.text_snippet || ''),
    markdown: String(row.markdown || ''),
    sentences,
    syntaxNote: row.syntax_note ? String(row.syntax_note) : undefined,
    detectedScript: String(row.detected_script || row.lang || 'tangut'),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: String(row.updated_at || ''),
  };
}

function insertEntryIntoDb(
  db: SqliteDatabase,
  stmts: {
    upsertEntry: SqliteStatement;
    delTokens: SqliteStatement;
    insToken: SqliteStatement;
    delFts: SqliteStatement;
    insFts: SqliteStatement;
  },
  entry: GlossCacheEntry,
  isBulkRebuild = false,
): void {
  const status = resolveCorpusStatusInternal(entry);
  const lang = (entry.lang || entry.detectedScript || 'tangut').toLowerCase();
  const sourceDoc = (entry.sourceDoc || '工作台即時標註').trim();
  const sentences = Array.isArray(entry.sentences) ? entry.sentences : [];
  const interpretations = Array.isArray(entry.interpretations) ? entry.interpretations : [];
  const parallels = Array.isArray(entry.parallels) ? entry.parallels : [];
  const searchBlob = buildSearchBlob(entry);
  const updatedAt = entry.updatedAt || new Date().toISOString();

  stmts.upsertEntry.run(
    entry.key,
    lang,
    sourceDoc,
    status,
    entry.engine || null,
    entry.verifiedAt || null,
    entry.reviewerNote || null,
    JSON.stringify(interpretations),
    interpretations.length,
    JSON.stringify(parallels),
    parallels.length,
    entry.textSnippet || '',
    entry.markdown || '',
    JSON.stringify(sentences),
    sentences.length,
    entry.syntaxNote || null,
    entry.detectedScript || lang,
    entry.createdAt || null,
    updatedAt,
    searchBlob.toLowerCase(),
  );

  if (!isBulkRebuild) {
    stmts.delTokens.run(entry.key);
  }
  if (status === 'verified' || status === 'imported') {
    const rank = status === 'verified' ? 0 : 1;
    for (const s of sentences) {
      const exText = String(s.ex || '');
      const ftText = String(s.ft || '');
      for (const tok of s.tokens || []) {
        const form = tok.gla?.replace(/[།༎।॥,.;:，。；：]+$/g, '').trim();
        if (!form || form.length < 2) continue;
        if (tok.glc && tok.glc !== '—') {
          stmts.insToken.run(
            entry.key,
            lang,
            sourceDoc,
            rank,
            form,
            String(tok.glb || '').trim(),
            tok.glc.trim(),
            exText,
            ftText,
            updatedAt,
          );
        }
      }
    }
  }

  if (!isBulkRebuild) {
    stmts.delFts.run(entry.key);
  }
  stmts.insFts.run(entry.key, searchBlob);
  void db;
}

function prepareWriteStatements(db: SqliteDatabase) {
  return {
    upsertEntry: db.prepare(`
      INSERT INTO corpus_entries (
        key, lang, source_doc, status, engine, verified_at, reviewer_note,
        interpretations_json, interpretation_count,
        parallels_json, parallel_count,
        text_snippet, markdown, sentences_json, sentence_count, syntax_note,
        detected_script, created_at, updated_at, search_blob_lower
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET
        lang = excluded.lang,
        source_doc = excluded.source_doc,
        status = excluded.status,
        engine = excluded.engine,
        verified_at = excluded.verified_at,
        reviewer_note = excluded.reviewer_note,
        interpretations_json = excluded.interpretations_json,
        interpretation_count = excluded.interpretation_count,
        parallels_json = excluded.parallels_json,
        parallel_count = excluded.parallel_count,
        text_snippet = excluded.text_snippet,
        markdown = excluded.markdown,
        sentences_json = excluded.sentences_json,
        sentence_count = excluded.sentence_count,
        syntax_note = excluded.syntax_note,
        detected_script = excluded.detected_script,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        search_blob_lower = excluded.search_blob_lower
    `),
    delTokens: db.prepare('DELETE FROM corpus_tokens WHERE entry_key = ?'),
    insToken: db.prepare(
      'INSERT INTO corpus_tokens (entry_key, lang, source_doc, status_rank, gla_norm, glb, glc, ex_text, ft_text, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ),
    delFts: db.prepare('DELETE FROM corpus_fts WHERE entry_key = ?'),
    insFts: db.prepare('INSERT INTO corpus_fts (entry_key, content) VALUES (?, ?)'),
  };
}

function ensureSqliteHandle(jsonPath: string): SqliteHandle | null {
  const Ctor = getDatabaseSyncCtor();
  if (!Ctor) return null;

  const resolvedJson = path.resolve(jsonPath);
  if (activeSqlite && activeSqlite.jsonPath !== resolvedJson) {
    try {
      activeSqlite.db.close();
    } catch {
      // ignore
    }
    activeSqlite = null;
  }

  if (!activeSqlite) {
    const dbPath = computeLocalDbPath(resolvedJson);
    const db = new Ctor(dbPath);
    initSqliteSchema(db);
    const metaMtime = Number(
      db.prepare("SELECT v FROM corpus_meta WHERE k = 'mtimeMs'").get()?.v || 0,
    );
    const metaSize = Number(
      db.prepare("SELECT v FROM corpus_meta WHERE k = 'size'").get()?.v || 0,
    );
    activeSqlite = {
      jsonPath: resolvedJson,
      dbPath,
      db,
      syncedMtimeMs: metaMtime,
      syncedSize: metaSize,
      lastStatCheckMs: 0,
    };
  }

  const nowMs = Date.now();
  const statCacheTtlMs = process.env.K_SERVICE ? 5000 : 0;
  if (
    statCacheTtlMs > 0 &&
    activeSqlite.lastStatCheckMs > 0 &&
    nowMs - activeSqlite.lastStatCheckMs < statCacheTtlMs
  ) {
    return activeSqlite;
  }

  const stamp = getFileStamp(resolvedJson);
  activeSqlite.lastStatCheckMs = nowMs;
  if (!stamp.exists) {
    if (activeSqlite.syncedMtimeMs !== 0 || activeSqlite.syncedSize !== 0) {
      activeSqlite.db.exec(`
        BEGIN IMMEDIATE;
        DELETE FROM corpus_entries;
        DELETE FROM corpus_tokens;
        DELETE FROM corpus_fts;
        DELETE FROM corpus_meta;
        COMMIT;
      `);
      activeSqlite.syncedMtimeMs = 0;
      activeSqlite.syncedSize = 0;
    }
    return activeSqlite;
  }

  if (stamp.mtimeMs !== activeSqlite.syncedMtimeMs || stamp.size !== activeSqlite.syncedSize) {
    const rawMap = loadRawJsonMap(resolvedJson);
    const db = activeSqlite.db;
    const stmts = prepareWriteStatements(db);
    const setMeta = db.prepare(
      'INSERT INTO corpus_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
    );
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec('DELETE FROM corpus_entries; DELETE FROM corpus_tokens; DELETE FROM corpus_fts;');
      const seenKeys = new Set<string>();
      for (const entry of Object.values(rawMap)) {
        if (!entry || !entry.key || seenKeys.has(entry.key)) continue;
        seenKeys.add(entry.key);
        insertEntryIntoDb(db, stmts, entry, true);
      }
      setMeta.run('mtimeMs', String(stamp.mtimeMs));
      setMeta.run('size', String(stamp.size));
      db.exec('COMMIT');
      activeSqlite.syncedMtimeMs = stamp.mtimeMs;
      activeSqlite.syncedSize = stamp.size;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  return activeSqlite;
}

function ensureMemoryHandle(jsonPath: string): MemoryHandle {
  const resolvedJson = path.resolve(jsonPath);
  const stamp = getFileStamp(resolvedJson);
  if (
    activeMemory &&
    activeMemory.jsonPath === resolvedJson &&
    activeMemory.syncedMtimeMs === stamp.mtimeMs &&
    activeMemory.syncedSize === stamp.size
  ) {
    return activeMemory;
  }
  const map = stamp.exists ? loadRawJsonMap(resolvedJson) : {};
  activeMemory = {
    jsonPath: resolvedJson,
    map,
    syncedMtimeMs: stamp.mtimeMs,
    syncedSize: stamp.size,
  };
  return activeMemory;
}

function persistSqliteToJson(handle: SqliteHandle): void {
  const rows = handle.db.prepare('SELECT * FROM corpus_entries').all();
  const out: Record<string, GlossCacheEntry> = {};
  for (const r of rows) {
    const e = rowToEntry(r);
    out[e.key] = e;
  }
  atomicWriteJson(handle.jsonPath, out);
  const stamp = getFileStamp(handle.jsonPath);
  const setMeta = handle.db.prepare(
    'INSERT INTO corpus_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
  );
  setMeta.run('mtimeMs', String(stamp.mtimeMs));
  setMeta.run('size', String(stamp.size));
  handle.syncedMtimeMs = stamp.mtimeMs;
  handle.syncedSize = stamp.size;
}

export function getCorpusStorageStats(jsonPath: string): {
  engine: 'sqlite-fts5' | 'memory-index';
  dbPath: string | null;
  totalEntries: number;
} {
  const sq = ensureSqliteHandle(jsonPath);
  if (sq) {
    const cnt = Number(sq.db.prepare('SELECT COUNT(*) AS c FROM corpus_entries').get()?.c || 0);
    return { engine: 'sqlite-fts5', dbPath: sq.dbPath, totalEntries: cnt };
  }
  const mem = ensureMemoryHandle(jsonPath);
  return { engine: 'memory-index', dbPath: null, totalEntries: Object.keys(mem.map).length };
}

export function getCorpusEntryByKey(jsonPath: string, key: string): GlossCacheEntry | null {
  const sq = ensureSqliteHandle(jsonPath);
  if (sq) {
    const row = sq.db.prepare('SELECT * FROM corpus_entries WHERE key = ?').get(key);
    return row ? rowToEntry(row) : null;
  }
  const mem = ensureMemoryHandle(jsonPath);
  const entry = mem.map[key];
  return entry ? { ...entry, status: resolveCorpusStatusInternal(entry) } : null;
}

export function upsertCorpusEntries(
  jsonPath: string,
  entries: GlossCacheEntry[],
): { totalEntries: number } {
  const sq = ensureSqliteHandle(jsonPath);
  if (sq) {
    const stmts = prepareWriteStatements(sq.db);
    sq.db.exec('BEGIN IMMEDIATE');
    try {
      for (const e of entries) {
        insertEntryIntoDb(sq.db, stmts, e);
      }
      sq.db.exec('COMMIT');
    } catch (err) {
      sq.db.exec('ROLLBACK');
      throw err;
    }
    persistSqliteToJson(sq);
    const cnt = Number(sq.db.prepare('SELECT COUNT(*) AS c FROM corpus_entries').get()?.c || 0);
    return { totalEntries: cnt };
  }

  const mem = ensureMemoryHandle(jsonPath);
  for (const e of entries) {
    mem.map[e.key] = { ...e, status: resolveCorpusStatusInternal(e) };
  }
  atomicWriteJson(mem.jsonPath, mem.map);
  const stamp = getFileStamp(mem.jsonPath);
  mem.syncedMtimeMs = stamp.mtimeMs;
  mem.syncedSize = stamp.size;
  return { totalEntries: Object.keys(mem.map).length };
}

export function deleteCorpusEntryByKey(
  jsonPath: string,
  key: string,
): { deleted: boolean; totalEntries: number } {
  const sq = ensureSqliteHandle(jsonPath);
  if (sq) {
    const exists = sq.db.prepare('SELECT 1 FROM corpus_entries WHERE key = ?').get(key);
    if (!exists) {
      const cnt = Number(sq.db.prepare('SELECT COUNT(*) AS c FROM corpus_entries').get()?.c || 0);
      return { deleted: false, totalEntries: cnt };
    }
    sq.db.exec('BEGIN IMMEDIATE');
    try {
      sq.db.prepare('DELETE FROM corpus_entries WHERE key = ?').run(key);
      sq.db.prepare('DELETE FROM corpus_tokens WHERE entry_key = ?').run(key);
      sq.db.prepare('DELETE FROM corpus_fts WHERE entry_key = ?').run(key);
      sq.db.exec('COMMIT');
    } catch (err) {
      sq.db.exec('ROLLBACK');
      throw err;
    }
    persistSqliteToJson(sq);
    const cnt = Number(sq.db.prepare('SELECT COUNT(*) AS c FROM corpus_entries').get()?.c || 0);
    return { deleted: true, totalEntries: cnt };
  }

  const mem = ensureMemoryHandle(jsonPath);
  if (!mem.map[key]) {
    return { deleted: false, totalEntries: Object.keys(mem.map).length };
  }
  delete mem.map[key];
  atomicWriteJson(mem.jsonPath, mem.map);
  const stamp = getFileStamp(mem.jsonPath);
  mem.syncedMtimeMs = stamp.mtimeMs;
  mem.syncedSize = stamp.size;
  return { deleted: true, totalEntries: Object.keys(mem.map).length };
}

export function extractTrustedGlossHintsFromStore(
  jsonPath: string,
  text: string,
  maxItems = 12,
): string {
  const sq = ensureSqliteHandle(jsonPath);
  const matched = new Map<string, string>();

  if (sq) {
    // Only trusted entries (status_rank 0 = verified, 1 = imported) exist in corpus_tokens
    const rows = sq.db
      .prepare('SELECT gla_norm, glc FROM corpus_tokens ORDER BY status_rank ASC, updated_at DESC')
      .all();
    for (const r of rows) {
      if (matched.size >= maxItems) break;
      const form = String(r.gla_norm || '');
      const glc = String(r.glc || '');
      if (form && glc && !matched.has(form) && text.includes(form)) {
        matched.set(form, glc);
      }
    }
  } else {
    const mem = ensureMemoryHandle(jsonPath);
    const trusted: Array<{ entry: GlossCacheEntry; rank: number }> = [];
    for (const e of Object.values(mem.map)) {
      const st = resolveCorpusStatusInternal(e);
      if (st === 'verified') trusted.push({ entry: e, rank: 0 });
      else if (st === 'imported') trusted.push({ entry: e, rank: 1 });
    }
    trusted.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return (b.entry.updatedAt || '').localeCompare(a.entry.updatedAt || '');
    });
    for (const { entry } of trusted) {
      if (matched.size >= maxItems) break;
      for (const s of entry.sentences || []) {
        for (const tok of s.tokens || []) {
          if (matched.size >= maxItems) break;
          const form = tok.gla?.replace(/[།༎।॥,.;:]+$/g, '').trim();
          if (!form || form.length < 2) continue;
          if (text.includes(form) && tok.glc && tok.glc !== '—' && !matched.has(form)) {
            matched.set(form, tok.glc);
          }
        }
      }
    }
  }

  if (matched.size === 0) return '';
  return `【已審定個人語料慣例】${Array.from(matched.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join(' | ')}`;
}

function buildFtsMatchQuery(raw: string): string | null {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;
  // Use FTS5 MATCH for pure ASCII alphanumeric/tag queries (e.g. "PFV", "Beaudoin", "ERG 1SG")
  if (tokens.every((t) => /^[A-Za-z0-9_]{2,}$/.test(t))) {
    return tokens.map((t) => `"${t}"*`).join(' AND ');
  }
  return null;
}

export function queryCorpusFromStore(
  jsonPath: string,
  params?: {
    lang?: string;
    query?: string;
    source?: string;
    status?: 'all' | CorpusVerificationStatus;
    hasApparatus?: boolean;
    hasParallels?: boolean;
    limit?: number;
    offset?: number;
  },
): {
  totalEntries: number;
  totalSentences: number;
  filteredEntries: number;
  apparatusCount: number;
  parallelCount: number;
  statusCounts: { all: number; verified: number; imported: number; draft: number };
  sources: Array<{ name: string; count: number }>;
  entries: GlossCacheEntry[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
} {
  const langFilter = (params?.lang || '').trim().toLowerCase();
  const sourceFilter = (params?.source || '').trim();
  const statusFilter = (params?.status || 'all').trim().toLowerCase();
  const hasApparatus = Boolean(params?.hasApparatus);
  const hasParallels = Boolean(params?.hasParallels);
  const q = (params?.query || '').trim();
  const offset = Math.max(0, Number(params?.offset) || 0);
  const limit = Math.min(200, Math.max(1, Number(params?.limit) || 40));

  const sq = ensureSqliteHandle(jsonPath);
  if (sq) {
    const db = sq.db;
    const langClause =
      langFilter && langFilter !== 'all'
        ? '(INSTR(lang, ?) > 0 OR INSTR(LOWER(detected_script), ?) > 0)'
        : '1=1';
    const langArgs = langFilter && langFilter !== 'all' ? [langFilter, langFilter] : [];

    // Aggregate counts over langScoped entries
    const aggRow = db
      .prepare(
        `SELECT
          COUNT(*) AS totalEntries,
          COALESCE(SUM(sentence_count), 0) AS totalSentences,
          SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS verifiedCount,
          SUM(CASE WHEN status = 'imported' THEN 1 ELSE 0 END) AS importedCount,
          SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draftCount,
          SUM(CASE WHEN interpretation_count > 0 THEN 1 ELSE 0 END) AS apparatusCount,
          SUM(CASE WHEN parallel_count > 0 THEN 1 ELSE 0 END) AS parallelCount
        FROM corpus_entries WHERE ${langClause}`,
      )
      .get(...langArgs);

    const sourceRows = db
      .prepare(
        `SELECT source_doc AS name, COUNT(*) AS count
         FROM corpus_entries
         WHERE ${langClause}
         GROUP BY source_doc
         ORDER BY count DESC`,
      )
      .all(...langArgs);

    const whereParts: string[] = [langClause];
    const whereArgs: unknown[] = [...langArgs];

    if (statusFilter === 'verified' || statusFilter === 'imported' || statusFilter === 'draft') {
      whereParts.push('status = ?');
      whereArgs.push(statusFilter);
    }
    if (hasApparatus) {
      whereParts.push('interpretation_count > 0');
    }
    if (hasParallels) {
      whereParts.push('parallel_count > 0');
    }
    if (sourceFilter && sourceFilter !== 'all') {
      whereParts.push('source_doc = ?');
      whereArgs.push(sourceFilter);
    }
    if (q) {
      const ftsExpr = buildFtsMatchQuery(q);
      if (ftsExpr) {
        whereParts.push(
          '(key IN (SELECT entry_key FROM corpus_fts WHERE corpus_fts MATCH ?) OR INSTR(search_blob_lower, ?) > 0)',
        );
        whereArgs.push(ftsExpr, q.toLowerCase());
      } else {
        const terms = q
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean);
        for (const term of terms) {
          whereParts.push('INSTR(search_blob_lower, ?) > 0');
          whereArgs.push(term);
        }
      }
    }

    const whereSql = whereParts.join(' AND ');
    const filteredRow = db
      .prepare(`SELECT COUNT(*) AS c FROM corpus_entries WHERE ${whereSql}`)
      .get(...whereArgs);

    const rows = db
      .prepare(
        `SELECT * FROM corpus_entries
         WHERE ${whereSql}
         ORDER BY updated_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...whereArgs, limit, offset);

    const totalEntries = Number(aggRow?.totalEntries || 0);
    return {
      totalEntries,
      totalSentences: Number(aggRow?.totalSentences || 0),
      filteredEntries: Number(filteredRow?.c || 0),
      apparatusCount: Number(aggRow?.apparatusCount || 0),
      parallelCount: Number(aggRow?.parallelCount || 0),
      statusCounts: {
        all: totalEntries,
        verified: Number(aggRow?.verifiedCount || 0),
        imported: Number(aggRow?.importedCount || 0),
        draft: Number(aggRow?.draftCount || 0),
      },
      sources: sourceRows.map((r) => ({
        name: String(r.name || '工作台即時標註'),
        count: Number(r.count || 0),
      })),
      entries: rows.map(rowToEntry),
      storageEngine: 'sqlite-fts5',
    };
  }

  // Fallback: mtime-cached in-memory index
  const mem = ensureMemoryHandle(jsonPath);
  const all = Object.values(mem.map).map((e) => ({
    ...e,
    status: resolveCorpusStatusInternal(e),
  }));
  const langScoped =
    langFilter && langFilter !== 'all'
      ? all.filter((e) => (e.lang || e.detectedScript || '').toLowerCase().includes(langFilter))
      : all;

  const sourceCountMap = new Map<string, number>();
  const statusCounts = { all: langScoped.length, verified: 0, imported: 0, draft: 0 };
  let totalSentences = 0;
  let apparatusCount = 0;
  let parallelCount = 0;
  for (const e of langScoped) {
    totalSentences += Array.isArray(e.sentences) ? e.sentences.length : 0;
    if (Array.isArray(e.interpretations) && e.interpretations.length > 0) apparatusCount += 1;
    if (Array.isArray(e.parallels) && e.parallels.length > 0) parallelCount += 1;
    const st = resolveCorpusStatusInternal(e);
    statusCounts[st] += 1;
    const src = (e.sourceDoc || '工作台即時標註').trim();
    sourceCountMap.set(src, (sourceCountMap.get(src) || 0) + 1);
  }

  let filtered = langScoped;
  if (statusFilter === 'verified' || statusFilter === 'imported' || statusFilter === 'draft') {
    filtered = filtered.filter((e) => e.status === statusFilter);
  }
  if (hasApparatus) {
    filtered = filtered.filter((e) => Array.isArray(e.interpretations) && e.interpretations.length > 0);
  }
  if (hasParallels) {
    filtered = filtered.filter((e) => Array.isArray(e.parallels) && e.parallels.length > 0);
  }
  if (sourceFilter && sourceFilter !== 'all') {
    filtered = filtered.filter((e) => (e.sourceDoc || '工作台即時標註').trim() === sourceFilter);
  }
  if (q) {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    filtered = filtered.filter((e) => {
      const blob = buildSearchBlob(e).toLowerCase();
      return terms.every((t) => blob.includes(t));
    });
  }

  filtered.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  return {
    totalEntries: langScoped.length,
    totalSentences,
    filteredEntries: filtered.length,
    apparatusCount,
    parallelCount,
    statusCounts,
    sources: Array.from(sourceCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    entries: filtered.slice(offset, offset + limit),
    storageEngine: 'memory-index',
  };
}

export interface MorphemeConcordanceItem {
  headword: string;
  totalOccurrences: number;
  verifiedOccurrences: number;
  sourceCount: number;
  readings: Array<{ glb: string; count: number }>;
  glossDistribution: Array<{ glc: string; count: number }>;
  sources: Array<{ name: string; count: number }>;
  apparatusNotes: Array<{
    entryKey: string;
    sourceDoc: string;
    scholar: string;
    citation?: string;
    stance: InterpretationStance;
    reading?: string;
    commentary: string;
  }>;
  examples: Array<{
    entryKey: string;
    sourceDoc: string;
    status: CorpusVerificationStatus;
    ex: string;
    ft: string;
    glb: string;
    glc: string;
  }>;
}

/**
 * Cross-monograph Morpheme Concordance Index (Nathan Hill-style philological dictionary).
 * Aggregates ONLY trusted (`verified` & `imported`) tokens so unverified AI drafts never pollute lexicon entries.
 */
export function queryMorphemeConcordanceFromStore(
  jsonPath: string,
  params?: {
    lang?: string;
    query?: string;
    minCount?: number;
    divergentOnly?: boolean;
    limit?: number;
    offset?: number;
  },
): {
  totalHeadwords: number;
  filteredHeadwords: number;
  totalTokensIndexed: number;
  items: MorphemeConcordanceItem[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
} {
  const langFilter = (params?.lang || 'tangut').trim().toLowerCase();
  const q = (params?.query || '').trim().toLowerCase();
  const minCount = Math.max(1, Number(params?.minCount) || 1);
  const divergentOnly = Boolean(params?.divergentOnly);
  const offset = Math.max(0, Number(params?.offset) || 0);
  const limit = Math.min(100, Math.max(1, Number(params?.limit) || 30));

  interface Acc {
    headword: string;
    totalOccurrences: number;
    verifiedOccurrences: number;
    readings: Map<string, number>;
    glosses: Map<string, number>;
    sources: Map<string, number>;
    examples: MorphemeConcordanceItem['examples'];
    seenExampleKeys: Set<string>;
  }

  const accMap = new Map<string, Acc>();
  const apparatusByForm: Array<{
    entryKey: string;
    sourceDoc: string;
    targetForm: string;
    scholar: string;
    citation?: string;
    stance: InterpretationStance;
    reading?: string;
    commentary: string;
  }> = [];
  let totalTokensIndexed = 0;
  let storageEngine: 'sqlite-fts5' | 'memory-index' = 'memory-index';

  const pushToken = (t: {
    entryKey: string;
    sourceDoc: string;
    statusRank: number;
    glaNorm: string;
    glb: string;
    glc: string;
    exText: string;
    ftText: string;
  }) => {
    totalTokensIndexed += 1;
    let acc = accMap.get(t.glaNorm);
    if (!acc) {
      acc = {
        headword: t.glaNorm,
        totalOccurrences: 0,
        verifiedOccurrences: 0,
        readings: new Map(),
        glosses: new Map(),
        sources: new Map(),
        examples: [],
        seenExampleKeys: new Set(),
      };
      accMap.set(t.glaNorm, acc);
    }
    acc.totalOccurrences += 1;
    if (t.statusRank === 0) acc.verifiedOccurrences += 1;
    if (t.glb && t.glb !== '—') {
      acc.readings.set(t.glb, (acc.readings.get(t.glb) || 0) + 1);
    }
    if (t.glc && t.glc !== '—') {
      acc.glosses.set(t.glc, (acc.glosses.get(t.glc) || 0) + 1);
    }
    acc.sources.set(t.sourceDoc, (acc.sources.get(t.sourceDoc) || 0) + 1);
    if (acc.examples.length < 6 && !acc.seenExampleKeys.has(t.entryKey)) {
      acc.seenExampleKeys.add(t.entryKey);
      acc.examples.push({
        entryKey: t.entryKey,
        sourceDoc: t.sourceDoc,
        status: t.statusRank === 0 ? 'verified' : 'imported',
        ex: t.exText,
        ft: t.ftText,
        glb: t.glb,
        glc: t.glc,
      });
    }
  };

  const sq = ensureSqliteHandle(jsonPath);
  if (sq) {
    storageEngine = 'sqlite-fts5';
    const langClause = langFilter && langFilter !== 'all' ? 'WHERE INSTR(lang, ?) > 0' : '';
    const langArgs = langFilter && langFilter !== 'all' ? [langFilter] : [];
    const tokenRows = sq.db
      .prepare(
        `SELECT entry_key, source_doc, status_rank, gla_norm, glb, glc, ex_text, ft_text
         FROM corpus_tokens ${langClause}
         ORDER BY status_rank ASC, updated_at DESC`,
      )
      .all(...langArgs);
    for (const r of tokenRows) {
      pushToken({
        entryKey: String(r.entry_key),
        sourceDoc: String(r.source_doc || '未知文獻'),
        statusRank: Number(r.status_rank),
        glaNorm: String(r.gla_norm),
        glb: String(r.glb || ''),
        glc: String(r.glc || ''),
        exText: String(r.ex_text || ''),
        ftText: String(r.ft_text || ''),
      });
    }
    const interpRows = sq.db
      .prepare(
        `SELECT key, source_doc, interpretations_json
         FROM corpus_entries
         WHERE interpretation_count > 0 ${langFilter && langFilter !== 'all' ? 'AND INSTR(lang, ?) > 0' : ''}`,
      )
      .all(...langArgs);
    for (const r of interpRows) {
      try {
        const list = JSON.parse(String(r.interpretations_json || '[]')) as CorpusInterpretation[];
        for (const item of list) {
          if (item.targetForm?.trim()) {
            apparatusByForm.push({
              entryKey: String(r.key),
              sourceDoc: String(r.source_doc || ''),
              targetForm: item.targetForm.trim(),
              scholar: item.scholar,
              citation: item.citation,
              stance: item.stance,
              reading: item.reading,
              commentary: item.commentary,
            });
          }
        }
      } catch {
        // ignore
      }
    }
  } else {
    const mem = ensureMemoryHandle(jsonPath);
    for (const e of Object.values(mem.map)) {
      const st = resolveCorpusStatusInternal(e);
      if (st === 'draft') continue;
      const lang = (e.lang || e.detectedScript || 'tangut').toLowerCase();
      if (langFilter && langFilter !== 'all' && !lang.includes(langFilter)) continue;
      const src = (e.sourceDoc || '未知文獻').trim();
      for (const s of e.sentences || []) {
        for (const tok of s.tokens || []) {
          const form = tok.gla?.replace(/[།༎।॥,.;:，。；：]+$/g, '').trim();
          if (!form || form.length < 2 || !tok.glc || tok.glc === '—') continue;
          pushToken({
            entryKey: e.key,
            sourceDoc: src,
            statusRank: st === 'verified' ? 0 : 1,
            glaNorm: form,
            glb: String(tok.glb || '').trim(),
            glc: tok.glc.trim(),
            exText: String(s.ex || ''),
            ftText: String(s.ft || ''),
          });
        }
      }
      for (const item of e.interpretations || []) {
        if (item.targetForm?.trim()) {
          apparatusByForm.push({
            entryKey: e.key,
            sourceDoc: src,
            targetForm: item.targetForm.trim(),
            scholar: item.scholar,
            citation: item.citation,
            stance: item.stance,
            reading: item.reading,
            commentary: item.commentary,
          });
        }
      }
    }
  }

  const allItems: MorphemeConcordanceItem[] = Array.from(accMap.values()).map((acc) => {
    const notes = apparatusByForm
      .filter(
        (a) =>
          a.targetForm === acc.headword ||
          a.targetForm.includes(acc.headword) ||
          acc.headword.includes(a.targetForm),
      )
      .map(({ targetForm: _tf, ...rest }) => rest);
    return {
      headword: acc.headword,
      totalOccurrences: acc.totalOccurrences,
      verifiedOccurrences: acc.verifiedOccurrences,
      sourceCount: acc.sources.size,
      readings: Array.from(acc.readings.entries())
        .map(([glb, count]) => ({ glb, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
      glossDistribution: Array.from(acc.glosses.entries())
        .map(([glc, count]) => ({ glc, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12),
      sources: Array.from(acc.sources.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      apparatusNotes: notes,
      examples: acc.examples,
    };
  });

  let filtered = allItems.filter((it) => it.totalOccurrences >= minCount);
  if (divergentOnly) {
    // Highlight morphemes with competing glosses across >= 2 sources or carrying scholarly apparatus
    filtered = filtered.filter(
      (it) =>
        it.apparatusNotes.length > 0 ||
        (it.sourceCount >= 2 && it.glossDistribution.length >= 2),
    );
  }
  if (q) {
    const terms = q.split(/\s+/).filter(Boolean);
    filtered = filtered.filter((it) => {
      const hay = [
        it.headword,
        ...it.readings.map((r) => r.glb),
        ...it.glossDistribution.map((g) => g.glc),
        ...it.sources.map((s) => s.name),
        ...it.apparatusNotes.map((n) => `${n.scholar} ${n.reading || ''} ${n.commentary}`),
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  filtered.sort((a, b) => {
    // Exact headword match floats to the top when searching
    if (q) {
      const aExact = a.headword.toLowerCase() === q ? 1 : 0;
      const bExact = b.headword.toLowerCase() === q ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
    }
    if (b.apparatusNotes.length !== a.apparatusNotes.length && divergentOnly) {
      return b.apparatusNotes.length - a.apparatusNotes.length;
    }
    return b.totalOccurrences - a.totalOccurrences;
  });

  return {
    totalHeadwords: allItems.length,
    filteredHeadwords: filtered.length,
    totalTokensIndexed,
    items: filtered.slice(offset, offset + limit),
    storageEngine,
  };
}
