import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { Worker } from 'node:worker_threads';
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

interface CorpusSummaryCacheItem {
  totalEntries: number;
  totalSentences: number;
  verifiedCount: number;
  importedCount: number;
  draftCount: number;
  apparatusCount: number;
  parallelCount: number;
  sources: Array<{
    name: string;
    count: number;
    verifiedCount: number;
    importedCount: number;
    draftCount: number;
  }>;
  sourceCountMap: Map<string, number>;
}

interface SqliteHandle {
  jsonPath: string;
  dbPath: string;
  db: SqliteDatabase;
  syncedMtimeMs: number;
  syncedSize: number;
  lastStatCheckMs: number;
  exactLangOnly: boolean | null;
  summaryCache: Map<string, CorpusSummaryCacheItem>;
  bgSyncStamp: string | null;
}

const LARGE_JSON_BG_THRESHOLD_BYTES = 2 * 1024 * 1024;

function scheduleBackgroundCorpusSync(
  handle: SqliteHandle,
  stamp: { mtimeMs: number; size: number },
): void {
  const stampKey = `${stamp.mtimeMs}:${stamp.size}`;
  if (handle.bgSyncStamp === stampKey) return;
  const workerUrl = new URL('./corpusSyncWorker.js', import.meta.url);
  if (!fs.existsSync(workerUrl)) return;
  handle.bgSyncStamp = stampKey;
  const worker = new Worker(workerUrl, {
    workerData: {
      jsonPath: handle.jsonPath,
      dbPath: handle.dbPath,
      mtimeMs: stamp.mtimeMs,
      size: stamp.size,
    },
  });
  worker.on('message', (msg: { ok?: boolean; mtimeMs?: number; size?: number }) => {
    if (msg?.ok && activeSqlite === handle) {
      handle.syncedMtimeMs = msg.mtimeMs ?? stamp.mtimeMs;
      handle.syncedSize = msg.size ?? stamp.size;
      handle.exactLangOnly = null;
      handle.summaryCache.clear();
    }
  });
  worker.on('error', () => {
    // non-fatal; next stat check can retry
  });
  worker.on('exit', () => {
    if (handle.bgSyncStamp === stampKey) {
      handle.bgSyncStamp = null;
    }
  });
  worker.unref();
}

export function warmupCorpusStoreAsync(jsonPath: string): void {
  setTimeout(() => {
    try {
      ensureSqliteHandle(jsonPath);
    } catch {
      // ignore warmup failures
    }
  }, 80).unref();
}

interface MemoryHandle {
  jsonPath: string;
  map: Record<string, GlossCacheEntry>;
  syncedMtimeMs: number;
  syncedSize: number;
}

let activeSqlite: SqliteHandle | null = null;
let activeMemory: MemoryHandle | null = null;
let lastPrunedDbPath = '';

function getTempRoots(): string[] {
  const roots = [path.resolve(os.tmpdir())];
  try {
    const real = fs.realpathSync(os.tmpdir());
    if (!roots.includes(real)) roots.push(real);
  } catch {
    // ignore
  }
  return roots;
}

function isInsideTempDir(targetPath: string): boolean {
  const resolved = path.resolve(targetPath);
  const candidates = [resolved];
  try {
    const realDir = fs.realpathSync(path.dirname(resolved));
    candidates.push(path.join(realDir, path.basename(resolved)));
  } catch {
    // ignore
  }
  const roots = getTempRoots();
  return candidates.some((cand) =>
    roots.some((root) => cand === root || cand.startsWith(root + path.sep)),
  );
}

export function pruneStaleSqliteIndexFiles(
  keepPath: string,
  opts?: {
    baseDir?: string;
    prefix?: string;
    suffix?: string;
    maxAgeMs?: number;
  },
): number {
  const baseDir = opts?.baseDir || path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
  const prefix = opts?.prefix ?? 'corpus_';
  const suffix = opts?.suffix ?? '.sqlite';
  const maxAgeMs = opts?.maxAgeMs ?? 10 * 60 * 1000;
  const keepName = path.basename(keepPath);
  const cutoffMs = Date.now() - maxAgeMs;
  let removed = 0;

  let entries: string[];
  try {
    entries = fs.readdirSync(baseDir);
  } catch {
    return 0;
  }

  for (const name of entries) {
    if (name === keepName) continue;
    if (!name.startsWith(prefix) || !name.endsWith(suffix)) continue;
    const fullPath = path.join(baseDir, name);
    try {
      let newestMtime = fs.statSync(fullPath).mtimeMs;
      for (const sidecar of [`${fullPath}-wal`, `${fullPath}-shm`]) {
        try {
          const st = fs.statSync(sidecar);
          if (st.mtimeMs > newestMtime) newestMtime = st.mtimeMs;
        } catch {
          // ignore missing sidecar
        }
      }
      if (newestMtime > cutoffMs) continue;
      for (const target of [fullPath, `${fullPath}-wal`, `${fullPath}-shm`]) {
        try {
          if (fs.existsSync(target)) fs.unlinkSync(target);
        } catch {
          // ignore in-use or race condition
        }
      }
      removed += 1;
    } catch {
      // ignore unreadable entry
    }
  }
  return removed;
}

