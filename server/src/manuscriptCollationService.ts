import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getDataDir } from './storage.js';
import {
  getAncientBookById,
  listAncientBooks,
  type AncientBookEdition,
  type AncientBookSummary,
} from './ancientBookService.js';

const execFileAsync = promisify(execFile);

export interface ManuscriptPlateEntry {
  filename: string;
  plateCode?: string;
  label?: string;
  width?: number;
  height?: number;
  url: string;
}

export interface ManuscriptPlateManifest {
  version: 1;
  bookId: string;
  manuscriptTitle?: string;
  sourcePdfName?: string;
  totalPlates: number;
  folios: Record<string, ManuscriptPlateEntry[]>;
  updatedAt: string;
}

export interface CollationManuscriptSummary extends AncientBookSummary {
  hasPlates: boolean;
  plateCount: number;
  boundFolioCount: number;
  sourcePdfName?: string;
  coverPlateUrl?: string;
}

function sanitizeSegment(raw: string): string {
  return (raw || '').trim().replace(/[^a-zA-Z0-9._-]/g, '');
}

function getPlatesRootDir(): string {
  return path.join(getDataDir(), 'manuscript_plates');
}

export function getBookPlatesDir(bookId: string): string {
  const safeId = sanitizeSegment(bookId);
  if (!safeId) throw new Error('無效的寫本編號。');
  return path.join(getPlatesRootDir(), safeId);
}

function toPlateUrl(bookId: string, filename: string): string {
  return `/api/collation/plates/${encodeURIComponent(bookId)}/${encodeURIComponent(filename)}`;
}

