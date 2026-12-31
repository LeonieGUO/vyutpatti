import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';

export interface BootstrapSqliteStatement {
  get(...params: unknown[]): Record<string, unknown> | undefined;
}

export interface BootstrapSqliteDb {
  prepare(sql: string): BootstrapSqliteStatement;
  close(): void;
}

export type BootstrapDatabaseSyncCtor = new (
  location: string,
  options?: { readOnly?: boolean },
) => BootstrapSqliteDb;

export interface TangutDictBootstrapDeps {
  findTextDbSource: () => string | null;
  findPagesDbSource: () => string | null;
  findHanPagesDbSource: () => string | null;
  getDatabaseSyncCtor: () => BootstrapDatabaseSyncCtor | null;
  closeScanCache: (dict: 'han' | 'li') => void;
}

const DEFAULT_DICT_RELEASE_BASE =
  'https://github.com/LeonieGUO/vyutpatti/releases/download/dict-data-v1';

interface DictReleaseAssetDef {
  id: 'text_db';
  assetName: string;
  targetFile: string;
  label: string;
  gzipped: boolean;
  required: boolean;
}

const DICT_RELEASE_ASSETS: DictReleaseAssetDef[] = [
  {
    id: 'text_db',
    assetName: 'tangut_dict_text.sqlite.gz',
    targetFile: 'tangut_dict_text.sqlite',
    label: '西夏語辭書文本索引與自動預標註庫',
    gzipped: true,
    required: true,
  },
];

export interface TangutDictBootstrapStatus {
  phase: 'idle' | 'downloading' | 'ready' | 'partial' | 'error';
  textDbReady: boolean;
  liPagesReady: boolean;
  hanPagesReady: boolean;
  scanPolicy: 'user-supplied-local-only';
  currentAsset?: string;
  currentLabel?: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  completedAssets: string[];
  releaseUrl: string;
  targetDir: string;
  error?: string;
  updatedAt: string;
}

const SQLITE_HEADER_MAGIC = Buffer.from('SQLite format 3\0', 'utf8');

