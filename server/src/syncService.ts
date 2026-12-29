import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Response } from 'express';
import { execNeedsShell, findExecutable } from './platformUtils.js';
import { validateGcpProjectId } from './security.js';
import { getDataDir, getSettings } from './storage.js';

export type SyncChangeKind =
  | 'documents'
  | 'document'
  | 'notes'
  | 'standalone_notes'
  | 'folders'
  | 'settings'
  | 'kb'
  | 'all';

export interface SyncEventPayload {
  revision: number;
  kind: SyncChangeKind;
  docId?: string;
  timestamp: string;
}

export interface AutoSyncStatus {
  revision: number;
  connectedClients: number;
  lastLocalChangeAt: string | null;
  cloudBucketSync: {
    enabled: boolean;
    bucket: string | null;
    state: 'idle' | 'syncing' | 'ok' | 'error' | 'unavailable';
    lastSyncedAt: string | null;
    lastError: string | null;
  };
}

let revision = 1;
let lastLocalChangeAt: string | null = null;
const sseClients = new Set<Response>();

// Optional background GCS bucket sync state (only active on local Mac when gcpProjectId is set & gcloud exists)
let gcsSyncState: 'idle' | 'syncing' | 'ok' | 'error' | 'unavailable' = 'idle';
let gcsLastSyncedAt: string | null = null;
let gcsLastError: string | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pushInFlight = false;
let pushQueued = false;

const IS_CLOUD_RUN = Boolean(process.env.K_SERVICE);

function findGcloudBin(): string | null {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return (
    findExecutable(['gcloud'], [
      '/opt/homebrew/share/google-cloud-sdk/bin/gcloud',
      '/opt/homebrew/bin/gcloud',
      '/usr/local/bin/gcloud',
      path.join(localAppData, 'Google', 'Cloud SDK', 'google-cloud-sdk', 'bin', 'gcloud.cmd'),
    ]) || null
  );
}

function resolveGcsBucket(): string | null {
  if (IS_CLOUD_RUN) return null; // Cloud Run writes directly to mounted /data GCS volume!
  const settings = getSettings();
  const rawProjectId =
    process.env.GCP_PROJECT_ID?.trim() ||
    settings.gcpProjectId?.trim() ||
    '';
  if (!rawProjectId) return null;
  try {
    const projectId = validateGcpProjectId(rawProjectId);
    return projectId ? `gs://vyutpatti-library-${projectId}` : null;
  } catch {
    return null;
  }
}

export function registerSyncClient(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  sseClients.add(res);

  // Send immediate hello with current revision & status
  res.write(
    `event: status\ndata: ${JSON.stringify(getAutoSyncStatus())}\n\n`,
  );

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(res);
    }
  }, 25_000);

  res.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(res);
  });
}

function broadcastEvent(eventName: string, payload: unknown): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of Array.from(sseClients)) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}

export function getAutoSyncStatus(): AutoSyncStatus {
  const bucket = resolveGcsBucket();
  const gcloud = findGcloudBin();
  const enabled = Boolean(!IS_CLOUD_RUN && bucket && gcloud);

  return {
    revision,
    connectedClients: sseClients.size,
    lastLocalChangeAt,
    cloudBucketSync: {
      enabled,
      bucket,
      state: IS_CLOUD_RUN ? 'ok' : enabled ? gcsSyncState : 'unavailable',
      lastSyncedAt: IS_CLOUD_RUN ? lastLocalChangeAt || new Date().toISOString() : gcsLastSyncedAt,
      lastError: gcsLastError,
    },
  };
}

function runGcloud(args: string[], timeoutMs = 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const gcloud = findGcloudBin();
    if (!gcloud) {
      reject(new Error('gcloud CLI not found'));
      return;
    }
    const extraPath =
      process.platform === 'win32'
        ? ''
        : `/opt/homebrew/share/google-cloud-sdk/bin${path.delimiter}/opt/homebrew/bin${path.delimiter}/usr/local/bin${path.delimiter}`;
    execFile(
      gcloud,
      args,
      {
        shell: execNeedsShell(gcloud),
        env: {
          ...process.env,
          PATH: `${extraPath}${process.env.PATH || ''}`,
        },
        timeout: timeoutMs,
        maxBuffer: 16 * 1024 * 1024,
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
        } else {
          resolve(stdout || '');
        }
      },
    );
  });
}