function computeLocalDbPath(jsonPath: string): string {
  const resolved = path.resolve(jsonPath);
  const baseDir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
  const resolvedBase = path.resolve(baseDir);
  // Keep temp/test corpus indexes co-located inside their own temp directory so test teardown
  // automatically deletes `.sqlite` / `-wal` / `-shm` without leaking into shared tmpdir.
  if (isInsideTempDir(resolved) && !resolved.startsWith(resolvedBase + path.sep)) {
    return path.join(path.dirname(resolved), '.vyutpatti_corpus_index.sqlite');
  }
  const hash = createHash('sha256').update(resolved).digest('hex').slice(0, 16);
  fs.mkdirSync(baseDir, { recursive: true });
  return path.join(baseDir, `corpus_${hash}.sqlite`);
}

const SCHEMA_VERSION = '3';

function initSqliteSchema(db: SqliteDatabase): void {
  db.exec(`
    PRAGMA busy_timeout = 8000;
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
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_updated
      ON corpus_entries(lang, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_source
      ON corpus_entries(lang, source_doc);
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_source_updated
      ON corpus_entries(lang, source_doc, updated_at DESC);
    CREATE INDEX IF NOT EXISTS idx_corpus_lang_source_status
      ON corpus_entries(lang, source_doc, status);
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
  let sentences: GlossCacheEntry['sentences'];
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

export function closeCorpusStore(): void {
  if (!activeSqlite) return;
  try {
    try {
      activeSqlite.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // ignore checkpoint error on read-only or busy db
    }
    activeSqlite.db.close();
  } catch {
    // ignore close error
  } finally {
    activeSqlite = null;
  }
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
    if (!isInsideTempDir(resolvedJson) && lastPrunedDbPath !== dbPath) {
      lastPrunedDbPath = dbPath;
      pruneStaleSqliteIndexFiles(dbPath, { prefix: 'corpus_', suffix: '.sqlite' });
    }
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
      exactLangOnly: null,
      summaryCache: new Map(),
      bgSyncStamp: null,
    };
  }

  const nowMs = Date.now();
  const isTempTestFile = isInsideTempDir(resolvedJson);
  const statCacheTtlMs = isTempTestFile ? 0 : process.env.K_SERVICE ? 15000 : 10000;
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
      activeSqlite.exactLangOnly = null;
      activeSqlite.summaryCache.clear();
    }
    return activeSqlite;
  }

  if (stamp.mtimeMs !== activeSqlite.syncedMtimeMs || stamp.size !== activeSqlite.syncedSize) {
    // Stale-while-revalidate: if SQLite already has indexed entries and the JSON file is large (>2 MB),
    // NEVER freeze the Express HTTP event loop synchronously — serve existing SQLite immediately (<2 ms)
    // and run the JSON parse + incremental SQLite diff off-thread in corpusSyncWorker.
    if (!isTempTestFile && stamp.size > LARGE_JSON_BG_THRESHOLD_BYTES) {
      const existingCnt = Number(
        activeSqlite.db.prepare('SELECT COUNT(*) AS cnt FROM corpus_entries').get()?.cnt || 0,
      );
      if (existingCnt > 0) {
        scheduleBackgroundCorpusSync(activeSqlite, stamp);
        return activeSqlite;
      }
    }

    const rawMap = loadRawJsonMap(resolvedJson);
    const db = activeSqlite.db;
    const stmts = prepareWriteStatements(db);
    const setMeta = db.prepare(
      'INSERT INTO corpus_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
    );
    const existingRows = db
      .prepare('SELECT key, updated_at, status, source_doc FROM corpus_entries')
      .all();
    const useIncremental = existingRows.length > 0;

    db.exec('BEGIN IMMEDIATE');
    try {
      if (useIncremental) {
        const existingMap = new Map<string, { updatedAt: string; status: string; sourceDoc: string }>();
        for (const r of existingRows) {
          existingMap.set(String(r.key), {
            updatedAt: String(r.updated_at || ''),
            status: String(r.status || ''),
            sourceDoc: String(r.source_doc || ''),
          });
        }
        const incomingKeys = new Set<string>();
        for (const entry of Object.values(rawMap)) {
          if (!entry || !entry.key || incomingKeys.has(entry.key)) continue;
          incomingKeys.add(entry.key);
          const prev = existingMap.get(entry.key);
          const nextUpdated = String(entry.updatedAt || entry.createdAt || '');
          const nextStatus = resolveCorpusStatusInternal(entry);
          const nextSource = (entry.sourceDoc || '工作台即時標註').trim() || '工作台即時標註';
          if (
            !prev ||
            prev.updatedAt !== nextUpdated ||
            prev.status !== nextStatus ||
            prev.sourceDoc !== nextSource
          ) {
            insertEntryIntoDb(db, stmts, entry, false);
          }
        }
        const delEntry = db.prepare('DELETE FROM corpus_entries WHERE key = ?');
        for (const oldKey of existingMap.keys()) {
          if (!incomingKeys.has(oldKey)) {
            delEntry.run(oldKey);
            stmts.delTokens.run(oldKey);
            stmts.delFts.run(oldKey);
          }
        }
      } else {
        db.exec('DELETE FROM corpus_entries; DELETE FROM corpus_tokens; DELETE FROM corpus_fts;');
        const seenKeys = new Set<string>();
        for (const entry of Object.values(rawMap)) {
          if (!entry || !entry.key || seenKeys.has(entry.key)) continue;
          seenKeys.add(entry.key);
          insertEntryIntoDb(db, stmts, entry, true);
        }
      }
      setMeta.run('mtimeMs', String(stamp.mtimeMs));
      setMeta.run('size', String(stamp.size));
      db.exec('COMMIT');
      try {
        db.exec('PRAGMA wal_checkpoint(PASSIVE);');
      } catch {
        // ignore passive checkpoint errors
      }
      activeSqlite.syncedMtimeMs = stamp.mtimeMs;
      activeSqlite.syncedSize = stamp.size;
      activeSqlite.exactLangOnly = null;
      activeSqlite.summaryCache.clear();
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
  handle.exactLangOnly = null;
  handle.summaryCache.clear();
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

export interface VerifiedTermOverride {
  form: string;
  glb?: string;
  glc: string;
  source: 'kb' | 'corpus';
}

/**
 * Extracts matching human-verified (`status === 'verified'` ONLY, never imported/draft)
 * form -> { glb, glc } overrides for a given text. Used to enforce user-verified
 * terminology immediately in local Tangut Glosser output and prompts.
 */
export function extractVerifiedTermOverridesFromStore(
  jsonPath: string,
  lang: string,
  text: string,
  maxItems = 24,
): VerifiedTermOverride[] {
  const cleanLang = (lang || 'tangut').toLowerCase();
  const sq = ensureSqliteHandle(jsonPath);
  const matched = new Map<string, VerifiedTermOverride>();

  if (sq) {
    const rows = sq.db
      .prepare(
        `SELECT gla_norm, glb, glc FROM corpus_tokens
         WHERE status_rank = 0 AND lang = ?
         ORDER BY updated_at DESC`,
      )
      .all(cleanLang);
    for (const r of rows) {
      if (matched.size >= maxItems) break;
      const form = String(r.gla_norm || '').trim();
      const glc = String(r.glc || '').trim();
      const glb = String(r.glb || '').trim();
      if (form && glc && glc !== '—' && !matched.has(form) && text.includes(form)) {
        matched.set(form, { form, glb: glb || undefined, glc, source: 'corpus' });
      }
    }
  } else {
    const mem = ensureMemoryHandle(jsonPath);
    const verified = Object.values(mem.map)
      .filter(
        (e) =>
          resolveCorpusStatusInternal(e) === 'verified' &&
          (e.lang || e.detectedScript || 'tangut').toLowerCase() === cleanLang,
      )
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    for (const entry of verified) {
      if (matched.size >= maxItems) break;
      for (const s of entry.sentences || []) {
        for (const tok of s.tokens || []) {
          if (matched.size >= maxItems) break;
          const form = tok.gla?.replace(/[།༎।॥,.;:，。；：]+$/g, '').trim();
          const glc = tok.glc?.trim();
          const glb = tok.glb?.trim();
          if (!form || form.length < 2 || !glc || glc === '—') continue;
          if (text.includes(form) && !matched.has(form)) {
            matched.set(form, { form, glb: glb || undefined, glc, source: 'corpus' });
          }
        }
      }
    }
  }

  return Array.from(matched.values()).sort(
    (a, b) => Array.from(b.form).length - Array.from(a.form).length,
  );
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
  sources: Array<{
    name: string;
    count: number;
    verifiedCount?: number;
    importedCount?: number;
    draftCount?: number;
  }>;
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
    if (sq.exactLangOnly === null) {
      const langPairs = db
        .prepare('SELECT DISTINCT lang, LOWER(detected_script) AS ds FROM corpus_entries')
        .all();
      sq.exactLangOnly = langPairs.every((p) => {
        const l = String(p.lang || '');
        const ds = String(p.ds || '');
        return /^[a-z]+$/.test(l) && (!ds || ds === l);
      });
    }

    const useExactLang = Boolean(sq.exactLangOnly) && Boolean(langFilter) && langFilter !== 'all';
    const langClause =
      langFilter && langFilter !== 'all'
        ? useExactLang
          ? 'lang = ?'
          : '(INSTR(lang, ?) > 0 OR INSTR(LOWER(detected_script), ?) > 0)'
        : '1=1';
    const langArgs =
      langFilter && langFilter !== 'all'
        ? useExactLang
          ? [langFilter]
          : [langFilter, langFilter]
        : [];

    const summaryKey = langFilter || 'all';
    let summary = sq.summaryCache.get(summaryKey);
    if (!summary) {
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
          `SELECT
            source_doc AS name,
            COUNT(*) AS count,
            SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END) AS verifiedCount,
            SUM(CASE WHEN status = 'imported' THEN 1 ELSE 0 END) AS importedCount,
            SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draftCount
           FROM corpus_entries
           WHERE ${langClause}
           GROUP BY source_doc
           ORDER BY count DESC`,
        )
        .all(...langArgs);

      const sources = sourceRows.map((r) => ({
        name: String(r.name || '工作台即時標註'),
        count: Number(r.count || 0),
        verifiedCount: Number(r.verifiedCount || 0),
        importedCount: Number(r.importedCount || 0),
        draftCount: Number(r.draftCount || 0),
      }));
      const sourceCountMap = new Map<string, number>();
      for (const s of sources) sourceCountMap.set(s.name, s.count);

      summary = {
        totalEntries: Number(aggRow?.totalEntries || 0),
        totalSentences: Number(aggRow?.totalSentences || 0),
        verifiedCount: Number(aggRow?.verifiedCount || 0),
        importedCount: Number(aggRow?.importedCount || 0),
        draftCount: Number(aggRow?.draftCount || 0),
        apparatusCount: Number(aggRow?.apparatusCount || 0),
        parallelCount: Number(aggRow?.parallelCount || 0),
        sources,
        sourceCountMap,
      };
      sq.summaryCache.set(summaryKey, summary);
    }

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
    let filteredEntries: number;
    if (!hasApparatus && !hasParallels && !q && statusFilter === 'all') {
      filteredEntries =
        sourceFilter && sourceFilter !== 'all'
          ? summary.sourceCountMap.get(sourceFilter) || 0
          : summary.totalEntries;
    } else if (!hasApparatus && !hasParallels && !q && (!sourceFilter || sourceFilter === 'all')) {
      filteredEntries =
        statusFilter === 'verified'
          ? summary.verifiedCount
          : statusFilter === 'imported'
            ? summary.importedCount
            : summary.draftCount;
    } else {
      const filteredRow = db
        .prepare(`SELECT COUNT(*) AS c FROM corpus_entries WHERE ${whereSql}`)
        .get(...whereArgs);
      filteredEntries = Number(filteredRow?.c || 0);
    }

    const rows = db
      .prepare(
        `SELECT * FROM corpus_entries
         WHERE ${whereSql}
         ORDER BY updated_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...whereArgs, limit, offset);

    return {
      totalEntries: summary.totalEntries,
      totalSentences: summary.totalSentences,
      filteredEntries,
      apparatusCount: summary.apparatusCount,
      parallelCount: summary.parallelCount,
      statusCounts: {
        all: summary.totalEntries,
        verified: summary.verifiedCount,
        imported: summary.importedCount,
        draft: summary.draftCount,
      },
      sources: summary.sources,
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

export interface ActiveReviewQueueItem {
  entry: GlossCacheEntry;
  priorityScore: number;
  reasons: string[];
  ambiguousParticles: string[];
  legacyTags: string[];
  hasGluedAffix: boolean;
  hasUncertainToken: boolean;
  yuejiNormalizedMarkdown: string;
  changedByYuejiNorm: boolean;
}

export interface ActiveReviewQueueResult {
  standard: string;
  verifiedCount: number;
  importedCount: number;
  draftCount: number;
  nextMilestone: number;
  totalCandidates: number;
  items: ActiveReviewQueueItem[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
}

const HIGH_AMBIGUITY_YUEJI_PARTICLES: Record<string, string> = {
  '𗗙': '=OBJ/=GEN',
  '𘂆': '=FOC/-2DU/=CONC',
  '𗫂': '=TOP',
  '𗧓': '1SG/-1SG',
  '𗳒': '=INS/=INS.CVB',
  '𗖵': '=INS/=INS.CVB',
  '𗫶': '-PROG/=CONC',
  '𗦇': '=NMLZ/-NEC',
  '𗭪': '-PRF/=NMLZ',
  '𗞞': 'DIR1-',
  '𘙌': 'DIR1-/-1DU',
  '𗋚': 'DIR1-/IMP',
  '𘙇': 'DIR1-',
  '𗈪': 'DIR1-/Q',
  '𗱢': 'DIR1-',
  '𗭊': 'DIR2-',
  '𘗐': 'DIR2-',
  '𗌽': 'DIR2-/DIR1-',
  '𘝦𘃡': '=ERG',
};

const LEGACY_TO_YUEJI_TAG_MAP: Record<string, string> = {
  PFV: 'DIR1-',
  PERF: 'DIR1-',
  P1: 'DIR1-',
  'PFV:IN': 'DIR1-',
  'PFV:OUT': 'DIR1-',
  'PFV:UP': 'DIR1-',
  'PFV:DOWN': 'DIR1-',
  'PFV:TOWARD': 'DIR1-',
  'PFV:AWAY': 'DIR1-',
  'PFV:DIR': 'DIR1-',
  P2: 'DIR2-',
  IRR: 'DIR2-',
  ANTIERG: '=OBJ',
  OBL: '=OBJ',
  PAT: '=OBJ',
  DAT: '=OBJ',
  ACC: '=OBJ',
  AGT: '=ERG',
  INST: '=INS',
  INSTR: '=INS',
  ASSC: '=COM',
  NOM: '=NMLZ',
  NMZ: '=NMLZ',
  NMLS: '=NMLZ',
  'NMLS:A': '=NMLZ',
  'NMLS:LOC': '=NMLZ',
  'NMLZ:AGT': '=NMLZ',
  'NMLZ:LOC': '=NMLZ',
  CAU: '-CAUS',
  VAL: '-APPL',
  'VAL.INC': '-APPL',
  SEQ: '=COND',
  FNL: '=SFP',
  FIN: '=SFP',
  INES: '=INE',
  INTESS: '=INE',
  ALL: '=LOC',
  TERM: '=LOC',
};

const V4_CLAUSE_BREAK_RE = /[，。；：！？、,.!?;:「」『』《》—–…()\[\]（）]+$/;
const V4_TANGUT_CHAR_RE = /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}\u{16FE0}]/gu;

