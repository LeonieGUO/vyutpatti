import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getDataDir } from './storage.js';
import {
  getAncientBookById,
  listAncientBooks,
  type AncientBookColumn,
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
  return (
    cp === 0x16fe0 ||
    (cp >= 0x17000 && cp <= 0x187ff) ||
    (cp >= 0x18800 && cp <= 0x18aff) ||
    (cp >= 0x18d00 && cp <= 0x18dff)
  );
}

function isTibetanCp(cp: number): boolean {
  return cp >= 0x0f00 && cp <= 0x0fff;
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
  type ScriptMode = 'plain' | 'tangut' | 'tibetan';
  let out = '';
  let buf = '';
  let mode: ScriptMode = 'plain';
  const flush = () => {
    if (!buf) return;
    if (mode === 'tangut') {
      out += `{\\tangutfont ${buf}}`;
    } else if (mode === 'tibetan') {
      out += `{\\tibetanfont ${buf}}`;
    } else {
      out += escapeTexPlain(buf);
    }
    buf = '';
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    const nextMode: ScriptMode = isTangutCp(cp) ? 'tangut' : isTibetanCp(cp) ? 'tibetan' : 'plain';
    if (buf && nextMode !== mode) flush();
    mode = nextMode;
    buf += ch;
  }
  flush();
  return out;
}

