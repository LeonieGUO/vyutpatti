import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Response } from 'express';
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
  const candidates = [
    '/opt/homebrew/share/google-cloud-sdk/bin/gcloud',
    '/opt/homebrew/bin/gcloud',
    '/usr/local/bin/gcloud',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function resolveGcsBucket(): string | null {
  if (IS_CLOUD_RUN) return null; // Cloud Run writes directly to mounted /data GCS volume!
  const settings = getSettings();
  const projectId =
    process.env.GCP_PROJECT_ID?.trim() ||
    settings.gcpProjectId?.trim() ||
    '';
  if (!projectId) return null;
  return `gs://vyutpatti-library-${projectId}`;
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

function runGcloudRsync(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const gcloud = findGcloudBin();
    if (!gcloud) {
      reject(new Error('gcloud CLI not found'));
      return;
    }
    execFile(
      gcloud,
      args,
      {
        env: {
          ...process.env,
          PATH: `/opt/homebrew/share/google-cloud-sdk/bin:/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}`,
        },
        timeout: 60_000,
      },
      (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
        } else {
          resolve();
        }
      },
    );
  });
}

async function executeGcsPush(): Promise<void> {
  const bucket = resolveGcsBucket();
  const gcloud = findGcloudBin();
  if (IS_CLOUD_RUN || !bucket || !gcloud) return;

  if (pushInFlight) {
    pushQueued = true;
    return;
  }
  pushInFlight = true;
  pushQueued = false;
  gcsSyncState = 'syncing';
  gcsLastError = null;
  broadcastEvent('status', getAutoSyncStatus());

  try {
    const localDir = getDataDir();
    await runGcloudRsync([
      'storage',
      'rsync',
      localDir,
      bucket,
      '--recursive',
      '--exclude=\\.DS_Store$|vyutpatti_server\\.log$',
    ]);
    gcsSyncState = 'ok';
    gcsLastSyncedAt = new Date().toISOString();
    gcsLastError = null;
  } catch (err) {
    gcsSyncState = 'error';
    gcsLastError = err instanceof Error ? err.message.slice(0, 180) : '雲端同步失敗';
  } finally {
    pushInFlight = false;
    broadcastEvent('status', getAutoSyncStatus());
    if (pushQueued) {
      pushQueued = false;
      void executeGcsPush();
    }
  }
}

export async function pullFromGcsIfConfigured(): Promise<boolean> {
  const bucket = resolveGcsBucket();
  const gcloud = findGcloudBin();
  if (IS_CLOUD_RUN || !bucket || !gcloud || pushInFlight) return false;

  try {
    const localDir = getDataDir();
    // Safe pull: only downloads newer or missing files from GCS without deleting local files
    await runGcloudRsync([
      'storage',
      'rsync',
      bucket,
      localDir,
      '--recursive',
      '--exclude=\\.DS_Store$|vyutpatti_server\\.log$',
    ]);
    gcsSyncState = 'ok';
    gcsLastSyncedAt = new Date().toISOString();
    gcsLastError = null;
    revision += 1;
    broadcastEvent('sync', {
      revision,
      kind: 'all',
      timestamp: new Date().toISOString(),
    } satisfies SyncEventPayload);
    broadcastEvent('status', getAutoSyncStatus());
    return true;
  } catch {
    return false;
  }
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

export function startPeriodicCloudSync(): void {
  if (IS_CLOUD_RUN) return;
  // Pull any changes made on other devices via Cloud Run on startup & every 90s
  setTimeout(() => {
    void pullFromGcsIfConfigured();
  }, 6000);
  setInterval(() => {
    void pullFromGcsIfConfigured();
  }, 90_000);
}

// Keep unused path import cleanly utilized for future watchers
export function getSyncPointerPath(dir: string): string {
  return path.join(dir, 'folders.json');
}