function normalizeGlcTokenToYueJi(glc: string, gla: string): string {
  let t = (glc || '').trim();
  if (t.startsWith('[') && t.endsWith(']') && t.indexOf('[', 1) === -1) {
    t = t.slice(1, -1).trim();
  }
  t = t.replace(/\[[AB]\]?/g, '').trim();
  if (t === '△' && gla === '𗫶') return '-PROG';
  // Preserve already-attached composite tokens containing `-`, `=`, or `~` internally
  if (/[^-=~][-=~][^-=~]/.test(t)) return t;
  const bare = t.replace(/^[-=~]+|[-=~]+$/g, '').toUpperCase();
  if (bare === 'QUOT') return 'QUOT';
  if (bare === 'COP') return 'COP';
  if (bare === 'COND' && gla === '𗓱') return 'COND';
  if (LEGACY_TO_YUEJI_TAG_MAP[bare]) {
    return LEGACY_TO_YUEJI_TAG_MAP[bare];
  }
  if (bare === 'NEG' && ['𗅋', '𘖑', '𗷝', '𗏺', '𗤋'].includes(gla)) return 'NEG-';
  if (bare === 'PROH' && gla === '𘅇') return 'PROH-';
  if (bare === 'POT' && gla === '𗉘') return 'POT-';
  if (bare === 'TOP' && ['𗫂', '𗹭'].includes(gla)) return '=TOP';
  if (bare === 'FOC' && gla === '𘂆') return '=FOC';
  if (bare === 'COND' && ['𗌭', '𘅍'].includes(gla)) return '=COND';
  if (bare === 'CONC' && gla === '𘓁') return '=CONC';
  if (bare === 'SFP' && gla === '𘃞') return '=SFP';
  if (bare === 'SFP:Q' && ['𗗂', '𘄢'].includes(gla)) return '=SFP:Q';
  if (bare === 'LOC' && ['𘕿', '𘋩'].includes(gla)) return '=LOC';
  if (bare === 'INE' && ['𗅁', '𘂤', '𘂧', '𘇂'].includes(gla)) return '=INE';
  if (bare === 'SUPE' && gla === '𗀔') return '=SUPE';
  if (bare === 'SUBE' && gla === '𗯴') return '=SUBE';
  if (bare === 'INS' && ['𗳒', '𗖵'].includes(gla)) return '=INS';
  if (bare === 'COM' && gla === '𗑠') return '=COM';
  if (bare === 'CMPR' && gla === '𗸒') return '=CMPR';
  if (bare === 'NMLZ' && ['𗇋', '𗦇', '𘏚', '𗡶', '𗰱'].includes(gla)) return '=NMLZ';
  if (bare === 'CAUS' && ['𗟻', '𗠔'].includes(gla)) return '-CAUS';
  if (bare === 'APPL' && ['𘃡', '𗣬'].includes(gla)) return '-APPL';
  if (bare === 'FUT' && gla === '𗗟') return '-FUT';
  if (bare === 'PRF' && gla === '𗭪') return '-PRF';
  if (bare === 'PROG' && gla === '𗫶') return '-PROG';
  if (bare === 'PL' && gla === '𗱕') return 'PL=';
  if (bare === 'PL' && ['𘆄', '𘜔'].includes(gla)) return '=PL';
  if (bare === 'INDF' && gla === '𗖌') return '=INDF';
  if (bare === 'OBJ' && gla === '𗗙') return '=OBJ';
  if (bare === 'GEN' && gla === '𗗙') return '=GEN';
  if (bare === 'ERG' && gla === '𘝦𘃡') return '=ERG';
  return t;
}