function buildFontFallbackChain(
  primary: string,
  defaults: string[],
  setter: (font: string) => string,
  emptyFallback = '',
): string {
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

export type ManuscriptTexLayoutStyle = 'woodblock' | 'table' | 'horizontal' | 'leipzig';
export type ManuscriptTexBorderTheme = 'black' | 'red' | 'bamboo';
export type ManuscriptTexFontPreset = 'auto' | 'macos' | 'overleaf' | 'babelstone';

interface FontPresetConfig {
  mainPrimary: string;
  mainFallbacks: string[];
  cjkPrimary: string;
  cjkFallbacks: string[];
  tangutPrimary: string;
  tangutFallbacks: string[];
}

function resolveFontPreset(
  preset: ManuscriptTexFontPreset = 'auto',
  overrides?: { mainFont?: string; cjkFont?: string; tangutFont?: string },
): FontPresetConfig {
  const presets: Record<ManuscriptTexFontPreset, FontPresetConfig> = {
    auto: {
      mainPrimary: 'Charis SIL',
      mainFallbacks: [
        'Gentium Plus',
        'Doulos SIL',
        'Libertinus Serif',
        'Linux Libertine O',
        'Times New Roman',
        'Georgia',
        'DejaVu Serif',
      ],
      cjkPrimary: 'Noto Serif CJK SC',
      cjkFallbacks: [
        'Songti SC',
        'Songti TC',
        'Source Han Serif SC',
        'STSong',
        'FandolSong',
        'PingFang SC',
        'PingFang TC',
        'Hiragino Mincho ProN',
      ],
      tangutPrimary: 'BabelStone Tangut Wenhai',
      tangutFallbacks: ['Noto Serif Tangut', 'Tangut N4694', 'Tangut Yinchuan'],
    },
    macos: {
      mainPrimary: 'Times New Roman',
      mainFallbacks: ['Charis SIL', 'Georgia', 'Palatino', 'DejaVu Serif'],
      cjkPrimary: 'Songti TC',
      cjkFallbacks: ['Songti SC', 'STSong', 'PingFang TC', 'Noto Serif CJK SC'],
      tangutPrimary: 'Noto Serif Tangut',
      tangutFallbacks: ['Tangut N4694', 'BabelStone Tangut Wenhai', 'Tangut Yinchuan'],
    },
    overleaf: {
      mainPrimary: 'Charis SIL',
      mainFallbacks: ['Libertinus Serif', 'DejaVu Serif', 'TeX Gyre Termes'],
      cjkPrimary: 'Noto Serif CJK SC',
      cjkFallbacks: ['FandolSong', 'Noto Sans CJK SC'],
      tangutPrimary: 'Noto Serif Tangut',
      tangutFallbacks: ['BabelStone Tangut Wenhai', 'Tangut N4694', 'Tangut Yinchuan'],
    },
    babelstone: {
      mainPrimary: 'Charis SIL',
      mainFallbacks: ['Gentium Plus', 'Doulos SIL', 'Times New Roman', 'DejaVu Serif'],
      cjkPrimary: 'Source Han Serif TC',
      cjkFallbacks: ['Noto Serif CJK TC', 'Noto Serif CJK SC', 'Songti TC', 'Songti SC', 'FandolSong'],
      tangutPrimary: 'BabelStone Tangut Wenhai',
      tangutFallbacks: ['Tangut Yinchuan', 'Tangut N4694', 'Noto Serif Tangut'],
    },
  };
  const base = presets[preset] || presets.auto;
  return {
    mainPrimary: overrides?.mainFont?.trim() || base.mainPrimary,
    mainFallbacks: base.mainFallbacks,
    cjkPrimary: overrides?.cjkFont?.trim() || base.cjkPrimary,
    cjkFallbacks: base.cjkFallbacks,
    tangutPrimary: overrides?.tangutFont?.trim() || base.tangutPrimary,
    tangutFallbacks: base.tangutFallbacks,
  };
}

function renderVerticalCharStack(text: string, subText?: string, includeSubText = true): string {
  const chars = [...(text || '')].filter((ch) => !/\s/.test(ch));
  const stackLines = chars.map((ch) => formatMultiscriptTex(ch));
  if (includeSubText && subText && subText.trim()) {
    const subChars = [...subText.trim()].filter((ch) => !/\s/.test(ch));
    if (subChars.length > 0) {
      stackLines.push(`{\\scriptsize\\color{vyutpattiMuted}---}`);
      for (const ch of subChars.slice(0, 28)) {
        stackLines.push(`{\\scriptsize\\color{vyutpattiMuted}${formatMultiscriptTex(ch)}}`);
      }
      if (subChars.length > 28) {
        stackLines.push(`{\\scriptsize\\color{vyutpattiMuted}\\vdots}`);
      }
    }
  }
  if (stackLines.length === 0) return '';
  return `\\begin{tabular}[t]{@{}c@{}}\n      ${stackLines.join(' \\\\\n      ')}\n    \\end{tabular}`;
}

function renderVerticalColumnsTableTex(
  cols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  sectionLabel: string,
  includeSubText: boolean,
): string {
  if (cols.length === 0) return '';
  // Visual LTR places Col 1 at the rightmost side to preserve physical woodblock/manuscript reading order (R -> L)
  const visualLtr = [...cols].reverse();
  const colSpec = visualLtr.map(() => 'c').join('|');
  const headerCells = visualLtr.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`);
  const bodyCells = visualLtr.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText));
  return [
    sectionLabel ? `% ${sectionLabel} (visual right-to-left)` : '% Vertical columns (visual right-to-left)',
    '\\begin{center}',
    '\\resizebox{\\ifdim\\width>\\textwidth\\textwidth\\else\\width\\fi}{!}{%',
    `\\begin{tabular}{|${colSpec}|}`,
    '\\hline',
    `${headerCells.join(' & ')} \\\\`,
    '\\hline',
    `  ${bodyCells.join(' &\n  ')} \\\\`,
    '\\hline',
    '\\end{tabular}%',
    '}',
    '\\end{center}',
  ].join('\n');
}

function renderWoodblockBanxinCell(runningTitle: string, folioLabel: string): string {
  const titleChars = [...(runningTitle || '').replace(/\s+/g, '')].slice(0, 14);
  const labelChars = [...`第${folioLabel}葉`];
  const lines: string[] = [];
  for (const ch of titleChars) {
    lines.push(`{\\scriptsize\\color{vyutpattiRule}${formatMultiscriptTex(ch)}}`);
  }
  lines.push(`{\\color{vyutpattiRule}\\rule{0.75em}{2.2pt}}`);
  lines.push(`{\\scriptsize\\color{vyutpattiRule}$\\blacktriangledown$}`);
  lines.push(`\\rule{0pt}{1.1em}`);
  for (const ch of labelChars) {
    lines.push(`{\\scriptsize\\color{vyutpattiRule}${formatMultiscriptTex(ch)}}`);
  }
  lines.push(`\\rule{0pt}{1.1em}`);
  lines.push(`{\\scriptsize\\color{vyutpattiRule}$\\blacktriangle$}`);
  lines.push(`{\\color{vyutpattiRule}\\rule{0.75em}{2.2pt}}`);
  return `\\begin{tabular}[t]{@{}c@{}}\n      ${lines.join(' \\\\\n      ')}\n    \\end{tabular}`;
}

function renderWoodblockSpreadTex(
  rightCols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  leftCols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  runningTitle: string,
  folioLabel: string,
  includeSubText: boolean,
): string {
  const hasBoth = rightCols.length > 0 && leftCols.length > 0;
  const combineSpread = hasBoth && rightCols.length + leftCols.length <= 16;

  const wrapDoubleBorder = (innerTabular: string, comment: string) =>
    [
      `% ${comment}`,
      '\\begin{center}',
      '\\resizebox{\\ifdim\\width>\\textwidth\\textwidth\\else\\width\\fi}{!}{%',
      '{\\fboxsep=2.6pt\\fboxrule=1.1pt\\fcolorbox{vyutpattiRule}{white}{%',
      '\\fboxsep=1.4pt\\fboxrule=0.45pt\\fcolorbox{vyutpattiRule}{white}{%',
      '\\arrayrulecolor{vyutpattiRule}%',
      innerTabular,
      '}}}%',
      '}',
      '\\end{center}',
    ].join('\n');

  if (combineSpread) {
    // Authentic woodblock folio spread: Left Half (b, L_n..L_1) || Banxin (版心) || Right Half (a, R_n..R_1)
    const leftVisual = [...leftCols].reverse();
    const rightVisual = [...rightCols].reverse();
    const colSpec = [
      leftVisual.map(() => 'c').join('|'),
      'c',
      rightVisual.map(() => 'c').join('|'),
    ].join('||');
    const headerCells = [
      ...leftVisual.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`),
      `{\\scriptsize\\color{vyutpattiRule}版心}`,
      ...rightVisual.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`),
    ];
    const bodyCells = [
      ...leftVisual.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText)),
      renderWoodblockBanxinCell(runningTitle, folioLabel),
      ...rightVisual.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText)),
    ];
    const tab = [
      `\\begin{tabular}{${colSpec}}`,
      `${headerCells.join(' & ')} \\\\`,
      '\\hline',
      `  ${bodyCells.join(' &\n  ')} \\\\`,
      '\\end{tabular}%',
    ].join('\n');
    return wrapDoubleBorder(tab, `Woodblock Folio ${folioLabel} Full Spread (Left b || Banxin || Right a)`);
  }

  const parts: string[] = [];
  const renderHalf = (
    cols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
    halfTitle: string,
  ) => {
    if (cols.length === 0) return;
    const visual = [...cols].reverse();
    const colSpec = visual.map(() => 'c').join('|');
    const headerCells = visual.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`);
    const bodyCells = visual.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText));
    const tab = [
      `\\begin{tabular}{${colSpec}}`,
      `${headerCells.join(' & ')} \\\\`,
      '\\hline',
      `  ${bodyCells.join(' &\n  ')} \\\\`,
      '\\end{tabular}%',
    ].join('\n');
    if (halfTitle) parts.push(`\\subsection*{${formatMultiscriptTex(halfTitle)}}`);
    parts.push(wrapDoubleBorder(tab, `Woodblock Folio ${folioLabel} ${halfTitle}`));
  };

  if (hasBoth) {
    renderHalf(rightCols, '右半葉（a面）');
    renderHalf(leftCols, '左半葉（b面）');
  } else {
    renderHalf([...rightCols, ...leftCols], '');
  }
  return parts.join('\n\n');
}