export function createTangutDictBootstrap(deps: TangutDictBootstrapDeps) {
  const dictBootstrapState: TangutDictBootstrapStatus = {
    phase: 'idle',
    textDbReady: false,
    liPagesReady: false,
    hanPagesReady: false,
    scanPolicy: 'user-supplied-local-only',
    downloadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    completedAssets: [],
    releaseUrl: process.env.VYUTPATTI_DICT_RELEASE_URL || DEFAULT_DICT_RELEASE_BASE,
    targetDir: path.join(os.homedir(), '.vyutpatti-dictionaries'),
    updatedAt: new Date().toISOString(),
  };

  let activeBootstrapPromise: Promise<TangutDictBootstrapStatus> | null = null;

  function refreshAssetReadiness(): void {
    dictBootstrapState.textDbReady = Boolean(deps.findTextDbSource());
    dictBootstrapState.liPagesReady = Boolean(deps.findPagesDbSource());
    dictBootstrapState.hanPagesReady = Boolean(deps.findHanPagesDbSource());
    const done: string[] = [];
    if (dictBootstrapState.textDbReady) done.push('text_db');
    if (dictBootstrapState.liPagesReady) done.push('li_pages');
    if (dictBootstrapState.hanPagesReady) done.push('han_pages');
    dictBootstrapState.completedAssets = done;
    if (dictBootstrapState.phase !== 'downloading' && dictBootstrapState.textDbReady) {
      dictBootstrapState.phase = 'ready';
      dictBootstrapState.percent = 100;
    }
    dictBootstrapState.updatedAt = new Date().toISOString();
  }

  function getTangutDictBootstrapStatus(): TangutDictBootstrapStatus {
    refreshAssetReadiness();
    return { ...dictBootstrapState };
  }

  function validateScanSqliteFile(filePath: string): { pageCount: number } {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 4096) {
      throw new Error('檔案過小或不是有效的 SQLite 資料庫。');
    }
    const fd = fs.openSync(filePath, 'r');
    try {
      const header = Buffer.alloc(16);
      fs.readSync(fd, header, 0, 16, 0);
      if (!header.equals(SQLITE_HEADER_MAGIC)) {
        throw new Error('檔案標頭不符 SQLite 3 格式（請匯入本地掃描圖庫 .sqlite 檔）。');
      }
    } finally {
      fs.closeSync(fd);
    }
    const DatabaseSyncCtor = deps.getDatabaseSyncCtor();
    if (!DatabaseSyncCtor) {
      throw new Error('Node.js 22.13+ 內建 node:sqlite 不可用，無法驗證本機 SQLite 掃描圖庫。');
    }
    const db = new DatabaseSyncCtor(filePath, { readOnly: true });
    try {
      const tbl = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pages'")
        .get();
      if (!tbl?.name) {
        throw new Error('此 SQLite 資料庫缺少 pages 掃描頁資料表，無法作為辭書掃描圖庫。');
      }
      const row = db.prepare('SELECT COUNT(*) AS cnt FROM pages').get();
      const pageCount = Number(row?.cnt || 0);
      if (pageCount <= 0) {
        throw new Error('pages 資料表為空，請確認本機掃描圖庫已正確建置。');
      }
      return { pageCount };
    } finally {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  }

  function importLocalDictionaryScanPack(params: {
    dict: 'han' | 'li';
    sourcePath?: string;
    buffer?: Buffer;
  }): {
    dict: 'han' | 'li';
    targetFile: string;
    targetPath: string;
    pageCount: number;
    sizeBytes: number;
    status: TangutDictBootstrapStatus;
  } {
    const targetFile = params.dict === 'han' ? 'han_xiaomang_pages.sqlite' : 'li_fanwen_pages.sqlite';
    const targetDir = path.join(os.homedir(), '.vyutpatti-dictionaries');
    fs.mkdirSync(targetDir, { recursive: true });
    const finalPath = path.join(targetDir, targetFile);
    const tmpPath = `${finalPath}.import.${process.pid}.${Date.now()}.tmp`;

    try {
      if (params.buffer && params.buffer.length > 0) {
        fs.writeFileSync(tmpPath, params.buffer);
      } else if (params.sourcePath) {
        const resolvedSrc = path.resolve(params.sourcePath.trim());
        if (!fs.existsSync(resolvedSrc) || !fs.statSync(resolvedSrc).isFile()) {
          throw new Error(`找不到指定路徑的本機檔案：${resolvedSrc}`);
        }
        if (resolvedSrc !== finalPath) {
          fs.copyFileSync(resolvedSrc, tmpPath);
        } else {
          const { pageCount } = validateScanSqliteFile(finalPath);
          refreshAssetReadiness();
          return {
            dict: params.dict,
            targetFile,
            targetPath: finalPath,
            pageCount,
            sizeBytes: fs.statSync(finalPath).size,
            status: getTangutDictBootstrapStatus(),
          };
        }
      } else {
        throw new Error('請提供本機 .sqlite 檔案上傳或有效路徑。');
      }

      const { pageCount } = validateScanSqliteFile(tmpPath);
      deps.closeScanCache(params.dict);

      fs.renameSync(tmpPath, finalPath);
      const sizeBytes = fs.statSync(finalPath).size;
      refreshAssetReadiness();
      return {
        dict: params.dict,
        targetFile,
        targetPath: finalPath,
        pageCount,
        sizeBytes,
        status: getTangutDictBootstrapStatus(),
      };
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
      throw err;
    }
  }

  async function downloadSingleAsset(
    baseUrl: string,
    targetDir: string,
    asset: DictReleaseAssetDef,
  ): Promise<void> {
    fs.mkdirSync(targetDir, { recursive: true });
    const finalPath = path.join(targetDir, asset.targetFile);
    const tmpPath = `${finalPath}.download.${process.pid}.tmp`;
    const url = `${baseUrl.replace(/\/+$/, '')}/${asset.assetName}`;

    dictBootstrapState.currentAsset = asset.id;
    dictBootstrapState.currentLabel = asset.label;
    dictBootstrapState.downloadedBytes = 0;
    dictBootstrapState.totalBytes = 0;
    dictBootstrapState.percent = 0;
    dictBootstrapState.updatedAt = new Date().toISOString();

    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Vyutpatti-DictBootstrap/1.46' },
    });
    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status} downloading ${asset.assetName}`);
    }
    const totalBytes = Number(res.headers.get('content-length') || 0);
    dictBootstrapState.totalBytes = totalBytes;

    let received = 0;
    const webReader = res.body.getReader();
    const nodeReadable = new Readable({
      async read() {
        try {
          const { done, value } = await webReader.read();
          if (done) {
            this.push(null);
            return;
          }
          received += value.byteLength;
          dictBootstrapState.downloadedBytes = received;
          if (totalBytes > 0) {
            dictBootstrapState.percent = Math.min(99, Math.round((received / totalBytes) * 100));
          }
          dictBootstrapState.updatedAt = new Date().toISOString();
          this.push(Buffer.from(value));
        } catch (err) {
          this.destroy(err instanceof Error ? err : new Error(String(err)));
        }
      },
    });

    try {
      const outStream = fs.createWriteStream(tmpPath);
      if (asset.gzipped) {
        await pipeline(nodeReadable, createGunzip(), outStream);
      } else {
        await pipeline(nodeReadable, outStream);
      }
      fs.renameSync(tmpPath, finalPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
      throw err;
    }
  }

  async function ensureTangutDictionariesBootstrapped(options?: {
    textOnly?: boolean;
    force?: boolean;
  }): Promise<TangutDictBootstrapStatus> {
    if (
      !options?.force &&
      (process.env.VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD === '1' ||
        process.env.NODE_ENV === 'test' ||
        Boolean(process.env.K_SERVICE))
    ) {
      return getTangutDictBootstrapStatus();
    }

    refreshAssetReadiness();
    const wanted = DICT_RELEASE_ASSETS.filter((a) => !options?.textOnly || a.required);
    const missing = wanted.filter((a) => a.id === 'text_db' && !dictBootstrapState.textDbReady);

    if (missing.length === 0) return getTangutDictBootstrapStatus();
    if (activeBootstrapPromise) return activeBootstrapPromise;

    const baseUrl = process.env.VYUTPATTI_DICT_RELEASE_URL || DEFAULT_DICT_RELEASE_BASE;
    const targetDir = path.join(os.homedir(), '.vyutpatti-dictionaries');
    dictBootstrapState.releaseUrl = baseUrl;
    dictBootstrapState.targetDir = targetDir;
    dictBootstrapState.phase = 'downloading';
    dictBootstrapState.error = undefined;

    activeBootstrapPromise = (async () => {
      try {
        for (const asset of missing) {
          console.log(`📚 [DictBootstrap] Auto-downloading ${asset.assetName} from GitHub Release…`);
          await downloadSingleAsset(baseUrl, targetDir, asset);
          refreshAssetReadiness();
          console.log(`✅ [DictBootstrap] Installed ${asset.targetFile}`);
        }
        dictBootstrapState.currentAsset = undefined;
        dictBootstrapState.currentLabel = undefined;
        dictBootstrapState.phase = dictBootstrapState.textDbReady ? 'ready' : 'error';
        dictBootstrapState.percent = 100;
        dictBootstrapState.updatedAt = new Date().toISOString();
      } catch (err) {
        dictBootstrapState.error = err instanceof Error ? err.message : String(err);
        dictBootstrapState.phase = dictBootstrapState.textDbReady ? 'partial' : 'error';
        dictBootstrapState.updatedAt = new Date().toISOString();
        console.warn(`⚠️ [DictBootstrap] Dictionary download interrupted: ${dictBootstrapState.error}`);
      } finally {
        activeBootstrapPromise = null;
      }
      return getTangutDictBootstrapStatus();
    })();

    return activeBootstrapPromise;
  }

  return {
    getTangutDictBootstrapStatus,
    importLocalDictionaryScanPack,
    ensureTangutDictionariesBootstrapped,
  };
}
