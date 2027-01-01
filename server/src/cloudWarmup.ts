import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { DocumentSummary } from './types.js';

export interface StorageStatsResult {
  dataDir: string;
  isDefaultLocal: boolean;
  totalBytes: number;
  pdfBytes: number;
  textAndNotesBytes: number;
  pdfCount: number;
  completedPdfCount: number;
  documentCount: number;
}

/**
 * Mirrors a read-only SQLite file from GCS FUSE (`/data`) into local container tmpfs
 * asynchronously (`fs.promises.copyFile`) so the Express HTTP event loop is never blocked.
 * Uses the exact same `<sha12>_<cacheName>` target path as `tangutCatalogService` and `tangutDictService`
 * so subsequent `safeMirrorCopyFile()` calls hit the warm tmpfs mirror immediately (0 ms).
 */
export async function mirrorSqliteToTmpAsync(
  sourcePath: string,
  cacheName: string,
): Promise<boolean> {
  try {
    const st = await fs.promises.stat(sourcePath);
    const resolvedSource = path.resolve(sourcePath);
    const dir = path.join(os.tmpdir(), 'vyutpatti-sqlite-index');
    await fs.promises.mkdir(dir, { recursive: true });
    const srcHash = createHash('sha256').update(resolvedSource).digest('hex').slice(0, 12);
    const targetPath = path.join(dir, `${srcHash}_${cacheName}`);
    try {
      const dst = await fs.promises.stat(targetPath);
      if (dst.size === st.size && Math.floor(dst.mtimeMs) === Math.floor(st.mtimeMs)) {
        return true;
      }
    } catch {
      // mirror missing — proceed to async copy
    }
    const tmpCopy = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
    await fs.promises.copyFile(resolvedSource, tmpCopy);
    try {
      await fs.promises.rename(tmpCopy, targetPath);
      await fs.promises.utimes(targetPath, st.atime, st.mtime).catch(() => undefined);
    } catch {
      await fs.promises.unlink(tmpCopy).catch(() => undefined);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Non-blocking async directory size walk used on Cloud Run (GCS FUSE) to avoid
 * freezing the Node.js event loop for 3–5 seconds during `/api/storage/info` and `/api/home/summary`.
 */
export async function computeStorageStatsAsync(
  activeDir: string,
  defaultDataDir: string,
  docsDir: string,
  docs: DocumentSummary[],
): Promise<StorageStatsResult> {
  let totalBytes = 0;
  let pdfBytes = 0;
  let pdfCount = 0;
  const pdfDocIds = new Set<string>();

  async function walk(dir: string, parentDocId?: string): Promise<void> {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const subdirs: Array<{ full: string; nextDocId?: string }> = [];
    const files: Array<{ full: string; name: string }> = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        subdirs.push({ full, nextDocId: dir === docsDir ? entry.name : parentDocId });
      } else if (entry.isFile()) {
        files.push({ full, name: entry.name });
      }
    }
    const BATCH = 16;
    for (let i = 0; i < files.length; i += BATCH) {
      await Promise.all(
        files.slice(i, i + BATCH).map(async (f) => {
          try {
            const st = await fs.promises.stat(f.full);
            totalBytes += st.size;
            if (f.name === 'source.pdf') {
              pdfBytes += st.size;
              pdfCount += 1;
              if (parentDocId) pdfDocIds.add(parentDocId);
            }
          } catch {
            // ignore transient file races
          }
        }),
      );
    }
    for (let i = 0; i < subdirs.length; i += 8) {
      await Promise.all(subdirs.slice(i, i + 8).map((s) => walk(s.full, s.nextDocId)));
    }
  }

  await walk(activeDir);

  let completedPdfCount = 0;
  for (const d of docs) {
    if (d.pdfInfo && d.pdfInfo.translatedUntilPage >= d.pdfInfo.totalPages && pdfDocIds.has(d.id)) {
      completedPdfCount += 1;
    }
  }

  return {
    dataDir: activeDir,
    isDefaultLocal: activeDir === defaultDataDir,
    totalBytes,
    pdfBytes,
    textAndNotesBytes: Math.max(0, totalBytes - pdfBytes),
    pdfCount,
    completedPdfCount,
    documentCount: docs.length,
  };
}

export function buildFastCloudStorageStats(
  activeDir: string,
  defaultDataDir: string,
  docs: DocumentSummary[],
): StorageStatsResult {
  return {
    dataDir: activeDir,
    isDefaultLocal: activeDir === defaultDataDir,
    totalBytes: 0,
    pdfBytes: 0,
    textAndNotesBytes: 0,
    pdfCount: docs.filter((d) => Boolean(d.pdfInfo)).length,
    completedPdfCount: docs.filter(
      (d) => d.pdfInfo && d.pdfInfo.translatedUntilPage >= d.pdfInfo.totalPages,
    ).length,
    documentCount: docs.length,
  };
}

/**
 * Fires non-blocking Cloud Run warmups right after Express starts listening:
 * mirrors large read-only SQLite databases from GCS FUSE (`/data`) into local container tmpfs.
 */
export function warmupCloudSqliteMirrorsAsync(dataDir: string): void {
  if (!process.env.K_SERVICE) return;
  const targets: Array<[string, string]> = [
    [path.join(dataDir, 'tangut_catalog_2024.sqlite'), 'tangut_catalog_2024.sqlite'],
    [path.join(dataDir, 'tangut_dict_text.sqlite'), 'tangut_dict_text.sqlite'],
  ];
  for (const [src, name] of targets) {
    void mirrorSqliteToTmpAsync(src, name);
  }
}