function renderHorizontalColumnsTex(
  cols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  sectionLabel: string,
  includeSubText: boolean,
): string {
  if (cols.length === 0) return '';
  const rows = cols.map((c, idx) => {
    const lbl = escapeTexPlain(c.label || String(idx + 1));
    const main = formatMultiscriptTex((c.text || '').trim());
    const sub =
      includeSubText && c.subText && c.subText.trim()
        ? `\\newline{\\small\\color{vyutpattiMuted}（${formatMultiscriptTex(c.subText.trim())}）}`
        : '';
    return `  {\\ttfamily\\small\\color{vyutpattiMuted} ${lbl}} & ${main}${sub} \\\\`;
  });
  return [
    sectionLabel ? `% ${sectionLabel} (horizontal critical transcription)` : '% Horizontal critical transcription',
    '\\begin{longtable}{@{}r p{0.84\\textwidth}@{}}',
    '\\toprule',
    '{\\small\\bfseries 列號} & {\\small\\bfseries 錄文} \\\\',
    '\\midrule',
    '\\endhead',
    ...rows,
    '\\bottomrule',
    '\\end{longtable}',
  ].join('\n');
}

/**
 * Grouping-aware tokenizer for Leipzig gloss lines (`\gla`, `\glb`, `\glc`, `\gld`).
 * Supports BOTH LaTeX `{...}` and Obsidian ling-gloss `[...]` grouped multi-word tokens.
 */
function splitGlossTokens(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let braceDepth = 0;
  let bracketDepth = 0;
  for (const ch of raw.trim()) {
    if (ch === '{') {
      braceDepth += 1;
      current += ch;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      current += ch;
    } else if (ch === '[') {
      bracketDepth += 1;
      current += ch;
    } else if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
    } else if (/\s/.test(ch) && braceDepth === 0 && bracketDepth === 0) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function escapePlainWithLeipzigSmallCaps(text: string): string {
  // Format standard uppercase Leipzig gloss tags (e.g., GEN, PL, AUX, PFV, 1SG, 3PL) as \textsc{...}
  // while preserving mixed-case words, CJK, and parenthetical notes like Caṇḍī(tsam-ti).
  let out = '';
  let i = 0;
  let parenDepth = 0;
  const tagRe = /^([123])(SG|PL|DU)(?=$|[-=.:;\/])|^([A-Z]{2,6})(?=$|[-=.:;\/])/;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '(' || ch === '（') {
      parenDepth += 1;
      out += TEX_SPECIALS[ch] ?? ch;
      i += 1;
      continue;
    }
    if (ch === ')' || ch === '）') {
      parenDepth = Math.max(0, parenDepth - 1);
      out += TEX_SPECIALS[ch] ?? ch;
      i += 1;
      continue;
    }
    const prev = i > 0 ? text[i - 1] : '';
    const atBoundary = i === 0 || /[-=.:;\/\s]/.test(prev);
    if (parenDepth === 0 && atBoundary) {
      const m = text.slice(i).match(tagRe);
      if (m) {
        if (m[1] && m[2]) {
          out += `${m[1]}\\textsc{${m[2].toLowerCase()}}`;
          i += m[0].length;
          continue;
        }
        if (m[3]) {
          out += `\\textsc{${m[3].toLowerCase()}}`;
          i += m[0].length;
          continue;
        }
      }
    }
    out += TEX_SPECIALS[ch] ?? ch;
    i += 1;
  }
  return out;
}

function formatMultiscriptTexWithSmallCaps(text: string): string {
  if (!text) return '';
  type ScriptMode = 'plain' | 'tangut' | 'tibetan';
  let out = '';
  let buf = '';
  let mode: ScriptMode = 'plain';
  const flush = () => {
    if (!buf) return;
    if (mode === 'tangut') {
      out += `{\\tangutfont ${buf}}`;
    } else if (mode === 'tibetan') {
      out += `{\\tibetanfont ${buf}}`;
    } else {
      out += escapePlainWithLeipzigSmallCaps(buf);
    }
    buf = '';
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    const nextMode: ScriptMode = isTangutCp(cp) ? 'tangut' : isTibetanCp(cp) ? 'tibetan' : 'plain';
    if (buf && nextMode !== mode) flush();
    mode = nextMode;
    buf += ch;
  }
  flush();
  return out;
}

function formatGlossTokenTex(tok: string, isLeipzigGlossTier = false, isFirstToken = false): string {
  const trimmed = tok.trim();
  const isBraceGrouped = trimmed.startsWith('{') && trimmed.endsWith('}') && trimmed.length >= 2;
  // Obsidian ling-gloss wraps tokens in [...] to group words; unwrap to LaTeX {...} so ExPex never treats [...] as [key=val] options.
  const isBracketGrouped =
    !isBraceGrouped && trimmed.startsWith('[') && trimmed.endsWith(']') && trimmed.length >= 2;
  const inner = isBraceGrouped || isBracketGrouped ? trimmed.slice(1, -1) : trimmed;
  const formatted = isLeipzigGlossTier
    ? formatMultiscriptTexWithSmallCaps(inner)
    : formatMultiscriptTex(inner);
  const needsBraces =
    isBraceGrouped ||
    isBracketGrouped ||
    /\s/.test(inner) ||
    (isFirstToken && formatted.startsWith('['));
  if (needsBraces) {
    return `{${formatted}}`;
  }
  return formatted;
}

