import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDataDir } from './storage.js';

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