export function loadPlateManifest(bookId: string): ManuscriptPlateManifest | null {
  const safeId = sanitizeSegment(bookId);
  if (!safeId) return null;
  const dir = path.join(getPlatesRootDir(), safeId);
  const manifestPath = path.join(dir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as Partial<ManuscriptPlateManifest>;
    const rawFolios = raw.folios && typeof raw.folios === 'object' ? raw.folios : {};
    const folios: Record<string, ManuscriptPlateEntry[]> = {};
    let total = 0;
    for (const [folioKey, arr] of Object.entries(rawFolios)) {
      if (!Array.isArray(arr)) continue;
      const items: ManuscriptPlateEntry[] = [];
      for (const item of arr) {
        if (!item || typeof item.filename !== 'string') continue;
        const safeFile = path.basename(item.filename);
        if (!fs.existsSync(path.join(dir, safeFile))) continue;
        items.push({
          filename: safeFile,
          plateCode: item.plateCode,
          label: item.label,
          width: typeof item.width === 'number' ? item.width : undefined,
          height: typeof item.height === 'number' ? item.height : undefined,
          url: toPlateUrl(safeId, safeFile),
        });
        total += 1;
      }
      if (items.length > 0) {
        folios[folioKey] = items;
      }
    }
    return {
      version: 1,
      bookId: safeId,
      manuscriptTitle: raw.manuscriptTitle,
      sourcePdfName: raw.sourcePdfName,
      totalPlates: total,
      folios,
      updatedAt: raw.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function listCollationManuscripts(): CollationManuscriptSummary[] {
  const books = listAncientBooks();
  const enriched: CollationManuscriptSummary[] = books.map((b) => {
    const manifest = loadPlateManifest(b.id);
    const boundFolioCount = manifest ? Object.keys(manifest.folios).length : 0;
    const plateCount = manifest?.totalPlates || 0;
    let coverPlateUrl: string | undefined;
    if (manifest) {
      const firstFolioPlates =
        manifest.folios['1'] ||
        Object.entries(manifest.folios)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([, list]) => list)[0];
      coverPlateUrl = firstFolioPlates?.[0]?.url;
    }
    return {
      ...b,
      hasPlates: plateCount > 0,
      plateCount,
      boundFolioCount,
      sourcePdfName: manifest?.sourcePdfName,
      coverPlateUrl,
    };
  });

  // Put plate-equipped manuscripts first (with inv6776 at the top when present)
  enriched.sort((a, b) => {
    if (a.hasPlates !== b.hasPlates) return a.hasPlates ? -1 : 1;
    if (a.id === 'inv6776') return -1;
    if (b.id === 'inv6776') return 1;
    return b.plateCount - a.plateCount;
  });

  return enriched;
}

export function getCollationManuscriptDetail(bookId: string): {
  book: AncientBookEdition;
  manifest: ManuscriptPlateManifest | null;
} | null {
  const book = getAncientBookById(bookId);
  if (!book) return null;
  const manifest = loadPlateManifest(book.id);
  return { book, manifest };
}

export function resolvePlateFilePath(bookId: string, filename: string): string | null {
  const safeId = sanitizeSegment(bookId);
  const safeFile = path.basename(filename || '');
  if (!safeId || !safeFile || safeFile.includes('..') || safeFile.includes('/') || safeFile.includes('\\')) {
    return null;
  }
  const ext = path.extname(safeFile).toLowerCase();
  if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) return null;
  const fullPath = path.join(getPlatesRootDir(), safeId, safeFile);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

function saveManifestAtomically(bookId: string, manifest: ManuscriptPlateManifest): void {
  const dir = getBookPlatesDir(bookId);
  fs.mkdirSync(dir, { recursive: true });
  const strippedFolios: Record<string, Array<Omit<ManuscriptPlateEntry, 'url'>>> = {};
  for (const [k, list] of Object.entries(manifest.folios)) {
    strippedFolios[k] = list.map(({ url: _omit, ...rest }) => {
      void _omit;
      return rest;
    });
  }
  const payload = {
    version: 1,
    bookId: manifest.bookId,
    manuscriptTitle: manifest.manuscriptTitle,
    sourcePdfName: manifest.sourcePdfName,
    totalPlates: manifest.totalPlates,
    folios: strippedFolios,
    updatedAt: new Date().toISOString(),
  };
  const target = path.join(dir, 'manifest.json');
  const tmp = `${target}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf-8');
  fs.renameSync(tmp, target);
}

async function renderPdfPagesWithGhostscript(
  pdfBuffer: Buffer,
  outDir: string,
  dpi = 200,
): Promise<string[]> {
  const tmpPdf = path.join(outDir, `_upload_${Date.now()}.pdf`);
  fs.writeFileSync(tmpPdf, pdfBuffer);
  const outPattern = path.join(outDir, 'plate_%03d.jpg');
  try {
    await execFileAsync('gs', [
      '-q',
      '-dNOPAUSE',
      '-dBATCH',
      '-sDEVICE=jpeg',
      '-dJPEGQ=90',
      `-r${dpi}`,
      `-sOutputFile=${outPattern}`,
      tmpPdf,
    ]);
  } finally {
    try {
      fs.unlinkSync(tmpPdf);
    } catch {
      // ignore cleanup error
    }
  }
  return fs
    .readdirSync(outDir)
    .filter((f) => /^plate_\d+\.jpg$/i.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

export async function uploadManuscriptPlates(
  bookId: string,
  files: Array<{ buffer: Buffer; originalname: string; mimetype?: string }>,
  options?: { startFolio?: number; replaceExisting?: boolean },
): Promise<ManuscriptPlateManifest> {
  const book = getAncientBookById(bookId);
  if (!book) throw new Error('找不到指定的古籍／寫本。');
  const safeId = sanitizeSegment(book.id);
  const dir = getBookPlatesDir(safeId);
  fs.mkdirSync(dir, { recursive: true });

  const startFolio = Math.max(1, Math.round(Number(options?.startFolio) || 1));
  const replaceExisting = options?.replaceExisting !== false;

  const existing = replaceExisting ? null : loadPlateManifest(safeId);
  const folios: Record<string, ManuscriptPlateEntry[]> = existing ? { ...existing.folios } : {};

  let savedFiles: Array<{ filename: string; label?: string }> = [];
  let sourcePdfName = existing?.sourcePdfName;

  if (files.length === 1 && path.extname(files[0].originalname || '').toLowerCase() === '.pdf') {
    sourcePdfName = files[0].originalname;
    const rendered = await renderPdfPagesWithGhostscript(files[0].buffer, dir, 200);
    savedFiles = rendered.map((fn, idx) => ({
      filename: fn,
      label: `圖版 p.${idx + 1}`,
    }));
  } else {
    const sorted = [...files].sort((a, b) =>
      (a.originalname || '').localeCompare(b.originalname || '', 'en', { numeric: true }),
    );
    let seq = 1;
    for (const f of sorted) {
      const ext = path.extname(f.originalname || '').toLowerCase() || '.jpg';
      if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) continue;
      const safeFilename = `plate_${String(seq).padStart(3, '0')}${ext}`;
      fs.writeFileSync(path.join(dir, safeFilename), f.buffer);
      savedFiles.push({
        filename: safeFilename,
        label: path.basename(f.originalname || safeFilename, ext),
      });
      seq += 1;
    }
  }

  if (savedFiles.length === 0) {
    throw new Error('未偵測到可用的圖版檔案（請上傳 PDF 或 JPG/PNG/WebP 圖片）。');
  }

  savedFiles.forEach((item, idx) => {
    const folioNum = startFolio + idx;
    const key = String(folioNum);
    const entry: ManuscriptPlateEntry = {
      filename: item.filename,
      plateCode: `${book.id} (${idx + 1})`,
      label: item.label,
      url: toPlateUrl(safeId, item.filename),
    };
    if (replaceExisting || !folios[key]) {
      folios[key] = [entry];
    } else {
      folios[key] = [...folios[key], entry];
    }
  });

  const totalPlates = Object.values(folios).reduce((sum, list) => sum + list.length, 0);
  const manifest: ManuscriptPlateManifest = {
    version: 1,
    bookId: safeId,
    manuscriptTitle: book.title,
    sourcePdfName,
    totalPlates,
    folios,
    updatedAt: new Date().toISOString(),
  };

  saveManifestAtomically(safeId, manifest);
  return loadPlateManifest(safeId) || manifest;
}

// ---------------------------------------------------------------------------
// Standalone Layout-Preserving XeLaTeX Exporter for Plate Collation Editions
// ---------------------------------------------------------------------------
const TEX_SPECIALS: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  '$': '\\$',
  '#': '\\#',
  '_': '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

function isTangutCp(cp: number): boolean {
  return (cp >= 0x17000 && cp <= 0x187ff) || (cp >= 0x18800 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
}

function escapeTexPlain(text: string): string {
  let out = '';
  for (const ch of text) {
    out += TEX_SPECIALS[ch] ?? ch;
  }
  return out;
}

function formatMultiscriptTex(text: string): string {
  if (!text) return '';
  let out = '';
  let buf = '';
  let inTangut = false;
  const flush = () => {
    if (!buf) return;
    out += inTangut ? `{\\tangutfont ${buf}}` : escapeTexPlain(buf);
    buf = '';
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    const isT = isTangutCp(cp);
    if (buf && isT !== inTangut) flush();
    inTangut = isT;
    buf += ch;
  }
  flush();
  return out;
}

function buildFontFallbackChain(primary: string, defaults: string[], setter: (font: string) => string, emptyFallback = ''): string {
  const ordered: string[] = [];
  for (const name of [primary, ...defaults]) {
    const clean = (name || '').trim();
    if (clean && !ordered.includes(clean)) ordered.push(clean);
  }
  const build = (idx: number): string => {
    if (idx >= ordered.length) return emptyFallback;
    const f = ordered[idx];
    const nxt = build(idx + 1);
    if (nxt) {
      return `\\IfFontExistsTF{${f}}{${setter(f)}}{%\n  ${nxt}\n}`;
    }
    return `\\IfFontExistsTF{${f}}{${setter(f)}}{}`;
  };
  return build(0);
}

function renderVerticalColumnsTableTex(
  cols: Array<{ label?: string; text: string }>,
  sectionLabel: string,
): string {
  if (cols.length === 0) return '';
  // Visual LTR places Col 1 at the rightmost side to preserve physical woodblock/manuscript reading order (R -> L)
  const visualLtr = [...cols].reverse();
  const colSpec = visualLtr.map(() => 'c').join('|');
  const headerCells = visualLtr.map((c) => `{\\scriptsize\\ttfamily ${escapeTexPlain(c.label || '')}}`);
  const bodyCells = visualLtr.map((c) => {
    const chars = [...(c.text || '')].filter((ch) => !/\s/.test(ch));
    if (chars.length === 0) return '';
    const inner = chars.map((ch) => formatMultiscriptTex(ch)).join(' \\\\\n      ');
    return `\\begin{tabular}[t]{@{}c@{}}\n      ${inner}\n    \\end{tabular}`;
  });
  return [
    sectionLabel ? `% ${sectionLabel} (visual right-to-left)` : '% Vertical columns (visual right-to-left)',
    '\\begin{center}',
    `\\begin{tabular}{|${colSpec}|}`,
    '\\hline',
    `${headerCells.join(' & ')} \\\\`,
    '\\hline',
    `  ${bodyCells.join(' &\n  ')} \\\\`,
    '\\hline',
    '\\end{tabular}',
    '\\end{center}',
  ].join('\n');
}

function convertGlossMarkdownToLatex(glossMarkdown: string, glossPkg: 'expex' | 'gb4e'): string {
  const blocks: string[] = [];
  const fenceRe = /```gloss\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(glossMarkdown || '')) !== null) {
    const rawLines = m[1].split('\n').map((l) => l.trim()).filter(Boolean);
    const tiers: string[][] = [];
    let ft = '';
    for (const ln of rawLines) {
      const mFt = ln.match(/^\\ft\s+(.*)$/);
      if (mFt) {
        ft = mFt[1].trim();
        continue;
      }
      const mTier = ln.match(/^\\(?:ex|gla|glb|glc|gld)\s+(.*)$/);
      if (mTier) {
        const toks = mTier[1].trim().split(/\s+/).filter(Boolean);
        if (toks.length > 0) tiers.push(toks);
      }
    }
    if (tiers.length === 0) continue;
    const fmtTiers = tiers.map((row) => row.map((tok) => formatMultiscriptTex(tok)));
    if (glossPkg === 'gb4e') {
      const lines = ['\\begin{exe}', '\\ex'];
      if (fmtTiers.length === 1) {
        lines[1] = `\\ex ${fmtTiers[0].join(' ')}`;
      } else if (fmtTiers.length === 2) {
        lines.push(`\\gll ${fmtTiers[0].join(' ')} \\\\`);
        lines.push(`     ${fmtTiers[1].join(' ')} \\\\`);
      } else {
        lines.push(`\\glll ${fmtTiers[0].join(' ')} \\\\`);
        lines.push(`      ${fmtTiers[1].join(' ')} \\\\`);
        lines.push(`      ${fmtTiers[fmtTiers.length - 1].join(' ')} \\\\`);
      }
      if (ft) lines.push(`\\glt \`${formatMultiscriptTex(ft)}'`);
      lines.push('\\end{exe}');
      blocks.push(lines.join('\n'));
    } else {
      const lines = ['\\ex', '\\begingl'];
      fmtTiers.forEach((row, idx) => {
        const cmd = idx === 0 ? '\\gla' : idx === 1 ? '\\glb' : '\\glc';
        lines.push(`${cmd} ${row.join(' ')} //`);
      });
      if (ft) lines.push(`\\glft ${formatMultiscriptTex(ft)} //`);
      lines.push('\\endgl', '\\xe');
      blocks.push(lines.join('\n'));
    }
  }
  return blocks.join('\n\n');
}