function convertGlossMarkdownToLatex(
  glossMarkdown: string,
  glossPkg: 'expex' | 'gb4e',
  opts?: { showExampleHeader?: boolean; fallbackLabel?: string },
): {
  tex: string;
  count: number;
} {
  const showHeader = opts?.showExampleHeader !== false;
  const blocks: string[] = [];
  const fenceRe = /```gloss\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(glossMarkdown || '')) !== null) {
    const rawLines = m[1].split('\n').map((l) => l.trim()).filter(Boolean);
    const tiers: Array<{ tag: string; tokens: string[] }> = [];
    let numLabel = '';
    let exText = '';
    let ft = '';
    for (const ln of rawLines) {
      const mNum = ln.match(/^\\num(?:\s+(.*))?$/);
      if (mNum) {
        numLabel = (mNum[1] || '').trim();
        continue;
      }
      const mEx = ln.match(/^\\ex(?:\s+(.*))?$/);
      if (mEx) {
        exText = (mEx[1] || '').trim();
        continue;
      }
      const mFt = ln.match(/^\\(?:ft|glft)\s+(.*)$/);
      if (mFt) {
        ft = mFt[1].trim().replace(/\s*\/\/\s*$/, '');
        continue;
      }
      const mTier = ln.match(/^\\(gla|glb|glc|gld)\s+(.*)$/);
      if (mTier) {
        const cleaned = mTier[2].trim().replace(/\s*\/\/\s*$/, '');
        const toks = splitGlossTokens(cleaned);
        if (toks.length > 0) tiers.push({ tag: mTier[1], tokens: toks });
      }
    }
    if (tiers.length === 0) continue;

    // Identify which tier carries Leipzig morpheme glosses (typically \glc, or the last tier when >=3 tiers)
    const fmtTiers = tiers.map((tier, idx) => {
      const isGlossTier = tier.tag === 'glc' || (tiers.length >= 3 && idx === tiers.length - 1);
      return tier.tokens.map((tok, tokIdx) => formatGlossTokenTex(tok, isGlossTier, tokIdx === 0));
    });

    const effectiveNum = numLabel || opts?.fallbackLabel || '';
    const headerParts: string[] = [];
    if (effectiveNum) {
      headerParts.push(`{\\small\\ttfamily\\color{vyutpattiMuted} ${formatMultiscriptTex(effectiveNum)}}`);
    }
    if (exText) {
      headerParts.push(formatMultiscriptTex(exText));
    }
    const headerTex = showHeader && headerParts.length > 0 ? headerParts.join('\\quad ') : '';
    const safeFtTex = ft ? formatMultiscriptTex(ft).replace(/^\[/, '{[}') : '';

    if (glossPkg === 'gb4e') {
      const lines = ['\\begin{exe}'];
      if (effectiveNum && !showHeader) lines.push(`% ${effectiveNum}`);
      if (fmtTiers.length === 1) {
        lines.push(`\\ex ${headerTex ? `${headerTex}\\\\` : ''}${fmtTiers[0].join(' ')}`);
      } else if (fmtTiers.length === 2) {
        lines.push(headerTex ? `\\ex ${headerTex}` : '\\ex');
        lines.push(`\\gll ${fmtTiers[0].join(' ')} \\\\`);
        lines.push(`     ${fmtTiers[1].join(' ')} \\\\`);
      } else {
        // gb4e supports up to 3 aligned tiers (\glll). If 4+ tiers exist, keep Tangut (0), phonology (1), and gloss (last).
        const tier3 = fmtTiers[fmtTiers.length - 1];
        lines.push(headerTex ? `\\ex ${headerTex}` : '\\ex');
        lines.push(`\\glll ${fmtTiers[0].join(' ')} \\\\`);
        lines.push(`      ${fmtTiers[1].join(' ')} \\\\`);
        lines.push(`      ${tier3.join(' ')} \\\\`);
      }
      if (safeFtTex) lines.push(`\\glt \`${safeFtTex}'`);
      lines.push('\\end{exe}');
      blocks.push(lines.join('\n'));
    } else {
      const lines = ['\\ex'];
      if (effectiveNum && !showHeader) lines.push(`% ${effectiveNum}`);
      lines.push('\\begingl');
      if (headerTex) {
        lines.push(`\\glpreamble ${headerTex.replace(/^\[/, '{[}')} //`);
      }
      fmtTiers.forEach((row, idx) => {
        const cmd = idx === 0 ? '\\gla' : idx === 1 ? '\\glb' : '\\glc';
        lines.push(`${cmd} ${row.join(' ')} //`);
      });
      if (safeFtTex) lines.push(`\\glft ${safeFtTex} //`);
      lines.push('\\endgl', '\\xe');
      blocks.push(lines.join('\n'));
    }
  }
  return { tex: blocks.join('\n\n'), count: blocks.length };
}

export interface ManuscriptTexExportOptions {
  book: AncientBookEdition;
  scope: 'folio' | 'book';
  folioNumber?: number;
  halfFilter?: 'both' | 'right' | 'left';
  includeGlosses?: boolean;
  includeSubText?: boolean;
  showExampleHeader?: boolean;
  pageBreakPerFolio?: boolean;
  standalone?: boolean;
  layoutStyle?: ManuscriptTexLayoutStyle;
  borderTheme?: ManuscriptTexBorderTheme;
  fontPreset?: ManuscriptTexFontPreset;
  glossEntries?: Array<{ key: string; glossMarkdown: string; location?: string }>;
  glossPkg?: 'expex' | 'gb4e';
  tangutFont?: string;
  cjkFont?: string;
  mainFont?: string;
}

export interface ManuscriptTexExportStats {
  folioCount: number;
  columnCount: number;
  tangutChars: number;
  glossCount: number;
  lineCount: number;
  byteLength: number;
}

export function computeTexStats(tex: string, folioCount: number, columnCount: number, glossCount: number): ManuscriptTexExportStats {
  let tangutChars = 0;
  for (const ch of tex) {
    const cp = ch.codePointAt(0) || 0;
    if (isTangutCp(cp)) tangutChars += 1;
  }
  return {
    folioCount,
    columnCount,
    tangutChars,
    glossCount,
    lineCount: tex ? tex.split('\n').length : 0,
    byteLength: Buffer.byteLength(tex, 'utf-8'),
  };
}

