import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getDataDir } from './storage.js';
import {
  getAncientBookById,
  listAncientBooks,
  type AncientBookEdition,
} from './ancientBookService.js';
import type {
  CollationManuscriptSummary,
  ManuscriptPlateEntry,
  ManuscriptPlateManifest,
} from '../../shared/dist/contracts/syntaxAndClassicsContracts.js';

export type {
  CollationManuscriptSummary,
  ManuscriptPlateEntry,
  ManuscriptPlateManifest,
};

const execFileAsync = promisify(execFile);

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
          .toSorted(([folioA], [folioB]) => Number(folioA) - Number(folioB))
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
    .toSorted((a, b) => a.localeCompare(b, 'en', { numeric: true }));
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
    const sorted = [...files].toSorted((a, b) =>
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


export {
  computeTexStats,
  type ManuscriptTexBorderTheme,
  type ManuscriptTexExportOptions,
  type ManuscriptTexExportStats,
  type ManuscriptTexFontPreset,
  type ManuscriptTexLayoutStyle,
} from './manuscriptTexFormatters.js';
export {
  buildManuscriptCollationTex,
  buildManuscriptCollationTexWithMeta,
} from './manuscriptTexBuilder.js';
export {
  buildManuscriptCollationTxtWithMeta,
  formatAlignedGlossMarkdownToTxt,
  visualDisplayWidth,
  type AlignedTxtFormatOptions,
  type ManuscriptTxtExportOptions,
} from './manuscriptTxtExport.js';
export { compileTexSourceToPdf, findXelatexBinary } from './manuscriptPdfCompiler.js';
