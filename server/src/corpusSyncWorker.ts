import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';

const require = createRequire(import.meta.url);

interface WorkerPayload {
  jsonPath: string;
  dbPath: string;
  mtimeMs: number;
  size: number;
}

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

interface GlossToken {
  gla?: string;
  glb?: string;
  glc?: string;
}

interface GlossSentence {
  ex?: string;
  ft?: string;
  tokens?: GlossToken[];
}

interface GlossEntry {
  key: string;
  lang?: string;
  sourceDoc?: string;
  status?: 'verified' | 'imported' | 'draft';
  engine?: string;
  verifiedAt?: string;
  reviewerNote?: string;
  interpretations?: Array<{
    scholar?: string;
    citation?: string;
    targetForm?: string;
    reading?: string;
    commentary?: string;
  }>;
  parallels?: Array<{
    label?: string;
    text?: string;
    translation?: string;
    glossMarkdown?: string;
  }>;
  textSnippet?: string;
  markdown?: string;
  sentences?: GlossSentence[];
  syntaxNote?: string;
  detectedScript?: string;
  createdAt?: string;
  updatedAt?: string;
}

const DRAFT_DEFAULT_SOURCES = new Set(['', '工作台即時標註', '個人閱讀器標註語料']);

function resolveStatus(entry: Partial<GlossEntry>): 'verified' | 'imported' | 'draft' {
  if (entry.status === 'verified' || entry.status === 'imported' || entry.status === 'draft') {
    return entry.status;
  }
  const src = (entry.sourceDoc || '').trim();
  return DRAFT_DEFAULT_SOURCES.has(src) ? 'draft' : 'imported';
}

function buildSearchBlob(e: GlossEntry): string {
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

function runWorkerSync(payload: WorkerPayload): void {
  const mod = require('node:sqlite') as { DatabaseSync?: DatabaseSyncCtor };
  if (typeof mod?.DatabaseSync !== 'function') {
    parentPort?.postMessage({ ok: false, error: 'node:sqlite unavailable' });
    return;
  }

  let rawMap: Record<string, GlossEntry>;
  try {
    const parsed = JSON.parse(fs.readFileSync(payload.jsonPath, 'utf-8')) as Record<string, GlossEntry>;
    rawMap = parsed && typeof parsed === 'object' ? parsed : {};
  } catch (err) {
    parentPort?.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse gloss_cache.json',
    });
    return;
  }

  const db = new mod.DatabaseSync(payload.dbPath);
  try {
    db.exec(`
      PRAGMA busy_timeout = 15000;
      PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY;
    `);

    const upsertEntry = db.prepare(`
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
    `);
    const delTokens = db.prepare('DELETE FROM corpus_tokens WHERE entry_key = ?');
    const insToken = db.prepare(
      'INSERT INTO corpus_tokens (entry_key, lang, source_doc, status_rank, gla_norm, glb, glc, ex_text, ft_text, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const delFts = db.prepare('DELETE FROM corpus_fts WHERE entry_key = ?');
    const insFts = db.prepare('INSERT INTO corpus_fts (entry_key, content) VALUES (?, ?)');
    const delEntry = db.prepare('DELETE FROM corpus_entries WHERE key = ?');
    const setMeta = db.prepare(
      'INSERT INTO corpus_meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
    );

    const existingRows = db
      .prepare('SELECT key, updated_at, status, source_doc FROM corpus_entries')
      .all();
    const existingMap = new Map<string, { updatedAt: string; status: string; sourceDoc: string }>();
    for (const r of existingRows) {
      existingMap.set(String(r.key), {
        updatedAt: String(r.updated_at || ''),
        status: String(r.status || ''),
        sourceDoc: String(r.source_doc || ''),
      });
    }

    // Compute diff entirely in JS memory BEFORE acquiring SQLite write lock
    const incomingKeys = new Set<string>();
    const toUpsert: Array<{
      entry: GlossEntry;
      lang: string;
      nextSource: string;
      nextStatus: 'verified' | 'imported' | 'draft';
      sentences: GlossSentence[];
      interpretations: NonNullable<GlossEntry['interpretations']>;
      parallels: NonNullable<GlossEntry['parallels']>;
      searchBlob: string;
      updatedAt: string;
    }> = [];
    for (const entry of Object.values(rawMap)) {
      if (!entry || !entry.key || incomingKeys.has(entry.key)) continue;
      incomingKeys.add(entry.key);
      const prev = existingMap.get(entry.key);
      const nextUpdated = String(entry.updatedAt || entry.createdAt || '');
      const nextStatus = resolveStatus(entry);
      const nextSource = (entry.sourceDoc || '工作台即時標註').trim() || '工作台即時標註';
      if (
        !prev ||
        prev.updatedAt !== nextUpdated ||
        prev.status !== nextStatus ||
        prev.sourceDoc !== nextSource
      ) {
        const lang = (entry.lang || entry.detectedScript || 'tangut').toLowerCase();
        toUpsert.push({
          entry,
          lang,
          nextSource,
          nextStatus,
          sentences: Array.isArray(entry.sentences) ? entry.sentences : [],
          interpretations: Array.isArray(entry.interpretations) ? entry.interpretations : [],
          parallels: Array.isArray(entry.parallels) ? entry.parallels : [],
          searchBlob: buildSearchBlob(entry),
          updatedAt: entry.updatedAt || new Date().toISOString(),
        });
      }
    }
    const toDelete: string[] = [];
    for (const oldKey of existingMap.keys()) {
      if (!incomingKeys.has(oldKey)) toDelete.push(oldKey);
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const item of toUpsert) {
        const { entry, lang, nextSource, nextStatus, sentences, interpretations, parallels, searchBlob, updatedAt } = item;
        upsertEntry.run(
          entry.key,
          lang,
          nextSource,
          nextStatus,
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
        delTokens.run(entry.key);
        if (nextStatus === 'verified' || nextStatus === 'imported') {
          const rank = nextStatus === 'verified' ? 0 : 1;
          for (const s of sentences) {
            const exText = String(s.ex || '');
            const ftText = String(s.ft || '');
            for (const tok of s.tokens || []) {
              const form = tok.gla?.replace(/[།༎।॥,.;:，。；：]+$/g, '').trim();
              if (!form || form.length < 2) continue;
              if (tok.glc && tok.glc !== '—') {
                insToken.run(
                  entry.key,
                  lang,
                  nextSource,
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
        delFts.run(entry.key);
        insFts.run(entry.key, searchBlob);
      }

      for (const oldKey of toDelete) {
        delEntry.run(oldKey);
        delTokens.run(oldKey);
        delFts.run(oldKey);
      }

      setMeta.run('mtimeMs', String(payload.mtimeMs));
      setMeta.run('size', String(payload.size));
      db.exec('COMMIT');
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // ignore checkpoint error if reader holds lock
      }
      parentPort?.postMessage({
        ok: true,
        mtimeMs: payload.mtimeMs,
        size: payload.size,
        upserted: toUpsert.length,
        deleted: toDelete.length,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      parentPort?.postMessage({
        ok: false,
        error: err instanceof Error ? err.message : 'Worker SQLite commit failed',
      });
    }
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

if (workerData) {
  runWorkerSync(workerData as WorkerPayload);
}