export function buildManuscriptCollationTexWithMeta(opts: ManuscriptTexExportOptions): {
  tex: string;
  stats: ManuscriptTexExportStats;
} {
  const glossPkg: 'expex' | 'gb4e' = opts.glossPkg === 'gb4e' ? 'gb4e' : 'expex';
  const layoutStyle: ManuscriptTexLayoutStyle =
    opts.layoutStyle === 'table' || opts.layoutStyle === 'horizontal' || opts.layoutStyle === 'leipzig'
      ? opts.layoutStyle
      : 'woodblock';
  const borderTheme: ManuscriptTexBorderTheme =
    opts.borderTheme === 'red' || opts.borderTheme === 'bamboo' ? opts.borderTheme : 'black';
  const includeSubText = opts.includeSubText !== false;
  const showExampleHeader = opts.showExampleHeader !== false;
  const pageBreakPerFolio =
    typeof opts.pageBreakPerFolio === 'boolean' ? opts.pageBreakPerFolio : layoutStyle !== 'leipzig';
  const effectiveIncludeGlosses = layoutStyle === 'leipzig' ? true : Boolean(opts.includeGlosses);
  const standalone = opts.standalone !== false;
  const fonts = resolveFontPreset(opts.fontPreset || 'auto', {
    mainFont: opts.mainFont,
    cjkFont: opts.cjkFont,
    tangutFont: opts.tangutFont,
  });

  const entryMap = new Map<string, { glossMarkdown: string; location?: string }>();
  for (const e of opts.glossEntries || []) {
    if (e && e.key) entryMap.set(e.key, e);
  }

  const folios =
    opts.scope === 'folio' && typeof opts.folioNumber === 'number'
      ? opts.book.folios.filter((f) => f.folioNumber === opts.folioNumber)
      : opts.book.folios;
  const targetFolios = folios.length > 0 ? folios : opts.book.folios.slice(0, 1);

  const runningTitle = opts.book.runningTitle || opts.book.title;
  const folioSections: string[] = [];
  const emittedGlobalKeys = new Set<string>();
  let totalColumns = 0;
  let totalGlossBlocks = 0;

  for (const folio of targetFolios) {
    const parts: string[] = [];
    const heading = `第 ${folio.folioLabel} 葉${folio.section ? ` · ${folio.section}` : ''}`;
    parts.push(`\\section*{${formatMultiscriptTex(heading)}}`);

    const rightCols = opts.halfFilter === 'left' ? [] : folio.rightHalf || [];
    const leftCols = opts.halfFilter === 'right' ? [] : folio.leftHalf || [];
    totalColumns += rightCols.length + leftCols.length;

    if (layoutStyle === 'horizontal') {
      if (rightCols.length > 0 && leftCols.length > 0) {
        parts.push('\\subsection*{右半葉（a面）}');
        parts.push(renderHorizontalColumnsTex(rightCols, `Folio ${folio.folioLabel} Right Half (a)`, includeSubText));
        parts.push('\\subsection*{左半葉（b面）}');
        parts.push(renderHorizontalColumnsTex(leftCols, `Folio ${folio.folioLabel} Left Half (b)`, includeSubText));
      } else {
        const allCols = [...rightCols, ...leftCols];
        if (allCols.length > 0) {
          parts.push(renderHorizontalColumnsTex(allCols, `Folio ${folio.folioLabel}`, includeSubText));
        }
      }
    } else if (layoutStyle === 'table') {
      if (rightCols.length > 0 && leftCols.length > 0) {
        parts.push('\\subsection*{右半葉（a面）}');
        parts.push(renderVerticalColumnsTableTex(rightCols, `Folio ${folio.folioLabel} Right Half (a)`, includeSubText));
        parts.push('\\subsection*{左半葉（b面）}');
        parts.push(renderVerticalColumnsTableTex(leftCols, `Folio ${folio.folioLabel} Left Half (b)`, includeSubText));
      } else {
        const allCols = [...rightCols, ...leftCols];
        if (allCols.length > 0) {
          parts.push(renderVerticalColumnsTableTex(allCols, `Folio ${folio.folioLabel}`, includeSubText));
        }
      }
    } else if (layoutStyle === 'woodblock') {
      // Woodblock spread (四周雙邊 + 版心魚尾)
      const spreadTex = renderWoodblockSpreadTex(rightCols, leftCols, runningTitle, folio.folioLabel, includeSubText);
      if (spreadTex) parts.push(spreadTex);
    }

    if (effectiveIncludeGlosses && entryMap.size > 0) {
      const seenKeys = new Set<string>();
      const glossBlocks: string[] = [];
      for (const col of [...rightCols, ...leftCols]) {
        for (const k of col.entryKeys || []) {
          if (!k || seenKeys.has(k)) continue;
          seenKeys.add(k);
          emittedGlobalKeys.add(k);
          const hit = entryMap.get(k);
          if (hit?.glossMarkdown) {
            const converted = convertGlossMarkdownToLatex(hit.glossMarkdown, glossPkg, {
              showExampleHeader,
              fallbackLabel: col.label || `葉${folio.folioLabel}`,
            });
            if (converted.tex) {
              glossBlocks.push(converted.tex);
              totalGlossBlocks += converted.count;
            }
          }
        }
      }
      if (glossBlocks.length > 0) {
        if (layoutStyle !== 'leipzig') {
          parts.push('\\subsection*{萊比錫逐詞標註}');
        }
        parts.push(glossBlocks.join('\n\n'));
      } else if (layoutStyle === 'leipzig') {
        parts.push('{\\small\\color{vyutpattiMuted}（本葉尚未連結萊比錫標註條目）}');
      }
    }

    folioSections.push(parts.join('\n\n'));
  }

  // In full-book Leipzig mode, append any unattached corpus entries for this sourceDoc so zero lines are dropped
  if (layoutStyle === 'leipzig' && opts.scope === 'book' && (opts.glossEntries?.length || 0) > 0) {
    const extraBlocks: string[] = [];
    for (const e of opts.glossEntries || []) {
      if (!e?.key || emittedGlobalKeys.has(e.key)) continue;
      emittedGlobalKeys.add(e.key);
      if (e.glossMarkdown) {
        const converted = convertGlossMarkdownToLatex(e.glossMarkdown, glossPkg, {
          showExampleHeader,
          fallbackLabel: e.location || e.key,
        });
        if (converted.tex) {
          extraBlocks.push(converted.tex);
          totalGlossBlocks += converted.count;
        }
      }
    }
    if (extraBlocks.length > 0) {
      folioSections.push(['\\section*{其餘語料條目}', extraBlocks.join('\n\n')].join('\n\n'));
    }
  }

  const bodyContent = folioSections.join(pageBreakPerFolio ? '\n\n\\newpage\n\n' : '\n\n\\medskip\n\n');
  const needsTibetan = [...bodyContent, opts.book.title, opts.book.subtitle || ''].some((ch) =>
    isTibetanCp(ch.codePointAt(0) || 0),
  );

  const ruleColorHex =
    borderTheme === 'red' ? 'A83227' : borderTheme === 'bamboo' ? '3B5B46' : '242424';

  const titleParts = [formatMultiscriptTex(opts.book.title)];
  if (opts.book.tangutTitle) {
    titleParts.push(`\\\\[0.35em]{\\large ${formatMultiscriptTex(opts.book.tangutTitle)}}`);
  }
  const subtitleBits = [opts.book.subtitle, opts.book.citation].filter(Boolean) as string[];
  const authorLine = subtitleBits.length > 0 ? formatMultiscriptTex(subtitleBits.join(' · ')) : '';

  if (!standalone) {
    const fragment = [
      `% Vyutpatti XeLaTeX Fragment (${layoutStyle}, ${glossPkg})`,
      '% Required packages in your host document: fontspec, xeCJK, graphicx, array, booktabs, longtable, amssymb, [table]xcolor, ' +
        (glossPkg === 'gb4e' ? 'gb4e (with \\noautomath)' : 'expex'),
      `% Color definitions: \\definecolor{vyutpattiRule}{HTML}{${ruleColorHex}} \\definecolor{vyutpattiMuted}{HTML}{595E66}`,
      '',
      bodyContent,
      '',
    ].join('\n');
    return {
      tex: fragment,
      stats: computeTexStats(fragment, targetFolios.length, totalColumns, totalGlossBlocks),
    };
  }

  // Note: gb4e modifies _ and ^ catcodes, so it MUST be loaded last in the preamble (followed immediately by \noautomath).
  const preambleLines = [
    '% !TEX program = xelatex',
    '% Generated by Vyutpatti Plate Collation Workbench (Publication-Grade XeLaTeX)',
    `% Style: ${layoutStyle} | Gloss Package: ${glossPkg} | Font Preset: ${opts.fontPreset || 'auto'}`,
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage[margin=1.8cm]{geometry}',
    '\\usepackage{fontspec}',
    '\\usepackage{xeCJK}',
    '\\usepackage{graphicx}',
    '\\usepackage{array}',
    '\\usepackage{booktabs}',
    '\\usepackage{longtable}',
    '\\usepackage{amssymb}',
    '\\usepackage[table]{xcolor}',
    '',
    `\\definecolor{vyutpattiRule}{HTML}{${ruleColorHex}}`,
    '\\definecolor{vyutpattiMuted}{HTML}{595E66}',
    '',
    buildFontFallbackChain(fonts.mainPrimary, fonts.mainFallbacks, (f) => `\\setmainfont{${f}}`),
    buildFontFallbackChain(fonts.cjkPrimary, fonts.cjkFallbacks, (f) => `\\setCJKmainfont{${f}}`),
    buildFontFallbackChain(
      fonts.tangutPrimary,
      fonts.tangutFallbacks,
      (f) => `\\newfontfamily\\tangutfont{${f}}`,
      '\\newcommand{\\tangutfont}{}',
    ),
  ];

  if (needsTibetan) {
    preambleLines.push(
      buildFontFallbackChain(
        'Qomolangma-Betsu',
        ['Qomolangma-Uchen Sarchen', 'Noto Serif Tibetan', 'Kailasa', 'BabelStone Tibetan'],
        (f) => `\\newfontfamily\\tibetanfont[Script=Tibetan]{${f}}`,
        '\\newcommand{\\tibetanfont}{}',
      ),
    );
  }

  preambleLines.push(
    '',
    glossPkg === 'expex'
      ? '\\usepackage{expex}\n\\lingset{everygla=\\normalsize, everyglb=\\small\\itshape, everyglc=\\small, glhangstyle=normal}'
      : '\\usepackage{gb4e}\n\\noautomath',
    '',
    '\\setlength{\\parskip}{0.45em}',
    '\\setlength{\\parindent}{0pt}',
    '\\renewcommand{\\arraystretch}{1.12}',
    `\\title{${titleParts.join('')}}`,
    `\\author{${authorLine}}`,
    '\\date{}',
  );

  const tex = [
    preambleLines.join('\n'),
    '',
    '\\begin{document}',
    '\\maketitle',
    bodyContent,
    '\\end{document}',
    '',
  ].join('\n');

  return {
    tex,
    stats: computeTexStats(tex, targetFolios.length, totalColumns, totalGlossBlocks),
  };
}