function isIgnoredSyncFile(relPath: string): boolean {
  const base = path.basename(relPath);
  return (
    base === '.DS_Store' ||
    base === 'vyutpatti_server.log' ||
    base.endsWith('.tmp') ||
    base.startsWith('._')
  );
}

function collectLocalFiles(
  rootDir: string,
  currentDir = rootDir,
  acc = new Map<string, { fullPath: string; mtimeMs: number; size: number }>(),
): Map<string, { fullPath: string; mtimeMs: number; size: number }> {
  if (!fs.existsSync(currentDir)) return acc;
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const fullPath = path.join(currentDir, entry.name);
    const relPath = path.relative(rootDir, fullPath).split(path.sep).join('/');
    if (isIgnoredSyncFile(relPath)) continue;
    if (entry.isDirectory()) {
      collectLocalFiles(rootDir, fullPath, acc);
    } else if (entry.isFile()) {
      try {
        const st = fs.statSync(fullPath);
        acc.set(relPath, { fullPath, mtimeMs: st.mtimeMs, size: st.size });
      } catch {
        // ignore transient file disappearing
      }
    }
  }
  return acc;
}

async function listRemoteGcsFiles(
  bucket: string,
): Promise<Map<string, { uri: string; updatedMs: number; size: number }>> {
  const map = new Map<string, { uri: string; updatedMs: number; size: number }>();
  const prefix = bucket.endsWith('/') ? bucket : `${bucket}/`;
  let stdout: string;
  try {
    stdout = await runGcloud(['storage', 'ls', '-l', '-r', `${prefix}**`], 45_000);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Empty bucket or no objects yet
    if (/matched no objects|not found|404/i.test(msg)) return map;
    throw err;
  }
  for (const line of stdout.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d+)\s+(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\s+(gs:\/\/.+)$/);
    if (!m) continue;
    const size = Number(m[1]);
    const updatedMs = Date.parse(m[2]);
    const uri = m[3].trim();
    if (!uri.startsWith(prefix) || uri.endsWith('/')) continue;
    const relPath = uri.slice(prefix.length);
    if (!relPath || isIgnoredSyncFile(relPath)) continue;
    if (Number.isFinite(updatedMs)) {
      map.set(relPath, { uri, updatedMs, size });
    }
  }
  return map;
}

function shouldSkipDocDowngrade(localPath: string, downloadedTmpPath: string): boolean {
  if (path.basename(localPath) !== 'doc.json' || !fs.existsSync(localPath)) return false;
  try {
    const localDoc = JSON.parse(fs.readFileSync(localPath, 'utf-8')) as {
      updatedAt?: string;
      paragraphs?: Array<{ glossMarkdown?: string }>;
      pdfInfo?: { translatedUntilPage?: number };
    };
    const remoteDoc = JSON.parse(fs.readFileSync(downloadedTmpPath, 'utf-8')) as {
      updatedAt?: string;
      paragraphs?: Array<{ glossMarkdown?: string }>;
      pdfInfo?: { translatedUntilPage?: number };
    };
    const localUpdated = Date.parse(localDoc.updatedAt || '') || 0;
    const remoteUpdated = Date.parse(remoteDoc.updatedAt || '') || 0;
    // Never overwrite a doc.json whose internal updatedAt is newer
    if (localUpdated > remoteUpdated) return true;
    // Also guard against regressing translated pages or gloss count when timestamps are close
    const localPages = localDoc.pdfInfo?.translatedUntilPage ?? 0;
    const remotePages = remoteDoc.pdfInfo?.translatedUntilPage ?? 0;
    const localGlosses = (localDoc.paragraphs || []).filter((p) => Boolean(p.glossMarkdown?.trim())).length;
    const remoteGlosses = (remoteDoc.paragraphs || []).filter((p) => Boolean(p.glossMarkdown?.trim())).length;
    if (localPages > remotePages || localGlosses > remoteGlosses) {
      return true;
    }
  } catch {
    // If either file cannot be parsed, don't block
  }
  return false;
}

