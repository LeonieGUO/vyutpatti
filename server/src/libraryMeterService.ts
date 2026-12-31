import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listAncientBooks } from './ancientBookService.js';
import { getTangutGrammarRuleCount, listGlossCorpus } from './grammarKbService.js';
import { getDataDir, getStandaloneNotes, getStorageStats, listDocuments } from './storage.js';
import { getTangutCatalogMeta } from './tangutCatalogService.js';
import { getTangutDictMeta } from './tangutDictService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

export type LibraryCategoryId =
  | 'lexicon'
  | 'catalog'
  | 'reader'
  | 'corpus'
  | 'philology'
  | 'dict_scans'
  | 'reader_pdfs'
  | 'dict_text'
  | 'reader_text'
  | 'corpus_assets';

export interface LibraryMeterSegment {
  id: LibraryCategoryId;
  labelZh: string;
  labelEn: string;
  value: number; // count in records mode, bytes in storage mode
  sharePct: number;
  detailZh: string;
  detailEn: string;
  navTarget?: 'reader' | 'lexicon' | 'corpus' | 'catalog' | 'gloss' | 'ime';
}

export interface LibraryCompositionSummary {
  updatedAt: string;
  dataDir: string;
  records: {
    total: number;
    segments: LibraryMeterSegment[];
  };
  storage: {
    totalBytes: number;
    segments: LibraryMeterSegment[];
  };
}

let cachedSummary: { value: LibraryCompositionSummary; atMs: number; dir: string } | null = null;
const CACHE_TTL_MS = 45_000;

function safeFileSize(p: string): number {
  try {
    return fs.existsSync(p) && fs.statSync(p).isFile() ? fs.statSync(p).size : 0;
  } catch {
    return 0;
  }
}

function safeDirSize(dir: string): number {
  let total = 0;
  try {
    if (!fs.existsSync(dir)) return 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += safeDirSize(full);
      else if (entry.isFile()) total += safeFileSize(full);
    }
  } catch {
    // ignore permission/missing errors
  }
  return total;
}

function getDictDir(): string {
  if (process.env.VYUTPATTI_DICT_DIR?.trim()) {
    return path.resolve(process.env.VYUTPATTI_DICT_DIR.trim());
  }
  return path.join(os.homedir(), '.vyutpatti-dictionaries');
}

function normalizeSegments(
  raw: Array<Omit<LibraryMeterSegment, 'sharePct'>>,
): { total: number; segments: LibraryMeterSegment[] } {
  const sorted = raw
    .map((item) => ({ ...item, value: Math.max(0, Math.round(item.value)) }))
    .toSorted((a, b) => b.value - a.value);
  const total = sorted.reduce((acc, s) => acc + s.value, 0);
  const segments: LibraryMeterSegment[] = sorted.map((s) => ({
    ...s,
    sharePct: total > 0 ? Math.round((s.value / total) * 1000) / 10 : 0,
  }));
  return { total, segments };
}