export function buildManuscriptCollationTex(opts: ManuscriptTexExportOptions): string {
  return buildManuscriptCollationTexWithMeta(opts).tex;
}

// ---------------------------------------------------------------------------
// Space-Aligned Monospace Plain-Text (.txt) Leipzig Gloss Exporter
// ---------------------------------------------------------------------------
const ZERO_WIDTH_CHAR_RE = /^[\p{Mn}\p{Me}\p{Cf}]$/u;

function isEastAsianWideCp(cp: number): boolean {
  return (
    isTangutCp(cp) ||
    cp === 0x16fe0 ||
    (cp >= 0x1100 && cp <= 0x115f) ||
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3040 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff01 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

/**
 * Computes terminal / monospace display width (East Asian Wide + Tangut = 2,
 * combining diacritics such as U+0331 in GX2024.11 IPA = 0, Latin/IPA/ASCII = 1).
 */
export function visualDisplayWidth(text: string): number {
  let width = 0;
  for (const ch of text || '') {
    if (ZERO_WIDTH_CHAR_RE.test(ch)) continue;
    const cp = ch.codePointAt(0) || 0;
    if (cp === 0x0f71 || (cp >= 0x0f72 && cp <= 0x0f84) || cp === 0x0f86 || cp === 0x0f87 || (cp >= 0x0f90 && cp <= 0x0fbc)) {
      continue;
    }
    width += isEastAsianWideCp(cp) ? 2 : 1;
  }
  return width;
}

function padVisualRight(text: string, targetWidth: number): string {
  const w = visualDisplayWidth(text);
  return w >= targetWidth ? text : text + ' '.repeat(targetWidth - w);
}

function unwrapPlainGlossToken(tok: string): string {
  const trimmed = (tok || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']')))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export interface AlignedTxtFormatOptions {
  showExampleHeader?: boolean;
  includeTranslation?: boolean;
  columnGap?: number;
  fallbackLabel?: string;
}

export function formatAlignedGlossMarkdownToTxt(
  glossMarkdown: string,
  opts?: AlignedTxtFormatOptions,
): { txt: string; count: number } {
  const showHeader = opts?.showExampleHeader !== false;
  const includeTranslation = opts?.includeTranslation !== false;
  const gapSpaces = ' '.repeat(Math.max(1, Math.min(8, Math.round(opts?.columnGap ?? 2))));

  const blocks: string[] = [];
  const fenceRe = /```gloss\s*\n([\s\S]*?)```/gi;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(glossMarkdown || '')) !== null) {
    const rawLines = m[1].split('\n').map((l) => l.trim()).filter(Boolean);
    const tiers: Array<{ tag: string; tokens: string[] }> = [];
    let numLabel = '';
    let exText = '';
    let ft = '';

    for (const ln of rawLines) {
      const mNum = ln.match(/^\\num(?:\s+(.*))?$/);
      if (mNum) {
        numLabel = (mNum[1] || '').trim();
        continue;
      }
      const mEx = ln.match(/^\\ex(?:\s+(.*))?$/);
      if (mEx) {
        exText = (mEx[1] || '').trim();
        continue;
      }
      const mFt = ln.match(/^\\(?:ft|glft)\s+(.*)$/);
      if (mFt) {
        ft = mFt[1].trim().replace(/\s*\/\/\s*$/, '');
        continue;
      }
      const mTier = ln.match(/^\\(gla|glb|glc|gld)\s+(.*)$/);
      if (mTier) {
        const cleaned = mTier[2].trim().replace(/\s*\/\/\s*$/, '');
        const toks = splitGlossTokens(cleaned).map(unwrapPlainGlossToken);
        if (toks.length > 0) tiers.push({ tag: mTier[1], tokens: toks });
      }
    }

    if (tiers.length === 0 && !exText) continue;

    const colCount = tiers.reduce((acc, t) => Math.max(acc, t.tokens.length), 0);
    const colWidths: number[] = Array.from({ length: colCount }, (_, idx) => {
      let maxW = 0;
      for (const tier of tiers) {
        const tok = tier.tokens[idx] ?? '';
        const w = visualDisplayWidth(tok);
        if (w > maxW) maxW = w;
      }
      return maxW;
    });

    const outLines: string[] = [];
    const effectiveNum = numLabel || opts?.fallbackLabel || '';
    if (showHeader && effectiveNum) {
      outLines.push(`[${effectiveNum}]`);
    }

    const rawOriginal = exText || (tiers[0] ? tiers[0].tokens.join('') : '');
    if (rawOriginal) {
      outLines.push(rawOriginal);
    }

    for (const tier of tiers) {
      const row = colWidths
        .map((w, idx) => padVisualRight(tier.tokens[idx] ?? '', w))
        .join(gapSpaces)
        .trimEnd();
      outLines.push(row);
    }

    if (includeTranslation && ft) {
      outLines.push(`譯文：${ft}`);
    }

    blocks.push(outLines.join('\n'));
  }

  return { txt: blocks.join('\n\n'), count: blocks.length };
}

