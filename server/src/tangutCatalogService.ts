import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { safeMirrorCopyFile } from './platformUtils.js';
import { getDataDir } from './storage.js';

const require = createRequire(import.meta.url);

interface SqliteStatement {
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Array<Record<string, unknown>>;
}

interface SqliteDatabase {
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

interface CatalogDbCache {
  sourcePath: string;
  mtimeMs: number;
  size: number;
  db: SqliteDatabase;
  metaCache?: TangutCatalogMeta;
}

let catalogCache: CatalogDbCache | null = null;

function findCatalogDbSource(): string | null {
  const candidates = [
    path.join(getDataDir(), 'tangut_catalog_2024.sqlite'),
    path.join(os.homedir(), '.vyutpatti-dictionaries', 'tangut_catalog_2024.sqlite'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getCatalogDb(): SqliteDatabase | null {
  const Ctor = getDatabaseSyncCtor();
  if (!Ctor) return null;
  const sourcePath = findCatalogDbSource();
  if (!sourcePath) return null;

  let st: fs.Stats;
  try {
    st = fs.statSync(sourcePath);
  } catch {
    return null;
  }
  const mtimeMs = Math.floor(st.mtimeMs);
  const size = st.size;

  if (
    catalogCache &&
    catalogCache.sourcePath === sourcePath &&
    catalogCache.mtimeMs === mtimeMs &&
    catalogCache.size === size
  ) {
    return catalogCache.db;
  }

  if (catalogCache) {
    try {
      catalogCache.db.close();
    } catch {
      // ignore
    }
  }

  // Mirror onto local tmpfs/NVMe so Google Drive & Cloud Run GCS FUSE never see SQLite lock files
  const dir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
  fs.mkdirSync(dir, { recursive: true });
  const srcHash = createHash('sha256').update(path.resolve(sourcePath)).digest('hex').slice(0, 12);
  const localPath = safeMirrorCopyFile(
    sourcePath,
    path.join(dir, `${srcHash}_tangut_catalog_2024.sqlite`),
    st,
  );

  const db = new Ctor(localPath, { readOnly: true });
  catalogCache = { sourcePath, mtimeMs, size, db };
  return db;
}

const CYR_TO_LAT: Record<string, string> = {
  А: 'A', а: 'a',
  В: 'B', в: 'b',
  Е: 'E', е: 'e',
  К: 'K', к: 'k',
  М: 'M', м: 'm',
  Н: 'H', н: 'h',
  О: 'O', о: 'o',
  Р: 'P', р: 'p',
  С: 'C', с: 'c',
  Т: 'T', т: 't',
  Х: 'X', х: 'x',
  Ф: 'F', ф: 'f',
  Д: 'D', д: 'd',
  И: 'I', и: 'i',
  '№': 'No.',
  'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V',
  'Ⅵ': 'VI', 'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X',
};

function normalizeCatalogQuery(raw: string): string {
  let s = String(raw || '')
    .replace(/Инв\.?\s*(?:No\.?|№)?/gi, 'Inv.No.')
    .replace(/Дх/g, 'Dx')
    .replace(/ТК/g, 'TK')
    .replace(/ТФ/g, 'TF')
    .replace(/Ф(?=\d)/g, 'F')
    .replace(/В(?=\d)/g, 'B')
    .replace(/А(?=\d)/g, 'A')
    .replace(/Х(?=\d)/g, 'X');
  let out = '';
  for (const ch of s) {
    out += CYR_TO_LAT[ch] || ch;
  }
  return out.replace(/\s+/g, ' ').trim().toLowerCase();
}

export interface TangutCatalogMeta {
  available: boolean;
  title: string;
  editor: string;
  academiaUrl: string;
  totalPages: number;
  totalEntries: number;
  collections: Array<{ name: string; count: number; startPage: number }>;
}

export interface TangutCatalogEntry {
  id: number;
  collection: string;
  section: string;
  callNumber: string;
  title: string;
  volumePage: string;
  catalogPage: number;
  pdfPage: number;
}

export function getTangutCatalogMeta(): TangutCatalogMeta {
  const db = getCatalogDb();
  const defaultMeta: TangutCatalogMeta = {
    available: false,
    title: '存世西夏及黑水城文獻總目録（2024年版）',
    editor: '張恩輔 (Zhang Enfu)',
    academiaUrl:
      'https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_',
    totalPages: 0,
    totalEntries: 0,
    collections: [],
  };
  if (!db) return defaultMeta;
  if (catalogCache?.metaCache) return catalogCache.metaCache;

  const metaRows = db.prepare('SELECT k, v FROM catalog_meta').all();
  const meta: Record<string, string> = {};
  for (const r of metaRows) meta[String(r.k)] = String(r.v);

  const colRows = db
    .prepare(
      `SELECT collection AS name, COUNT(*) AS count, MIN(catalog_page) AS startPage
       FROM catalog_entries
       GROUP BY collection
       ORDER BY startPage ASC`,
    )
    .all();

  const result: TangutCatalogMeta = {
    available: true,
    title: meta.title || defaultMeta.title,
    editor: meta.editor || defaultMeta.editor,
    academiaUrl: meta.academiaUrl || defaultMeta.academiaUrl,
    totalPages: Number(meta.totalPages || 0),
    totalEntries: Number(meta.totalEntries || 0),
    collections: colRows.map((r) => ({
      name: String(r.name),
      count: Number(r.count || 0),
      startPage: Number(r.startPage || 1),
    })),
  };
  if (catalogCache) catalogCache.metaCache = result;
  return result;
}

export function searchTangutCatalog(params?: {
  query?: string;
  collection?: string;
  limit?: number;
  offset?: number;
}): {
  available: boolean;
  totalEntries: number;
  filteredEntries: number;
  entries: TangutCatalogEntry[];
} {
  const db = getCatalogDb();
  if (!db) {
    return { available: false, totalEntries: 0, filteredEntries: 0, entries: [] };
  }

  const q = (params?.query || '').trim();
  const collection = (params?.collection || '').trim();
  const limit = Math.min(120, Math.max(1, Number(params?.limit) || 40));
  const offset = Math.max(0, Number(params?.offset) || 0);

  const totalEntries = Number(db.prepare('SELECT COUNT(*) AS c FROM catalog_entries').get()?.c || 0);

  const whereParts: string[] = ['1=1'];
  const args: unknown[] = [];

  if (collection && collection !== 'all') {
    whereParts.push('collection = ?');
    args.push(collection);
  }
  if (q) {
    const normQ = normalizeCatalogQuery(q);
    const terms = normQ.split(/\s+/).filter(Boolean);
    for (const term of terms) {
      // Also support bare "inv5522" matching "inv.no.5522"
      const compactInv = term.replace(/^inv\.?(?:no\.?)?(\d+)/i, 'inv.no.$1');
      if (compactInv !== term) {
        whereParts.push('(INSTR(search_blob_lower, ?) > 0 OR INSTR(search_blob_lower, ?) > 0)');
        args.push(term, compactInv);
      } else {
        whereParts.push('INSTR(search_blob_lower, ?) > 0');
        args.push(term);
      }
    }
  }

  const whereSql = whereParts.join(' AND ');
  const filteredEntries = Number(
    db.prepare(`SELECT COUNT(*) AS c FROM catalog_entries WHERE ${whereSql}`).get(...args)?.c || 0,
  );

  const orderSql = q
    ? 'ORDER BY CASE WHEN call_number_norm = ? THEN 0 WHEN INSTR(call_number_norm, ?) > 0 THEN 1 ELSE 2 END, id ASC'
    : 'ORDER BY id ASC';
  const normFull = q ? normalizeCatalogQuery(q) : '';
  const orderArgs = q ? [normFull, normFull] : [];

  const rows = db
    .prepare(
      `SELECT id, collection, section, call_number, title, volume_page, catalog_page, pdf_page
       FROM catalog_entries
       WHERE ${whereSql}
       ${orderSql}
       LIMIT ? OFFSET ?`,
    )
    .all(...args, ...orderArgs, limit, offset);

  return {
    available: true,
    totalEntries,
    filteredEntries,
    entries: rows.map((r) => ({
      id: Number(r.id),
      collection: String(r.collection || ''),
      section: String(r.section || ''),
      callNumber: String(r.call_number || ''),
      title: String(r.title || ''),
      volumePage: String(r.volume_page || ''),
      catalogPage: Number(r.catalog_page || 0),
      pdfPage: Number(r.pdf_page || 0),
    })),
  };
}