export function getLibraryCompositionSummary(force = false): LibraryCompositionSummary {
  const activeDir = getDataDir();
  if (
    !force &&
    cachedSummary &&
    cachedSummary.dir === activeDir &&
    Date.now() - cachedSummary.atMs < CACHE_TTL_MS
  ) {
    return cachedSummary.value;
  }

  // --- 1. Live record counts across all Vyutpatti datasets ---
  const dictMeta = getTangutDictMeta();
  const catMeta = getTangutCatalogMeta();
  const docs = listDocuments();
  const standaloneNotes = getStandaloneNotes();
  const storageStats = getStorageStats();
  const corpusMeta = listGlossCorpus({ lang: 'tangut', limit: 1 });
  const ancientBooks = listAncientBooks();
  const grammarRuleCount = getTangutGrammarRuleCount();

  const hanEntries = (dictMeta.hanHeads || 0) + (dictMeta.hanWords || 0);
  const liEntries = dictMeta.liOcrEntries || 0;
  const dictExamples = (dictMeta.hanExamples || 0) + (dictMeta.liOcrExamples || 0);
  const wenhaiEntries = 3070;
  const lexiconTotal = (hanEntries > 0 ? hanEntries : 25209) + (liEntries > 0 ? liEntries : 4505) + (dictExamples > 0 ? dictExamples : 32534) + wenhaiEntries;

  const catalogTotal = catMeta.totalEntries || 0;

  let totalParagraphs = 0;
  let totalDocNotes = 0;
  for (const d of docs) {
    totalParagraphs += d.paragraphCount || 0;
    totalDocNotes += d.noteCount || 0;
  }
  const readerTotal = totalParagraphs + totalDocNotes + standaloneNotes.length;

  const ancientEntries = ancientBooks.reduce((acc, b) => acc + (b.entryCount || 0), 0);
  const corpusEntries = corpusMeta.totalEntries || 0;
  const corpusTotal = corpusEntries + ancientEntries;

  // Philological reference assets: grammar rules + Cangjie (11,792) + Vyutpatti v2 templates (6,913) + EN/6-scholar ext (5,979)
  const philologyTotal = grammarRuleCount + 11792 + 6913 + 5979;

  const records = normalizeSegments([
    {
      id: 'lexicon',
      labelZh: '西夏辭書與例句',
      labelEn: 'Lexicon & Examples',
      value: lexiconTotal,
      detailZh: `韓小忙 ${(hanEntries || 25209).toLocaleString()} · 李範文 ${(liEntries || 4505).toLocaleString()} · 例句 ${(dictExamples || 32534).toLocaleString()} · 文海 3,070`,
      detailEn: `Han ${(hanEntries || 25209).toLocaleString()} · Li ${(liEntries || 4505).toLocaleString()} · Examples ${(dictExamples || 32534).toLocaleString()} · Wenhai 3,070`,
      navTarget: 'lexicon',
    },
    {
      id: 'catalog',
      labelZh: '存世文獻編目',
      labelEn: 'Manuscript Catalogs',
      value: catalogTotal,
      detailZh: `統合 11 大中外西夏館藏編目 · ${catalogTotal.toLocaleString()} 筆館藏記錄`,
      detailEn: `11 unified Tangut manuscript catalogs · ${catalogTotal.toLocaleString()} shelfmarks`,
      navTarget: 'catalog',
    },
    {
      id: 'philology',
      labelZh: '字碼・手寫・規則庫',
      labelEn: 'Glyphs, IME & Rules',
      value: philologyTotal,
      detailZh: `倉頡 11,792 · 手寫模板 6,913 · 英文六家音韻 5,979 · 語法規則 ${grammarRuleCount.toLocaleString()}`,
      detailEn: `Cangjie 11,792 · Handwriting 6,913 · EN/6-Scholar 5,979 · Grammar ${grammarRuleCount.toLocaleString()}`,
      navTarget: 'ime',
    },
    {
      id: 'reader',
      labelZh: '閱讀器文獻與筆記',
      labelEn: 'Reader Papers & Notes',
      value: readerTotal,
      detailZh: `${docs.length.toLocaleString()} 篇文獻 · ${totalParagraphs.toLocaleString()} 段正文 · ${(totalDocNotes + standaloneNotes.length).toLocaleString()} 筆筆記`,
      detailEn: `${docs.length.toLocaleString()} papers · ${totalParagraphs.toLocaleString()} paragraphs · ${(totalDocNotes + standaloneNotes.length).toLocaleString()} notes`,
      navTarget: 'reader',
    },
    {
      id: 'corpus',
      labelZh: '西夏語料與古籍',
      labelEn: 'Corpus & Classics',
      value: corpusTotal,
      detailZh: `萊比錫語料 ${corpusEntries.toLocaleString()} 條 · 豎排古籍 ${ancientBooks.length} 部（${ancientEntries.toLocaleString()} 條）`,
      detailEn: `${corpusEntries.toLocaleString()} Leipzig entries · ${ancientBooks.length} vertical classics (${ancientEntries.toLocaleString()} entries)`,
      navTarget: 'corpus',
    },
  ]);

  // --- 2. Live disk storage sizes across dictionary DBs, library PDFs, text/notes & bundled assets ---
  const dictDir = getDictDir();
  const hanPagesBytes = safeFileSize(path.join(dictDir, 'han_xiaomang_pages.sqlite'));
  const liPagesBytes = safeFileSize(path.join(dictDir, 'li_fanwen_pages.sqlite'));
  const dictScansBytes = hanPagesBytes + liPagesBytes;

  const dictTotalDirBytes = safeDirSize(dictDir);
  const dictTextBytes = Math.max(0, dictTotalDirBytes - dictScansBytes);

  const readerPdfBytes = storageStats.pdfBytes || 0;
  const readerTextBytes = storageStats.textAndNotesBytes || 0;

  // Corpus, shapes, catalogs & bundled philological assets
  const corpusAssetsBytes =
    safeDirSize(path.join(PROJECT_ROOT, 'client', 'public', 'webdata')) +
    safeDirSize(path.join(PROJECT_ROOT, 'server', 'philology', 'ud-treebanks')) +
    safeDirSize(path.join(PROJECT_ROOT, 'server', 'philology', 'starter-data')) +
    safeFileSize(path.join(PROJECT_ROOT, 'server', 'philology', 'tangut_cangjie.json.gz')) +
    safeFileSize(path.join(PROJECT_ROOT, 'server', 'philology', 'tangut_ime_table.json'));

  const storageNorm = normalizeSegments([
    {
      id: 'dict_scans',
      labelZh: '辭書原書掃描頁',
      labelEn: 'Dictionary Scans',
      value: dictScansBytes,
      detailZh: `韓小忙 4,872 頁 + 李範文 730 頁原書影印 SQLite`,
      detailEn: `Han Xiaomang (4,872 pp.) + Li Fanwen (730 pp.) scan DBs`,
      navTarget: 'lexicon',
    },
    {
      id: 'reader_pdfs',
      labelZh: '閱讀器 PDF 原檔',
      labelEn: 'Reader PDFs',
      value: readerPdfBytes,
      detailZh: `${storageStats.pdfCount} 份已匯入 PDF 原檔（${storageStats.completedPdfCount} 份已完成）`,
      detailEn: `${storageStats.pdfCount} imported PDFs (${storageStats.completedPdfCount} completed)`,
      navTarget: 'reader',
    },
    {
      id: 'dict_text',
      labelZh: '辭書與預標註庫',
      labelEn: 'Dictionary DB',
      value: dictTextBytes,
      detailZh: `tangut_dict_text.sqlite + 李範文 OCR + V4 預標註`,
      detailEn: `tangut_dict_text.sqlite + Li Fanwen OCR + V4 pregloss`,
      navTarget: 'lexicon',
    },
    {
      id: 'reader_text',
      labelZh: '書庫正文與知識庫',
      labelEn: 'Library Text & KB',
      value: readerTextBytes,
      detailZh: `所有論文 JSON/MD、腳註、筆記、知識庫與研讀紀錄`,
      detailEn: `Parsed papers, footnotes, notes, KB sessions & study logs`,
      navTarget: 'reader',
    },
    {
      id: 'corpus_assets',
      labelZh: '語料・模板・編目包',
      labelEn: 'Corpus & Assets',
      value: corpusAssetsBytes,
      detailZh: `Vyutpatti v2 手寫模板、UD 樹庫、原典語料與倉頡碼表`,
      detailEn: `Vyutpatti v2 templates, UD treebanks, corpora & IME tables`,
      navTarget: 'corpus',
    },
  ]);

  const result: LibraryCompositionSummary = {
    updatedAt: new Date().toISOString(),
    dataDir: activeDir,
    records,
    storage: {
      totalBytes: storageNorm.total,
      segments: storageNorm.segments,
    },
  };

  cachedSummary = { value: result, atMs: Date.now(), dir: activeDir };
  return result;
}