export interface ManuscriptTxtExportOptions {
  book: AncientBookEdition;
  scope: 'folio' | 'book';
  folioNumber?: number;
  halfFilter?: 'both' | 'right' | 'left';
  showExampleHeader?: boolean;
  includeTranslation?: boolean;
  includeFolioHeaders?: boolean;
  columnGap?: number;
  glossEntries?: Array<{ key: string; glossMarkdown: string; location?: string }>;
}

export function buildManuscriptCollationTxtWithMeta(opts: ManuscriptTxtExportOptions): {
  txt: string;
  stats: ManuscriptTexExportStats;
} {
  const showExampleHeader = opts.showExampleHeader !== false;
  const includeTranslation = opts.includeTranslation !== false;
  const includeFolioHeaders = opts.includeFolioHeaders !== false;
  const columnGap = Math.max(1, Math.min(8, Math.round(opts.columnGap ?? 2)));

  const entryMap = new Map<string, { glossMarkdown: string; location?: string }>();
  for (const e of opts.glossEntries || []) {
    if (e && e.key) entryMap.set(e.key, e);
  }

  const folios =
    opts.scope === 'folio' && typeof opts.folioNumber === 'number'
      ? opts.book.folios.filter((f) => f.folioNumber === opts.folioNumber)
      : opts.book.folios;
  const targetFolios = folios.length > 0 ? folios : opts.book.folios.slice(0, 1);

  const sections: string[] = [];
  if (includeFolioHeaders) {
    const titleLines = [opts.book.title];
    if (opts.book.tangutTitle) titleLines.push(opts.book.tangutTitle);
    if (opts.book.subtitle) titleLines.push(opts.book.subtitle);
    sections.push(titleLines.join('\n'));
  }

  const emittedGlobalKeys = new Set<string>();
  let totalColumns = 0;
  let totalGlossBlocks = 0;

  for (const folio of targetFolios) {
    const parts: string[] = [];
    if (includeFolioHeaders) {
      const heading = `=== 第 ${folio.folioLabel} 葉${folio.section ? ` · ${folio.section}` : ''} ===`;
      parts.push(heading);
    }

    const rightCols = opts.halfFilter === 'left' ? [] : folio.rightHalf || [];
    const leftCols = opts.halfFilter === 'right' ? [] : folio.leftHalf || [];
    totalColumns += rightCols.length + leftCols.length;

    const seenKeys = new Set<string>();
    const colBlocks: string[] = [];
    for (const col of [...rightCols, ...leftCols]) {
      let emittedForCol = false;
      for (const k of col.entryKeys || []) {
        if (!k || seenKeys.has(k)) continue;
        seenKeys.add(k);
        emittedGlobalKeys.add(k);
        const hit = entryMap.get(k);
        if (hit?.glossMarkdown) {
          const converted = formatAlignedGlossMarkdownToTxt(hit.glossMarkdown, {
            showExampleHeader,
            includeTranslation,
            columnGap,
            fallbackLabel: col.label || `葉${folio.folioLabel}`,
          });
          if (converted.txt) {
            colBlocks.push(converted.txt);
            totalGlossBlocks += converted.count;
            emittedForCol = true;
          }
        }
      }
      if (!emittedForCol && col.text?.trim()) {
        const fallbackLines: string[] = [];
        if (showExampleHeader && col.label) fallbackLines.push(`[${col.label}]`);
        fallbackLines.push(col.text.trim());
        colBlocks.push(fallbackLines.join('\n'));
      }
    }

    if (colBlocks.length > 0) {
      parts.push(colBlocks.join('\n\n'));
    }
    if (parts.length > 0) {
      sections.push(parts.join('\n\n'));
    }
  }

  if (opts.scope === 'book' && (opts.glossEntries?.length || 0) > 0) {
    const extraBlocks: string[] = [];
    for (const e of opts.glossEntries || []) {
      if (!e?.key || emittedGlobalKeys.has(e.key)) continue;
      emittedGlobalKeys.add(e.key);
      if (e.glossMarkdown) {
        const converted = formatAlignedGlossMarkdownToTxt(e.glossMarkdown, {
          showExampleHeader,
          includeTranslation,
          columnGap,
          fallbackLabel: e.location || e.key,
        });
        if (converted.txt) {
          extraBlocks.push(converted.txt);
          totalGlossBlocks += converted.count;
        }
      }
    }
    if (extraBlocks.length > 0) {
      const extraSection = includeFolioHeaders
        ? `=== 其餘語料條目 ===\n\n${extraBlocks.join('\n\n')}`
        : extraBlocks.join('\n\n');
      sections.push(extraSection);
    }
  }

  const txt = sections.join('\n\n') + '\n';
  return {
    txt,
    stats: computeTexStats(txt, targetFolios.length, totalColumns, totalGlossBlocks),
  };
}