/**
 * Timestamp-aware bidirectional GCS sync:
 * - Newer local files (including external Antigravity zero-token edits) are PUSHED up to GCS.
 * - Strictly newer remote files (edited on another device via Cloud Run) are PULLED down safely.
 * - Never blindly clobbers newer local files or regresses translated pages / Leipzig glosses.
 */
async function syncWithGcsBidirectional(mode: 'push_prefer' | 'periodic'): Promise<boolean> {
  const bucket = resolveGcsBucket();
  const gcloud = findGcloudBin();
  if (IS_CLOUD_RUN || !bucket || !gcloud) return false;

  if (pushInFlight) {
    if (mode === 'push_prefer') pushQueued = true;
    return false;
  }
  pushInFlight = true;
  pushQueued = false;
  gcsSyncState = 'syncing';
  gcsLastError = null;
  broadcastEvent('status', getAutoSyncStatus());

  const localDir = getDataDir();
  const prefix = bucket.endsWith('/') ? bucket : `${bucket}/`;
  const CLOCK_SKEW_MS = 3_000;
  let pulledCount = 0;
  let pushedCount = 0;

  try {
    const [localFiles, remoteFiles] = await Promise.all([
      Promise.resolve(collectLocalFiles(localDir)),
      listRemoteGcsFiles(bucket),
    ]);

    const toPush: Array<{ relPath: string; localPath: string; remoteUri: string }> = [];
    const toPull: Array<{ relPath: string; localPath: string; remoteUri: string }> = [];

    for (const [relPath, loc] of localFiles.entries()) {
      const rem = remoteFiles.get(relPath);
      const remoteUri = `${prefix}${relPath}`;
      if (!rem) {
        toPush.push({ relPath, localPath: loc.fullPath, remoteUri });
      } else if (loc.mtimeMs > rem.updatedMs + CLOCK_SKEW_MS) {
        toPush.push({ relPath, localPath: loc.fullPath, remoteUri });
      } else if (rem.updatedMs > loc.mtimeMs + CLOCK_SKEW_MS && loc.size !== rem.size) {
        toPull.push({ relPath, localPath: loc.fullPath, remoteUri });
      } else if (mode === 'push_prefer' && loc.size !== rem.size && loc.mtimeMs >= rem.updatedMs - CLOCK_SKEW_MS) {
        toPush.push({ relPath, localPath: loc.fullPath, remoteUri });
      }
    }

    for (const [relPath, rem] of remoteFiles.entries()) {
      if (!localFiles.has(relPath)) {
        const localPath = path.join(localDir, ...relPath.split('/'));
        toPull.push({ relPath, localPath, remoteUri: rem.uri });
      }
    }

    // 1. Safe pull for strictly newer or missing remote files
    for (const item of toPull) {
      try {
        fs.mkdirSync(path.dirname(item.localPath), { recursive: true });
        const tmpPath = `${item.localPath}.gcs_pull.tmp`;
        await runGcloud(['storage', 'cp', item.remoteUri, tmpPath], 45_000);
        if (shouldSkipDocDowngrade(item.localPath, tmpPath)) {
          try {
            fs.unlinkSync(tmpPath);
          } catch {
            // ignore
          }
          // Local doc actually has richer/newer content: push it up instead!
          toPush.push({ relPath: item.relPath, localPath: item.localPath, remoteUri: item.remoteUri });
          continue;
        }
        fs.renameSync(tmpPath, item.localPath);
        pulledCount += 1;
      } catch {
        // continue syncing other files
      }
    }

    // 2. Push newer or local-only files up to GCS
    for (const item of toPush) {
      try {
        await runGcloud(['storage', 'cp', item.localPath, item.remoteUri], 45_000);
        pushedCount += 1;
      } catch {
        // continue syncing other files
      }
    }

    gcsSyncState = 'ok';
    gcsLastSyncedAt = new Date().toISOString();
    gcsLastError = null;

    if (pulledCount > 0) {
      revision += 1;
      broadcastEvent('sync', {
        revision,
        kind: 'all',
        timestamp: new Date().toISOString(),
      } satisfies SyncEventPayload);
    }
    return pulledCount > 0 || pushedCount > 0;
  } catch (err) {
    gcsSyncState = 'error';
    gcsLastError = err instanceof Error ? err.message.slice(0, 180) : '雲端同步失敗';
    return false;
  } finally {
    pushInFlight = false;
    broadcastEvent('status', getAutoSyncStatus());
    if (pushQueued) {
      pushQueued = false;
      void syncWithGcsBidirectional('push_prefer');
    }
  }
}