function buildYueJiNormalizedMarkdown(entry: GlossCacheEntry): { markdown: string; changed: boolean } {
  const sents = entry.sentences || [];
  if (!sents.length) return { markdown: entry.markdown || '', changed: false };
  let changed = false;
  const blocks: string[] = [];
  for (const s of sents) {
    const toks = s.tokens || [];
    if (!toks.length) continue;
    const rawItems: Array<[string, string, string]> = [];
    for (const tok of toks) {
      const a = String(tok.gla || '').trim();
      const b = String(tok.glb || '').trim();
      const c = String(tok.glc || '').trim();
      const nc = normalizeGlcTokenToYueJi(c, a);
      let nb = b;
      if (/^[-=~]/.test(nc) && !/[^-=~][-=~][^-=~]/.test(nc) && nb) {
        nb = `${nc[0]}${nb.replace(/^[-=~]+/, '')}`;
      } else if (/[-=]$/.test(nc) && nc.length > 1 && !/[^-=~][-=~][^-=~]/.test(nc) && nb) {
        nb = `${nb.replace(/[-=~]+$/, '')}${nc[nc.length - 1]}`;
      } else if (!/^[-=~]/.test(nc) && !/[-=~]$/.test(nc) && nb) {
        nb = nb.replace(/^[-=~]+|[-=~]+$/g, '');
      }
      if (nc !== c || nb !== b) changed = true;
      rawItems.push([a, nb || b, nc || c]);
    }
    // Compose V4 attached format: prefixes/proclitics attach rightwards, suffixes/enclitics leftwards, full redup `~`
    const redupItems: Array<[string, string, string]> = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      if (i + 1 < rawItems.length) {
        const [a1, b1, c1] = rawItems[i];
        const [a2, b2, c2] = rawItems[i + 1];
        const t1 = a1.match(V4_TANGUT_CHAR_RE) || [];
        const t2 = a2.match(V4_TANGUT_CHAR_RE) || [];
        if (
          !V4_CLAUSE_BREAK_RE.test(a1) &&
          t1.length === 1 &&
          t2.length === 1 &&
          !/^[-=~]|[-=~]$/.test(c1) &&
          (t2[0] === '\u{16FE0}' || (t1[0] === t2[0] && !/^[-=~]|[-=~]$/.test(c2)))
        ) {
          const s1 = b1.replace(/^[-=~]+|[-=~]+$/g, '');
          const s2 = t2[0] === '\u{16FE0}' ? s1 : b2.replace(/^[-=~]+|[-=~]+$/g, '');
          const newC = t2[0] === '\u{16FE0}' || c1 === c2 ? `${c1}~RED` : `${c1}~${c2}`;
          redupItems.push([a1 + a2, `${s1}~${s2}`, newC]);
          changed = true;
          i += 1;
          continue;
        }
      }
      redupItems.push(rawItems[i]);
    }
    const prefItems: Array<[string, string, string]> = [];
    for (let i = 0; i < redupItems.length; i += 1) {
      const [a, b, c] = redupItems[i];
      if (
        c.length > 1 &&
        /[-=]$/.test(c) &&
        !/^[-=]/.test(c) &&
        !V4_CLAUSE_BREAK_RE.test(a) &&
        i + 1 < redupItems.length &&
        !/^[-=]/.test(redupItems[i + 1][2])
      ) {
        const sep = c[c.length - 1];
        const [ha, hb, hc] = redupItems[i + 1];
        prefItems.push([
          a + ha,
          b.replace(/[-=]+$/, '') + sep + hb.replace(/^[-=]+/, ''),
          c.replace(/[-=]+$/, '') + sep + hc,
        ]);
        changed = true;
        i += 1;
        continue;
      }
      prefItems.push([a, b, c]);
    }
    const finalItems: Array<[string, string, string]> = [];
    for (const [a, b, c] of prefItems) {
      if (c.length > 1 && /^[-=~]/.test(c) && !/[-=]$/.test(c)) {
        const sep = c[0];
        if (finalItems.length > 0 && !V4_CLAUSE_BREAK_RE.test(finalItems[finalItems.length - 1][0])) {
          const prev = finalItems[finalItems.length - 1];
          prev[0] = prev[0] + a;
          prev[1] = prev[1].replace(/[-=~]+$/, '') + sep + b.replace(/^[-=~]+/, '');
          prev[2] = prev[2] + sep + c.replace(/^[-=~]+/, '');
          changed = true;
          continue;
        } else if (sep === '=') {
          finalItems.push([a, b.replace(/^=+/, ''), c.replace(/^=+/, '')]);
          changed = true;
          continue;
        }
      }
      finalItems.push([a, b, c]);
    }
    const gla = finalItems.map((x) => x[0]);
    const glb = finalItems.map((x) => x[1]);
    const glc = finalItems.map((x) => x[2]);
    const lines = ['```gloss'];
    if (s.num) lines.push(`\\num ${s.num}`);
    lines.push(`\\ex ${s.ex || gla.join('')}`);
    lines.push(`\\gla ${gla.join(' ')}`);
    lines.push(`\\glb ${glb.join(' ')}`);
    lines.push(`\\glc ${glc.join(' ')}`);
    lines.push(`\\ft ${s.ft || ''}`);
    lines.push('```');
    blocks.push(lines.join('\n'));
  }
  const md = blocks.join('\n\n');
  return { markdown: md || entry.markdown || '', changed };
}