// ---------------------------------------------------------------------------
// Local XeLaTeX PDF Compiler (Safe -no-shell-escape Sandbox)
// ---------------------------------------------------------------------------
let cachedXelatexBin: string | null | undefined;

export function findXelatexBinary(): string | null {
  if (cachedXelatexBin !== undefined) return cachedXelatexBin;
  const candidates = [
    process.env.XELATEX_BIN,
    '/Library/TeX/texbin/xelatex',
    '/usr/local/bin/xelatex',
    '/opt/homebrew/bin/xelatex',
    '/usr/bin/xelatex',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      cachedXelatexBin = c;
      return c;
    }
  }
  // Check PATH via standard env split
  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, process.platform === 'win32' ? 'xelatex.exe' : 'xelatex');
    if (fs.existsSync(candidate)) {
      cachedXelatexBin = candidate;
      return candidate;
    }
  }
  cachedXelatexBin = null;
  return null;
}

export async function compileTexSourceToPdf(texSource: string, baseName = 'manuscript'): Promise<{
  pdfBuffer: Buffer;
  pdfFilename: string;
  compileMs: number;
}> {
  const xelatexBin = findXelatexBinary();
  if (!xelatexBin) {
    const err = new Error('本機未偵測到 XeLaTeX（TeX Live / MacTeX）。請下載 .tex 檔案後於 Overleaf 或本機 TeX 環境編譯。');
    (err as Error & { code?: string }).code = 'XELATEX_NOT_FOUND';
    throw err;
  }
  const safeBase = (baseName || 'manuscript').replace(/\.tex$/i, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'manuscript';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-xelatex-'));
  const texPath = path.join(tmpDir, `${safeBase}.tex`);
  const pdfPath = path.join(tmpDir, `${safeBase}.pdf`);
  const logPath = path.join(tmpDir, `${safeBase}.log`);
  const startedAt = Date.now();
  fs.writeFileSync(texPath, texSource, 'utf-8');

  try {
    const env = {
      ...process.env,
      PATH: `/Library/TeX/texbin:/usr/local/bin:/opt/homebrew/bin:${process.env.PATH || ''}`,
    };
    try {
      await execFileAsync(
        xelatexBin,
        ['-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error', `${safeBase}.tex`],
        {
          cwd: tmpDir,
          env,
          timeout: 60_000,
          maxBuffer: 12 * 1024 * 1024,
        },
      );
    } catch (runErr) {
      let logTail = '';
      if (fs.existsSync(logPath)) {
        const fullLog = fs.readFileSync(logPath, 'utf-8');
        const errIdx = fullLog.indexOf('\n!');
        logTail = errIdx >= 0 ? fullLog.slice(errIdx, errIdx + 1200) : fullLog.slice(-1200);
      } else if (runErr && typeof runErr === 'object' && 'stdout' in runErr) {
        logTail = String((runErr as { stdout?: string }).stdout || '').slice(-1200);
      }
      const err = new Error(`XeLaTeX 編譯失敗${logTail ? `：\n${logTail.trim()}` : '。'}`);
      (err as Error & { logTail?: string }).logTail = logTail.trim();
      throw err;
    }

    if (!fs.existsSync(pdfPath)) {
      throw new Error('XeLaTeX 未產生輸出 PDF 檔案。');
    }
    const pdfBuffer = fs.readFileSync(pdfPath);
    return {
      pdfBuffer,
      pdfFilename: `${safeBase}.pdf`,
      compileMs: Date.now() - startedAt,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}
