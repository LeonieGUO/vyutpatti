#!/usr/bin/env node
/**
 * Build SQLite + FTS5 searchable database from:
 *   Zhang Enfu (張恩輔), 《存世西夏及黑水城文獻總目録》 (2024 Edition, 815 pages)
 *
 * Output:
 *   Vyutpatti-Library/tangut_catalog_2024.sqlite
 *
 * Includes automatic Cyrillic <-> Latin homoglyph normalization (ТК/TK, Инв/Inv, Дх/Dx, Ф/F, В/B, А/A, Х/X)
 * and Roman numeral folding (Ⅰ/I, Ⅱ/II, Ⅴ/V, Ⅹ/X) so researchers can query call numbers effortlessly.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { extractText, getDocumentProxy } from '../server/node_modules/unpdf/dist/index.mjs';

const DEFAULT_PDF =
  process.argv[2] ||
  process.env.TANGUT_CATALOG_PDF ||
  path.resolve(process.cwd(), 'tangut_catalog_2024.pdf');
const DEFAULT_OUT =
  process.argv[3] ||
  path.join(
    process.env.VYUTPATTI_DATA_DIR || path.resolve(process.cwd(), 'data'),
    'tangut_catalog_2024.sqlite',
  );

const CYR_TO_LAT = {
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
  н: 'n',
  в: 'v',
  '№': 'No.',
  'Ⅰ': 'I', 'Ⅱ': 'II', 'Ⅲ': 'III', 'Ⅳ': 'IV', 'Ⅴ': 'V',
  'Ⅵ': 'VI', 'Ⅶ': 'VII', 'Ⅷ': 'VIII', 'Ⅸ': 'IX', 'Ⅹ': 'X',
};

function normalizeForSearch(raw) {
  let s = String(raw || '');
  // Normalize specific Russian catalog abbreviations first
  s = s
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

const CALL_NUMBER_RE =
  /^((?:俄\s*)?(?:Инв\.?\s*(?:No\.?|№)?\s*[\dA-Za-z\-–/().·]+|ТК[\dA-Za-z\-–/().·]+|ТФ[\dA-Za-z\-–/().·]+|Дх[\dA-Za-z\-–/().·]+|[АВФХABFX]\s*\d[\dA-Za-z\-–/().·]*|Or\.?\s*[\dA-Za-z\-–/().·]+(?:\s*\([^)]+\))?|K\.K\.[\dA-Za-z\-–/().·]+|Ch\.[\dA-Za-z\-–/().·]+|Pelliot[\s\w.\-–/]+|P\.t\.[\s\w.\-–/]+|M\d+[·.\-][\dA-Za-z\-–/().·:\[\]]+|F\d+[:.\-][\dA-Za-z\-–/().·:\[\]]+|LOT\s*\d+|No\.?\s*\d[\dA-Za-z\-–/().·]*|№\s*\d[\dA-Za-z\-–/().·]*|[A-Z]{1,4}\d+[\dA-Za-z\-–/().·]*))/i;

function parseTocCollections(pages) {
  const tocLines = [];
  for (let p = 9; p <= 20; p++) {
    const raw = (pages[p - 1] || '').split(/\r?\n/);
    for (const ln of raw) {
      const t = ln.trim();
      if (!t || t === '目録') continue;
      tocLines.push(t);
    }
  }

  // Merge wrapped lines ending with dot-leader + page number
  const merged = [];
  let buf = '';
  for (const ln of tocLines) {
    buf = buf ? `${buf} ${ln}` : ln;
    if (/\.{2,}\s*\d+\s*$/.test(buf)) {
      merged.push(buf);
      buf = '';
    } else if (/目録$/.test(ln) && !buf.includes('..')) {
      merged.push(buf);
      buf = '';
    }
  }

  const collections = [];
  const sections = [];
  for (const item of merged) {
    const m = item.match(/^(.*?)\s*\.{2,}\s*(\d+)\s*$/);
    if (!m) continue;
    const title = m[1].replace(/\s+/g, ' ').trim();
    const startPage = Number(m[2]);
    if (!title || !Number.isFinite(startPage)) continue;

    if (
      title.includes('總目録') ||
      /^《[^》]+》\s*(?:總目録)?$/.test(title) ||
      title.startsWith('世界各地') ||
      title.startsWith('Tibetan Texts') ||
      title.startsWith('「ハラホト')
    ) {
      collections.push({ title, startPage });
    } else {
      sections.push({ title, startPage });
    }
  }

  collections.sort((a, b) => a.startPage - b.startPage);
  sections.sort((a, b) => a.startPage - b.startPage);
  return { collections, sections };
}

function lookupRangeTitle(ranges, pageNum, fallback) {
  let chosen = fallback;
  for (const r of ranges) {
    if (r.startPage <= pageNum) chosen = r.title;
    else break;
  }
  return chosen;
}

async function main() {
  const t0 = Date.now();
  console.log(`Reading PDF: ${DEFAULT_PDF} ...`);
  const data = new Uint8Array(fs.readFileSync(DEFAULT_PDF));
  const pdf = await getDocumentProxy(data);
  const extracted = await extractText(pdf, { mergePages: false });
  const pages = extracted.text;
  console.log(`Extracted ${pages.length} pages in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  const { collections, sections } = parseTocCollections(pages);
  console.log(`Parsed ${collections.length} major collections and ${sections.length} TOC sections.`);

  const entries = [];
  let currentSectionHeading = '';

  for (let pdfPage = 21; pdfPage <= pages.length; pdfPage++) {
    const rawPage = pages[pdfPage - 1] || '';
    const lines = rawPage
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    // First line on body pages is typically the printed catalog page number (pdfPage - 20)
    let printedPage = pdfPage - 20;
    let startIdx = 0;
    if (/^\d{1,3}$/.test(lines[0])) {
      printedPage = Number(lines[0]);
      startIdx = 1;
    }

    const collection = lookupRangeTitle(collections, printedPage, '《存世西夏及黑水城文獻總目録》');
    const tocSection = lookupRangeTitle(sections, printedPage, '');

    // Skip single-column divider title pages (<= 15 chars per line, all single CJK characters)
    const bodyLines = lines.slice(startIdx);
    if (bodyLines.length > 0 && bodyLines.every((l) => l.length <= 2) && bodyLines.length <= 30) {
      continue;
    }

    // Reconstruct entries (handling wrapped multi-line entries before dot-leaders)
    let pending = '';
    const flushPending = (rawEntry) => {
      const cleaned = rawEntry.replace(/\s+/g, ' ').trim();
      if (!cleaned) return;
      let titlePart = cleaned;
      let volumePage = '';
      const dotMatch = cleaned.match(/^(.*?)\s*\.{2,}\s*([\d\-–()（）,\s]+)$/);
      if (dotMatch) {
        titlePart = dotMatch[1].trim();
        volumePage = dotMatch[2].trim();
      }
      if (!titlePart) return;

      // Detect inline section headings (no dot-leader, starts with 第X册 / 卷 / 編 / 附録 / （一）...年...)
      if (
        !dotMatch &&
        titlePart.length <= 80 &&
        (titlePart.includes('目録') ||
          /^第[一二三四五六七八九十百\d]+[册冊編卷部分]/.test(titlePart) ||
          /^[（(][一二三四五六七八九十\d]+[）)]\s*20\d\d/.test(titlePart) ||
          /^(?:上册|下册|中册|彩色圖版|碑石部分|題記部分|印章|符牌|錢幣)/.test(titlePart))
      ) {
        currentSectionHeading = titlePart;
        return;
      }

      // Extract call number if present (including parenthesized item numbers like （三三〇）... M1·1995[...])
      let callNumber = '';
      let title = titlePart;
      const cm = titlePart.match(CALL_NUMBER_RE);
      if (cm) {
        callNumber = cm[1].trim();
        title = titlePart.slice(cm[0].length).trim() || callNumber;
      } else {
        // Also check embedded call numbers like "（三三〇）文書殘件 M1·1995[84H·F19:W42/0579]" or "·LOT 8305 ..."
        const emb = titlePart.match(
          /(M\d+[·.\-][\dA-Za-z\-–/().·:\[\]]+|Or\.?\s*[\dA-Za-z\-–/().·]+|Инв\.?\s*(?:No\.?|№)?\s*[\dA-Za-z\-–/().·]+|ТК[\dA-Za-z\-–/().·]+|Дх[\dA-Za-z\-–/().·]+|LOT\s*\d+|C\d{6,})/i,
        );
        if (emb) {
          callNumber = emb[1].trim();
        }
      }

      // Strip leading bullet dot
      title = title.replace(/^[·•]\s*/, '').trim();
      if (!title) return;

      const sectionLabel = currentSectionHeading || tocSection;
      entries.push({
        collection,
        section: sectionLabel,
        callNumber,
        title,
        volumePage,
        catalogPage: printedPage,
        pdfPage,
      });
    };

    for (let i = 0; i < bodyLines.length; i++) {
      const ln = bodyLines[i];
      // URL lines (in auction section) attach to previous entry
      if (/^https?:\/\//i.test(ln) && entries.length > 0) {
        entries[entries.length - 1].title += ` (${ln})`;
        continue;
      }
      if (/\.{2,}\s*[\d\-–()（）,\s]+$/.test(ln)) {
        flushPending(pending ? `${pending}${ln}` : ln);
        pending = '';
      } else if (
        // Self-contained lines without dot-leaders (plates list `1. ...`, auction items `·LOT ...`, headings)
        /^\d+\.\s*/.test(ln) ||
        /^[·•]/.test(ln) ||
        ln.includes('目録') ||
        /^第[一二三四五六七八九十百\d]+[册冊編卷]/.test(ln) ||
        /^[（(][一二三四五六七八九十\d]+[）)]\s*20\d\d/.test(ln)
      ) {
        if (pending) {
          flushPending(pending);
          pending = '';
        }
        // Check if next line is continuation of a wrapped line ending in dot-leaders
        if (
          i + 1 < bodyLines.length &&
          !/^\d+\.\s*/.test(bodyLines[i + 1]) &&
          /\.{2,}\s*[\d\-–()（）,\s]+$/.test(bodyLines[i + 1]) &&
          !ln.includes('目録')
        ) {
          pending = ln;
        } else {
          flushPending(ln);
        }
      } else {
        // Likely start or middle of a wrapped dot-leader entry
        pending = pending ? `${pending}${ln}` : ln;
        if (pending.length > 220) {
          flushPending(pending);
          pending = '';
        }
      }
    }
    if (pending) {
      flushPending(pending);
    }
  }

  // Write SQLite + FTS5 database atomically
  fs.mkdirSync(path.dirname(DEFAULT_OUT), { recursive: true });
  const tmpOut = `${DEFAULT_OUT}.tmp`;
  if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);

  const db = new DatabaseSync(tmpOut);
  db.exec(`
    PRAGMA journal_mode = DELETE;
    PRAGMA synchronous = OFF;
    PRAGMA temp_store = MEMORY;

    CREATE TABLE catalog_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);

    CREATE TABLE catalog_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      collection TEXT NOT NULL,
      section TEXT NOT NULL,
      call_number TEXT NOT NULL,
      call_number_norm TEXT NOT NULL,
      title TEXT NOT NULL,
      volume_page TEXT NOT NULL,
      catalog_page INTEGER NOT NULL,
      pdf_page INTEGER NOT NULL,
      search_blob_lower TEXT NOT NULL
    );

    CREATE INDEX idx_cat_collection ON catalog_entries(collection);
    CREATE INDEX idx_cat_call_norm ON catalog_entries(call_number_norm);
    CREATE INDEX idx_cat_page ON catalog_entries(catalog_page);

    CREATE VIRTUAL TABLE catalog_fts USING fts5(
      entry_id UNINDEXED,
      content,
      tokenize = 'unicode61 remove_diacritics 0'
    );
  `);

  const insEntry = db.prepare(`
    INSERT INTO catalog_entries (
      collection, section, call_number, call_number_norm, title,
      volume_page, catalog_page, pdf_page, search_blob_lower
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insFts = db.prepare('INSERT INTO catalog_fts (entry_id, content) VALUES (?, ?)');

  db.exec('BEGIN');
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const callNorm = normalizeForSearch(e.callNumber);
    const rawBlob = `${e.collection} ${e.section} ${e.callNumber} ${e.title} ${e.volumePage}`;
    const normBlob = `${rawBlob.toLowerCase()} ${normalizeForSearch(rawBlob)}`;
    const info = insEntry.run(
      e.collection,
      e.section,
      e.callNumber,
      callNorm,
      e.title,
      e.volumePage,
      e.catalogPage,
      e.pdfPage,
      normBlob,
    );
    insFts.run(Number(info.lastInsertRowid), `${rawBlob} ${normalizeForSearch(rawBlob)}`);
  }

  const setMeta = db.prepare('INSERT INTO catalog_meta (k, v) VALUES (?, ?)');
  setMeta.run('title', '存世西夏及黑水城文獻總目録（2024年版）');
  setMeta.run('editor', '張恩輔 (Zhang Enfu)');
  setMeta.run(
    'academiaUrl',
    'https://www.academia.edu/113250258/%E5%AD%98%E4%B8%96%E8%A5%BF%E5%A4%8F%E5%8F%8A%E9%BB%91%E6%B0%B4%E5%9F%8E%E6%96%87%E7%8D%BB%E7%B8%BD%E7%9B%AE%E9%8C%B22024_%E7%B7%A8%E8%80%85_%E5%BC%B5%E6%81%A9%E8%BC%94_',
  );
  setMeta.run('totalPages', String(pages.length));
  setMeta.run('totalEntries', String(entries.length));
  setMeta.run('builtAt', new Date().toISOString());
  db.exec('COMMIT');
  db.exec('VACUUM');
  db.close();

  fs.renameSync(tmpOut, DEFAULT_OUT);
  const sizeMB = (fs.statSync(DEFAULT_OUT).size / (1024 * 1024)).toFixed(2);
  console.log(
    JSON.stringify(
      {
        ok: true,
        totalPages: pages.length,
        totalEntries: entries.length,
        collectionsCount: collections.length,
        outputPath: DEFAULT_OUT,
        sizeMB: Number(sizeMB),
        elapsedSec: Number(((Date.now() - t0) / 1000).toFixed(2)),
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