async function executeGcsPush(): Promise<void> {
  await syncWithGcsBidirectional('push_prefer');
}

export async function pullFromGcsIfConfigured(): Promise<boolean> {
  return syncWithGcsBidirectional('periodic');
}

/**
 * Call after ANY bookmark, note, document, folder, or setting mutation!
 * Immediately notifies all connected devices via SSE and schedules debounced cloud bucket sync.
 */
export function notifyDataChanged(kind: SyncChangeKind, docId?: string): void {
  revision += 1;
  const now = new Date().toISOString();
  lastLocalChangeAt = now;

  const payload: SyncEventPayload = {
    revision,
    kind,
    docId,
    timestamp: now,
  };
  broadcastEvent('sync', payload);

  // Also schedule automatic background push to Google Cloud Storage bucket if configured locally
  scheduleQuietCloudPush();
}

/**
 * Quietly schedules a debounced GCS bucket push without broadcasting an SSE reload event
 * (ideal for high-frequency reading position saves so the active reader never flickers).
 */
export function scheduleQuietCloudPush(): void {
  if (!IS_CLOUD_RUN && resolveGcsBucket() && findGcloudBin()) {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      void executeGcsPush();
    }, 3000);
  }
}

/**
 * Trigger an immediate manual sync (push + pull) on demand.
 */
export async function triggerImmediateSync(): Promise<AutoSyncStatus> {
  if (!IS_CLOUD_RUN && resolveGcsBucket() && findGcloudBin()) {
    await executeGcsPush();
  }
  revision += 1;
  broadcastEvent('sync', {
    revision,
    kind: 'all',
    timestamp: new Date().toISOString(),
  } satisfies SyncEventPayload);
  return getAutoSyncStatus();
}

let periodicSyncStartupTimer: ReturnType<typeof setTimeout> | null = null;
let periodicSyncInterval: ReturnType<typeof setInterval> | null = null;

export function startPeriodicCloudSync(): void {
  if (IS_CLOUD_RUN || periodicSyncInterval) return;
  // Pull any changes made on other devices via Cloud Run on startup & every 90s
  periodicSyncStartupTimer = setTimeout(() => {
    periodicSyncStartupTimer = null;
    void pullFromGcsIfConfigured();
  }, 6000);
  periodicSyncStartupTimer.unref();
  periodicSyncInterval = setInterval(() => {
    void pullFromGcsIfConfigured();
  }, 90_000);
  periodicSyncInterval.unref();
}

export function stopPeriodicCloudSync(): void {
  if (periodicSyncStartupTimer) {
    clearTimeout(periodicSyncStartupTimer);
    periodicSyncStartupTimer = null;
  }
  if (periodicSyncInterval) {
    clearInterval(periodicSyncInterval);
    periodicSyncInterval = null;
  }
}

// Keep unused path import cleanly utilized for future watchers
export function getSyncPointerPath(dir: string): string {
  return path.join(dir, 'folders.json');
}