export interface ManuscriptTexExportOptions {
  book: AncientBookEdition;
  scope: 'folio' | 'book';
  folioNumber?: number;
  halfFilter?: 'both' | 'right' | 'left';
  includeGlosses?: boolean;
  glossEntries?: Array<{ key: string; glossMarkdown: string; location?: string }>;
  glossPkg?: 'expex' | 'gb4e';
  tangutFont?: string;
  cjkFont?: string;
  mainFont?: string;
}

export function buildManuscriptCollationTex(opts: ManuscriptTexExportOptions): string {
  const glossPkg: 'expex' | 'gb4e' = opts.glossPkg === 'gb4e' ? 'gb4e' : 'expex';
  const entryMap = new Map<string, { glossMarkdown: string; location?: string }>();
  for (const e of opts.glossEntries || []) {
    if (e && e.key) entryMap.set(e.key, e);
  }

  const folios =
    opts.scope === 'folio' && typeof opts.folioNumber === 'number'
      ? opts.book.folios.filter((f) => f.folioNumber === opts.folioNumber)
      : opts.book.folios;
  const targetFolios = folios.length > 0 ? folios : opts.book.folios.slice(0, 1);

  const preamble = [
    '% !TEX program = xelatex',
    '% Generated by Vyutpatti Plate Collation Workbench (Layout-Preserving XeLaTeX)',
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage[margin=2cm]{geometry}',
    '\\usepackage{fontspec}',
    '\\usepackage{xeCJK}',
    '\\usepackage{array}',
    '\\usepackage{booktabs}',
    glossPkg === 'expex' ? '\\usepackage{expex}' : '\\usepackage{gb4e}\n\\noautomath',
    '',
    buildFontFallbackChain(
      opts.mainFont || 'Charis SIL',
      ['Charis SIL', 'Gentium Plus', 'Doulos SIL', 'DejaVu Serif'],
      (f) => `\\setmainfont{${f}}`,
    ),
    buildFontFallbackChain(
      opts.cjkFont || 'Noto Serif CJK SC',
      ['Noto Serif CJK SC', 'Songti SC', 'Source Han Serif SC', 'FandolSong', 'PingFang SC'],
      (f) => `\\setCJKmainfont{${f}}`,
    ),
    buildFontFallbackChain(
      opts.tangutFont || 'BabelStone Tangut Wenhai',
      ['BabelStone Tangut Wenhai', 'Noto Serif Tangut', 'Tangut N4694', 'Tangut Yinchuan'],
      (f) => `\\newfontfamily\\tangutfont{${f}}`,
      '\\newcommand{\\tangutfont}{}',
    ),
    '',
    '\\setlength{\\parskip}{0.45em}',
    '\\setlength{\\parindent}{0pt}',
    `\\title{${formatMultiscriptTex(opts.book.title)}}`,
    '\\author{}',
    '\\date{}',
  ].join('\n');

  const folioSections: string[] = [];
  for (const folio of targetFolios) {
    const parts: string[] = [];
    const heading = `第 ${folio.folioLabel} 葉${folio.section ? ` · ${folio.section}` : ''}`;
    parts.push(`\\section*{${formatMultiscriptTex(heading)}}`);

    const rightCols = opts.halfFilter === 'left' ? [] : folio.rightHalf || [];
    const leftCols = opts.halfFilter === 'right' ? [] : folio.leftHalf || [];

    if (rightCols.length > 0 && leftCols.length > 0) {
      parts.push(`\\subsection*{右半葉（a面）}`);
      parts.push(renderVerticalColumnsTableTex(rightCols, `Folio ${folio.folioLabel} Right Half (a)`));
      parts.push(`\\subsection*{左半葉（b面）}`);
      parts.push(renderVerticalColumnsTableTex(leftCols, `Folio ${folio.folioLabel} Left Half (b)`));
    } else {
      const allCols = [...rightCols, ...leftCols];
      if (allCols.length > 0) {
        parts.push(renderVerticalColumnsTableTex(allCols, `Folio ${folio.folioLabel}`));
      }
    }

    if (opts.includeGlosses && entryMap.size > 0) {
      const seenKeys = new Set<string>();
      const glossBlocks: string[] = [];
      for (const col of [...rightCols, ...leftCols]) {
        for (const k of col.entryKeys || []) {
          if (!k || seenKeys.has(k)) continue;
          seenKeys.add(k);
          const hit = entryMap.get(k);
          if (hit?.glossMarkdown) {
            const converted = convertGlossMarkdownToLatex(hit.glossMarkdown, glossPkg);
            if (converted) glossBlocks.push(converted);
          }
        }
      }
      if (glossBlocks.length > 0) {
        parts.push(`\\subsection*{萊比錫逐詞標註}`);
        parts.push(glossBlocks.join('\n\n'));
      }
    }

    folioSections.push(parts.join('\n\n'));
  }

  return [
    preamble,
    '',
    '\\begin{document}',
    '\\maketitle',
    folioSections.join('\n\n\\newpage\n\n'),
    '\\end{document}',
    '',
  ].join('\n');
}