export function queryActiveReviewQueueFromStore(
  jsonPath: string,
  params?: {
    scope?: 'imported' | 'draft' | 'all';
    focus?: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain';
    source?: string;
    limit?: number;
  },
): ActiveReviewQueueResult {
  const scope = params?.scope || 'imported';
  const focus = params?.focus || 'all';
  const sourceFilter = (params?.source || 'all').trim();
  const limit = Math.max(1, Math.min(params?.limit || 25, 100));

  const handle = ensureSqliteHandle(jsonPath);
  let allEntries: GlossCacheEntry[];
  let storageEngine: 'sqlite-fts5' | 'memory-index' = 'memory-index';
  let verifiedCount = 0;
  let importedCount = 0;
  let draftCount = 0;

  if (handle) {
    storageEngine = 'sqlite-fts5';
    const counts = handle.db
      .prepare(`SELECT status, COUNT(*) as c FROM corpus_entries WHERE lang = 'tangut' GROUP BY status`)
      .all();
    for (const r of counts) {
      if (r.status === 'verified') verifiedCount = Number(r.c || 0);
      else if (r.status === 'imported') importedCount = Number(r.c || 0);
      else if (r.status === 'draft') draftCount = Number(r.c || 0);
    }

    const where: string[] = [`lang = 'tangut'`];
    const binds: unknown[] = [];
    if (scope === 'imported') where.push(`status = 'imported'`);
    else if (scope === 'draft') where.push(`status = 'draft'`);
    else where.push(`status IN ('imported', 'draft')`);

    if (sourceFilter && sourceFilter !== 'all') {
      where.push(`source_doc = ?`);
      binds.push(sourceFilter);
    }

    // Cap scan window for draft scope (22k rows) so response remains sub-80ms on Cloud Run
    const scanLimit = scope === 'draft' ? 2500 : 4500;
    const rows = handle.db
      .prepare(
        `SELECT * FROM corpus_entries WHERE ${where.join(' AND ')} ORDER BY CASE status WHEN 'imported' THEN 0 ELSE 1 END, sentence_count DESC LIMIT ?`,
      )
      .all(...binds, scanLimit);
    allEntries = rows.map(rowToEntry);
  } else {
    const raw = Object.values(loadRawJsonMap(jsonPath)).filter((e) => (e.lang || 'tangut') === 'tangut');
    for (const e of raw) {
      const st = resolveCorpusStatusInternal(e);
      if (st === 'verified') verifiedCount += 1;
      else if (st === 'imported') importedCount += 1;
      else draftCount += 1;
    }
    allEntries = raw
      .filter((e) => {
        const st = resolveCorpusStatusInternal(e);
        if (st === 'verified') return false;
        if (scope === 'imported' && st !== 'imported') return false;
        if (scope === 'draft' && st !== 'draft') return false;
        if (sourceFilter && sourceFilter !== 'all' && (e.sourceDoc || '') !== sourceFilter) return false;
        return true;
      })
      .slice(0, 3500);
  }

  const scored: ActiveReviewQueueItem[] = [];

  for (const entry of allEntries) {
    const sents = entry.sentences || [];
    if (!sents.length) continue;

    const ambigSet = new Set<string>();
    const legacySet = new Set<string>();
    let hasGluedAffix = false;
    let hasUncertainToken = false;
    let totalTokens = 0;
    let hasFt = false;

    for (const s of sents) {
      if ((s.ft || '').trim().length >= 4) hasFt = true;
      const toks = s.tokens || [];
      totalTokens += toks.length;
      for (const tok of toks) {
        const gla = String(tok.gla || '').trim();
        const glc = String(tok.glc || '').trim();
        const tangutChars = Array.from(gla).filter((ch) => {
          const cp = ch.codePointAt(0) || 0;
          return (cp >= 0x17000 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
        });
        if (tangutChars.length === 0) continue;
        const tStr = tangutChars.join('');

        if (HIGH_AMBIGUITY_YUEJI_PARTICLES[tStr]) {
          ambigSet.add(`${tStr} (${HIGH_AMBIGUITY_YUEJI_PARTICLES[tStr]})`);
        }
        if (tangutChars.length >= 2 && /[=\-]/.test(glc)) {
          hasGluedAffix = true;
        }
        const bare = glc.replace(/^\[|\]$/g, '').replace(/^-+|-+$/g, '').toUpperCase();
        if (LEGACY_TO_YUEJI_TAG_MAP[bare]) {
          legacySet.add(`${bare}→${LEGACY_TO_YUEJI_TAG_MAP[bare]}`);
        }
        if (glc === '?' || glc === '△' || /\[[AB]$/.test(glc) || /\[\?\]/.test(gla)) {
          hasUncertainToken = true;
        }
      }
    }

    if (totalTokens < 3) continue;

    if (focus === 'ambiguous_particles' && ambigSet.size === 0) continue;
    if (focus === 'non_yueji_tags' && legacySet.size === 0) continue;
    if (focus === 'glued_affixes' && !hasGluedAffix) continue;
    if (focus === 'uncertain' && !hasUncertainToken) continue;

    let score = 0;
    const reasons: string[] = [];

    if (ambigSet.size > 0) {
      score += Math.min(36, ambigSet.size * 12);
      reasons.push(`高歧義虛詞 ${ambigSet.size} 個`);
    }
    if (legacySet.size > 0) {
      score += Math.min(28, 16 + legacySet.size * 4);
      reasons.push(`含待統一舊標籤（${Array.from(legacySet).slice(0, 2).join('、')}）`);
    }
    if (hasGluedAffix) {
      score += 18;
      reasons.push('含黏連詞綴（待依統一標準切分）');
    }
    if (hasUncertainToken) {
      score += 20;
      reasons.push('含待核查標記（?/△/殘括號）');
    }
    if (totalTokens >= 4 && totalTokens <= 18 && hasFt) {
      score += 10;
      reasons.push('黃金長度＋完整譯文');
    }
    if ((entry.sourceDoc || '').includes('Yue Ji') || (entry.sourceDoc || '').includes('姬越')) {
      score += 8;
      reasons.push('基準語法教材例句');
    }

    if (score < 12) continue;

    const { markdown: yuejiNormalizedMarkdown, changed: changedByYuejiNorm } =
      buildYueJiNormalizedMarkdown(entry);

    scored.push({
      entry,
      priorityScore: Math.min(100, score),
      reasons,
      ambiguousParticles: Array.from(ambigSet).slice(0, 6),
      legacyTags: Array.from(legacySet).slice(0, 5),
      hasGluedAffix,
      hasUncertainToken,
      yuejiNormalizedMarkdown,
      changedByYuejiNorm,
    });
  }

  scored.sort((a, b) => b.priorityScore - a.priorityScore);

  const milestones = [250, 500, 1000, 2000, 5000];
  const nextMilestone = milestones.find((m) => m > verifiedCount) || verifiedCount + 500;

  return {
    standard: 'Unified Leipzig + GX2024.11',
    verifiedCount,
    importedCount,
    draftCount,
    nextMilestone,
    totalCandidates: scored.length,
    items: scored.slice(0, limit),
    storageEngine,
  };
}
